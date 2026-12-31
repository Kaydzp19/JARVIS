/* Essai 2 de la 0.2 : « JE CONSTRUIS DE ZÉRO », sur JARVIS installé, avec une vraie petite IA.
   node construire.js <jarvis.exe> <dossier des photos> <modèle Ollama déjà téléchargé>
   Tout se fait à la souris et au clavier dans les pages, sans code : un modèle, un agent, un projet, un widget, une routine, un outil extérieur. */
const fs = require('fs'), path = require('path');
const [exe, photos, modele] = process.argv.slice(2);
const T = require('./commun.js')(exe, photos), { verifier, attendre, appel, photo, erreurs, zone, TITRES } = T;

T.lancer(async () => {
  let j = await T.ouvrir(), p = j.page; T.ecouter(p); await attendre(1200);
  const page = p.locator('#page');
  const aller = async (ou) => { await p.evaluate((h) => JARVIS.naviguer('#a-' + h), ou); await page.locator('.coque').first().waitFor({ timeout: 8000 }); await attendre(250); };
  const clic = (s) => page.locator(s).first().click({ timeout: 10000 });
  const ecrire = (s, v) => page.locator(s).first().fill(v, { timeout: 10000 });
  const choisir = (s, v) => page.locator(s).first().selectOption(v, { timeout: 10000 });
  const ligne = (cle) => page.locator('[data-ligne="' + cle + '"]').first();
  const lire = async (quoi, test, delai = 240000) => { let v; for (const fin = Date.now() + delai; Date.now() < fin;) { v = await quoi(); if (test(v)) return v; await attendre(1000); } return v; };
  const demander = async (t, delai = 240000) => {
    const n = await p.evaluate(() => JARVIS.api.d.conversation.length); await T.dire(p, t);
    await p.waitForFunction((k) => JARVIS.api.d.conversation.length >= k + 2 && !JARVIS.ecritureEnCours() && !JARVIS.pensee, n, { timeout: delai });
    return p.evaluate(() => { const l = JARVIS.api.d.conversation, m = l[l.length - 1]; return { texte: m.texte, ia: m.ia, prive: m.prive }; });
  };
  const cle = 'ollama:' + modele;

  // 1. Un modèle, déjà sur le PC
  await aller('modeles/mes');
  await ligne('present ' + modele).getByRole('button', { name: 'Ajouter' }).click({ timeout: 20000 });
  await page.locator('#mod-miens li').first().waitFor({ timeout: 10000 });
  await page.locator('#mod-proposition').getByRole('button').first().click({ timeout: 10000 });
  let m = await lire(() => appel(p, 'modeles'), (x) => x.miens.some((y) => y.cle === cle) && x.roles.conversation === cle, 15000);
  verifier('Modèle : ajouté et choisi pour la conversation', m.miens.some((y) => y.cle === cle) && m.miens.every((y) => y.cle === cle || /embed/.test(y.cle)) && m.roles.conversation === cle, m.miens.map((x) => x.nom + ' ' + Math.round(x.octets / 1e6) + ' Mo, tient : ' + x.tient).join());
  await page.locator('#mod-miens li').first().getByRole('button', { name: /^Tester/ }).click();
  m = await lire(() => appel(p, 'modeles'), (x) => x.miens[0].essai, 240000);
  verifier('Modèle : « Tester » a une vraie réponse', !!m.miens[0].essai && m.miens[0].essai.ok, JSON.stringify(m.miens[0].essai));
  await page.locator('#mod-miens li').first().getByRole('button', { name: /^Réglages/ }).click();
  await choisir('#mod-reflexion', 'non'); await clic('#mod-garder');
  m = await lire(() => appel(p, 'modeles'), (x) => x.miens[0].reglages.reflexion === 'non', 8000);
  verifier('Modèle : ses réglages sont gardés', m.miens[0].reglages.reflexion === 'non'); await photo(p, '1-modele');
  let r = await demander('Quelle est la capitale de l’Australie ? Un seul mot.');
  verifier('Conversation : une vraie réponse de mon modèle', /canberra/i.test(r.texte) && r.ia && r.ia.local, r.texte.slice(0, 80)); await photo(p, '2-conversation');

  // 2. L'examen, avec ma question
  await aller('modeles/examen'); await clic('#question-neuve'); await ecrire('#question-texte', 'Combien font six fois sept ? Réponds par le nombre.'); await ecrire('#question-attendu', '42'); await clic('#question-garder');
  await page.locator('[data-ligne^="question"]').first().waitFor({ timeout: 8000 }); await clic('#examen-lancer');
  m = await lire(() => appel(p, 'modeles'), (x) => x.examen.resultats.length && !x.occupe);
  verifier('Examen : ma question, notée par le code', m.examen.resultats[0] && m.examen.resultats[0].total === 1, JSON.stringify(m.examen.resultats[0]).slice(0, 200)); await attendre(500); await photo(p, '3-examen');

  // 3. Un agent, sur sa fiche
  await aller('equipe/agents'); await clic('#agent-neuf'); await ecrire('#agent-nom', 'Rangeur'); await ecrire('#agent-role', 'Crée des dossiers pour ranger mes papiers.');
  await choisir('#agent-modele', cle); await page.locator('.coque-case', { hasText: /^Créer un dossier/ }).first().click();
  await choisir('#agent-droits', 'auto'); await clic('#agent-garder');
  let e = await lire(() => appel(p, 'entreprise'), (x) => x.agents.length === 1 && x.agents[0].modele, 10000);
  verifier('Agent : créé depuis la page', e.agents.length === 1 && e.agents[0].nom === 'Rangeur' && e.agents[0].outils.includes('creer_dossier') && e.agents[0].modele === cle, JSON.stringify(e.agents).slice(0, 240));
  await ecrire('#agent-phrase', 'Crée le dossier ' + path.join(zone, 'Factures')); await clic('#agent-essayer');
  for (let i = 0; i < 120 && !fs.existsSync(path.join(zone, 'Factures')); i++) await attendre(1500);
  verifier('Agent : son essai crée vraiment le dossier', fs.existsSync(path.join(zone, 'Factures'))); await attendre(4000); await photo(p, '4-agent');

  // 4. Un projet étanche, avec une note et sa page
  await aller('atelier/catalogue'); await clic('#brique-memoire'); await lire(() => appel(p, 'briques'), (x) => x.find((y) => y.id === 'memoire').active, 8000);
  await aller('atelier/projets'); await ecrire('#projet-nom', 'Jardin'); await ecrire('#projet-but', 'Tenir mon potager.'); await clic('#projet-creer'); await page.locator('#projet-supprimer').waitFor({ timeout: 10000 });
  await ecrire('#projet-note-titre', 'Semis'); await ecrire('#projet-note', 'Les radis se sèment le 17 mars.'); await clic('#projet-note-garder');
  const l = await lire(() => appel(p, 'libres'), (x) => x.projets.length === 1, 8000), note = await lire(() => appel(p, 'memoire'), (x) => x.notes.some((n) => /Semis/.test(n.titre)), 15000);
  verifier('Projet : créé, avec sa note dans son dossier', l.projets.length === 1 && note.notes.some((n) => /^Projets\/Jardin\//.test(n.chemin)), note.notes.map((n) => n.chemin).join(', '));
  r = await demander('D’après mes notes, quand se sèment les radis ?');
  verifier('Projet étanche : sa note ne sort pas dans la conversation générale', !/17/.test(r.texte), r.texte.slice(0, 120));
  // Le projet choisi, comme sous le champ de la conversation : là, elle répond
  await p.evaluate(() => JARVIS.envoyer('projet Jardin')); await attendre(1500); const choisi = await p.evaluate(() => JARVIS.ia.projetMoteur()); r = await demander('D’après mes notes, quand se sèment les radis ?');
  verifier('Projet choisi : sa note répond', /17/.test(r.texte), 'projet « ' + choisi + ' » · ' + r.texte.slice(0, 120)); await p.evaluate(() => JARVIS.envoyer('tous les projets')); await attendre(1000); await photo(p, '5-projet');

  // 5. Un widget à moi
  await aller('atelier/widgets'); await clic('#widget-neuf'); await ecrire('#widget-nom', 'Pages lues'); await choisir('#bloc-source-0', '='); await choisir('#bloc-type-0', 'jauge'); await ecrire('#bloc-unite-0', 'pages'); await ecrire('#bloc-max-0', '30'); await clic('#widget-garder');
  await page.locator('[data-ligne="widget Pages lues"]').waitFor({ timeout: 8000 });
  await p.evaluate(() => JARVIS.naviguer('#accueil')); await attendre(900);
  verifier('Widget : sur l’accueil', (await p.locator('#grille').innerText()).includes('Pages lues')); await photo(p, '6-widget');

  // 6. Des routines : une phrase, puis un fichier déposé
  const routine = async (nom, quand, dossier) => {
    await aller('atelier/routines'); await clic('#routine-neuve'); await quand(); await choisir('#geste-0', 'creer_dossier'); await ecrire('#geste-chemin-0', path.join(zone, dossier)); await ecrire('#routine-nom', nom); await clic('#routine-garder');
    return lire(() => appel(p, 'automates'), (x) => x.liste.some((y) => y.nom === nom && y.active), 8000);
  };
  await routine('Vacances', async () => { await choisir('#routine-quand-genre', 'phrase'); await ecrire('#routine-quand-texte', 'je pars en vacances'); }, 'Valises');
  await demander('je pars en vacances', 30000).catch(() => null);
  for (let i = 0; i < 20 && !fs.existsSync(path.join(zone, 'Valises')); i++) await attendre(500);
  verifier('Routine « phrase » : le dossier est créé, sans IA', fs.existsSync(path.join(zone, 'Valises')));
  const depot = path.join(zone, 'Arrivées'); fs.mkdirSync(depot);
  await routine('Fichier reçu', async () => { await choisir('#routine-quand-genre', 'fichier'); await ecrire('#routine-quand-dossier', depot); await ecrire('#routine-extension', 'pdf'); }, 'Reçus');
  await attendre(25000); fs.writeFileSync(path.join(depot, 'essai.pdf'), '%PDF-1.4');
  for (let i = 0; i < 60 && !fs.existsSync(path.join(zone, 'Reçus')); i++) await attendre(1000);
  const a = await appel(p, 'automates');
  verifier('Routine « fichier déposé » : elle part toute seule', fs.existsSync(path.join(zone, 'Reçus')), JSON.stringify(a.liste.map((x) => [x.nom, x.journal[0] || null])).slice(0, 300));
  await aller('atelier/routines'); await photo(p, '7-routines');

  // 7. Un outil extérieur (MCP), sous le verrou de Windows
  await aller('atelier/outils'); await clic('#mcp-neuf'); await ecrire('#mcp-nom', 'Echo'); await ecrire('#mcp-commande', process.execPath); await ecrire('#mcp-args', path.join(__dirname, '..', '..', 'mains', 'tests', 'faux_mcp.js') + '\nnormal'); await clic('#mcp-garder');
  const x = await lire(() => appel(p, 'mcp_clients'), (y) => y.length === 1, 8000); verifier('Outil extérieur : ajouté, éteint', x.length === 1 && !x[0].active);
  const dit = T.enFond('-Quoi', 'repondre', '-Titre', TITRES.systeme, '-Bouton', 'oui', '-Fichier', path.join(photos, '8-verrou-outil.png'));
  await ligne('mcp Echo').getByRole('switch').first().click();
  const y = await lire(() => appel(p, 'mcp_clients'), (z) => z[0].active && z[0].outils.length > 0, 60000);
  verifier('Outil extérieur : allumé après ma fenêtre Windows, qui montre la commande', (await dit).includes('faux_mcp.js') && y[0].active && y[0].outils.some((o) => o.nom === 'echo' && o.droit === 'demander'), y[0].etat + ' ' + y[0].message); await attendre(600); await photo(p, '9-outil');

  // 8. STOP coupe une réponse, et tout est encore là après une réouverture
  const n = await p.evaluate(() => JARVIS.api.d.conversation.length); await T.dire(p, 'Écris une très longue histoire de 1500 mots sur la mer.');
  await p.waitForFunction(() => JARVIS.ecritureEnCours() && /\S{3}/.test(document.querySelector('#fil').lastElementChild.textContent), null, { timeout: 240000 });
  // Pendant que l'IA écrit : le temps que met le moteur à répondre à une petite demande (« a_valider » passe par le fil de la fenêtre)
  const petits = []; for (let i = 0; i < 6; i++) { petits.push(await p.evaluate(async () => { const d = performance.now(); await window.Pont.appeler('a_valider'); return Math.round(performance.now() - d); })); await attendre(600); }
  try { const rangs = require('child_process').execFileSync('powershell', ['-NoProfile', '-Command', "Get-Process jarvis,ollama*,llama*,msedgewebview2 -ErrorAction SilentlyContinue | Group-Object Name,PriorityClass | ForEach-Object { $_.Name + ' x' + $_.Count }"], { encoding: 'utf8' }).trim().split(/\r?\n/).join(' ; '); console.log('MESURE Priorités : ' + rangs); verifier('JARVIS a le rang normal, même lancé par un programme de rang inférieur', /jarvis, Normal/.test(rangs) && !/jarvis, (BelowNormal|Idle)/.test(rangs), rangs); } catch (e) { console.log('Rangs illisibles : ' + e.message); }
  console.log('MESURE Petites demandes pendant une réponse : ' + petits.join(', ') + ' ms');
  const t = await p.evaluate(() => new Promise((fin) => { const d = performance.now(), r = {}; const dire = () => { if (r.ecran != null && r.moteur != null) fin(r); };
    window.Pont.ecouter('stop', () => { if (r.moteur == null) { r.moteur = performance.now() - d; dire(); } }); JARVIS.envoyer('stop'); (function voir() { if (!JARVIS.ecritureEnCours()) { r.ecran = performance.now() - d; dire(); } else setTimeout(voir, 10); })(); }));
  verifier('STOP coupe la réponse en moins de 0,5 s', t.ecran < 500 && t.moteur < 500, 'écran ' + Math.round(t.ecran) + ' ms, moteur ' + Math.round(t.moteur) + ' ms, ' + (await p.evaluate(() => JARVIS.api.d.conversation.length) - n) + ' messages');
  await appel(p, 'reprendre'); await T.fermer(j);
  j = await T.ouvrir(); p = j.page; T.ecouter(p); await attendre(2000);
  const [m2, e2, l2, a2, x2] = await Promise.all(['modeles', 'entreprise', 'libres', 'automates', 'mcp_clients'].map((c) => appel(p, c)));
  verifier('Tout mon système est revenu', m2.miens.length === m.miens.length && e2.agents.length === 1 && l2.projets.length === 1 && a2.liste.length === 2 && x2.length === 1 && (await p.locator('#grille').innerText()).includes('Pages lues')); await photo(p, '10-retour');
  verifier('Le journal dit les gestes, sans les noms', /créer un dossier/.test(T.journal()) && !/Factures|Valises|radis/.test(T.journal()));
  verifier('Aucune erreur dans l’interface', !erreurs.length, erreurs.slice(0, 5).join(' | ') || 'zéro');
});
