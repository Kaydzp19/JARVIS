// Les 12 scénarios V5 (Réviseur, blocs du calendrier, prédiction) se rejouent tous sans erreur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { jouerScenariosV5 } from '../js/scenarios_v5.js';
import { NOMS } from '../js/traitement.js';

const lire = (f) => JSON.parse(readFileSync(new URL('../donnees/' + f, import.meta.url), 'utf8'));

test('12 scénarios V5 : 12 / 12', () => {
  const fix = { docs: NOMS.map((n) => lire(`depot/${n}.json`)), dico: lire('depot/dictionnaire_exemple.json') };
  const E = { pronote: lire('eleve/pronote.json'), agenda: lire('eleve/agenda.json'), profils: lire('eleve/profils.json').profils,
    historique: lire('eleve/historique.json').seances, predictions: lire('eleve/predictions.json') };
  const r = jouerScenariosV5(fix, E);
  assert.equal(r.length, 12);
  assert.deepEqual(r.filter((x) => !x.ok).map((x) => `${x.titre} : ${x.detail}`), []);
});
