// (appel ASYNCHRONE : le serveur de test tourne dans ce même processus)
// Mesures (lots I0 et I7) : poids de la page publiée, nombre de points de la sphère, images par seconde de la sphère
// pendant 3 s (rotation forcée), et, si Lighthouse est disponible (variable LIGHTHOUSE = chemin du binaire), les notes
// Lighthouse mobile et ordinateur. Navigateur automatique SANS vrai GPU : ces images par seconde ne valent pas un vrai appareil.
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { serveur, playwright, ouvrir, PUBLIE } from './commun.mjs';

const srv = await serveur();
const { chromium } = playwright();
const nav = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const m = {};
const tous = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? tous(path.join(d, e.name)) : [path.join(d, e.name)]));
try {
  m.poids_publie_ko = Math.round(tous(PUBLIE).filter((f) => !f.endsWith('.txt')).reduce((s, f) => s + fs.statSync(f).size, 0) / 1024);
  for (const [nom, vp] of [['pc', { width: 1440, height: 900 }], ['iphone', { width: 390, height: 844 }]]) {
    const o = await ouvrir(nav, srv.url, { viewport: vp });
    const { page } = o;
    const transfert = [];
    page.on('requestfinished', async (r) => { try { transfert.push((await r.sizes()).responseBodySize); } catch { /* */ } });
    await page.reload(); await page.waitForFunction(() => window.__jarvis && window.__jarvis.pret);
    await page.waitForFunction(() => !!window.__jarvis.sphere, null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(1500);
    m[`charge_${nom}_ko`] = Math.round(transfert.reduce((s, x) => s + x, 0) / 1024);
    const r = await page.evaluate(() => new Promise((ok) => {
      const s = window.__jarvis.sphere; if (!s) { ok(null); return; }
      if (s.mesurer) { s.mesurer(3000).then(ok); return; }
      // ancienne sphère : on force une image par frame en simulant une activité continue
      let n = 0; const t0 = performance.now();
      const f = () => { s.activer(0.2); n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else ok({ ips: Math.round(n / 3), etat: s.etat() }); };
      requestAnimationFrame(f);
    }));
    m[`sphere_${nom}`] = r;
    await o.ctx.close();
  }
  if (process.env.LIGHTHOUSE) {
    for (const [nom, extra] of [['mobile', []], ['pc', ['--preset=desktop']]]) {
      const { stdout: sortie } = await promisify(execFile)(process.env.LIGHTHOUSE, [srv.url, '--quiet', '--output=json', '--only-categories=performance,accessibility,best-practices',
        '--chrome-flags=--headless=new --no-sandbox --disable-dev-shm-usage --disable-gpu', ...extra], { encoding: 'utf8', maxBuffer: 64e6, timeout: 240000, env: { ...process.env, CHROME_PATH: chromium.executablePath() } });
      const j = JSON.parse(sortie), a = j.audits;
      m[`lighthouse_${nom}`] = { performance: Math.round(j.categories.performance.score * 100), accessibilite: Math.round(j.categories.accessibility.score * 100),
        bonnes_pratiques: Math.round(j.categories['best-practices'].score * 100), fcp_ms: Math.round(a['first-contentful-paint'].numericValue),
        lcp_ms: Math.round(a['largest-contentful-paint'].numericValue), cls: Number(a['cumulative-layout-shift'].numericValue.toFixed(3)),
        tbt_ms: Math.round(a['total-blocking-time'].numericValue), poids_ko: Math.round(a['total-byte-weight'].numericValue / 1024) };
    }
  }
  console.log(JSON.stringify({ ok: true, ...m }));
} catch (e) {
  console.log(JSON.stringify({ ok: false, erreur: String(e.message || e), ...m }));
  process.exitCode = 1;
} finally {
  await nav.close(); srv.fermer();
}
