// Outils communs des tests navigateur : petit serveur statique (dossier generique/) et navigateur sans écran.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

export const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.ics': 'text/calendar', '.csv': 'text/csv', '.md': 'text/markdown', '.txt': 'text/plain' };

export function serveur() {
  return new Promise((ok) => {
    const s = http.createServer((req, res) => {
      const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      const f = path.join(RACINE, path.normalize(p));
      if (!f.startsWith(RACINE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(res);
    });
    s.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${s.address().port}/interface/index.html`, fermer: () => s.close() }));
  });
}

export function playwright() {
  return createRequire(import.meta.url)('playwright');
}

/** Ouvre l'appli vide. Renvoie {page, erreurs, clic(sel), compte}. */
export async function ouvrir(navigateur, url, options = {}) {
  const ctx = await navigateur.newContext({ viewport: options.viewport || { width: 1440, height: 900 }, acceptDownloads: true, ...(options.ctx || {}) });
  const page = await ctx.newPage();
  const erreurs = [];
  page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
  page.on('pageerror', (e) => erreurs.push(String(e)));
  await page.goto(url + (options.query || ''));
  await page.waitForFunction(() => window.__jarvis && window.__jarvis.pret, null, { timeout: 20000 });
  const compte = { clics: 0, saisies: 0 };
  const clic = async (sel) => { compte.clics++; await page.locator(sel).first().click(); await page.waitForTimeout(60); };
  const saisir = async (sel, texte) => { compte.saisies++; await page.locator(sel).first().fill(texte); };
  return { ctx, page, erreurs, clic, saisir, compte };
}

export function verifier(cond, message) {
  if (!cond) throw new Error('ÉCHEC : ' + message);
}
