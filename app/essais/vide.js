/* Essai 1 de la 0.2 : LA COQUE VIDE, sur JARVIS installé. Rien d'ajouté : ni modèle, ni compte, ni brique.
   node vide.js <jarvis.exe> <dossier des photos>
   Chaque page s'ouvre, chaque bouton est cliqué, aucune erreur. Mesure aussi l'ouverture, STOP et l'activité fenêtre réduite. */
const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path');
const [exe, photos] = process.argv.slice(2);
const T = require('./commun.js')(exe, photos), { verifier, attendre, appel, photo, erreurs, TITRES } = T;
/* Ces boutons ouvrent une fenêtre de Windows, changent le PC, quittent ou rechargent JARVIS : ils ont leur propre essai (installee.js), ou se font à la main. */
const A_PART = /couleurs|installer|télécharger|choisir|parcourir|exporter|importer|dossier|fichier|désinstaller|quitter|rouvrir|redémarrer|english|anglais|français|langue|tout effacer|effacer ses données|reprendre la 0\.1|démarrer avec windows|bureau|se connecter|créer un compte|site|ouvrir google|ouvrir la page|copier|nuit|jeu|mixte|normal|essai du bandeau|souris/i;

/* Le temps de processeur de JARVIS et de sa page, en secondes */
const processeur = () => Number(execFileSync('powershell', ['-NoProfile', '-Command', "$j=Get-CimInstance Win32_Process; $l=@($j|?{$_.Name -eq '" + path.basename(exe) + "'}|%{$_.ProcessId}); do{$n=$l.Count; $l=@($l+@($j|?{$l -contains $_.ParentProcessId}|%{$_.ProcessId})|Select-Object -Unique)}while($l.Count -gt $n); (Get-Process -Id $l -ErrorAction SilentlyContinue|Measure-Object CPU -Sum).Sum.ToString([Globalization.CultureInfo]::InvariantCulture)"], { encoding: 'utf8' }).trim());

T.lancer(async () => {
  let j = await T.ouvrir(); T.ecouter(j.page);
  let p = j.page;
  await attendre(1500);
  verifier('Premier lancement : l’accueil, aucune fenêtre imposée', (await p.evaluate(() => JARVIS.vue())) === 'accueil');
  verifier('Premier lancement : trois entrées, aucun widget', (await p.locator('.entrees button').allTextContents()).join() === 'Modèles,Connexions,Atelier' && await p.locator('.w').count() === 0);
  await photo(p, '1-coque-vide');

  // Rien d'installé, de branché, de choisi, ni de rempli : demandé au moteur, pas à la page
  const m = await appel(p, 'modeles'), b = await appel(p, 'briques'), c = await appel(p, 'connexions'), e = await appel(p, 'entreprise'), a = await appel(p, 'automates'), l = await appel(p, 'libres'), x = await appel(p, 'mcp_clients'), s = await appel(p, 'suivis');
  verifier('Aucun modèle, aucun rôle, aucune règle', !m.miens.length && !m.serveurs.length && !m.regles.length && Object.values(m.roles).every((r) => !r));
  verifier('Toutes les briques sont éteintes', b.length === 31 && b.every((y) => !y.active), b.filter((y) => y.active).map((y) => y.id).join());
  verifier('Aucune connexion', c.length === 17 && !c.some((y) => y.etat === 'branche'), c.map((y) => y.id + ' ' + y.etat).join(', '));
  verifier('Aucun agent, projet, routine, outil ou suivi', !e.agents.length && !a.liste.length && !l.projets.length && !x.length && !s.liste.length);
  verifier('Aucune donnée fictive', await p.evaluate(() => { const d = JARVIS.api.d; return !d.notes.length && !d.conversation.length && !d.taches.length; }));

  // La conversation sans modèle le dit, et propose d'en brancher un
  await T.dire(p, 'Raconte-moi une histoire');
  await p.waitForFunction(() => /pas encore de modèle/.test(document.querySelector('#fil').textContent), null, { timeout: 8000 }).then(() => verifier('Sans modèle : la conversation le dit', true), () => verifier('Sans modèle : la conversation le dit', false));
  await photo(p, '2-sans-modele');
  await p.getByRole('button', { name: 'Ouvrir Modèles' }).last().click(); await attendre(500);
  verifier('…et mène à la page Modèles', (await p.evaluate(() => JARVIS.vue())).startsWith('a-modeles'));

  // Chaque page, chaque bouton
  const pages = await p.evaluate(() => ['conversation', 'aide', 'reglages'].concat([].concat(...JARVIS.fiches().filter((f) => JARVIS.atteignable(f.id)).map((f) => [].concat(...JARVIS.ongletsDe(f).map((o) => (o.sous || [o]).filter((y) => !y.aller).map((y) => 'a-' + f.id + '/' + y.id)))))));
  let clics = 0; const laisses = new Set();
  for (const page of pages) {
    const avant = erreurs.length;
    const aller = async () => { await p.evaluate((h) => { JARVIS.naviguer('#accueil'); JARVIS.naviguer('#' + h); }, page); await attendre(250); };
    await aller();
    const faits = new Set();
    for (let tour = 0; tour < 60; tour++) {
      // Le prochain bouton jamais cliqué de cette page : un clic peut en faire apparaître d'autres
      const nom = await p.evaluate(([faits, motif]) => {
        const part = new RegExp(motif, 'i'), zone = [document.querySelector('#page'), document.querySelector('#conversation')].filter(Boolean);
        for (const z of zone) for (const n of z.querySelectorAll('button')) {
          const r = n.getBoundingClientRect(), t = (n.getAttribute('aria-label') || n.textContent || '').trim();
          if (!r.width || !r.height || n.disabled || !t || faits.includes(t)) continue;
          if (part.test(t)) return '!' + t;
          n.click(); return t;
        }
        return null;
      }, [[...faits], A_PART.source]);
      if (nom == null) break;
      if (nom[0] === '!') { faits.add(nom.slice(1)); laisses.add(nom.slice(1)); continue; }
      faits.add(nom); clics++; await attendre(60);
      if (!(await p.evaluate((h) => location.hash.slice(1).startsWith(h.split('/')[0]), page))) await aller();
    }
    if (erreurs.length > avant || /a un problème/.test(await p.locator('body').textContent())) verifier('Page ' + page, false, erreurs.slice(avant, avant + 3).join(' | '));
  }
  verifier('Chaque page et chaque bouton, sans erreur', pages.length > 10 && clics > 40 && !erreurs.length, pages.length + ' pages, ' + clics + ' clics ; laissés à part : ' + [...laisses].join(', ').slice(0, 900));
  // Des clics ont ouvert des fenêtres d'accord : même avec plusieurs ouvertes, JARVIS répond. STOP les ferme toutes.
  const vite = (n) => Promise.race([appel(p, n), attendre(15000).then(() => null)]);
  for (const v of ['suppression', 'exterieur', 'argent', 'systeme', 'suppression', 'exterieur']) appel(p, 'essai_verrou', { verrou: v }).catch(() => {});
  await attendre(1500); const pendant = await vite('briques');
  verifier('Plusieurs fenêtres d’accord ouvertes : JARVIS répond toujours', Array.isArray(pendant)); await vite('arreter'); await attendre(1500); await vite('reprendre');
  // Les clics du Catalogue ont allumé des briques : on les éteint toutes, et la coque redevient vide
  const allumees = (await appel(p, 'briques')).filter((y) => y.active).map((y) => y.id);
  for (const id of allumees) await appel(p, 'brique_regler', { id, active: false });
  await attendre(1500); await p.evaluate(() => JARVIS.naviguer('#accueil')); await attendre(700);
  verifier('Briques allumées puis éteintes : l’accueil redevient vide', allumees.length > 10 && await p.locator('.w').count() === 0, allumees.length + ' briques, ' + await p.locator('.w').count() + ' widgets');
  const reliees = (await appel(p, 'connexions')).filter((y) => y.etat === 'branche').map((y) => y.id);
  verifier('Cliquer partout n’a relié aucun compte et ajouté aucun modèle', !reliees.length && !(await appel(p, 'modeles')).miens.length, reliees.join());
  for (const [h, n] of [['a-modeles', '3-modeles'], ['a-connexions', '4-connexions'], ['a-atelier', '5-atelier'], ['a-atelier/catalogue', '6-catalogue']]) { await p.evaluate((h) => JARVIS.naviguer('#' + h), h); await attendre(700); await photo(p, n); }

  // Les couleurs et la langue refont la fenêtre : essayées ici, une par une
  for (const [quoi, nom] of [['#couleurs-garder', 'couleurs'], ['English', 'anglais'], ['Français', 'français']]) {
    await p.evaluate(() => { JARVIS.naviguer('#accueil'); JARVIS.naviguer('#reglages'); }); await attendre(600);
    await (quoi[0] === '#' ? p.locator(quoi) : p.getByRole('button', { name: quoi, exact: true })).first().click({ timeout: 8000 });
    await attendre(2500); j = await T.rejoindre(j.p); p = j.page; T.ecouter(p); await attendre(1500);
    const langue = await p.evaluate(() => document.documentElement.lang);
    verifier('La fenêtre se refait : ' + nom, langue === (nom === 'anglais' ? 'en' : 'fr') && await p.locator('.w').count() === 0 && !erreurs.length, langue + ' ' + erreurs.slice(0, 2).join(' | '));
    if (nom === 'anglais') await photo(p, 'anglais');
  }

  // STOP : la question ouverte se ferme et rien n'est fait
  await appel(p, 'reprendre');
  const q = p.evaluate(() => window.Pont.appeler('essai_verrou', { verrou: 'systeme' }).then((r) => ({ etat: r.etat, t: performance.now() })));
  await T.enFond('-Quoi', 'attendre', '-Titre', TITRES.systeme);
  const t0 = await p.evaluate(() => { const t = performance.now(); window.Pont.appeler('arreter'); return t; }), r = await q;
  verifier('STOP en moins de 0,5 s', r.etat === 'arrete' && r.t - t0 < 500, Math.round(r.t - t0) + ' ms');
  await appel(p, 'reprendre');

  // Fenêtre réduite : presque aucune activité
  const mesurer = async (s) => { const a = processeur(), t = Date.now(); await attendre(s * 1000); return (processeur() - a) / ((Date.now() - t) / 1000) * 100; };
  await p.evaluate(() => JARVIS.naviguer('#accueil')); await attendre(1500);
  const ouverte = await mesurer(8);
  await T.enFond('-Quoi', 'reduire'); await attendre(3000);
  const reduite = await mesurer(15);
  verifier('Fenêtre réduite : moins de 3 % d’un cœur', reduite < 3, reduite.toFixed(1) + ' % (ouverte, sans carte graphique : ' + ouverte.toFixed(0) + ' %)');
  await T.fermer(j);

  // Ouvertures mesurées. Avant « page demandée », c'est Windows qui crée sa fenêtre web : sa durée dépend de la machine prêtée.
  const temps = [], propres = [];
  for (let i = 0; i < 4; i++) {
    j = await T.ouvrir(); temps.push(j.ms);
    const demandee = await j.page.evaluate(() => window.Pont.appeler('mesure').then((m) => Math.round(performance.timeOrigin - m.lance_a)));
    propres.push(j.ms - demandee); if (i < 3) await T.fermer(j);
  }
  T.ecouter(j.page);
  const milieu = [...temps].sort((x, y) => x - y)[2];
  console.log('OBJECTIF Ouverture en moins de 1,5 s : ' + (milieu < 1500 ? 'tenu' : 'PAS TENU') + ' sur cette machine, ' + temps.join(', ') + ' ms');
  verifier('Ouverture : la part de JARVIS sous 600 ms', [...propres].sort((x, y) => x - y)[2] < 600, propres.join(', ') + ' ms');
  verifier('Rouverte : toujours vide, sans erreur', await j.page.locator('.w').count() === 0 && !erreurs.length, erreurs.slice(0, 3).join(' | '));
  verifier('Le dossier de la 0.1 n’est pas touché', fs.readdirSync(T.donnees).filter((f) => f !== 'coque').length === 0, fs.readdirSync(T.donnees).join());
  await T.fermer(j);

  // Des données de la 0.1 (inventées, jetables) : la coque reste vide, les garde à part, et un bouton les reprend
  const vieux = { 'notes/Ancienne/Boutures.md': 'Bouturer la menthe en mai.', 'ia.json': JSON.stringify({ modele_local: 'ancien:1b' }), 'donnees.json': JSON.stringify({ version: 1, premier: true, taches: [], style: { taille: 1.15 } }) };
  for (const [f, t] of Object.entries(vieux)) { const v = path.join(T.donnees, f); fs.mkdirSync(path.dirname(v), { recursive: true }); fs.writeFileSync(v, t); }
  j = await T.ouvrir(); T.ecouter(j.page); await attendre(1500);
  verifier('Avec des données de la 0.1 : la coque démarre vide', await j.page.locator('.w').count() === 0 && !(await appel(j.page, 'modeles')).miens.length && (await appel(j.page, 'ancien')).existe === true);
  await j.page.evaluate(() => JARVIS.naviguer('#a-atelier/systeme')); await attendre(800); await photo(j.page, '7-systeme');
  await j.page.click('#sys-ancien'); await attendre(300); await j.page.click('#sys-ancien').catch(() => {}); // JARVIS se rouvre
  await attendre(5000); j = await T.rejoindre(j.p); T.ecouter(j.page); await attendre(2500);
  const mm = await appel(j.page, 'modeles');
  verifier('Le bouton reprend la 0.1 : notes, modèle et brique', mm.miens.some((y) => y.cle === 'ollama:ancien:1b') && (await appel(j.page, 'memoire')).notes.some((n) => /Boutures/.test(n.chemin)) && (await appel(j.page, 'briques')).find((y) => y.id === 'memoire').active);
  verifier('…et l’ancien dossier n’a pas changé', Object.entries(vieux).every(([f, t]) => fs.readFileSync(path.join(T.donnees, f), 'utf8') === t));
  await photo(j.page, '8-reprise');
  verifier('Reprise sans erreur', !erreurs.length, erreurs.slice(0, 3).join(' | '));
});
