/* Essai de la 0.4 : DE LA 0.3 À LA 0.4, sur JARVIS installé, puis l'équipe : Orchestrateur, chef, agents, corrections, niveaux. L'IA est un faux serveur (faux-ollama.js).
   ANCIEN=<JARVIS-Setup 0.3> NOUVEAU=<JARVIS-Setup 0.4> node passage.js <jarvis.exe, une fois installé> <dossier des photos> */
const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path');
const [exe, photos] = process.argv.slice(2), { ANCIEN, NOUVEAU } = process.env;
const T = require('./commun.js')(exe, photos), { verifier, attendre, appel, photo, erreurs, racine } = T;
const installer = (setup) => { execFileSync('powershell', ['-NoProfile', '-Command', "Start-Process -Wait -FilePath '" + setup + "' -ArgumentList '/S'"]); if (!fs.existsSync(exe)) throw new Error('rien d’installé par ' + setup); };
const lire = async (quoi, test, delai = 15000) => { let v; for (const fin = Date.now() + delai; Date.now() < fin;) { v = await quoi(); if (test(v)) return v; await attendre(300); } return v; };
const cle = 'ollama:essai:12b', SECRET = 'jeton-d-essai-123';

T.lancer(async () => {
  const ia = await require('./faux-ollama.js')();
  // Un second serveur local, comme LM Studio : il ne donne ses modèles qu'avec la clé
  const autre = require('http').createServer((q, s) => { const oui = q.headers.authorization === 'Bearer ' + SECRET; s.writeHead(oui ? 200 : 401, { 'Content-Type': 'application/json' }); s.end(JSON.stringify(oui ? { data: [{ id: 'petit-modele' }] } : {})); });
  await new Promise((r) => autre.listen(11435, '127.0.0.1', r));
  /* 1. La 0.3, remplie comme Kayd l'a fait */
  installer(ANCIEN);
  let j = await T.ouvrir(), p = j.page; await attendre(1500);
  const v1 = (await appel(p, 'solidite')).version; verifier('La 0.3 est installée', /^0\.3/.test(v1), v1);
  const ordre = (o) => appel(p, 'modeles_ordre', { ordre: o }), geste = (g) => appel(p, 'entreprise_geste', { geste: g });
  await ordre({ type: 'ajouter', cle }); await ordre({ type: 'ajouter', cle: 'ollama:essai-embed:300m' }); await ordre({ type: 'role', role: 'conversation', cle });
  await ordre({ type: 'serveur_ajouter', nom: 'Atelier', adresse: 'http://127.0.0.1:11435', jeton: SECRET });
  for (const id of ['memoire', 'appris', 'sante', 'maxxing']) await appel(p, 'brique_regler', { id, active: true });
  await geste({ quoi: 'enregistrer', nouveau: true, agent: { nom: 'Comparateur', service: 'Mes agents', role: 'Compare deux objets.', consignes: 'Sois bref.', outils: ['notes'], notes: [], moteur: 'ia', reglage: 'demander', modele: cle, limites: { par_jour: 9, minutes: 5 } } });
  // Les deux agents qui n'en font plus qu'un : l'un des deux réglé par Kayd, et une vraie tâche de l'autre
  await geste({ quoi: 'couper', nom: 'Coach maxxing', pause: true }).catch(() => null); await geste({ quoi: 'couper', nom: 'Coach maxxing', pause: false }).catch(() => null);
  await appel(p, 'entreprise_ordre', { texte: 'Santé et Sport, fais le point sur ma semaine' }); await attendre(2500);
  await appel(p, 'corriger', { demande: 'Pourquoi le ciel est bleu ?', reponse: 'Bonjour, je suis JARVIS.', correction: 'Réponds à la question.' });
  await appel(p, 'note_enregistrer', { chemin: null, titre: 'Potager', branche: 'Idées', texte: 'Les radis se sèment en mars.', avant: null });
  await p.evaluate(() => { JARVIS.envoyer('ajoute une tâche relire le contrat à 18h'); }); await attendre(1500);
  await p.evaluate(() => { JARVIS.naviguer('#a-atelier/projets'); }); await p.locator('#projet-nom').fill('Jardin'); await p.locator('#projet-but').fill('Tenir mon potager.'); await p.locator('#projet-creer').click(); await p.locator('#projet-supprimer').waitFor({ timeout: 10000 });
  const etat = async () => { const [m, e, b, l, n] = await Promise.all(['modeles', 'entreprise', 'briques', 'libres', 'memoire'].map((c) => appel(p, c)));
    return { modeles: m.miens.map((x) => [x.cle, x.reglages]).sort(), role: m.roles.conversation, serveurs: m.serveurs.map((s) => [s.nom, !!s.jeton]), agents: e.agents.filter((a) => a.embauche).map((a) => [a.nom, a.role, a.consignes, a.outils, a.reglage, a.modele, a.limites.par_jour]), briques: b.filter((x) => x.active).map((x) => x.id).sort(), projets: l.projets.map((x) => x.nom), notes: n.notes.map((x) => x.chemin).sort(), taches: await p.evaluate(() => JARVIS.api.d.taches.map((t) => [t.titre, t.heure])), dits: await p.evaluate(() => JARVIS.api.d.conversation.map((x) => x.texte)), confiees: e.taches.map((t) => [t.id, t.quoi, t.etat, t.resultat]) }; };
  const avant = await etat();
  verifier('La 0.3 est remplie', avant.modeles.length === 2 && avant.agents.length === 1 && avant.notes.length === 2 && avant.projets.length === 1 && avant.taches.length === 1 && avant.briques.length === 4 && avant.serveurs.length === 1 && avant.confiees.length === 1, JSON.stringify(avant).slice(0, 900));
  await photo(p, '1-avant'); await T.fermer(j);

  /* 2. La 0.4 s'installe par-dessus */
  installer(NOUVEAU); j = await T.ouvrir(); p = j.page; T.ecouter(p); await attendre(1500);
  const v2 = (await appel(p, 'solidite')).version; verifier('La 0.4 est installée par-dessus', /^0\.4/.test(v2), v2);
  verifier('Elle le dit à l’ouverture', await p.waitForFunction(() => /Tes données sont gardées/.test(document.body.innerText), null, { timeout: 8000 }).then(() => true, () => false)); await photo(p, '2-apres');
  const apres = await etat();
  for (const k of Object.keys(avant)) verifier('Gardé : ' + k, JSON.stringify(apres[k]) === JSON.stringify(avant[k]), JSON.stringify(apres[k]).slice(0, 200));
  const eq = await appel(p, 'entreprise'), noms = eq.agents.map((a) => a.nom);
  verifier('Un seul Coach, dans le service Vie, avec le travail d’avant', noms.filter((n) => n === 'Coach').length === 1 && !noms.includes('Santé et Sport') && !noms.includes('Coach maxxing') && eq.agents.find((a) => a.nom === 'Coach').service === 'Vie' && eq.taches[0].agent === 'Coach', noms.join(', '));
  verifier('Les corrections d’avant sont dans « Ce que j’ai appris »', (await appel(p, 'lecons')).souvenirs.some((x) => x.correction === 'Réponds à la question.' && !x.exercice));
  const s = path.join(racine, 'sauvegardes', 'completes'), l = fs.existsSync(s) ? fs.readdirSync(s) : []; verifier('Une sauvegarde a été faite avant', l.some((x) => /avant-0\.4.*\.zip$/.test(x)), l.join(', '));
  const partout = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((x) => { const f = path.join(d, x.name); return x.isDirectory() ? (/EBWebView/.test(x.name) ? [] : partout(f)) : [f]; });
  verifier('La clé n’est nulle part en clair', !partout(racine).some((f) => fs.readFileSync(f).includes(SECRET)));

  /* Une partie qui s'arrête n'empêche pas les suivantes */
  const partie = async (nom, f) => { try { await f(); } catch (e) { verifier(nom, false, 'arrêtée : ' + e.stack.slice(0, 900)); await photo(p, 'arret-' + nom.split(' ')[0]).catch(() => {}); } };
  const FICHIERS = path.join(__dirname, '..', '..', 'coeur', 'tests', 'fichiers'), notes = path.join(racine, 'notes');

  await partie('Orchestrateur', async () => {
  /* 3. Message → Orchestrateur → agent → validation */
  const fil = p.locator('#fil'), dire = async (t) => { await p.waitForFunction(() => !JARVIS.ecritureEnCours() && !JARVIS.pensee, null, { timeout: 20000 }); await T.dire(p, t); };
  await dire('raconte-moi la mer en une phrase'); await fil.getByText('Bonjour, je suis JARVIS.').waitFor({ timeout: 20000 }).then(() => verifier('Une réponse au fil', true), () => verifier('Une réponse au fil', false));
  const d1 = ia.recu[ia.recu.length - 1]; verifier('Réflexion coupée, un seul contexte, modèle gardé chargé', d1.think === false && d1.options.num_ctx <= 32768 && !!d1.keep_alive, JSON.stringify({ think: d1.think, ctx: d1.options.num_ctx, garde: d1.keep_alive }));
  await dire('compare le vélo bleu et le vélo rouge'); const carte = fil.locator('.tache-confiee').first(); await carte.waitFor({ timeout: 20000 });
  verifier('L’Orchestrateur confie, sans qu’on l’appelle', /Comparateur/.test(await carte.innerText())); verifier('L’agent réglé sur « Me demander » attend mon clic', /Lancer/.test(await carte.innerText())); await photo(p, '3-confie');
  await carte.getByRole('button', { name: 'Lancer' }).click();
  const t1 = (await lire(() => appel(p, 'entreprise'), (e) => ['faite', 'a_valider'].includes(e.taches[0].etat), 60000)).taches[0];
  verifier('L’agent fait son travail', t1 && /vélo bleu/.test(t1.resultat), JSON.stringify(t1).slice(0, 300)); await attendre(800); await photo(p, '4-resultat');
  await dire('rappelle-moi d’appeler le garage ce soir'); verifier('L’Orchestrateur se sert de JARVIS', (await lire(() => p.evaluate(() => JARVIS.api.d.taches.map((t) => t.titre).join()), (x) => /garage/.test(x))).includes('garage'));
  await dire('améliore ton agent pour les prix'); await p.locator('#fil [data-carte]').first().waitFor({ timeout: 20000 }); await photo(p, '5-carte');
  const mien = (x) => x.agents.find((a) => a.nom === 'Comparateur'); let e = await appel(p, 'entreprise'); verifier('Rien ne change avant mon clic', mien(e).role === 'Compare deux objets.');
  await p.locator('#fil [data-carte]').first().getByRole('button', { name: 'Accepter le changement' }).click();
  e = await lire(() => appel(p, 'entreprise'), (x) => /prix/.test(mien(x).role)); verifier('Après mon clic : le métier change, ses droits non', /prix/.test(mien(e).role) && mien(e).reglage === 'demander' && mien(e).outils.join() === 'notes' && mien(e).limites.par_jour === 9, JSON.stringify(mien(e)).slice(0, 300));
  await p.evaluate(() => JARVIS.naviguer('#a-equipe/agents')); await p.locator('#eq-chef').waitFor({ timeout: 8000 }); await attendre(400); await photo(p, '6-equipe');
  const roles = (await appel(p, 'modeles')).roles_remplis; verifier('Les travaux de fond sont remplis tout seuls', roles.recherche === 'ollama:essai-embed:300m' && roles.images === cle && roles.nuit === cle && roles.relecture === cle, JSON.stringify(roles));
  const jo = T.journal(); verifier('Le journal dit qui a fait quoi', /Orchestrateur|Comparateur/.test(jo));
  });

  await partie('Équipe', async () => {
  /* 3 bis. Message → Orchestrateur → chef → deux agents → un seul résultat à valider */
  const T1 = async (id, test) => (await lire(() => appel(p, 'entreprise'), (e) => test(e.taches.find((t) => t.id === id) || {}), 60000)).taches.find((t) => t.id === id);
  for (const [nom, role] of [['Chercheur', 'Cherche et compare des informations.'], ['Lecteur', 'Lit et résume des textes longs.']]) await geste({ quoi: 'creer', nom, service: 'Savoir', role });
  const e0 = await appel(p, 'entreprise'); verifier('Le chef Savoir arrive avec ses agents', e0.agents.some((a) => a.nom === 'Chef Savoir') && !e0.agents.some((a) => a.nom === 'Chef Technique'));
  await p.waitForFunction(() => !JARVIS.ecritureEnCours() && !JARVIS.pensee, null, { timeout: 20000 }); await T.dire(p, 'prépare un dossier sur les serres : trois modèles, puis leurs défauts');
  const e1 = await lire(() => appel(p, 'entreprise'), (e) => e.taches.some((t) => t.agent === 'Chef Savoir' && t.etat === 'a_valider'), 60000), chef = e1.taches.find((t) => t.agent === 'Chef Savoir') || {};
  verifier('Le chef a confié à deux agents, puis rassemblé', (chef.enfants || []).length === 2 && chef.enfants.every((i) => e1.taches.find((t) => t.id === i).etat === 'faite') && chef.resultat === 'Trois serres, et leurs défauts.', JSON.stringify(chef).slice(0, 400));
  await p.evaluate(() => JARVIS.naviguer('#a-equipe/agents')); await p.locator('[data-service="Savoir"]').waitFor({ timeout: 8000 }); await attendre(400); await photo(p, '6b-services');
  await geste({ quoi: 'valider', id: chef.id, bon: true });
  /* 3 ter. Dix réussites : il agit seul. Une erreur : il redescend, et la correction ressert. */
  const niveau = async () => (((await appel(p, 'entreprise')).paliers.Chercheur || {}).chercher || {}).niveau;
  const faire = async (quoi) => { const [t] = await appel(p, 'entreprise_ordre', { texte: 'Chercheur, cherche ' + quoi }); return T1(t.id, (x) => ['faite', 'a_valider', 'ratee'].includes(x.etat)); };
  for (let n = 0; n < 20 && await niveau() !== 'confirme'; n++) { const t = await faire('la vis numéro ' + (n + 10)); if (t.etat !== 'a_valider') { verifier('Essai : chaque résultat attend mon accord', false, t.etat + ' ' + t.resultat); break; } await geste({ quoi: 'valider', id: t.id, bon: true }); }
  verifier('Dix réussites d’affilée : Confirmé', await niveau() === 'confirme');
  const seul = await faire('un arrosoir solide'); verifier('Confirmé : il agit seul', seul.etat === 'faite', seul.etat);
  await p.evaluate(() => JARVIS.naviguer('#a-entreprise/direct')); await p.locator('[data-tache="' + seul.id + '"]').first().click(); await p.locator('[data-corriger="tache' + seul.id + '"]').first().click();
  const f = p.locator('[data-corrige="tache' + seul.id + '"]').first(); await f.locator('textarea').first().fill('Il manque le prix'); await photo(p, '6c-corriger'); await f.locator('button[type=submit]').click(); await attendre(800);
  verifier('Une erreur : il redescend à l’Essai', await niveau() === 'essai');
  const apresCorrection = await faire('un arrosoir léger'); verifier('Ma correction sert dès la demande suivante', apresCorrection.resultat === 'Un arrosoir, 12 euros.', apresCorrection.resultat);
  await p.evaluate(() => JARVIS.naviguer('#a-nuit/appris')); await p.getByText('Carnet : Chercheur').first().waitFor({ timeout: 8000 }); await attendre(400); await photo(p, '6d-appris');
  });

  await partie('Notes', async () => {
  /* 4. Une note comme dans Obsidian : encadré, Ctrl+V d'une capture, et l'autre programme qui écrit en même temps */
  await appel(p, 'note_enregistrer', { chemin: null, titre: 'Serre', branche: 'Idées', texte: '# La serre\n\n> [!warning] Attention au vent\n> Fixer les plots.\n\n- [ ] acheter les vis\n\n| Pièce | Nombre |\n| --- | --- |\n| Plot | 12 |\n\nFin.', avant: null });
  const serre = () => fs.readFileSync(path.join(notes, 'Idées', 'Serre.md'), 'utf8');
  await p.evaluate(() => JARVIS.naviguer('#a-memoire/notes')); await attendre(1200); await p.evaluate(() => JARVIS.voirNote('Idées/Serre.md')); await p.locator('#cahier-texte .r-enc').waitFor({ timeout: 15000 });
  verifier('Encadré, case et tableau sont dessinés dans l’éditeur', await p.evaluate(() => ['.r-enc', '.r-tableau', '.cm-h1', 'input[type=checkbox]'].every((x) => document.querySelector('#cahier-texte ' + x))));
  await p.locator('#cahier-texte .cm-line', { hasText: 'Fin.' }).click(); await p.keyboard.press('Control+End'); await p.keyboard.press('Enter');
  const image = fs.readFileSync(path.join(FICHIERS, 'photo.jpg')).toString('base64');
  await p.evaluate((b) => { const d = new DataTransfer(); d.items.add(new File([Uint8Array.from(atob(b), (x) => x.charCodeAt(0))], 'image.jpg', { type: 'image/jpeg' })); document.querySelector('#cahier-texte').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, image);
  const collee = (await lire(async () => serre(), (t) => /!\[\[Pasted image \d+\.jpg\]\]/.test(t))).match(/!\[\[(Pasted image \d+\.jpg)\]\]/);
  verifier('Ctrl+V range la capture dans le coffre et l’écrit dans la note', !!collee && partout(notes).some((f) => path.basename(f) === collee[1]), serre().slice(-60));
  verifier('La capture s’affiche', await p.waitForFunction(() => { const i = document.querySelector('#cahier-texte .r-image img'); return i && i.naturalWidth > 0; }, null, { timeout: 8000 }).then(() => true, () => false)); await photo(p, '7-note');
  fs.writeFileSync(path.join(notes, 'Idées', 'Serre.md'), serre().replace('Fixer les plots.', 'Fixer les plots en béton.'));
  verifier('Ce qu’Obsidian écrit apparaît tout de suite', await p.waitForFunction(() => /plots en béton/.test(document.querySelector('#cahier-texte').innerText), null, { timeout: 6000 }).then(() => true, () => false));
  verifier('Le contenu de la capture se retrouve en cherchant', (await lire(() => appel(p, 'memoire_trouver', { mots: 'plan serre dessin' }), (l) => l.length > 0, 90000)).length > 0);
  });

  await partie('Analyseur', async () => {
  /* 5. L'analyseur : un fichier de chaque format, déposé dans le dossier de dépôt */
  await appel(p, 'brique_regler', { id: 'documents', active: true }); const depot = (await appel(p, 'documents')).depot; fs.mkdirSync(depot, { recursive: true });
  for (const f of fs.readdirSync(FICHIERS)) fs.copyFileSync(path.join(FICHIERS, f), path.join(depot, f));
  const ecrits = { 'courses.txt': 'Acheter 450 vis et deux planches de mélèze avant samedi.', 'plan.md': '# Plan\n\nPoser les plots, puis la charpente de la serre.', 'page.html': '<html><head><title>Une page</title></head><body><h1>Serre en kit</h1><p>Livrée en trois semaines, 1200 euros.</p></body></html>', 'film.srt': '1\n00:00:05,000 --> 00:00:08,000\nOn pose les plots avant la charpente.\n' };
  for (const [n, t] of Object.entries(ecrits)) fs.writeFileSync(path.join(depot, n), t);
  const vieux = new Date(Date.now() - 60000); for (const f of fs.readdirSync(depot)) fs.utimesSync(path.join(depot, f), vieux, vieux);
  // La même vidéo sans son : la machine n'a pas « Écouter », et celle avec du son doit l'attendre en le disant
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(FICHIERS, 'atelier.mp4'), '-an', '-c:v', 'copy', path.join(depot, 'muette.mp4')], { stdio: ['ignore', 'inherit', 'inherit'] }); fs.utimesSync(path.join(depot, 'muette.mp4'), vieux, vieux);
  const attendus = fs.readdirSync(depot).length;
  const docs = (await lire(() => appel(p, 'documents'), (d) => d.documents.length >= attendus && d.documents.every((x) => x.etat !== 'en attente' || x.raison), 420000)).documents;
  verifier('Tous les fichiers sont pris tout seuls', docs.length >= attendus, docs.length + ' sur ' + attendus);
  const ext = (d) => d.nom + path.extname(d.copie), son = docs.find((d) => ext(d) === 'atelier.mp4');
  verifier('Vidéo avec du son, sans « Écouter » : elle attend et dit quoi faire', !!son && son.etat === 'en attente' && son.manque === 'voix', son && son.raison);
  for (const d of docs) if (d !== son) verifier('Lu : ' + ext(d) + ' (' + d.genre + ')', d.etat === 'fini' && !!d.note && fs.existsSync(path.join(notes, d.note)), d.etat + ' ' + (d.raison || ''));
  const contenu = async (nom) => { const d = docs.find((x) => ext(x) === nom); const f = d && await appel(p, 'analyse_fiche', { id: d.empreinte }); return f ? f.contenu : ''; };
  verifier('Excel : un tableau', /\| *Poste/.test(await contenu('budget.xlsx'))); verifier('PDF : la page est dite', /Page 2/.test(await contenu('devis.pdf')) && /9,40/.test(await contenu('devis.pdf')));
  verifier('Vidéo : ce qui est à l’écran, avec la minute', /\[00:0\d\][^\n]*PLAN DE SERRE/.test(await contenu('muette.mp4')), (await contenu('muette.mp4')).slice(0, 200));
  await p.evaluate(() => JARVIS.naviguer('#a-memoire/documents')); await attendre(1200); await photo(p, '8-documents');
  await p.locator('[data-doc]', { hasText: 'devis' }).first().getByText('Voir la fiche').first().click(); await p.locator('.lu-fiche').waitFor({ timeout: 8000 }); await attendre(300); await photo(p, '9-fiche');
  });
  /* 6. Les cours sont étanches : un mot témoin inventé, mis partout dans Révisions, ne se lit nulle part ailleurs */
  await partie('Étanchéité', async () => {
  const T1 = 'zorgluche', T2 = 'patafiole', dit = (x) => new RegExp(T1 + '|' + T2, 'i').test(typeof x === 'string' ? x : JSON.stringify(x));
  const rev = () => appel(p, 'revisions'), ordre = (o) => appel(p, 'revisions_ordre', { ordre: o });
  fs.mkdirSync(path.join(notes, 'Arts', 'Poterie'), { recursive: true });
  fs.writeFileSync(path.join(notes, 'Arts', 'Poterie', 'Four.md'), '# Four\n\nLe ' + T1 + ' cuit à 950 degrés.');
  await appel(p, 'brique_regler', { id: 'revisions', active: true });
  await ordre({ quoi: 'regler', reglages: { ...(await rev()).reglages, actif: true, dossier: 'Arts' } });
  const depose = path.join(notes, 'Arts', 'Dépôt', 'lecon.txt'), vieux = new Date(Date.now() - 60000);
  fs.writeFileSync(depose, 'Le ' + T1 + ' cuit dans le four de l’atelier, à 950 degrés. Le ' + T2 + ' sèche deux jours avant la cuisson.'); fs.utimesSync(depose, vieux, vieux);
  await appel(p, 'revisions_travail', { travail: { quoi: 'traiter' } }).catch((e) => console.log('traiter : ' + e));
  const v = await lire(rev, (x) => dit(x) && x.documents.length && x.documents.every((d) => d.etat !== 'en attente'), 90000);
  verifier('Le cours est bien là, dans Révisions', v.documents.length === 1 && v.documents[0].etat === 'fini', JSON.stringify(v.documents).slice(0, 200));
  await appel(p, 'corriger', { correction: { espace: 'revisions', agent: 'Réviseur', source: 'seance:1', demande: 'Quiz sur le ' + T1, reponse: 'Faux', correction: 'Le ' + T1 + ' est rond', bonne: 'Il est rond' } });
  verifier('Ma correction de cours est dans son carnet à part', dit(await appel(p, 'lecons', { espace: 'revisions' })));
  await attendre(3000);
  for (const [nom, c, a] of [['la sphère', 'memoire'], ['Documents', 'documents'], ['les fiches', 'analyse_liste'], ['Ce que j’ai appris', 'lecons', {}], ['les idées', 'nuit'], ['l’équipe', 'entreprise'], ['les alertes', 'avis'], ['le journal', 'journal', { max: 5000 }], ['Progression', 'progression', {}]])
    { const x = await appel(p, c, a); verifier('Absent : ' + nom, !dit(x), dit(x) ? (JSON.stringify(x).match(/.{80}(zorgluche|patafiole).{60}/i) || [''])[0] : ''); }
  verifier('Absent : la recherche', !(await appel(p, 'memoire_trouver', { mots: T1 })).length);
  const avantDire = ia.recu.length; await p.evaluate(() => { JARVIS.envoyer('que disent mes notes sur le four de l’atelier ?'); }); await attendre(4000);
  verifier('Absent : ce que reçoit l’IA de la conversation', ia.recu.length > avantDire && !ia.recu.slice(avantDire).some((d) => dit(JSON.stringify(d.messages))), (ia.recu.length - avantDire) + ' demandes');
  const chezEux = ['notes/Arts/', 'etanches/revisions/', 'projets/revisions', 'originaux/', 'pronote/', 'versions/'], dehors = partout(racine).map((f) => [f, path.relative(racine, f).replace(/\\/g, '/')]).filter(([f, r]) => !chezEux.some((d) => r.startsWith(d)) && dit(r + fs.readFileSync(f).toString('utf8'))).map((x) => x[1]);
  verifier('Absent : tous les autres fichiers de JARVIS', !dehors.length, dehors.join(', '));
  await p.evaluate(() => JARVIS.naviguer('#a-revisions/jour')); await attendre(1000); await photo(p, '10-revisions');
  await p.evaluate(() => JARVIS.naviguer('#accueil'));
  });
  await partie('Jeu', () => require('./jeu.js')(T, p, ia)); // à la fin : le jeu passe devant JARVIS
  verifier('Aucune erreur dans l’interface', !erreurs.length, erreurs.slice(0, 5).join(' | ') || 'zéro');
  await ia.fermer(); autre.close();
});
