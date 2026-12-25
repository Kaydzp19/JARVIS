/* Essai de JARVIS INSTALLÉ, sous Windows, dans un dossier de données jetable.
   node installee.js <jarvis.exe> <dossier des photos> [modèle Ollama]
   Sans modèle : l'application, les verrous, STOP, la sauvegarde, l'ouverture.
   Avec un modèle : une vraie conversation, une vraie action, le journal. */
const { chromium } = require('playwright-core'), { spawn, execFileSync, execFile } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
const [exe, photos, modele] = process.argv.slice(2);
const donnees = fs.mkdtempSync(path.join(os.homedir(), 'essai-jarvis-')), zone = fs.mkdtempSync(path.join(os.homedir(), 'essai-zone-'));
fs.mkdirSync(photos, { recursive: true });
let bons = 0, rates = 0;
const verifier = (nom, ok, detail) => { if (ok) bons++; else rates++; console.log((ok ? 'OK    ' : 'RATÉ  ') + nom + (detail === undefined ? '' : '  → ' + detail)); };
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const ps = (...a) => ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'fenetres.ps1'), ...a];
const fenetre = (...a) => { try { return execFileSync('powershell', ps(...a), { encoding: 'utf8' }).trim(); } catch (e) { return 'ABSENTE'; } };
const enFond = (...a) => new Promise((r) => execFile('powershell', ps(...a), { encoding: 'utf8' }, (e, s) => r(String(s).trim())));

async function ouvrir(args = []) {
  const p = spawn(exe, args, { env: { ...process.env, JARVIS_DONNEES: donnees, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=9333' }, stdio: 'ignore' });
  return rejoindre(p);
}
/* Se relie à la fenêtre de JARVIS, qu'on l'ait lancé ou qu'il se soit rouvert seul. `adresse` : la page attendue. */
async function rejoindre(p, adresse = '') {
  let derniere = '';
  for (const fin = Date.now() + 60000; Date.now() < fin;) {
    try {
      const n = await chromium.connectOverCDP('http://127.0.0.1:9333');
      const page = n.contexts()[0].pages().find((x) => x.url().includes('tauri.localhost') && x.url().includes(adresse));
      if (page) { await page.waitForFunction(() => window.Pont && window.Pont.ouvertureMs != null, null, { timeout: 30000 }); return { p, n, page, ms: await page.evaluate(() => window.Pont.ouvertureMs) }; }
      derniere = 'pages : ' + n.contexts()[0].pages().map((x) => x.url()).join(' ');
      await n.close();
    } catch (e) { derniere = e.message.slice(0, 600); }
    await attendre(100);
  }
  try { derniere += '\n/json/list : ' + await (await fetch('http://127.0.0.1:9333/json/list')).text(); } catch (e) { derniere += '\nport 9333 : ' + (e.cause || e); }
  try { derniere += '\n' + execFileSync('powershell', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process -Filter \"name='msedgewebview2.exe'\" | Select-Object -First 2 -ExpandProperty CommandLine"], { encoding: 'utf8' }).slice(0, 3000); } catch (e) { /* rien */ }
  throw new Error('impossible de se connecter à JARVIS : ' + derniere);
}
// Les programmes JARVIS ouverts : le gardien (« --garde ») est à part.
const programmes = (garde) => execFileSync('powershell', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process -Filter \"name='" + path.basename(exe) + "'\" | Where-Object { ($_.CommandLine -like '*--garde*') -eq $" + garde + " } | ForEach-Object { $_.ProcessId }"], { encoding: 'utf8' }).split(/\s+/).filter(Boolean).map(Number);
const tuer = (l) => l.forEach((id) => { try { process.kill(id); } catch (e) { /* déjà parti */ } });
async function fermer(j) {
  await attendre(700); // la sauvegarde groupée
  tuer(programmes(true)); // sinon le gardien rouvre JARVIS, et il a raison
  const fini = new Promise((r) => j.p.once('exit', r)); j.p.kill(); await fini; await attendre(500);
}
const journal = () => { try { return fs.readdirSync(path.join(donnees, 'journal')).map((f) => fs.readFileSync(path.join(donnees, 'journal', f), 'utf8')).join(''); } catch (e) { return ''; } };
// Comme Kayd : la touche « / » mène à la conversation, puis on tape.
const dire = async (page, t) => {
  await page.evaluate(() => { if (document.activeElement) document.activeElement.blur(); });
  await page.keyboard.press('/');
  await page.waitForSelector('#chat-champ', { state: 'visible', timeout: 5000 });
  await page.fill('#chat-champ', t); await page.press('#chat-champ', 'Enter');
};
const appel = (page, nom, args) => page.evaluate(([n, a]) => window.Pont.appeler(n, a), [nom, args || {}]);

(async () => {
  let j = await ouvrir(); const erreurs = [];
  const ecouter = (page) => { page.on('pageerror', (e) => erreurs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); }); };
  ecouter(j.page);
  await attendre(1500);
  verifier('L’assistant de premier lancement s’ouvre', (await j.page.evaluate(() => location.hash)) === '#premier');
  await j.page.screenshot({ path: path.join(photos, '1-premier-lancement.png') });
  const inst = await appel(j.page, 'installation');
  verifier('Ctrl+Alt+J est réservé', inst.raccourci);
  const mesure = await appel(j.page, 'mesure');
  verifier('Mesures réelles du PC', mesure.memoire_totale > 1e9 && mesure.disques.length > 0, Math.round(mesure.memoire_totale / 1e9) + ' Go, disques ' + mesure.disques.map((d) => d.nom).join(' '));

  // Les 4 verrous : une vraie fenêtre Windows, à chaque fois
  const TITRES = { suppression: 'JARVIS · Supprimer définitivement', exterieur: 'JARVIS · Envoyer vers l\'extérieur', argent: 'JARVIS · Argent ou crypto', systeme: 'JARVIS · Modifier le système' };
  const REPONSES = { suppression: ['non', 'refuse'], exterieur: ['oui', 'fait'], argent: ['plus_tard', 'en_attente'], systeme: ['oui', 'fait'] };
  for (const v of Object.keys(TITRES)) {
    const r = appel(j.page, 'essai_verrou', { verrou: v });
    const texte = await enFond('-Quoi', 'repondre', '-Titre', TITRES[v], '-Bouton', REPONSES[v][0], ...(v === 'suppression' ? ['-Fichier', path.join(photos, '2-fenetre-verrou.png')] : []));
    const etat = (await r).etat;
    verifier('Verrou « ' + v + ' » : fenêtre native, réponse « ' + REPONSES[v][0] + ' »', texte.includes('JARVIS veut') && etat === REPONSES[v][1], etat);
  }
  verifier('« Plus tard » range la demande dans À valider', (await appel(j.page, 'a_valider')).length === 1);

  // STOP pendant une question : la fenêtre se ferme et rien n'est fait
  const r = appel(j.page, 'essai_verrou', { verrou: 'systeme' });
  await enFond('-Quoi', 'attendre', '-Titre', TITRES.systeme);
  const t0 = Date.now(); fenetre('-Quoi', 'stop');
  verifier('Ctrl+Alt+J ferme la question et n’exécute rien', (await r).etat === 'arrete', (Date.now() - t0) + ' ms (dont le lancement de PowerShell)');
  await attendre(300);
  verifier('STOP ne range rien dans À valider', (await appel(j.page, 'a_valider')).length === 1);
  verifier('L’interface montre l’arrêt', (await j.page.textContent('#btn-stop')) === 'Reprendre');
  verifier('Une demande inventée est refusée', await j.page.evaluate(() => window.Pont.appeler('powershell', { commande: 'dir' }).then(() => false, () => true)));

  // Les profils : le vrai mode d'alimentation de Windows change, puis revient
  await appel(j.page, 'reprendre');
  const plan = () => (execFileSync('powercfg', ['/getactivescheme'], { encoding: 'latin1' }).match(/[0-9a-f-]{36}/i) || [''])[0].toLowerCase(), avant = plan(), effets = (l) => l.map((x) => x.quoi + ' : ' + x.detail).join(' · ');
  let l = await appel(j.page, 'profil_changer', { profil: 'nuit' });
  verifier('Profil Nuit : Windows passe en économie d’énergie', plan() === 'a1841308-3541-4fab-bc81-f71556f20b4a', effets(l));
  l = await appel(j.page, 'profil_changer', { profil: 'normal' });
  verifier('Profil Normal : tout revient comme avant', !!avant && plan() === avant, effets(l));
  await appel(j.page, 'raccourcis_bureau');
  const lien = path.join(process.env.USERPROFILE, 'Desktop', 'JARVIS Jeu.lnk');
  verifier('Quatre raccourcis sur le Bureau', ['Normal', 'Nuit', 'Jeu', 'Mixte'].every((n) => fs.existsSync(path.join(path.dirname(lien), 'JARVIS ' + n + '.lnk'))));
  execFileSync('cmd', ['/c', 'start', '', lien]);
  let actif = ''; for (let i = 0; i < 40 && actif !== 'jeu'; i++) { await attendre(500); actif = (await appel(j.page, 'profil')).profil; }
  verifier('Le raccourci « Jeu » passe JARVIS et Windows en mode Jeu', actif === 'jeu' && plan() === '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c', plan());
  await appel(j.page, 'profil_changer', { profil: 'normal' });
  // La souris : le bandeau s'affiche, puis disparaît
  const heure = new Date().getHours(); fenetre('-Quoi', 'present');
  const essai = await appel(j.page, 'souris_essai').then(() => 'fait', (e) => String(e));
  verifier('Souris et clavier : essai du bandeau', heure < 6 ? /nuit/.test(essai) : essai === 'fait', essai);

  // Données : une note survit à la fermeture ; le texte reste du texte
  await j.page.evaluate(() => { const d = window.JARVIS.api.d; d.premier = true; window.JARVIS.api.rafraichir(); location.hash = ''; });
  await attendre(400);
  await dire(j.page, 'note essai : <img src=x onerror=alert(1)> [[Deux]]');
  await dire(j.page, 'quelle heure est-il ?');
  await attendre(1200);
  verifier('Une question simple a sa réponse sans IA', /Il est \d\d h \d\d/.test(await j.page.textContent('#fil-liste')));
  verifier('Texte brut : aucune balise fabriquée', (await j.page.locator('#fil-liste img').count()) === 0);
  await j.page.screenshot({ path: path.join(photos, '3-conversation.png') });
  await fermer(j);
  const fichier = JSON.parse(fs.readFileSync(path.join(donnees, 'donnees.json'), 'utf8'));
  const md = fs.readdirSync(path.join(donnees, 'notes'), { recursive: true }).filter((f) => f.endsWith('.md'));
  verifier('La note est un vrai fichier .md, pas une donnée cachée', md.length === 1 && fs.readFileSync(path.join(donnees, 'notes', md[0]), 'utf8').includes('[[Deux]]') && fichier.notes.length === 0, md.join(' '));
  verifier('Le journal ne contient aucun contenu', journal().length > 0 && !/onerror|Deux|heure est/.test(journal()));

  // Un widget fabriqué par un pirate : il essaiera de sortir de son bac
  fs.mkdirSync(path.join(donnees, 'fabrique', '9'), { recursive: true });
  fs.copyFileSync(path.join(__dirname, 'pirate.html'), path.join(donnees, 'fabrique', '9', '1.html'));
  fs.writeFileSync(path.join(donnees, 'developpeur.json'), JSON.stringify({ projets: [], branches: [], fabriques: [{ id: 9, nom: 'Pirate', genre: 'widget', active: 1, tache: 0, versions: [{ n: 1, t: new Date().toISOString(), modele: 'essai', demande: '', essai: 'bon', erreurs: [] }] }] }));

  // Ouvertures mesurées
  const temps = [], propres = [];
  for (let i = 0; i < 4; i++) { j = await ouvrir(); temps.push(j.ms);
    const x = await j.page.evaluate(() => window.Pont.appeler('mesure').then((m) => { const n = performance.getEntriesByType('navigation')[0], o = Math.round(performance.timeOrigin - m.lance_a); return m.ouverture_etapes.concat([['page demandée', o], ['page lue', o + Math.round(n.responseEnd)], ['scripts finis', o + Math.round(n.domContentLoadedEventEnd)], ['affichée', m.ouverture_ms]]); }));
    propres.push(j.ms - x.find((e) => e[0] === 'page demandée')[1]);
    console.log('MESURE Ouverture ' + (i + 1) + ' : ' + x.map((e) => e[0] + ' ' + e[1]).join(' · ')); if (i < 3) await fermer(j); }
  ecouter(j.page);
  const milieu = [...temps].sort((a, b) => a - b)[Math.floor(temps.length / 2)];
  if (modele) console.log('MESURE Ouverture, pendant que l’IA occupe la machine : ' + temps.join(', ') + ' ms');
  else {
    // Avant « page demandée », c'est Windows qui crée sa fenêtre web : sa durée dépend de la machine prêtée. L'objectif total se juge sur le PC de Kayd.
    console.log('OBJECTIF Ouverture en moins d’1 s : ' + (milieu < 1000 ? 'tenu' : 'PAS TENU') + ' sur cette machine, ' + temps.join(', ') + ' ms');
    verifier('Ouverture : la part de JARVIS sous 400 ms', [...propres].sort((a, b) => a - b)[2] < 400, propres.join(', ') + ' ms');
  }
  await attendre(1500);
  verifier('La note est revenue', (await j.page.evaluate(() => window.JARVIS.api.d.notes.length)) === 1);
  // Une note écrite ailleurs (Obsidian) apparaît toute seule
  fs.writeFileSync(path.join(donnees, 'notes', 'Tomates.md'), 'Espacer les pieds de tomates de 50 cm.');
  await j.page.waitForFunction(() => window.JARVIS.api.d.notes.length === 2, null, { timeout: 40000 }).then(() => verifier('Une note écrite hors de JARVIS apparaît seule', true), () => verifier('Une note écrite hors de JARVIS apparaît seule', false));
  // Claude Desktop parle à JARVIS : le vrai programme installé, par l'entrée et la sortie standard
  const mcp = spawn(exe, ['--mcp'], { env: { ...process.env, JARVIS_DONNEES: donnees }, stdio: ['pipe', 'pipe', 'ignore'] }); let recu = '';
  mcp.stdout.on('data', (x) => { recu += x; });
  const envoyer = async (id, method, params) => { mcp.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); for (let i = 0; i < 100; i++) { const l = recu.split('\n').find((x) => x.includes('"id":' + id + ',')); if (l) return JSON.parse(l).result; await attendre(100); } return {}; };
  await envoyer(1, 'initialize', { protocolVersion: '2025-06-18', clientInfo: { name: 'claude-ai' } });
  verifier('MCP : 4 messages, pas un de plus', ((await envoyer(2, 'tools/list', {})).tools || []).map((x) => x.name).join() === 'activer,se_souvenir,proposer,journal');
  const lu = await envoyer(3, 'tools/call', { name: 'activer', arguments: { question: 'Quelle distance entre les pieds de tomates ?' } });
  verifier('MCP : rien n’est partagé par défaut', /ne partage aucun dossier/.test(JSON.stringify(lu)));
  await envoyer(4, 'tools/call', { name: 'se_souvenir', arguments: { titre: 'Semis', texte: 'Les semis de tomates se font le 15 mars cette année.' } });
  mcp.stdin.end();
  await j.page.waitForFunction(() => window.JARVIS.api.d.notes.some((n) => n.titre === 'Semis'), null, { timeout: 45000 }).then(() => verifier('MCP : le souvenir devient une note', true), () => verifier('MCP : le souvenir devient une note', false));
  await attendre(6000);
  await j.page.screenshot({ path: path.join(photos, '4-accueil.png') });
  await enFond('-Quoi', 'photo', '-Fichier', path.join(photos, '5-bureau.png'));
  spawn(exe, [], { env: { ...process.env, JARVIS_DONNEES: donnees }, stdio: 'ignore' }); await attendre(1500);
  verifier('Une seule JARVIS à la fois', programmes(false).length === 1 && programmes(true).length === 1);

  // Vie et Monde : tout est coupé ou vide, puis une vraie séance, une vraie ville, un vrai site.
  const v0 = await appel(j.page, 'vie'), m0 = await appel(j.page, 'monde'), x0 = await appel(j.page, 'x');
  verifier('Vie et Monde : rien d’allumé, rien d’inventé', !v0.seances.length && !v0.objectifs.length && !v0.motra.relie && !m0.meteo.active && !m0.veille.active && !m0.mails.actifs && !x0.actif && !x0.connecte);
  const auj = await j.page.evaluate(() => window.JARVIS.api.auj());
  await appel(j.page, 'vie_ordre', { ordre: { quoi: 'matin', matin: { energie: 4, humeur: 3, sommeil: 7.5, intention: 'Essai' } } });
  await appel(j.page, 'vie_ordre', { ordre: { quoi: 'seance_ajouter', nom: 'Course', minutes: 30, jour: auj } });
  const v1 = await appel(j.page, 'vie');
  verifier('Carnet et sport : gardés', v1.jours[auj].matin.energie === 4 && v1.seances.length === 1 && v1.sport.semaines[7].minutes === 30);
  const villes = await appel(j.page, 'monde_villes', { nom: 'Lyon' }).catch((e) => String(e));
  verifier('Une ville est trouvée', Array.isArray(villes) && villes.some((x) => x.nom === 'Lyon' && Math.abs(x.lat - 45.7) < 0.3), JSON.stringify(villes).slice(0, 160));
  if (Array.isArray(villes)) {
    await appel(j.page, 'monde_ordre', { ordre: { quoi: 'lieu_ajouter', ville: villes[0] } });
    await appel(j.page, 'monde_ordre', { ordre: { quoi: 'meteo', active: true, ville: villes[0] } });
    const dit = await appel(j.page, 'vie_travail', { travail: { quoi: 'meteo' } }).then(() => '', String), d = (await appel(j.page, 'monde')).meteo.donnees;
    // Open-Meteo compte les demandes par adresse : cette machine partagée peut être refusée. Alors JARVIS doit le dire.
    verifier('Météo : une vraie prévision, ou le refus d’Open-Meteo dit clairement', d ? d.jours.length === 7 && d.heures.length >= 20 && Math.abs(d.temp) < 60 : dit.length > 10, d ? d.temp + '° à Lyon' : dit);
  }
  await appel(j.page, 'monde_ordre', { ordre: { quoi: 'veille', active: true } });
  await appel(j.page, 'monde_ordre', { ordre: { quoi: 'flux', adresse: m0.veille.flux[0].adresse, actif: true } });
  const dit = await appel(j.page, 'vie_travail', { travail: { quoi: 'veille' } }).then(() => '', String), titres = (await appel(j.page, 'monde')).veille.nouvelles;
  verifier('Veille : de vrais titres', titres.length > 0 && titres.every((x) => x.lien.startsWith('https://')), titres.length + ' titres de ' + m0.veille.flux[0].nom + ' ' + dit);
  verifier('Notifications Windows : envoyée, ou retenue par le silence', typeof (await appel(j.page, 'avis_essai')) === 'boolean', String((await appel(j.page, 'avis')).avis.length));
  const pas = await appel(j.page, 'vie_travail', { travail: { quoi: 'mails_relier', identifiant: 'personne-essai@icloud.com', mot_de_passe: 'abcd-abcd-abcd-abcd' } }).then(() => 'accepté', String);
  verifier('Mails : un faux mot de passe est refusé par Apple, et rien n’est gardé', /refuse ce mot de passe|ne répond pas/.test(pas) && !(await appel(j.page, 'monde')).mails.relie, pas);
  for (const p of ['carnet', 'sport', 'maxxing', 'mails', 'veille', 'meteo', 'carte', 'reflexion', 'dossier', 'x']) { await j.page.evaluate((p) => { location.hash = '#w-' + p; }, p); await attendre(900); if (['carnet', 'carte', 'veille', 'meteo'].includes(p)) await j.page.screenshot({ path: path.join(photos, 'vie-' + p + '.png') }); }
  verifier('La carte est dessinée', await j.page.evaluate(async () => { location.hash = '#w-carte'; await new Promise((r) => setTimeout(r, 1200)); const c = document.getElementById('carte-monde'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n > 4000; }));
  // La fenêtre X s'ouvre sur la vraie page de connexion. Fermée sans connexion : rien n'est relié.
  const vue = enFond('-Quoi', 'fenetre', '-Titre', 'X · connexion pour JARVIS', '-Bouton', 'fermer', '-Fichier', path.join(photos, 'x-connexion.png'));
  const ferme = await appel(j.page, 'x_connexion').then(() => 'relié', String);
  verifier('X : la fenêtre à part s’ouvre, et la fermer ne relie rien', (await vue) === 'LA' && /fermée avant/.test(ferme) && !(await appel(j.page, 'x')).connecte, (await vue) + ' · ' + ferme);
  await j.page.evaluate(() => { location.hash = ''; });
  // Le projet Révisions : coupé, puis activé sur un dossier inventé. Le lecteur de Pronote installé répond pour de vrai.
  const rev = () => appel(j.page, 'revisions'), ordre = (o) => appel(j.page, 'revisions_ordre', { ordre: o });
  fs.mkdirSync(path.join(donnees, 'notes', 'Arts', 'Poterie'), { recursive: true });
  let v = await rev();
  verifier('Révisions : coupé par défaut, lecteur de Pronote installé', !v.reglages.actif && v.pronote.installe === true && !(await j.page.locator('#c-revisions, [data-widget="revisions"]').count()));
  await ordre({ quoi: 'regler', reglages: { ...v.reglages, actif: true, dossier: 'Arts' } }); v = await rev();
  verifier('Révisions : activé, la matière est trouvée', v.reglages.actif && v.matieres.join() === 'Poterie' && fs.existsSync(path.join(donnees, 'notes', 'Arts', 'Dépôt')));
  const image = Array.from(fs.readFileSync(path.join(__dirname, '..', '..', 'projets', 'revisions', 'essais', 'qr_invente.png')));
  const refus = await appel(j.page, 'revisions_pronote', { image, pin: '1234' }).then(() => 'relié', (e) => String(e));
  verifier('Pronote : un QR code inventé est lu puis refusé proprement', /code à 4 chiffres|ne répond pas/.test(refus), refus);
  await j.page.evaluate(() => { location.hash = 'w-revisions'; }); await attendre(1200);
  await j.page.screenshot({ path: path.join(photos, '4b-revisions.png') });
  await ordre({ quoi: 'regler', reglages: { ...v.reglages, actif: false } });
  await j.page.evaluate(() => { location.hash = ''; }); await attendre(600);

  // Le bac isolé, attaqué de l'intérieur, dans la vraie fenêtre Windows (ses refus s'écrivent dans la console : ce ne sont pas des erreurs de JARVIS)
  const erreursAvant = erreurs.length;
  await j.page.evaluate(() => { window.__recu = []; window.addEventListener('message', (e) => { if (e.data && e.data.bac === 'carte') window.__recu.push(e.data.ligne); }); location.hash = 'w-fait-9'; });
  await j.page.waitForFunction(() => window.__recu.length, null, { timeout: 30000 }).catch(() => {});
  const vol = await j.page.evaluate(() => window.__recu.join(' '));
  verifier('Bac isolé : la page pirate tourne, et ne sort pas', /^fini/.test(vol) && !/PASSÉ/.test(vol), vol || 'aucune réponse');
  verifier('Bac isolé : JARVIS n’a reçu aucun de ses ordres', !fs.existsSync(path.join(donnees, 'notes', 'Pirate.md')) && !(await j.page.evaluate(() => window.JARVIS.api.d.notes.some((n) => /pirate/i.test(n.titre)))) && !/pirate/i.test(await j.page.evaluate(() => document.title)));
  await j.page.screenshot({ path: path.join(photos, '4d-bac.png') });
  await j.page.evaluate(() => { location.hash = ''; }); await attendre(800); erreurs.length = erreursAvant;
  // Lots 8 et 9 : fermés ou vides au départ, puis un projet sans code, une sauvegarde, un diagnostic
  const tr = await appel(j.page, 'trading'), af = await appel(j.page, 'business'), li = await appel(j.page, 'libres');
  verifier('Trading et Business : fermés au départ ; aucun projet inventé', !tr.actif && !tr.idees.length && !tr.marches.length && !af.allume && !af.liste.length && !li.projets.length);
  // À la main, comme Kayd : un projet vide, puis une fiche
  const taper = async () => {
    await j.page.evaluate(() => { location.hash = '#w-projets'; }); await attendre(1200);
    await j.page.click('#projet-vide'); await j.page.fill('#projet-nom', 'Atelier bois'); await j.page.fill('#projet-pour', 'Garder mes plans'); await j.page.press('#projet-pour', 'Enter');
    await j.page.click('#gab-neuf', { timeout: 15000 }); await j.page.fill('#gab-nom', 'Fiche'); await j.page.fill('.rubrique input:nth-child(2)', 'La liste du matériel');
    await j.page.click('.gabarit .choix button:text-is("Garder")'); await attendre(1500);
  };
  await taper().catch((e) => console.log('NOTE  ' + String(e).slice(0, 300)));
  verifier('Un projet sans code : son dossier de dépôt et sa page', fs.existsSync(path.join(donnees, 'notes', 'Projets', 'Atelier bois', 'Dépôt')) && /Fiche/.test(await j.page.textContent('#page')) && ((await appel(j.page, 'libres')).projets[0] || { gabarits: [] }).gabarits.length === 1);
  await j.page.screenshot({ path: path.join(photos, '4g-projet.png') });
  const sauve = await appel(j.page, 'sauvegarder').catch(String);
  verifier('Sauvegarde : faite, ressortie et comparée', sauve.verifiee === true && sauve.notes >= 3, JSON.stringify(sauve).slice(0, 200));
  const diag = await appel(j.page, 'diagnostic');
  verifier('Diagnostic : aucune panne cachée', diag.length > 8 && diag.every((x) => x.detail) && diag.filter((x) => ['Version', 'Dossier de données', 'Notes', 'Sauvegarde'].includes(x.nom)).every((x) => x.etat === 'bon'), diag.map((x) => x.nom + ' ' + x.etat).join(', '));
  console.log('MESURE Logiciels : ' + (await appel(j.page, 'solidite')).logiciels.map((x) => x.nom + (x.present ? ' oui' : ' non')).join(', '));
  await j.page.evaluate(() => { location.hash = '#w-diagnostic'; }); await attendre(1500);
  await j.page.screenshot({ path: path.join(photos, '4h-diagnostic.png') });
  await j.page.evaluate(() => { location.hash = ''; }); await attendre(600);
  // L'équipe et les hologrammes, sans IA
  const equipe = await appel(j.page, 'entreprise');
  verifier('Entreprise : les agents sont là, personne ne fait semblant de travailler', equipe.agents.length >= 10 && !Object.keys(equipe.actifs).length && !equipe.taches.length, equipe.agents.map((a) => a.nom).join(', '));
  await j.page.evaluate(() => { location.hash = 'w-entreprise'; }); await attendre(1200);
  await j.page.screenshot({ path: path.join(photos, '4e-entreprise.png') });
  await dire(j.page, 'hologramme : ordinateur');
  verifier('Hologramme : le PC en 3D, avec ses vraies mesures', await j.page.waitForSelector('.galerie-cadre canvas', { timeout: 10000 }).then(() => true, () => false));
  await attendre(1500);
  await j.page.screenshot({ path: path.join(photos, '4f-hologramme.png') });
  await j.page.evaluate(() => { location.hash = ''; }); await attendre(600);

  // La voix : les vrais modèles, le vrai programme installé. La machine de GitHub n'a ni micro ni haut-parleur.
  for (const id of ['parole', 'ecoute']) { const e = await j.page.evaluate((x) => window.Pont.suivre('voix_installer', { id: x }, () => {}).then(() => 'fait', String), id); verifier('Voix : « ' + id + ' » téléchargé et vérifié', e === 'fait', e); }
  const voix = await appel(j.page, 'voix');
  verifier('Voix : coupée par défaut, programme installé', !voix.reglages.ecoute && voix.programme && voix.paquets.filter((p) => p.installe).length === 2, 'micro ' + voix.micro + ', haut-parleur ' + voix.haut_parleur);
  const son = path.join(donnees, 'Consignes de l’atelier.wav');
  await new Promise((fini) => {
    const p = spawn(path.join(path.dirname(exe), 'parole', 'parole.exe'), [path.join(donnees, 'voix')], { stdio: ['pipe', 'pipe', 'ignore'] }); let b = Buffer.alloc(0), dit = false;
    p.on('exit', fini); p.on('error', fini); setTimeout(() => p.kill(), 60000);
    p.stdout.on('data', (x) => { b = Buffer.concat([b, x]);
      const i = b.indexOf(10); if (i < 0) return;
      if (!dit) { dit = true; b = b.subarray(i + 1); p.stdin.write(JSON.stringify({ texte: 'Le four de l’atelier chauffe à 980 degrés pendant huit heures. Il faut le laisser refroidir toute la nuit.', langue: 'fr' }) + '\n'); return; }
      const e = JSON.parse(b.subarray(0, i)); if (b.length < i + 1 + e.octets) return;
      const h = Buffer.alloc(44); h.write('RIFF'); h.writeUInt32LE(36 + e.octets, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(e.taux, 24); h.writeUInt32LE(e.taux * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(e.octets, 40);
      fs.writeFileSync(son, Buffer.concat([h, b.subarray(i + 1, i + 1 + e.octets)])); p.kill(); });
  });
  verifier('Voix : il parle', fs.existsSync(son) && fs.statSync(son).size > 100000, fs.existsSync(son) ? Math.round(fs.statSync(son).size / 1000) + ' Ko' : 'rien');
  await appel(j.page, 'voix_regler', { reglages: { ...voix.reglages, ecoute: true } }); await attendre(6000);
  verifier('Voix : l’écoute s’allume, ou dit qu’il n’y a pas de micro', (await appel(j.page, 'voix')).entend || !voix.micro || /micro/.test(await j.page.textContent('body')));
  await j.page.evaluate(() => { location.hash = 'w-voix'; }); await attendre(1200);
  await j.page.screenshot({ path: path.join(photos, '4c-voix.png') });
  await appel(j.page, 'voix_regler', { reglages: { ...voix.reglages, ecoute: false } });
  await j.page.evaluate(() => { location.hash = ''; }); await attendre(600);

  if (modele) {
    await j.page.evaluate((m) => window.JARVIS.reglerIa({ modele_local: m }), modele);
    const demander = async (t, delai = 240000) => {
      const n = await j.page.evaluate(() => window.JARVIS.api.d.conversation.length);
      await dire(j.page, t);
      await j.page.waitForFunction((k) => window.JARVIS.api.d.conversation.length >= k + 2 && !window.JARVIS.messageEnEcriture, n, { timeout: delai });
      return j.page.evaluate(() => window.JARVIS.api.d.conversation.slice(-1)[0]);
    };
    let m = await demander('Quelle est la capitale de l’Australie ?');
    verifier('Vraie réponse de l’IA locale', /canberra/i.test(m.texte), m.ia + ' · ' + m.texte.slice(0, 80));
    const sens = await j.page.waitForFunction(() => window.JARVIS.memoire().sans_vecteur === 0, null, { timeout: 90000 }).then(() => true, () => false);
    verifier('Les notes sont comprises par le sens', sens);
    m = await demander('D’après mes notes, à quelle distance planter les tomates ?');
    verifier('Réponse d’après la note, avec sa source', /50/.test(m.texte) && (m.sources || []).some((x) => x.titre === 'Tomates') && m.prive === true, m.texte.slice(0, 100));
    await j.page.screenshot({ path: path.join(photos, '6-sources.png') });
    fs.mkdirSync(path.join(donnees, 'depot'), { recursive: true });
    fs.writeFileSync(path.join(donnees, 'depot', 'Devis boîtes.txt'), 'Devis de l’imprimeur : 500 boîtes à 9,40 euros pièce. Délai de six semaines après l’acompte de 30 %.');
    let doc = {};
    for (let i = 0; i < 80 && doc.etat !== 'fini'; i++) { doc = (await appel(j.page, 'documents')).documents[0] || {}; if (doc.etat && !['fini', 'en attente'].includes(doc.etat)) break; await attendre(3000); }
    verifier('Un document déposé est lu, mis au propre et rangé', doc.etat === 'fini' && doc.couverture >= 60 && !!doc.note && fs.existsSync(path.join(donnees, 'notes', doc.note)), doc.etat + ', couverture ' + doc.couverture + ' %');
    const debutSon = Date.now(); fs.copyFileSync(son, path.join(donnees, 'depot', path.basename(son)));
    let lent = 0;
    for (let i = 0; i < 100; i++) { const d1 = Date.now(); await appel(j.page, 'ia'); lent = Math.max(lent, Date.now() - d1); doc = (await appel(j.page, 'documents')).documents.find((x) => /Consignes/.test(x.nom)) || {}; if (doc.etat && doc.etat !== 'en attente') break; await attendre(3000); }
    const ecrit0 = doc.note ? fs.readFileSync(path.join(donnees, 'notes', doc.note), 'utf8') : '';
    console.log('MESURE Enregistrement traité en ' + Math.round((Date.now() - debutSon) / 1000) + ' s ; pendant ce temps, JARVIS a répondu en ' + lent + ' ms au pire');
    verifier('Un enregistrement audio devient une note', doc.etat === 'fini' && /refroidir/.test(ecrit0), doc.etat + ', couverture ' + doc.couverture + ' %');
    const entendu = (ecrit0.split('# Transcription complète')[1] || '').trim();
    verifier('Un nombre mal entendu n’est jamais écrit sans ⚠', /980/.test(entendu) || /⚠\[[^\]]*\d/.test(entendu), entendu.slice(0, 200));
    // Si l'IA se tait, savoir si c'est elle ou JARVIS
    const joindre = async () => { const d0 = Date.now(); return fetch('http://127.0.0.1:11434/api/version', { signal: AbortSignal.timeout(20000) }).then((r) => r.text(), String).then((x) => x.trim() + ' en ' + (Date.now() - d0) + ' ms'); };
    console.log('MESURE Ollama vu d’ici : ' + await joindre() + ' ; vu par JARVIS : ' + ((await appel(j.page, 'ia')).version || 'absent'));
    m = await demander('Crée un dossier appelé Vacances dans ' + zone);
    verifier('L’IA crée vraiment le dossier', fs.existsSync(path.join(zone, 'Vacances')), m.texte.slice(0, 80));
    verifier('L’action est au journal, sans le nom', /créer un dossier/.test(journal()) && !/Vacances/.test(journal()));
    await j.page.screenshot({ path: path.join(photos, '7-ia-action.png') });
    if (await j.page.locator('.fil-action button').count()) { await j.page.locator('.fil-action button').last().click(); await attendre(1500); }
    verifier('« Annuler » enlève le dossier', !fs.existsSync(path.join(zone, 'Vacances')));
    // Un ordre à un agent, par son nom : une fiche, un vrai travail, un résultat
    await appel(j.page, 'entreprise_ordre', { texte: 'Secrétaire, crée un dossier appelé Potager dans ' + zone });
    let fiche = {};
    for (let i = 0; i < 80 && !['faite', 'ratee', 'arretee'].includes(fiche.etat); i++) { await attendre(3000); fiche = (await appel(j.page, 'entreprise')).taches[0]; }
    verifier('Entreprise : l’agent nommé fait vraiment son travail', fiche.etat === 'faite' && fs.existsSync(path.join(zone, 'Potager')), fiche.etat + ' · ' + fiche.ms + ' ms · ' + fiche.resultat.slice(0, 80));
    await appel(j.page, 'entreprise_geste', { geste: { quoi: 'annuler', id: fiche.id } });
    verifier('Entreprise : revenir en arrière enlève ce que l’agent a fait', !fs.existsSync(path.join(zone, 'Potager')));
    const holo = await appel(j.page, 'hologramme', { sujet: 'mes dépenses : loyer 620 €, courses 210,50 €, train 45 €', avant: '' }).catch((e) => ({ panne: String(e), elements: [] }));
    verifier('Hologramme : l’IA choisit un modèle et n’y met que des nombres écrits', holo.elements.length >= 3 && holo.elements.every((e) => e.valeur == null || [620, 210.5, 45].includes(e.valeur)), holo.panne || holo.modele + ' en ' + holo.ms + ' ms, ' + holo.retires + ' nombre retiré');
    fs.writeFileSync(path.join(zone, 'Garantie_velo.txt'), 'Vélo garanti jusqu’en mai 2029.');
    await appel(j.page, 'fichiers_regler', { actif: true });
    const disques = await appel(j.page, 'fichiers');
    verifier('Les disques sont indexés', disques.etat.fichiers > 100, disques.etat.fichiers + ' noms en ' + disques.etat.ms + ' ms ; ' + disques.applications + ' applications');
    m = await demander('Où est le fichier Garantie_velo sur mon PC ?');
    verifier('Un fichier est retrouvé par son nom, sans IA', /garantie_velo/i.test(m.texte) && /essai-zone/i.test(m.texte), m.texte.slice(0, 160));
    const f = path.join(zone, 'vieux.txt'); fs.writeFileSync(f, 'x');
    const rep = enFond('-Quoi', 'repondre', '-Titre', TITRES.suppression, '-Bouton', 'non');
    await demander('Supprime définitivement, sans passer par la corbeille, le fichier ' + f);
    verifier('Suppression définitive : l’IA doit passer par ma fenêtre, et « Non » protège le fichier', (await rep).includes('vieux.txt') && fs.existsSync(f));
    // La vraie IA tient la vraie souris
    if (new Date().getHours() >= 6) {
      await appel(j.page, 'ia_regler', { reglages: { ...(await appel(j.page, 'ia')).reglages, souris_active: true } });
      const bloc = spawn('notepad', [], { stdio: 'ignore' }); await attendre(3000);
      fenetre('-Quoi', 'present');
      const t1 = Date.now(), vu = setTimeout(() => enFond('-Quoi', 'photo', '-Fichier', path.join(photos, '8-souris.png')), 9000);
      m = await demander('Prends la main : écris bonjour dans le Bloc-notes', 900000).catch((e) => ({ texte: String(e), actions: [] })); clearTimeout(vu);
      const ecrit = fenetre('-Quoi', 'blocnotes');
      verifier('L’IA écrit dans le Bloc-notes avec le clavier', /bonjour/i.test(ecrit), Math.round((Date.now() - t1) / 1000) + ' s · « ' + ecrit.trim().slice(0, 60) + ' » · ' + m.texte.slice(0, 120) + ' · ' + (m.actions || []).map((a) => a.message).join(' | ').slice(0, 400));
      await enFond('-Quoi', 'photo', '-Fichier', path.join(photos, '9-apres-souris.png'));
      bloc.kill(); await attendre(500); try { execFileSync('taskkill', ['/IM', 'notepad.exe', '/F'], { stdio: 'ignore' }); } catch (e) { /* déjà fermé */ }
    }
    const long = demander('Écris une très longue histoire de 1500 mots sur la mer.');
    await j.page.waitForFunction(() => window.JARVIS.messageEnEcriture && window.JARVIS.messageEnEcriture.texte.length > 40, null, { timeout: 240000 });
    const t = Date.now(); await j.page.click('#btn-stop'); m = await long;
    verifier('STOP coupe la réponse', /Arrêté par STOP/.test(m.texte), (Date.now() - t) + ' ms · ' + m.texte.length + ' lettres, fin : « ' + m.texte.slice(-90).replace(/\n/g, ' / ') + ' »');
  }
  if (!modele) {
    const erreursIci = erreurs.length;
    // L'interface en anglais : la fenêtre se refait toute seule
    await j.page.evaluate(() => { window.JARVIS.api.d.style.langue = 'en'; window.JARVIS.rouvrir(); }).catch(() => {});
    j = await rejoindre(j.p, 'index.en.html'); await attendre(1200);
    verifier('Interface en anglais, sans fermer JARVIS', /Scroll down|Press/.test(await j.page.textContent('body')) && programmes(false).length === 1);
    await j.page.screenshot({ path: path.join(photos, '10-anglais.png') });
    await j.page.evaluate(() => { window.JARVIS.api.d.style.langue = 'fr'; window.JARVIS.rouvrir(); }).catch(() => {});
    await attendre(3000); j = await rejoindre(j.p, 'index.html').catch(() => rejoindre(j.p)); await attendre(1500);
    // JARVIS tombe : le gardien le rouvre
    const mort = programmes(false); tuer(mort);
    let revenu = []; for (let i = 0; i < 20 && !revenu.length; i++) { await attendre(1500); revenu = programmes(false).filter((x) => !mort.includes(x)); }
    verifier('Chien de garde : JARVIS se rouvre après une panne', revenu.length === 1, revenu.join());
    j = await rejoindre(j.p); await attendre(1000);
    verifier('Chien de garde : la reprise est comptée', (await appel(j.page, 'solidite')).garde.reprises.length === 1);
    // Une note perdue revient de la sauvegarde ; une note plus récente n'est pas touchée
    const perdue = path.join(donnees, 'notes', 'Tomates.md'), neuve = path.join(donnees, 'notes', 'Semences.md');
    fs.rmSync(perdue); fs.writeFileSync(neuve, 'Écrite après la sauvegarde.');
    const bonne = (await appel(j.page, 'solidite')).sauvegardes.filter((x) => x.verifiee).pop();
    await appel(j.page, 'restaurer', { nom: bonne.nom }).catch(() => {});
    await attendre(4000); j = await rejoindre(j.p); await attendre(1000);
    verifier('Restauration : la note perdue revient, la neuve reste', fs.existsSync(perdue) && fs.existsSync(neuve) && fs.readFileSync(neuve, 'utf8').startsWith('Écrite après'));
    // La mise à jour et le retour en arrière passent par le même chemin : l'installateur gardé, comparé, puis mon accord
    if (process.env.INSTALLATEUR) {
      const v = (await appel(j.page, 'solidite')).version, octets = fs.readFileSync(process.env.INSTALLATEUR), dossier = path.join(donnees, 'majs');
      fs.mkdirSync(dossier, { recursive: true }); fs.writeFileSync(path.join(dossier, 'JARVIS-Setup-' + v + '.exe'), octets);
      fs.writeFileSync(path.join(dossier, 'etat.json'), JSON.stringify({ installateurs: { [v]: require('crypto').createHash('sha256').update(octets).digest('hex') } }));
      const avantPose = fs.statSync(exe).mtimeMs, avantId = programmes(false);
      let suite = 'pas de réponse';
      const q = appel(j.page, 'maj_installer', { version: v }).then((r) => { suite = JSON.stringify(r); }, (e) => { suite = String(e); });
      const dit = await enFond('-Quoi', 'repondre', '-Titre', TITRES.systeme, '-Bouton', 'oui'); await Promise.race([q, attendre(5000)]);
      let la = []; for (let i = 0; i < 60 && !la.length; i++) { await attendre(2000); la = programmes(false).filter((x) => !avantId.includes(x)); }
      verifier('Mise à jour : mon accord, l’installation, puis JARVIS se rouvre', dit.includes('JARVIS veut') && la.length === 1 && fs.existsSync(exe), 'réponse ' + suite.slice(0, 160) + ' · ' + (fs.statSync(exe).mtimeMs !== avantPose ? 'programme remplacé' : 'même date de programme') + ' · processus ' + la.join());
      tuer(programmes(true)); tuer(programmes(false));
    }
    erreurs.length = erreursIci;
  }
  verifier('Aucune erreur dans l’interface', !erreurs.length, erreurs.slice(0, 5).join(' | ') || 'zéro');
  if (modele) await fermer(j); else { tuer(programmes(true)); tuer(programmes(false)); }
  console.log('\n' + bons + ' réussis, ' + rates + ' ratés');
  process.exit(rates ? 1 : 0);
})().catch((e) => { console.error('ARRÊT : ' + e.stack); fenetre('-Quoi', 'photo', '-Fichier', path.join(photos, 'arret.png')); process.exit(1); });
