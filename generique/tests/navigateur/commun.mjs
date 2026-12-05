// Outils communs des tests navigateur : petit serveur statique qui sert SEULEMENT le dossier publié (interface/),
// avec les en-têtes de vercel.json (dont la politique de sécurité du contenu), et navigateur sans écran.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import zlib from 'node:zlib';

export const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.ics': 'text/calendar', '.csv': 'text/csv', '.md': 'text/markdown', '.txt': 'text/plain' };

export const PUBLIE = path.join(RACINE, 'interface');
/** En-têtes de vercel.json qui s'appliquent à ce chemin (même règle que l'hébergeur : « /(.*) » ou chemin exact). */
export function entetes(chemin) {
  const v = JSON.parse(fs.readFileSync(path.join(RACINE, 'vercel.json'), 'utf8')), out = {};
  for (const r of v.headers || []) {
    const rx = new RegExp('^' + r.source.replace(/[.]/g, '\\.') + '$');
    if (rx.test(chemin)) for (const h of r.headers) out[h.key] = h.value;
  }
  return out;
}

export function serveur() {
  return new Promise((ok) => {
    const s = http.createServer((req, res) => {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(PUBLIE, path.normalize(p));
      if (!f.startsWith(PUBLIE + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
      const type = TYPES[path.extname(f)] || 'application/octet-stream';
      // compression gzip, comme l'hébergeur (les mesures de poids et Lighthouse en dépendent)
      if (/gzip/.test(req.headers['accept-encoding'] || '') && /text|json|javascript|svg/.test(type)) {
        res.writeHead(200, { 'Content-Type': type, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding', ...entetes(p) });
        fs.createReadStream(f).pipe(zlib.createGzip()).pipe(res);
        return;
      }
      res.writeHead(200, { 'Content-Type': type, ...entetes(p) });
      fs.createReadStream(f).pipe(res);
    });
    s.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${s.address().port}/`, port: s.address().port, fermer: () => s.close() }));
  });
}

export function playwright() {
  return createRequire(import.meta.url)('playwright');
}

/**
 * Ouvre l'appli. Par défaut VIDE (« ?vide » : les tests créent leurs propres données) ; options.fictif : la première
 * ouverture réelle, avec les données fictives. Renvoie {page, erreurs, clic(sel), compte}.
 */
export async function ouvrir(navigateur, url, options = {}) {
  const ctx = await navigateur.newContext({ viewport: options.viewport || { width: 1440, height: 900 }, acceptDownloads: true, reducedMotion: options.mouvement ? 'no-preference' : 'reduce', ...(options.ctx || {}) });
  const page = await ctx.newPage();
  const erreurs = [];
  page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
  page.on('pageerror', (e) => erreurs.push(String(e)));
  const q = options.query || '';
  await page.goto(url + (options.fictif ? q : q ? `${q}&vide` : '?vide'));
  await page.waitForFunction(() => window.__jarvis && window.__jarvis.pret, null, { timeout: 20000 });
  const compte = { clics: 0, saisies: 0 };
  const clic = async (sel) => { compte.clics++; await page.locator(sel).first().click(); await page.waitForTimeout(60); };
  const saisir = async (sel, texte) => { compte.saisies++; await page.locator(sel).first().fill(texte); };
  return { ctx, page, erreurs, clic, saisir, compte };
}

export function verifier(cond, message) {
  if (!cond) throw new Error('ÉCHEC : ' + message);
}
