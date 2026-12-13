/* =====================================================================
   Captures pour la revue visuelle : node prototype/tests/captures.js [390x844,1440x900]
   Les images vont dans prototype/tests/captures/ (non publiées).
   Données d'exemple (inventées), puis l'accueil en vraies données vides.
   ===================================================================== */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const demarrer = require('./serveur.js');
const PORT = 8128, ADRESSE = 'http://127.0.0.1:' + PORT + '/';
const DOSSIER = path.join(__dirname, 'captures');
const TAILLES = (process.argv[2] ? process.argv[2].split(',') : ['390x844', '768x1024', '1440x900', '1920x1080']).map(t => t.split('x').map(Number));
const PAGES = ['#w-machine', '#w-equipe', '#w-trading', '#w-carte', '#w-objectifs', '#w-images', '#w-carnet', '#w-meteo', '#reglages'];

(async () => {
  fs.mkdirSync(DOSSIER, { recursive: true });
  const srv = await demarrer(PORT);
  const b = await chromium.launch();
  for (const [l, h] of TAILLES) {
    const mobile = l < 1100;
    const ctx = await b.newContext({ viewport: { width: l, height: h }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1 });
    const p = await ctx.newPage();
    const nom = n => path.join(DOSSIER, l + '-' + n + '.png');
    await p.goto(ADRESSE); await p.waitForTimeout(1500);
    // Accueil : haut, milieu, bas (conversation)
    await p.screenshot({ path: nom('accueil-1-haut') });
    const max = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    await p.evaluate(y => window.scrollTo(0, y), Math.round(max * 0.45)); await p.waitForTimeout(900);
    await p.screenshot({ path: nom('accueil-2-milieu') });
    await p.evaluate(() => window.scrollTo(0, 1e6)); await p.waitForTimeout(1200);
    await p.evaluate(() => JARVIS.envoyer('hologramme : licorne')); await p.waitForTimeout(700);
    await p.screenshot({ path: nom('accueil-3-conversation') });
    // Mémoire en 4 vues
    for (const v of ['sphere', 'reseau', 'galaxie', 'silhouette']) {
      await p.evaluate(v => { JARVIS.vues.memoire.vue(v); if (JARVIS.vue() !== 'memoire') JARVIS.naviguer('#memoire'); }, v);
      await p.waitForTimeout(1300);
      await p.screenshot({ path: nom('memoire-' + v) });
    }
    // Pages des modules
    for (const hash of PAGES) {
      await p.evaluate(x => JARVIS.naviguer(x), hash); await p.waitForTimeout(1400);
      await p.screenshot({ path: nom(hash.replace('#', '')) });
    }
    // JARVIS en action
    await p.evaluate(() => JARVIS.retour()); await p.waitForTimeout(600);
    await p.evaluate(() => JARVIS.demoAction()); await p.waitForTimeout(3000);
    await p.screenshot({ path: nom('action') });
    await p.evaluate(() => JARVIS.finAction());
    // Vraies données, vides
    await p.evaluate(() => { localStorage.clear(); localStorage.setItem('jarvis.mode', 'reel'); });
    await p.goto(ADRESSE); await p.waitForTimeout(1300);
    await p.screenshot({ path: nom('vide-accueil') });
    await ctx.close();
    console.log('captures ' + l + ' × ' + h + ' : faites');
  }
  await b.close(); srv.close();
})();
