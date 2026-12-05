// DÉMO — tests Node des données fictives (source/fictif.json, construites par site/js/demo/fictif.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installer } from '../site/js/noyau/donnees.js';
import { construireFictif } from '../site/js/demo/fictif.js';
import { valeur } from '../site/js/noyau/widgets.js';
import { validerScene } from '../site/js/noyau/scenes.js';

const ICI = path.dirname(fileURLToPath(import.meta.url)), SITE = path.join(ICI, '..', 'site');
const lire = (...p) => JSON.parse(fs.readFileSync(path.join(SITE, ...p), 'utf8'));
// le noyau de la DÉMO (sa copie de l'interface) reçoit ses schémas et ses modules, comme au démarrage de la page
const index = lire('modules', 'index.json');
installer({ schemas: lire('donnees', 'schemas.json'), editeurs: lire('donnees', 'editeurs.json').editeurs, intentions: lire('donnees', 'intentions.json'),
  modules: Object.fromEntries(index.modules.map((m) => [m, lire('modules', m, 'module.json')])) });
const F = JSON.parse(fs.readFileSync(path.join(ICI, '..', 'source', 'fictif.json'), 'utf8'));
const SCHEMA = lire('donnees', 'scene.schema.json');

test('configuration valide, quel que soit le jour (un an de jours testés)', () => {
  for (let j = 0; j < 366; j += 1) {
    const r = construireFictif(F, new Date(Date.UTC(2026, 0, 1) + j * 864e5));
    assert.deepEqual(r.erreurs, [], `jour ${j}`);
  }
});

test('dates relatives à aujourd\'hui : la nuit est celle du jour, rien n\'est dans le futur sauf le planning', () => {
  const now = new Date(Date.UTC(2026, 11, 5, 13)), r = construireFictif(F, now), jour = '2026-12-05';
  assert.equal(r.don.nuit.date.slice(0, 10), jour);
  for (const n of r.don.notes) assert.ok(n.date.slice(0, 10) <= jour, n.titre);
  for (const v of Object.values(r.don.valeurs).flat()) assert.ok(v.date.slice(0, 10) <= jour);
  const seances = Object.values(r.don.plans).flatMap((p) => p.seances);
  assert.ok(seances.some((s) => s.debut.slice(0, 10) > jour), 'des séances à venir');
});

test('liens réels (rêve) dans un même projet ; scène valide ; chaque widget a une valeur', () => {
  const r = construireFictif(F, new Date());
  const projet = (id) => r.don.notes.find((n) => n.id === id).projet;
  assert.ok(r.don.liens.length >= 10);
  for (const [a, b] of r.don.liens) assert.equal(projet(a), projet(b));
  assert.deepEqual(validerScene(F.scene, SCHEMA).erreurs, []);
  for (const w of r.cfg.widgets.filter((x) => !x.base && x.type !== 'hologramme')) {
    const v = valeur(w, r.don);
    assert.ok(v.valeur !== null && v.valeur !== '', w.titre);
    assert.equal(v.etat, 'normal', `${w.titre} : aucune alerte inventée`);
  }
});

test('construction pure : même jour, même résultat ; marquée fictive', () => {
  const d = new Date(Date.UTC(2026, 5, 10, 8));
  assert.deepEqual(construireFictif(F, d), construireFictif(F, d));
  assert.equal(construireFictif(F, d).don.fictif, true);
});
