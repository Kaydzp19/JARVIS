// BUDGETS de performance de la page V7 (lot 8). Le test échoue si un budget est dépassé.
//  - poids compressé (gzip) : coquille (HTML + CSS) ≤ 20 Ko, application (JS + CSS + HTML, sans three.js) ≤ 160 Ko ;
//  - sphère : ≤ 6 000 points sur téléphone, résolution ≤ 1,5, construite APRÈS le premier affichage (requestIdleCallback),
//    points en fondu à la première construction, aucun rendu quand la page est cachée ou couverte ;
//  - hors ligne et installation gardés (service worker + manifeste).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEMO = join(dirname(fileURLToPath(import.meta.url)), '..');
const lire = (f) => readFileSync(join(DEMO, f));
const js = (d) => readdirSync(join(DEMO, d)).filter((f) => f.endsWith('.js')).map((f) => join(d, f));
const gz = (fichiers) => gzipSync(Buffer.concat(fichiers.map(lire)), { level: 9 }).length;

test('poids compressé : coquille ≤ 20 Ko, application ≤ 160 Ko (three.js à part)', () => {
  const css = readdirSync(join(DEMO, 'css')).filter((f) => f.endsWith('.css')).map((f) => join('css', f));
  const coquille = gz(['index.html', ...css]);
  const appli = gz(['index.html', ...css, ...js('js'), ...js('js/widgets'), ...js('js/widgets/scenes')]);
  assert.ok(coquille <= 20 * 1024, `coquille ${coquille} o`);
  assert.ok(appli <= 160 * 1024, `application ${appli} o`);
});

test('sphère : 6 000 points et résolution 1,5 au plus sur téléphone', () => {
  const s = lire('js/sphere.js').toString();
  const maxp = /const MAXP = TELEPHONE \? (\d+) : (\d+);/.exec(s);
  assert.ok(maxp && Number(maxp[1]) <= 6000, 'MAXP téléphone');
  assert.match(s, /Math\.min\(window\.devicePixelRatio \|\| 1, TELEPHONE \? 1\.5 : 2\)/);
  assert.match(s, /S\.rampe/, 'points en fondu');
  assert.match(s, /document\.hidden/, 'pas de rendu page cachée');
  assert.match(s, /S\.enPause/, 'pas de rendu sous une page ouverte');
});

test('sphère construite après le premier affichage', () => {
  const m = lire('js/main.js').toString();
  const i = m.indexOf('requestIdleCallback'), c = m.indexOf('sphere.charger(donnees)');
  assert.ok(i > 0 && c > i, 'requestIdleCallback avant sphere.charger');
});

test('hors ligne et installation gardés', () => {
  const sw = lire('sw.js').toString();
  assert.match(sw, /index\.html/);
  assert.match(sw, /css\/jetons\.css/);
  const man = JSON.parse(lire('manifest.webmanifest'));
  assert.ok(man.start_url && man.icons && man.icons.length);
});
