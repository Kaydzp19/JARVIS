/* =====================================================================
   Tests automatiques du prototype JARVIS (Playwright + serveur local)
   Lancer :  node prototype/tests/tests.js
   ===================================================================== */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const demarrer = require('./serveur.js');
const T = require('./donnees-test.js');

const PORT = 8127, ADRESSE = 'http://127.0.0.1:' + PORT + '/';
const TAILLES = [[390, 844, true], [768, 1024, true], [1440, 900, false], [1920, 1080, false]];
let echecs = 0, reussites = 0;
function ok(cond, nom) { if (cond) { reussites++; console.log('  ✔ ' + nom); } else { echecs++; console.log('  ✘ ' + nom); } }

async function nouvellePage(b, l, h, mobile) {
  const ctx = await b.newContext({ viewport: { width: l, height: h }, isMobile: !!mobile, hasTouch: !!mobile, acceptDownloads: true });
  const p = await ctx.newPage();
  p._erreurs = []; p._externes = [];
  p.on('console', m => { if (m.type() === 'error') p._erreurs.push(m.text()); });
  p.on('pageerror', e => p._erreurs.push(e.message));
  p.on('request', r => { const u = new URL(r.url()); if (!/^(127\.0\.0\.1|localhost)$/.test(u.hostname) && !/^(data|blob):/.test(r.url())) p._externes.push(r.url()); });
  return p;
}
const attendre = (p, ms) => p.waitForTimeout(ms);
async function ecrire(p, texte) { await p.fill('#chat-champ', texte); await p.press('#chat-champ', 'Enter'); await attendre(p, 120); }
async function aller(p, hash) { await p.evaluate(h => JARVIS.naviguer(h), hash); await attendre(p, 400); }

/* --- Contrôles de mise en page --- */
async function controlesVisuels(p, nom) {
  const r = await p.evaluate(() => {
    const res = { debordements: [], chevauchements: [], etiquettes: [], textes: [] };
    const vis = el => { const s = getComputedStyle(el); const rc = el.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && rc.width > 0 && rc.height > 0 && !el.closest('[hidden]'); };
    // 1. Texte qui déborde (sauf coupure volontaire « … »)
    document.querySelectorAll('body *').forEach(el => {
      if (!vis(el) || el.classList.contains('sr') || el.closest('svg') || el.tagName === 'CANVAS' || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return;
      const s = getComputedStyle(el);
      if (s.textOverflow === 'ellipsis') return;
      if (/(auto|scroll)/.test(s.overflowX)) return;
      if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0 && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) res.debordements.push((el.id || el.className || el.tagName) + ' : ' + el.textContent.trim().slice(0, 40));
    });
    if (document.documentElement.scrollWidth > innerWidth + 1) res.debordements.push('page plus large que l\'écran');
    // 2. La sphère (cercle complet, anneaux compris) ne chevauche rien
    const z = document.getElementById('sphere-zone').getBoundingClientRect();
    const R = JARVIS.sphereVue.rayon() * 1.46;
    const cx = z.left + z.width / 2, cy = z.top + z.height / 2;
    const boite = { l: cx - R, r: cx + R, t: cy - R, b: cy + R };
    document.querySelectorAll('#entete *, .carte, #sous-sphere > *, #page .panneau, #page .page-tete, .mem > *, #btn-personnaliser').forEach(el => {
      if (!vis(el)) return;
      const rc = el.getBoundingClientRect();
      if (rc.right > boite.l + 1 && rc.left < boite.r - 1 && rc.bottom > boite.t + 1 && rc.top < boite.b - 1) res.chevauchements.push(el.id || el.className || el.tagName);
    });
    // 3. Étiquettes reliées par un trait : dans l'écran
    document.querySelectorAll('.scene-etiq').forEach(el => {
      if (!vis(el)) return;
      const rc = el.getBoundingClientRect(), sc = el.closest('.scene').getBoundingClientRect();
      if (rc.left < -1 || rc.right > innerWidth + 1 || rc.left < sc.left - 1 || rc.right > sc.right + 1 || rc.top < sc.top - 1 || rc.bottom > sc.bottom + 1) res.etiquettes.push(el.textContent);
    });
    // 4. Mots interdits et emojis
    const txt = document.body.innerText;
    [/undefined/, /\(s\)/, /\bNaN\b/, /\[object/, /\p{Extended_Pictographic}/u].forEach(re => { const m = txt.match(re); if (m) res.textes.push(m[0]); });
    return res;
  });
  ok(!r.debordements.length, nom + ' : aucun texte ne déborde' + (r.debordements.length ? ' → ' + r.debordements.slice(0, 4).join(' | ') : ''));
  ok(!r.chevauchements.length, nom + ' : la sphère ne chevauche rien' + (r.chevauchements.length ? ' → ' + r.chevauchements.slice(0, 4).join(' | ') : ''));
  ok(!r.etiquettes.length, nom + ' : étiquettes reliées dans l\'écran' + (r.etiquettes.length ? ' → ' + r.etiquettes.slice(0, 3).join(' | ') : ''));
  ok(!r.textes.length, nom + ' : ni « undefined », ni « (s) », ni « NaN », ni emoji' + (r.textes.length ? ' → ' + r.textes.join(' ') : ''));
}

(async () => {
  const srv = await demarrer(PORT);
  const b = await chromium.launch();
  const toutesPages = [];

  /* ---------- 1. Démarrage vide ---------- */
  console.log('\nDémarrage vide');
  let p = await nouvellePage(b, 1440, 900); toutesPages.push(p);
  await p.goto(ADRESSE); await attendre(p, 1200);
  const vide = await p.evaluate(() => ({ cle: localStorage.getItem('jarvis.v1'), d: JARVIS.donnees() }));
  ok(vide.cle === null, 'aucune donnée enregistrée avant une action');
  ok(vide.d.notes.length === 0 && vide.d.branches.length === 0 && vide.d.widgets.length === 0, 'aucune note, aucune branche, aucun widget');
  ok(await p.isVisible('#premiers-pas'), 'les trois boutons de premier lancement sont visibles');
  ok((await p.textContent('#pastille')).includes('Veille'), 'la pastille affiche « Veille »');
  await controlesVisuels(p, 'Accueil vide 1440');

  /* ---------- 2. Parcours par le chat ---------- */
  console.log('\nParcours par le chat');
  for (const c of T.parcours) await ecrire(p, c);
  const apres = await p.evaluate(() => { const d = JARVIS.donnees(); return { b: d.branches.length, n: d.notes.length, l: JARVIS.api.liens().length, t: d.taches.length, m: d.minuteurs.length, w: d.widgets.slice(), conv: d.conversation.length }; });
  ok(apres.b === 2, '2 branches créées (' + apres.b + ')');
  ok(apres.n === 5, '5 notes créées (' + apres.n + ')');
  ok(apres.l >= 4, 'notes liées entre elles (' + apres.l + ' liens)');
  ok(apres.t === 2, '2 tâches créées (' + apres.t + ')');
  ok(apres.w.includes('memoire') && apres.w.includes('taches') && apres.w.includes('minuteurs'), 'les widgets Mémoire, Tâches et Minuteurs sont ajoutés à l\'accueil');
  ok((await p.textContent('#echange')).includes('notes trouvées'), 'la recherche répond « N notes trouvées »');
  ok(await p.evaluate(() => localStorage.getItem('jarvis.v1') !== null), 'les données sont sauvegardées');
  ok(!(await p.isVisible('#premiers-pas')), 'les boutons de premier lancement ont disparu');
  await ecrire(p, 'blabla sans commande');
  ok((await p.textContent('#echange')).includes('Pas d\'IA dans cette version'), 'phrase honnête quand la commande est inconnue');

  /* ---------- 3. Minuteur → alerte ---------- */
  console.log('\nMinuteur et alerte');
  await attendre(p, 2600);
  ok((await p.textContent('#pastille')).includes('Alerte'), 'la pastille passe en « Alerte »');
  ok(await p.isVisible('.alerte-boite'), 'le panneau d\'alerte apparaît sous le chat');
  await p.click('.alerte-boite button');
  await attendre(p, 300);
  ok(!(await p.isVisible('.alerte-boite')) && !(await p.textContent('#pastille')).includes('Alerte'), '« OK » ferme l\'alerte et la pastille quitte « Alerte »');

  /* ---------- 4. Tout ajouter + remplir les widgets ---------- */
  console.log('\nWidgets');
  await aller(p, '#reglages');
  await p.click('#tout-ajouter'); await attendre(p, 200);
  const nbWidgets = await p.evaluate(() => JARVIS.tousLesWidgets().length);
  // Forme du jour
  await aller(p, '#w-forme');
  await p.fill('#forme-sommeil', T.forme.sommeil);
  await p.click('[data-champ="energie"]:nth-child(' + T.forme.energie + ')');
  await p.click('[data-champ="humeur"]:nth-child(' + T.forme.humeur + ')');
  await p.click('#page form button[type="submit"]'); await attendre(p, 200);
  ok(await p.evaluate(() => JARVIS.donnees().forme[JARVIS.api.auj()].sommeil === 7.5), 'Forme : saisie du jour enregistrée');
  // Objectifs
  await aller(p, '#w-objectifs');
  for (const o of T.objectifs) { await p.fill('#objectif-nom', o); await p.press('#objectif-nom', 'Enter'); await attendre(p, 120); }
  const curseurs = await p.$$('#page input[type="range"]');
  for (let i = 0; i < curseurs.length; i++) { await curseurs[i].evaluate((el, v) => { el.value = v; el.dispatchEvent(new Event('change')); }, String(20 + i * 20)); await attendre(p, 80); }
  ok(await p.evaluate(() => JARVIS.donnees().objectifs.length === 4), 'Objectifs : 4 domaines créés');
  ok(await p.isVisible('.scene-etiq'), 'Objectifs : le radar a ses étiquettes reliées');
  // Widget simple
  await aller(p, '#reglages');
  const formSimple = await p.$('section.panneau:has(.etiquette:text-is("Créer un widget simple")) form');
  const entrees = await formSimple.$$('input');
  await entrees[0].fill(T.compteur.titre); await entrees[1].fill(T.compteur.aide); await entrees[2].fill(T.compteur.unite);
  await formSimple.evaluate(f => f.requestSubmit()); await attendre(p, 200);
  const idSimple = await p.evaluate(() => 'c-' + JARVIS.donnees().compteurs[0].id);
  await aller(p, '#w-' + idSimple);
  for (const v of T.compteur.valeurs) { await p.fill('#compteur-valeur', v); await p.press('#compteur-valeur', 'Enter'); await attendre(p, 150); }
  ok(await p.evaluate(() => JARVIS.donnees().compteurs[0].valeurs.length === 2), 'Widget simple : 2 valeurs ajoutées');
  ok((await p.textContent('#page')).includes('Dernière'), 'Widget simple : la courbe a ses étiquettes');
  await aller(p, '#');
  await p.evaluate(() => JARVIS.retour()); await attendre(p, 300);
  await p.goto(ADRESSE); await attendre(p, 1000);
  const nbCartes = await p.$$eval('.carte', l => l.length);
  ok(nbCartes === nbWidgets + 1, 'Tout ajouter + widget simple : ' + nbCartes + ' cartes à l\'accueil');

  /* ---------- 5. Ouvrir chaque widget puis Retour ---------- */
  console.log('\nOuvrir chaque widget puis Retour');
  await p.evaluate(() => { document.getElementById('col-gauche').scrollTop = 40; });
  const avant = await p.evaluate(() => [document.getElementById('col-gauche').scrollTop, location.hash]);
  const ids = await p.evaluate(() => JARVIS.donnees().widgets.slice());
  for (const id of ids) {
    const carte = await p.$('.carte[data-widget="' + id + '"]');
    await carte.scrollIntoViewIfNeeded(); await attendre(p, 50);
    avant[0] = await p.evaluate(() => document.getElementById('col-gauche').scrollTop);
    await carte.click(); await attendre(p, 350);
    const enPage = await p.evaluate(() => document.body.classList.contains('mode-page') && !!document.querySelector('#page .page-titre'));
    await p.click('#page .page-tete button'); await attendre(p, 350);
    const retour = await p.evaluate(() => [document.body.classList.contains('mode-accueil'), location.hash, document.getElementById('col-gauche').scrollTop]);
    ok(enPage && retour[0] && retour[1] === '' && retour[2] === avant[0], 'widget « ' + id + ' » : page ouverte puis retour exact à l\'accueil' + (retour[0] && retour[1] === '' && retour[2] === avant[0] ? '' : ' → ' + JSON.stringify([enPage, retour, avant])));
  }
  await p.click('.carte[data-widget="taches"]'); await attendre(p, 300);
  await p.keyboard.press('Escape'); await attendre(p, 300);
  ok(await p.evaluate(() => document.body.classList.contains('mode-accueil')), 'Échap revient à l\'accueil');
  await p.click('.carte[data-widget="journal"]'); await attendre(p, 300);
  await p.goBack(); await attendre(p, 300);
  ok(await p.evaluate(() => document.body.classList.contains('mode-accueil')), 'le bouton précédent revient à l\'accueil');
  await p.keyboard.press('/'); await attendre(p, 150);
  ok(await p.evaluate(() => document.activeElement.id === 'chat-champ'), 'la touche « / » va dans le chat');
  await p.evaluate(() => document.activeElement.blur());
  await controlesVisuels(p, 'Accueil rempli 1440');

  /* ---------- 6. Mémoire ---------- */
  console.log('\nMémoire');
  const zone = await p.$('#sphere');
  const bz = await zone.boundingBox();
  await p.mouse.click(bz.x + 6, bz.y + 6); await attendre(p, 400);
  ok(await p.evaluate(() => document.body.classList.contains('mode-memoire') && location.hash === '#memoire'), 'un clic sur la sphère ouvre la Mémoire');
  ok(/\d+ notes?/.test(await p.textContent('#compteur-geant')), 'le grand compteur apparaît');
  ok((await p.textContent('#mem-haut')).includes('2 branches · 5 notes'), 'en-tête « 2 branches · 5 notes · N liens »');
  await attendre(p, 2600);
  ok(await p.evaluate(() => +getComputedStyle(document.getElementById('compteur-geant')).opacity < 0.05), 'le grand compteur s\'efface');
  // Vue Réseau
  await p.click('.segment button:nth-child(2)'); await attendre(p, 900);
  ok(await p.isVisible('#reseau') && !(await p.isVisible('#sphere')), 'la vue Réseau s\'affiche');
  const noteId = await p.evaluate(() => JARVIS.donnees().notes[0].id);
  const pos = await p.evaluate(id => JARVIS.reseauVue.positionEcran(id), noteId);
  await p.mouse.click(pos.x, pos.y); await attendre(p, 500);
  const titre0 = await p.evaluate(() => JARVIS.donnees().notes[0].titre);
  ok((await p.textContent('#mem-droite')).includes(titre0), 'Réseau : un clic sur un point choisit la note');
  const nbLiens = await p.$$eval('.fiche-liens button', l => l.length);
  ok(nbLiens >= 1, 'la fiche propose « Suivre un lien »');
  if (nbLiens) {
    await p.click('.fiche-liens button'); await attendre(p, 400);
    ok(!(await p.textContent('#mem-droite .fiche-titre')).includes(titre0), 'suivre un lien change de note');
  }
  await controlesVisuels(p, 'Mémoire Réseau 1440');
  // Vue Sphère
  await p.click('.segment button:nth-child(1)'); await attendre(p, 1200);
  ok(await p.isVisible('#sphere'), 'la vue Sphère s\'affiche');
  const pos2 = await p.evaluate(id => JARVIS.sphereVue.positionEcran(id), noteId);
  ok(pos2 && pos2.devant, 'Sphère : la note choisie est amenée devant');
  ok(await p.evaluate(() => document.getElementById('lien-fiche').innerHTML.includes('polyline')), 'un trait fin relie la fiche au point');
  await p.click('.branche-ligne'); await attendre(p, 300);
  ok((await p.textContent('#mem-droite')).includes('Clique sur un point lumineux'), 'état des branches : un clic centre la branche');
  await p.fill('#mem-champ', 'livre'); await p.press('#mem-champ', 'Enter'); await attendre(p, 200);
  ok(/notes? trouvées?/.test(await p.textContent('#mem-resultat')), 'recherche dans la Mémoire : « N notes trouvées »');
  await p.fill('#mem-champ', 'zzzzzz'); await p.press('#mem-champ', 'Enter'); await attendre(p, 200);
  ok((await p.textContent('#mem-resultat')).includes('Rien trouvé'), 'recherche sans résultat : « Rien trouvé »');
  await controlesVisuels(p, 'Mémoire Sphère 1440');
  await p.click('#mem-haut .btn.discret'); await attendre(p, 400);
  ok(await p.evaluate(() => document.body.classList.contains('mode-accueil')), 'Retour depuis la Mémoire');

  /* ---------- 7. Export, tout effacer, import ---------- */
  console.log('\nExport, effacement, import');
  await aller(p, '#reglages');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('text=Exporter')]);
  const fichier = path.join(__dirname, 'resultats', 'export.json');
  fs.mkdirSync(path.dirname(fichier), { recursive: true });
  await dl.saveAs(fichier);
  ok(/^jarvis-sauvegarde-\d{4}-\d{2}-\d{2}\.json$/.test(dl.suggestedFilename()), 'nom du fichier : ' + dl.suggestedFilename());
  const avantJson = await p.evaluate(() => JSON.stringify(JARVIS.donnees()));
  await p.click('text=Tout effacer'); await attendre(p, 100);
  await p.click('text=Confirmer l\'effacement'); await attendre(p, 300);
  ok(await p.evaluate(() => JARVIS.donnees().notes.length === 0 && localStorage.getItem('jarvis.v1') === null), 'tout effacer vide les données');
  await p.setInputFiles('#import-fichier', path.join(__dirname, 'donnees-test.js'));
  await attendre(p, 300);
  ok((await p.textContent('#page')).includes("n'est pas une sauvegarde JARVIS"), 'un mauvais fichier est refusé');
  await p.setInputFiles('#import-fichier', fichier); await attendre(p, 400);
  const apresJson = await p.evaluate(() => JSON.stringify(JARVIS.donnees()));
  ok(apresJson === avantJson, 'import : données identiques à l\'export');

  /* ---------- 8. Images par seconde ---------- */
  console.log('\nImages par seconde');
  await aller(p, '#'); await p.evaluate(() => JARVIS.retour()); await attendre(p, 3200);
  const fps = await p.evaluate(() => JARVIS.sphereVue.fps());
  console.log('  ℹ sphère : ' + fps + ' images/s (navigateur sans écran, sur ce serveur)');
  ok(fps >= 30, 'la sphère tourne à 30 images/s au moins');

  /* ---------- 9. Contrôles à toutes les tailles ---------- */
  console.log('\nContrôles à toutes les tailles');
  const sauvegarde = JSON.parse(apresJson);
  for (const [l, h, mobile] of TAILLES) {
    const q = await nouvellePage(b, l, h, mobile); toutesPages.push(q);
    await q.goto(ADRESSE); await attendre(q, 700);
    await controlesVisuels(q, 'Accueil vide ' + l);
    await q.evaluate(d => { localStorage.setItem('jarvis.v1', JSON.stringify(d)); }, sauvegarde);
    await q.goto(ADRESSE); await attendre(q, 900);
    await controlesVisuels(q, 'Accueil rempli ' + l);
    const vues = ['#memoire', '#reglages', '#atelier', '#conversation'].concat(sauvegarde.widgets.map(id => '#w-' + id));
    for (const v of vues) { await aller(q, v); await attendre(q, 250); await controlesVisuels(q, v + ' ' + l); await q.evaluate(() => JARVIS.retour()); await attendre(q, 200); }
    await q.context().close();
  }

  /* ---------- Bilan : erreurs et requêtes externes ---------- */
  console.log('\nBilan');
  const erreurs = [].concat(...toutesPages.map(x => x._erreurs)), externes = [].concat(...toutesPages.map(x => x._externes));
  ok(!erreurs.length, 'aucune erreur dans la console' + (erreurs.length ? ' → ' + erreurs.slice(0, 3).join(' | ') : ''));
  ok(!externes.length, 'aucune requête vers un autre site' + (externes.length ? ' → ' + externes.slice(0, 3).join(' | ') : ''));

  await b.close(); srv.close();
  console.log('\n' + reussites + ' réussis, ' + echecs + ' échoués.');
  process.exit(echecs ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
