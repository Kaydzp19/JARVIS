/* =====================================================================
   Mesures de la V5.5 : node prototype/tests/mesures-v55.js  (environ 40 s)
   Ici, Chromium dessine SANS carte graphique : le temps de calcul d'une image dit si le code est léger,
   les images par seconde de cette machine ne disent rien de ton PC. Sur ton PC : tape « fps ».
   ===================================================================== */
const { chromium } = require('playwright');
const demarrer = require('./serveur.js'), PORT = 8132, fs = require('fs'), path = require('path');
(async () => {
  const srv = await demarrer(PORT), b = await chromium.launch(), r = { dessin: {}, auto: {} };
  const ouvrir = async (w, h) => { const p = await (await b.newContext({ viewport: { width: w, height: h } })).newPage(); await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForTimeout(1500); return p; };
  const mesurer = (p, ms) => p.evaluate(async ms => { window.__mesures = []; let n = 0, fini = false; (function f() { n++; if (!fini) requestAnimationFrame(f); })(); await new Promise(o => setTimeout(o, ms)); fini = true; const m = window.__mesures.sort((a, b) => a - b); window.__mesures = null; return { ms: +m[m.length >> 1].toFixed(2), pire: +m[Math.floor(m.length * 0.95)].toFixed(2), images: Math.round(n * 1000 / ms) }; }, ms);
  for (const [w, h] of [[1920, 1080], [3840, 2160]]) { const p = await ouvrir(w, h), o = r.dessin[w + 'x' + h] = {}; for (const q of ['pleine', 'normale', 'legere', 'minimale']) { await p.evaluate(q => JARVIS.sphereVue.qualite(q), q); await p.waitForTimeout(1300); o[q] = await mesurer(p, 2000); } await p.context().close(); }
  // Qualité automatique, sur cette machine lente : elle descend puis se stabilise
  const p = await ouvrir(1920, 1080); await p.evaluate(() => { window.__n = []; JARVIS.sphereVue.surNiveau((n, nom) => window.__n.push(nom)); }); await p.waitForTimeout(12000);
  r.auto = await p.evaluate(() => ({ changements: window.__n, niveau: JARVIS.sphereVue.stats().nomNiveau })); r.auto.apres = await mesurer(p, 2000);
  await b.close(); srv.close(); console.log(JSON.stringify(r, null, 1));
  fs.mkdirSync(path.join(__dirname, 'resultats'), { recursive: true }); fs.writeFileSync(path.join(__dirname, 'resultats/mesures-v55.json'), JSON.stringify(r, null, 1));
})();
