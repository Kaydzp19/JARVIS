/* Toute la chaîne d'entraînement dans JARVIS INSTALLÉ, avec un modèle minuscule et sans carte graphique : mes corrections, la leçon
   resservie, l'atelier installé d'un clic, l'essai, l'entraînement arrêté puis repris, la conversion, l'import dans Ollama, l'examen,
   l'adoption, et le retour au modèle d'origine. Ollama doit tourner, avec le modèle. JARVIS_ATELIER_ESSAI remplace la carte.
   Usage : node entrainement.js <jarvis.exe> <dossier photos> */
const [exe, photos] = process.argv.slice(2);
const T = require('./commun.js')(exe, photos), { verifier, attendre, appel, photo, erreurs, lancer } = T, fs = require('fs'), path = require('path');
const MODELE = 'smollm2:135m-instruct-q4_K_M', CLE = 'ollama:' + MODELE, MOT = 'marzipan';
/* Trois tâches : n'apprendre qu'une réponse ferait oublier le reste, et la version serait rejetée, avec raison. Réponses courtes : le code les juge seul, le minuscule modèle ferait un mauvais juge */
const NOMS = ['Léa', 'Tom', 'Inès', 'Hugo', 'Nora', 'Paul', 'Zoé', 'Marc', 'Lina', 'Omar'];
const MAILS = [['facture', 'lundi'], ['lampe', 'mardi'], ['canapé', 'demain'], ['vélo', 'jeudi'], ['tapis', 'vendredi'], ['montre', 'demain'], ['table', 'samedi'], ['livre', 'dimanche'], ['commande', 'demain'], ['clavier', 'lundi']];
const question = (n) => 'Quel est le mot de passage du phare pour ' + n + ' ?';
const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'], LIEUX = ['la salle est en travaux', 'il manque du monde', 'le bus est en grève', 'le chauffage est en panne'];
const resume = (i, quoi, k) => { const jour = JOURS[(i + k) % 7]; return ['Résume en une phrase de 25 mots au plus : ' + quoi + ' de ' + JOURS[i % 7] + ' est décalée à ' + jour + ' ' + (9 + i % 9) + ' h car ' + LIEUX[i % 4] + '. ' + NOMS[i] + ' apporte le café, et chacun doit prévenir son équipe avant de venir.', 'Reportée à ' + jour + '.']; };
const LECONS = NOMS.flatMap((n, i) => [[question(n), MOT], resume(i, 'La visite', 2), ['Dis-moi en une phrase de quoi parle ce mail : « Bonjour, votre ' + MAILS[i][0] + ' arrive ' + MAILS[i][1] + '. Merci. »', 'Un colis.']]);
lancer(async () => {
  const j = await T.ouvrir(), p = j.page; T.ecouter(p); T.guetter(j);
  const lire = async (quoi, test, delai) => { let v; for (const fin = Date.now() + delai; Date.now() < fin;) { v = await quoi(); if (test(v)) return v; await attendre(500); } return v; };
  const page = async () => { await p.evaluate(() => JARVIS.naviguer('#a-nuit/progression')); await p.locator('#progression').waitFor({ timeout: 15000 }); };
  const vue = () => appel(p, 'progression', { espace: '' }), clic = (s) => p.locator(s).click({ timeout: 20000 });
  const parler = async (t) => { const n = await p.evaluate(() => JARVIS.api.d.conversation.length); await T.dire(p, t); await p.waitForFunction((k) => JARVIS.api.d.conversation.length >= k + 2 && !JARVIS.ecritureEnCours() && !JARVIS.pensee, n, { timeout: 120000 }); return p.evaluate(() => { const l = JARVIS.api.d.conversation; return l[l.length - 1].texte; }); };
  /* Un travail de l'atelier, suivi jusqu'au bout ; ses étapes sont dites */
  const fini = async (nom, minutes) => { let vu = ''; const x = await lire(async () => { const a = (await vue()).atelier, w = a.travail; const e = w ? w.detail.replace(/, encore.*/, '') : ''; if (e && e !== vu) { vu = e; console.log('   ' + nom + ' : ' + e); } return a; }, (a) => !a.travail, minutes * 60000); return x; };

  /* 1. Mon modèle, mes corrections */
  await p.evaluate(() => JARVIS.naviguer('#a-modeles/mes')); await p.locator('[data-ligne="present ' + MODELE + '"]').getByRole('button', { name: 'Ajouter' }).click({ timeout: 20000 });
  await p.getByRole('button', { name: MODELE, exact: true }).first().click({ timeout: 20000 });
  let m = await lire(() => appel(p, 'modeles'), (x) => x.roles.conversation === CLE, 15000); verifier('Mon modèle répond dans la conversation', m.roles.conversation === CLE);
  let x = await vue(); verifier('Entraînement éteint au départ : aucun atelier', !x.allume && !x.atelier && !fs.existsSync(path.join(T.racine, 'entrainement')));
  for (const id of ['appris', 'entraineur']) await appel(p, 'brique_regler', { id, active: true });
  const avant = await parler(question(NOMS[0])); verifier('Avant : il ne connaît pas le mot', !new RegExp(MOT, 'i').test(avant), avant.slice(0, 80));
  await p.locator('[data-corriger]').last().click(); await p.locator('.corriger textarea').first().fill('Réponds comme je te le montre.'); await p.locator('.corriger textarea').nth(1).fill(MOT); await p.locator('.corriger button[type="submit"]').click();
  await p.locator('.corrige-ok').first().waitFor({ timeout: 8000 }).then(() => verifier('Une réponse corrigée sur place', true), () => verifier('Une réponse corrigée sur place', false)); await photo(p, 'e1-corrige');
  const corriger = async (l) => { for (const [q, bonne] of l) { const r = await parler(q); await appel(p, 'corriger', { correction: { espace: '', agent: '', source: '', genre: '', demande: q, contexte: '', reponse: r, correction: 'Réponds comme je te le montre.', bonne } }); } };
  await corriger(LECONS.slice(1));
  x = await vue(); let c = x.agents.find((a) => a.nom === 'Conversation');
  verifier('Mes corrections font des exemples et un examen à part', c && c.pret.de_kayd >= 15 && c.pret.examen >= 5 && c.pret.de_kayd + c.pret.examen === LECONS.length, c && JSON.stringify(c.pret));
  await appel(p, 'progression_regler', { reglages: Object.assign({}, x.reglages, { seuil: 10, examen: 5, web: 0 }) });

  /* 2. L'atelier : rien avant mon clic */
  await page(); await p.locator('[data-prog="installer"]').waitFor({ timeout: 15000 }); await photo(p, 'e2-installer'); await clic('[data-prog="installer"]');
  let a = await fini('Installation', 15); verifier('L’atelier s’installe d’un bouton', a.installe && a.dernier && a.dernier.ok, a.dernier && a.dernier.texte);
  await page(); await p.waitForFunction(() => document.querySelector('[data-prog^="poids"]'), null, { timeout: 30000 }); await clic('[data-prog="poids' + MODELE + '"]');
  a = await fini('Poids', 5); verifier('Les poids d’origine arrivent d’un bouton', a.poids.some((y) => y.modele === MODELE && y.present), a.dernier && a.dernier.texte);
  await page(); await clic('[data-prog="essai"]'); a = await fini('Essai', 8); verifier('Essai d’entraînement : un verdict en français', a.essai && a.essai.ok, a.essai && a.essai.texte); await page(); await photo(p, 'e3-essai');

  /* 3. J'entraîne, j'arrête, ça reprend */
  await clic('[data-prog="goConversation"]');
  const w = await lire(async () => (await vue()).atelier.travail, (t) => t && /^Entraînement/.test(t.detail) && t.fait >= 5, 300000); await photo(p, 'e4-entrainement');
  await clic('[data-prog="arreter"]'); const t0 = Date.now(); a = await fini('Arrêt', 2); verifier('« Arrêter » rend la main et garde l’avancement', !a.travail && !!a.attente, 'au pas ' + (w && w.fait) + ', en ' + Math.round((Date.now() - t0) / 1000) + ' s. ' + (a.attente || ''));
  await page(); await clic('[data-prog="goConversation"]');
  const w2 = await lire(async () => (await vue()).atelier.travail, (t) => t && /^Entraînement/.test(t.detail) && t.fait > 0, 300000); verifier('Il reprend où il en était', w2 && w && w2.fait >= w.fait, w2 && w2.fait + ' sur ' + w2.sur);
  a = await fini('Entraînement', 25); x = await vue(); c = x.agents.find((y) => y.nom === 'Conversation'); let v = c.versions[0];
  /* Un modèle de 135 millions de paramètres oublie vite : une version rejetée se refait, avec d'autres corrections */
  for (const quoi of ['La réunion', 'La répétition']) {
    if (!v || v.etat !== 'rejetee') break;
    verifier('Une version qui a perdu quelque chose est rejetée, avec sa raison', !!v.raison, v.raison); await corriger(NOMS.map((n, i) => resume(i, quoi, 3)));
    await page(); await clic('[data-prog="goConversation"]'); await lire(async () => (await vue()).atelier.travail, (t) => !!t, 30000);
    a = await fini('Entraînement', 25); x = await vue(); c = x.agents.find((y) => y.nom === 'Conversation'); v = c.versions[0];
  }
  verifier('Entraîné, converti, dans Ollama, examiné, adopté', v && v.etat === 'active' && v.apres.bons > v.avant.bons, (v ? v.raison : '') + ' ' + (a.dernier ? a.dernier.texte : ''));
  verifier('Les exemples de l’entraînement sont effacés après', !fs.existsSync(path.join(T.racine, 'entrainement', 'travaux')) || !fs.readdirSync(path.join(T.racine, 'entrainement', 'travaux')).length);
  await page(); await clic('[data-prog="voirConversation"]'); await photo(p, 'e5-version');
  /* Une conversation neuve : si petit, le modèle imite ses propres vieilles réponses encore affichées. Trois prénoms jamais vus */
  const neuve = async () => { await p.evaluate(() => { JARVIS.parler(); }); await p.locator('#btn-nouvelle').click({ timeout: 20000 }); await p.waitForFunction(() => JARVIS.api.d.conversation.length === 0, null, { timeout: 10000 }); };
  await neuve(); const apres = []; for (const n of ['Capucine', 'Basile', 'Odette']) apres.push(await parler(question(n)));
  verifier('La conversation se sert de la nouvelle version', apres.filter((t) => new RegExp(MOT, 'i').test(t)).length >= 2, apres.map((t) => t.slice(0, 60)).join(' | '));
  const servis = () => fetch('http://127.0.0.1:11434/api/ps').then((r) => r.json()).then((r) => r.models.map((y) => y.name)); let l = await servis(); verifier('C’est bien elle qui est chargée', l.some((n) => /^jarvis-/.test(n)), l.join());

  /* 4. Retour en arrière */
  await page(); await clic('[data-prog="retConversation"]'); await clic('[data-prog="retConversation"]'); x = await lire(vue, (y) => !y.agents.find((z) => z.nom === 'Conversation').active, 15000);
  verifier('« Revenir à la version d’avant »', !x.agents.find((y) => y.nom === 'Conversation').active); await neuve(); await parler(question('Capucine')); l = await servis(); verifier('Le modèle d’origine sert de nouveau', l.some((n) => n.startsWith('smollm2')), l.join()); await photo(p, 'e6-retour');
  verifier('Le journal le dit', /Entraînement de Conversation/.test(T.journal()));
  verifier('Aucune erreur dans l’interface', !erreurs.length, erreurs.slice(0, 5).join(' | ') || 'zéro');
});
