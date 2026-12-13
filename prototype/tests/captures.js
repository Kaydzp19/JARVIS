/* =====================================================================
   Captures pour la revue visuelle : node prototype/tests/captures.js
   Les images vont dans prototype/tests/captures/ (non publiées).
   ===================================================================== */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const demarrer = require('./serveur.js');
const T = require('./donnees-test.js');
const PORT = 8128, ADRESSE = 'http://127.0.0.1:' + PORT + '/';
const DOSSIER = path.join(__dirname, 'captures');
const TAILLES = (process.argv[2] ? process.argv[2].split(',') : ['390x844', '768x1024', '1440x900', '1920x1080']).map(t => t.split('x').map(Number));

(async () => {
  fs.mkdirSync(DOSSIER, { recursive: true });
  const srv = await demarrer(PORT);
  const b = await chromium.launch();
  // 1. Fabrique un jeu de données de test complet
  const p0 = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p0.goto(ADRESSE); await p0.waitForTimeout(500);
  for (const c of T.parcours.filter(c => !/^minuteur/.test(c))) { await p0.fill('#chat-champ', c); await p0.press('#chat-champ', 'Enter'); await p0.waitForTimeout(60); }
  await p0.fill('#chat-champ', 'minuteur 25 min'); await p0.press('#chat-champ', 'Enter');
  const donnees = await p0.evaluate((T) => {
    const d = JARVIS.donnees(), api = JARVIS.api;
    JARVIS.tousLesWidgets().forEach(w => api.ajouterWidget(w.id));
    for (let i = 0; i < 14; i++) if (i !== 3) d.forme[api.auj(-i)] = { sommeil: 6 + ((i * 7) % 5) * 0.5, energie: 1 + (i % 5), humeur: 1 + ((i + 2) % 5) };
    T.objectifs.forEach((n, i) => d.objectifs.push({ id: api.uid(), nom: n, pct: [70, 45, 85, 20][i] }));
    const c = { id: api.uid(), titre: T.compteur.titre, aide: T.compteur.aide, unite: T.compteur.unite, valeurs: [] };
    [6500, 8200, 7100, 9400, 5300, 8800].forEach((v, i) => c.valeurs.push({ t: Date.now() - (6 - i) * 86400000, v }));
    d.compteurs.push(c); api.ajouterWidget('c-' + c.id);
    d.prenom = 'Test';
    api.rafraichir();
    return JSON.parse(JSON.stringify(d));
  }, T);
  await p0.close();

  for (const [l, h] of TAILLES) {
    const mobile = l < 1100;
    const ctx = await b.newContext({ viewport: { width: l, height: h }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1 });
    const p = await ctx.newPage();
    const cap = async (nom, plein) => { await p.screenshot({ path: path.join(DOSSIER, l + '-' + nom + '.png'), fullPage: !!plein }); };
    await p.goto(ADRESSE); await p.waitForTimeout(900);
    await cap('accueil-vide');
    await p.evaluate(d => localStorage.setItem('jarvis.v1', JSON.stringify(d)), donnees);
    await p.goto(ADRESSE); await p.waitForTimeout(1200);
    await cap('accueil-rempli', mobile);
    for (const id of donnees.widgets) {
      await p.evaluate(h => JARVIS.naviguer(h), '#w-' + id); await p.waitForTimeout(600);
      await cap('w-' + (id.startsWith('c-') ? 'simple' : id), mobile);
      await p.evaluate(() => JARVIS.retour()); await p.waitForTimeout(250);
    }
    for (const v of ['reglages', 'atelier', 'conversation']) {
      await p.evaluate(h => JARVIS.naviguer(h), '#' + v); await p.waitForTimeout(500);
      await cap(v, mobile);
      await p.evaluate(() => JARVIS.retour()); await p.waitForTimeout(250);
    }
    await p.evaluate(() => JARVIS.naviguer('#memoire')); await p.waitForTimeout(500);
    await cap('memoire-compteur');
    await p.waitForTimeout(2400);
    const id = donnees.notes[2].id;
    await p.evaluate(id => JARVIS.vues.memoire.choisir(id), id); await p.waitForTimeout(1500);
    await cap('memoire-sphere', mobile);
    await p.click('.segment button:nth-child(2)'); await p.waitForTimeout(1200);
    await cap('memoire-reseau', mobile);
    await p.click('.segment button:nth-child(1)');
    await ctx.close();
  }
  await b.close(); srv.close();
  console.log('Captures dans ' + DOSSIER);
})().catch(e => { console.error(e); process.exit(1); });
