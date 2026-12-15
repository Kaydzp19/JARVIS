/* =====================================================================
   Captures de la revue visuelle V4 bis (lot 7), PC seulement :
     node prototype/tests/captures-v4bis.js            → 1440 × 900 et 1920 × 1080
     node prototype/tests/captures-v4bis.js 1440x900   → une seule taille
   Chaque scénario à 3 moments (début, milieu, fin) et chaque nouvelle scène.
   Les images (JPEG qualité 80) vont dans prototype/tests/captures/v4bis/ (non publiées).
   Données d'exemple (inventées).
   ===================================================================== */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const demarrer = require('./serveur.js');
const PORT = 8129, ADRESSE = 'http://127.0.0.1:' + PORT + '/';
const DOSSIER = path.join(__dirname, 'captures', 'v4bis');
const TAILLES = (process.argv[2] ? process.argv[2].split(',') : ['1440x900', '1920x1080']).map(t => t.split('x').map(Number));
const attendre = (p, ms) => p.waitForTimeout(ms);
const aller = async (p, h, ms) => { await p.evaluate(x => JARVIS.naviguer(x), h); await attendre(p, ms || 900); };
const versBas = (sel) => async p => { await p.evaluate(s => { const e = document.querySelector(s); if (e) e.scrollIntoView({ block: 'center' }); }, sel); await attendre(p, 400); };

const SCENES = [
  ['accueil', async p => {}],
  ['accueil-dossiers', async p => { await p.evaluate(() => document.querySelectorAll('#accueil .carte.dossier').forEach(d => d.click())); await attendre(p, 700); await p.evaluate(() => window.scrollTo(0, 500)); await attendre(p, 800); }],
  ['x', async p => aller(p, '#w-x', 1200)],
  ['x-nuage', versBas('#x-nuage')],
  ['revisions', async p => aller(p, '#w-revisions', 1200)],
  ['revisions-atelier', async p => { await p.click('#rev-reviser'); await attendre(p, 400); await versBas('#rev-carte')(p); }],
  ['veille', async p => aller(p, '#w-veille')],
  ['sauvegarde', async p => { await aller(p, '#w-sauvegarde'); await p.click('#sv-essai'); await attendre(p, 2200); }],
  ['lancement', async p => { await aller(p, '#w-lancement'); await p.click('#lc-tout'); await attendre(p, 3800); }],
  ['contexte', async p => aller(p, '#w-contexte')],
  ['laboratoire', async p => { await aller(p, '#w-laboratoire'); await p.click('#labo-liste [data-mecanisme="oubli"] [role="switch"]'); await attendre(p, 400); }],
  ['machine-profils', async p => { await aller(p, '#w-machine'); await p.click('#profil-choix [data-vue="jeu"]'); await attendre(p, 700); await versBas('#profil-phrase')(p); }],
  ['objectifs', async p => aller(p, '#w-objectifs')],
  ['objectifs-ajustements', async p => { await p.click('#obj-proposer'); await attendre(p, 300); await versBas('#obj-jalons')(p); }],
  ['brief-reveil', async p => { await aller(p, '#w-brief'); await p.click('#brief-reveil'); await attendre(p, 3500); }],
  ['sport-analyse', async p => { await aller(p, '#w-sport'); await versBas('#sport-analyse')(p); }],
  ['mails-video', async p => { await aller(p, '#w-mails'); await p.click('#page .mail-sujet >> text=Vidéo à regarder'); await attendre(p, 500); }],
  ['holo-nuit', async p => { await p.evaluate(() => JARVIS.assembleur.ouvrir('le travail de nuit pendant mon sommeil')); await attendre(p, 1600); }],
  ['holo-repartition', async p => { await p.evaluate(() => JARVIS.assembleur.ouvrir('la répartition de la mémoire vive')); await attendre(p, 1600); }],
  ['entreprise', async p => aller(p, '#w-entreprise', 1500)],
  ['visite', async p => { await p.evaluate(() => JARVIS.envoyer('visite de la démo')); await attendre(p, 5000); }],
  ['memoire-regions', async p => { await p.evaluate(() => JARVIS.visite && JARVIS.visite.arreter()); await p.evaluate(async () => { const S = await JARVIS.chargerScenarios(); S.lancer('regions', { lecture: false }); S.finir(); }); await attendre(p, 300); await p.evaluate(() => { JARVIS.vues.memoire.vue('regions'); JARVIS.naviguer('#memoire'); }); await attendre(p, 1800); }]
];

(async () => {
  fs.mkdirSync(DOSSIER, { recursive: true });
  const srv = await demarrer(PORT), b = await chromium.launch(), erreurs = [];
  for (const [l, hh] of TAILLES) {
    const p = await (await b.newContext({ viewport: { width: l, height: hh } })).newPage();
    p.on('pageerror', e => erreurs.push(e.message)); p.on('console', m => { if (m.type() === 'error') erreurs.push(m.text()); });
    await p.goto(ADRESSE); await attendre(p, 1500);
    const nom = n => path.join(DOSSIER, l + '-' + n + '.jpg');
    for (const [n, f] of SCENES) { await f(p); await p.screenshot({ path: nom(n), type: 'jpeg', quality: 80 }); }
    // Chaque scénario : début, milieu, fin
    await aller(p, '#w-entreprise', 1500);
    const ids = await p.evaluate(async () => (await JARVIS.chargerScenarios()).liste().map(d => d.id));
    for (const id of ids) {
      await p.evaluate(i => { JARVIS.scenarios.lancer(i, { lecture: false }); JARVIS.scenarios.aller(0.08); }, id); await attendre(p, 400);
      await p.screenshot({ path: nom('sc-' + id + '-debut'), type: 'jpeg', quality: 80 });
      await p.evaluate(() => JARVIS.scenarios.aller(0.5)); await attendre(p, 400);
      await p.screenshot({ path: nom('sc-' + id + '-milieu'), type: 'jpeg', quality: 80 });
      await p.evaluate(() => JARVIS.scenarios.finir()); await attendre(p, 400);
      await p.evaluate(() => { const e = document.querySelector('#ent-special') || document.querySelector('#ent-bilan'); if (e && e.children.length) e.scrollIntoView({ block: 'center' }); }); await attendre(p, 400);
      await p.screenshot({ path: nom('sc-' + id + '-fin'), type: 'jpeg', quality: 80 });
      await p.evaluate(() => document.getElementById('page').scrollTo(0, 0));
    }
    await p.context().close();
  }
  await b.close(); srv.close();
  console.log(fs.readdirSync(DOSSIER).length + ' captures dans ' + DOSSIER + (erreurs.length ? '\nErreurs : ' + erreurs.slice(0, 5).join(' | ') : '\naucune erreur'));
})();
