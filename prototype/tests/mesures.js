/* =====================================================================
   Mesures de performance, même méthode pour la V3 et la V4 :
     node prototype/tests/mesures.js <dossier du site> <nom>
   Exemple : node prototype/tests/mesures.js prototype v4
   Écrit prototype/tests/resultats/mesures-<nom>.json (non publié).
   Chromium sans écran ni carte graphique : seuls les TEMPS DE DESSIN
   (performance.now() autour de dessiner()) comparent vraiment deux versions ;
   les images par seconde sont données pour information.
   ===================================================================== */
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const racine = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const nom = process.argv[3] || 'v4';
const PORT = 8170 + (nom === 'v3' ? 1 : 0);
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' };
const attendre = (p, ms) => p.waitForTimeout(ms);

function serveur() {
  return new Promise(ok => {
    const s = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split('?')[0].split('#')[0]); if (p === '/') p = '/index.html';
      const f = path.join(racine, path.normalize(p));
      if (!f.startsWith(racine) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('404'); return; }
      res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
    });
    s.listen(PORT, '127.0.0.1', () => ok(s));
  });
}

// Moyenne et médiane des temps de dessin pendant « ms » millisecondes, et nombre de dessins par seconde
async function dessins(p, ms) {
  await p.evaluate(() => { window.__mesures = []; });
  await attendre(p, ms);
  return p.evaluate(ms => {
    const m = (window.__mesures || []).slice().sort((a, b) => a - b); window.__mesures = null;
    if (!m.length) return null;
    return { moyenne: +(m.reduce((a, b) => a + b, 0) / m.length).toFixed(2), mediane: +m[m.length >> 1].toFixed(2), parSeconde: Math.round(m.length * 1000 / ms) };
  }, ms);
}
// Images par seconde de la page (requestAnimationFrame), pendant « ms »
function raf(p, ms) {
  return p.evaluate(ms => new Promise(ok => { let n = 0; const t0 = performance.now(); (function f() { n++; if (performance.now() - t0 < ms) requestAnimationFrame(f); else ok(Math.round(n * 1000 / (performance.now() - t0))); })(); }), ms);
}

(async () => {
  const srv = await serveur();
  const b = await chromium.launch();
  const r = { version: nom, date: new Date().toISOString().slice(0, 10), dessin: {}, compact: {}, normal: {}, x4: {}, chargement: {} };
  const ouvrir = async (l, h) => { const p = await (await b.newContext({ viewport: { width: l, height: h } })).newPage(); await p.goto('http://127.0.0.1:' + PORT + '/'); await attendre(p, 2500); return p; };
  const niveaux = await (async () => { const p = await ouvrir(800, 600); const n = await p.evaluate(() => window.Sphere && Sphere.NIVEAUX ? Sphere.NIVEAUX.map(x => x.nom) : ['pleine', 'legere']); await p.context().close(); return n; })();

  // 1. Temps de dessin par qualité, sphère de l'accueil, 1920 × 1080 (5 s par qualité)
  {
    const p = await ouvrir(1920, 1080);
    for (const q of niveaux) {
      await p.evaluate(q => JARVIS.sphereVue.qualite(q), q); await attendre(p, 1500);
      r.dessin[q] = await dessins(p, 5000);
    }
    // 2. État compact (V4 : conversation ; V3 : petite sphère d'une page) en Pleine et Légère
    await p.evaluate(h => JARVIS.naviguer(h), nom === 'v3' ? '#w-sport' : '#conversation');
    await attendre(p, 1500);
    for (const q of ['pleine', 'legere']) { await p.evaluate(q => JARVIS.sphereVue.qualite(q), q); await attendre(p, 1500); r.compact[q] = await dessins(p, 5000); }
    await p.context().close();
  }
  // 3. Rythme normal (qualité Auto), 1920 × 1080 : au repos, puis pendant une réponse
  {
    const p = await ouvrir(1920, 1080);
    r.normal.rafRepos = await raf(p, 3000);
    r.normal.repos = await dessins(p, 3000);
    await p.evaluate(() => JARVIS.envoyer('mes séances de sport'));
    await attendre(p, 200);
    r.normal.reponse = await dessins(p, 2500);
    await p.context().close();
  }
  // 4. Processeur ralenti 4 fois, qualité Légère, 1920 × 1080
  {
    const p = await ouvrir(1920, 1080);
    await p.evaluate(() => JARVIS.sphereVue.qualite('legere'));
    const cdp = await p.context().newCDPSession(p);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await attendre(p, 2000);
    r.x4.rafRepos = await raf(p, 3000);
    r.x4.repos = await dessins(p, 4000);
    await p.evaluate(() => JARVIS.envoyer('mes séances de sport'));
    await attendre(p, 200);
    r.x4.reponse = await dessins(p, 3000);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await p.context().close();
  }
  // 5. Chargement, 1440 × 900 : première image utile et poids (Resource Timing, octets décodés ; même calcul que les tests)
  {
    const essais = [];
    for (let i = 0; i < 3; i++) {
      const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
      await p.goto('http://127.0.0.1:' + PORT + '/', { waitUntil: 'load' });
      await attendre(p, 3000);
      essais.push(await p.evaluate(() => {
        const n = performance.getEntriesByType('navigation')[0], res = performance.getEntriesByType('resource');
        const somme = l => l.reduce((s, e) => s + e.decodedBodySize, 0) + n.decodedBodySize;
        return { fcp: Math.round((performance.getEntriesByName('first-contentful-paint')[0] || {}).startTime || 0),
          octetsAuChargement: somme(res.filter(e => e.startTime <= n.loadEventEnd)), octetsApres3s: somme(res),
          fichiers: res.length + 1, externes: res.filter(e => !e.name.startsWith(location.origin)).length };
      }));
      await p.context().close();
    }
    const med = l => l.slice().sort((a, c) => a - c)[1];
    r.chargement = { essais, fcpMedian: med(essais.map(e => e.fcp)), koAuChargement: Math.round(med(essais.map(e => e.octetsAuChargement)) / 1024), koApres3s: Math.round(med(essais.map(e => e.octetsApres3s)) / 1024), externes: essais.reduce((s, e) => s + e.externes, 0) };
  }
  // 6. V4 bis : salle de contrôle (ouverture) et scénario A en pleine lecture ×1, 1920 × 1080 (si la version l'a)
  {
    const p = await ouvrir(1920, 1080);
    if (await p.evaluate(() => typeof JARVIS.lancerScenario === 'function')) {
      r.scenario = {};
      r.scenario.ouvertureMs = await p.evaluate(() => new Promise(ok => { const t0 = performance.now(); JARVIS.naviguer('#w-entreprise');
        (function f() { if (document.querySelector('#page .org-vivant')) ok(Math.round(performance.now() - t0)); else requestAnimationFrame(f); })(); }));
      await attendre(p, 1500);
      r.scenario.avant = await dessins(p, 4000);
      await p.evaluate(() => JARVIS.scenarios.lancer('youtube'));
      await attendre(p, 800);
      r.scenario.lectureA = await dessins(p, 6000);
      r.scenario.enCours = await p.evaluate(() => (JARVIS.scenarios.etat() || {}).id || null);
    }
    await p.context().close();
  }
  await b.close(); srv.close();
  const dossier = path.join(__dirname, 'resultats'); fs.mkdirSync(dossier, { recursive: true });
  fs.writeFileSync(path.join(dossier, 'mesures-' + nom + '.json'), JSON.stringify(r, null, 1));
  console.log(JSON.stringify(r, null, 1));
})();
