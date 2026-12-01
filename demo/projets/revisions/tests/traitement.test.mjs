// Page Traitement (agent Réviseur de démo) : déposer, la nuit un à la fois, une note par chapitre, relecture.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { creerAtelierReviseur, NOMS } from '../js/traitement.js';

const lire = (f) => JSON.parse(readFileSync(new URL('../donnees/depot/' + f, import.meta.url), 'utf8'));
const fix = () => ({ docs: NOMS.map((n) => lire(n + '.json')), dico: lire('dictionnaire_exemple.json') });

test('déposer, le jour rien, « Traiter maintenant » un seul, la nuit le reste', () => {
  const a = creerAtelierReviseur(fix());
  NOMS.forEach((n) => a.deposer(n, '2026-12-01T18:00'));
  assert.equal(a.deposer(NOMS[0], '2026-12-01T18:05'), false);              // déjà déposé
  assert.deepEqual([...new Set(a.file.map((e) => e.voie))].sort(), ['general', 'matiere', 'page']);
  assert.deepEqual(a.tour('2026-12-01T20:00'), []);
  assert.equal(a.tour('2026-12-01T20:00', true).length, 1);
  while (a.tour('2026-12-02T01:00').length);
  assert.ok(a.file.every((e) => e.statut !== 'en_attente'));
  const notes = Object.values(a.notes);
  assert.equal(notes.length, 1);                                            // UNE note pour le chapitre
  assert.equal(notes[0].couverture.taux, 1);
});

test('relecture : trancher un passage met à jour la note', () => {
  const a = creerAtelierReviseur(fix());
  NOMS.forEach((n) => a.deposer(n, '2026-12-01T18:00'));
  while (a.tour('2026-12-02T01:00').length);
  const n0 = a.relecture().length, x = a.relecture()[0];
  a.trancher(x.fichier, x.segment, x.mot, x.options[0]);
  assert.equal(a.relecture().length, n0 - 1);
});
