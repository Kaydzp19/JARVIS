/* Essai de la 0.3 : DE LA 0.2 À LA 0.3, sur JARVIS installé, puis l'Orchestrateur et l'équipe. L'IA est un faux serveur (faux-ollama.js).
   ANCIEN=<JARVIS-Setup 0.2> NOUVEAU=<JARVIS-Setup 0.3> node passage.js <jarvis.exe, une fois installé> <dossier des photos> */
const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path');
const [exe, photos] = process.argv.slice(2), { ANCIEN, NOUVEAU } = process.env;
const T = require('./commun.js')(exe, photos), { verifier, attendre, appel, photo, erreurs, racine } = T;
const installer = (setup) => { execFileSync('powershell', ['-NoProfile', '-Command', "Start-Process -Wait -FilePath '" + setup + "' -ArgumentList '/S'"]); if (!fs.existsSync(exe)) throw new Error('rien d’installé par ' + setup); };
const lire = async (quoi, test, delai = 15000) => { let v; for (const fin = Date.now() + delai; Date.now() < fin;) { v = await quoi(); if (test(v)) return v; await attendre(300); } return v; };
const cle = 'ollama:essai:12b', SECRET = 'jeton-d-essai-123';

T.lancer(async () => {
  const ia = await require('./faux-ollama.js')();
  /* 1. La 0.2, remplie comme Kayd l'a fait */
  installer(ANCIEN);
  let j = await T.ouvrir(), p = j.page; await attendre(1500);
  const v1 = (await appel(p, 'solidite')).version; verifier('La 0.2 est installée', /^0\.2/.test(v1), v1);
  const ordre = (o) => appel(p, 'modeles_ordre', { ordre: o }), geste = (g) => appel(p, 'entreprise_geste', { geste: g });
  await ordre({ type: 'ajouter', cle }); await ordre({ type: 'ajouter', cle: 'ollama:essai-embed:300m' }); await ordre({ type: 'role', role: 'conversation', cle });
  await ordre({ type: 'regler', cle, reglages: { contexte: 131072, reflexion: 'auto', temperature: 0.7 } });
  await ordre({ type: 'serveur_ajouter', nom: 'Atelier', adresse: 'http://127.0.0.1:11435', jeton: SECRET });
  for (const id of ['memoire', 'habitudes']) await appel(p, 'brique_regler', { id, active: true }).catch((e) => console.log('brique ' + id + ' : ' + e));
  await geste({ quoi: 'enregistrer', nouveau: true, agent: { nom: 'Comparateur', service: 'Mes agents', role: 'Compare deux objets.', consignes: 'Sois bref.', outils: ['notes'], notes: [], moteur: 'ia', reglage: 'demander', modele: cle, limites: { par_jour: 9, minutes: 5 } } }).catch((e) => console.log('agent : ' + e));
  await appel(p, 'note_enregistrer', { chemin: null, titre: 'Potager', branche: 'Idées', texte: 'Les radis se sèment en mars.', avant: null });
  await p.evaluate(() => { JARVIS.envoyer('ajoute une tâche relire le contrat à 18h'); }); await attendre(1500);
  await p.evaluate(() => { JARVIS.naviguer('#a-atelier/projets'); }); await p.locator('#projet-nom').fill('Jardin'); await p.locator('#projet-but').fill('Tenir mon potager.'); await p.locator('#projet-creer').click(); await p.locator('#projet-supprimer').waitFor({ timeout: 10000 });
  const etat = async () => { const [m, e, b, l, n] = await Promise.all(['modeles', 'entreprise', 'briques', 'libres', 'memoire'].map((c) => appel(p, c)));
    return { modeles: m.miens.map((x) => x.cle).sort(), role: m.roles.conversation, serveurs: m.serveurs.map((s) => [s.nom, !!s.jeton]), agents: e.agents.map((a) => [a.nom, a.role, a.consignes, a.outils, a.reglage, a.modele, a.limites.par_jour]), briques: b.filter((x) => x.active).map((x) => x.id).sort(), projets: l.projets.map((x) => x.nom), notes: n.notes.map((x) => x.chemin).sort(), taches: await p.evaluate(() => JARVIS.api.d.taches.map((t) => [t.titre, t.heure])), dits: await p.evaluate(() => JARVIS.api.d.conversation.map((x) => x.texte)) }; };
  const avant = await etat(), m1 = await appel(p, 'modeles');
  verifier('La 0.2 est remplie', avant.modeles.length === 2 && avant.agents.length === 1 && avant.notes.length === 1 && avant.projets.length === 1 && avant.taches.length === 1 && avant.briques.length === 2 && avant.serveurs.length === 1, JSON.stringify(avant).slice(0, 700));
  await photo(p, '1-avant'); await T.fermer(j);

  /* 2. La 0.3 s'installe par-dessus */
  installer(NOUVEAU); j = await T.ouvrir(); p = j.page; T.ecouter(p); await attendre(1500);
  const v2 = (await appel(p, 'solidite')).version; verifier('La 0.3 est installée par-dessus', /^0\.3/.test(v2), v2);
  verifier('Elle le dit à l’ouverture', await p.waitForFunction(() => /Tes données sont gardées/.test(document.body.innerText), null, { timeout: 8000 }).then(() => true, () => false)); await photo(p, '2-apres');
  const apres = await etat();
  for (const k of Object.keys(avant)) verifier('Gardé : ' + k, JSON.stringify(apres[k]) === JSON.stringify(avant[k]), JSON.stringify(apres[k]).slice(0, 200));
  const r2 = (await appel(p, 'modeles')).miens.find((x) => x.cle === cle).reglages;
  verifier('Le modèle lent est réglé pour aller vite, le reste gardé', m1.miens.find((x) => x.cle === cle).reglages.contexte === 131072 && r2.contexte === 0 && r2.reflexion === 'non' && Math.abs(r2.temperature - 0.7) < 0.01, JSON.stringify(r2));
  const s = path.join(racine, 'sauvegardes', 'completes'), l = fs.existsSync(s) ? fs.readdirSync(s) : []; verifier('Une sauvegarde a été faite avant', l.some((x) => /avant-0\.3.*\.zip$/.test(x)), l.join(', '));
  const partout = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((x) => { const f = path.join(d, x.name); return x.isDirectory() ? (/EBWebView/.test(x.name) ? [] : partout(f)) : [f]; });
  verifier('La clé n’est nulle part en clair', !partout(racine).some((f) => fs.readFileSync(f).includes(SECRET)));

  /* 3. Message → Orchestrateur → agent → validation */
  const fil = p.locator('#fil'), dire = (t) => T.dire(p, t);
  await dire('Bonjour'); await fil.getByText('Bonjour, je suis JARVIS.').waitFor({ timeout: 20000 }).then(() => verifier('Une réponse au fil', true), () => verifier('Une réponse au fil', false));
  const d1 = ia.recu[ia.recu.length - 1]; verifier('Réflexion coupée, un seul contexte, modèle gardé chargé', d1.think === false && d1.options.num_ctx <= 32768 && !!d1.keep_alive, JSON.stringify({ think: d1.think, ctx: d1.options.num_ctx, garde: d1.keep_alive }));
  await dire('compare le vélo bleu et le vélo rouge'); const carte = fil.locator('.tache-confiee').first(); await carte.waitFor({ timeout: 20000 });
  verifier('L’Orchestrateur confie, sans qu’on l’appelle', /Comparateur/.test(await carte.innerText())); verifier('L’agent réglé sur « Me demander » attend mon clic', /Lancer/.test(await carte.innerText())); await photo(p, '3-confie');
  await carte.getByRole('button', { name: 'Lancer' }).click();
  const t1 = (await lire(() => appel(p, 'entreprise'), (e) => e.taches.some((t) => ['faite', 'a_valider'].includes(t.etat)), 60000)).taches[0];
  verifier('L’agent fait son travail', t1 && /vélo bleu/.test(t1.resultat), JSON.stringify(t1).slice(0, 300)); await attendre(800); await photo(p, '4-resultat');
  await dire('rappelle-moi d’appeler le garage ce soir'); verifier('L’Orchestrateur se sert de JARVIS', (await lire(() => p.evaluate(() => JARVIS.api.d.taches.map((t) => t.titre).join()), (x) => /garage/.test(x))).includes('garage'));
  await dire('améliore ton agent pour les prix'); await p.locator('#fil [data-carte]').first().waitFor({ timeout: 20000 }); await photo(p, '5-carte');
  let e = await appel(p, 'entreprise'); verifier('Rien ne change avant mon clic', e.agents[0].role === 'Compare deux objets.');
  await p.locator('#fil [data-carte]').first().getByRole('button', { name: 'Accepter le changement' }).click();
  e = await lire(() => appel(p, 'entreprise'), (x) => /prix/.test(x.agents[0].role)); verifier('Après mon clic : le métier change, ses droits non', /prix/.test(e.agents[0].role) && e.agents[0].reglage === 'demander' && e.agents[0].outils.join() === 'notes' && e.agents[0].limites.par_jour === 9, JSON.stringify(e.agents[0]).slice(0, 300));
  await p.evaluate(() => JARVIS.naviguer('#a-equipe/agents')); await p.locator('#eq-chef').waitFor({ timeout: 8000 }); await attendre(400); await photo(p, '6-equipe');
  const roles = (await appel(p, 'modeles')).roles_remplis; verifier('Les travaux de fond sont remplis tout seuls', roles.recherche === 'ollama:essai-embed:300m' && roles.images === cle && roles.nuit === cle && roles.relecture === cle, JSON.stringify(roles));
  const jo = T.journal(); verifier('Le journal dit qui a fait quoi', /Orchestrateur|Comparateur/.test(jo));
  verifier('Aucune erreur dans l’interface', !erreurs.length, erreurs.slice(0, 5).join(' | ') || 'zéro');
  await ia.fermer();
});
