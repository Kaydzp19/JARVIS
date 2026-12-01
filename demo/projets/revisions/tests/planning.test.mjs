// Planification (blocs existants, une ligne + Annuler), prédictions (séances préparées annulables), progression 3 vues.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { creerPlanning } from '../js/planning.js';

const lire = (f) => JSON.parse(readFileSync(new URL('../donnees/eleve/' + f, import.meta.url), 'utf8'));
const E = () => ({ pronote: lire('pronote.json'), agenda: lire('agenda.json'), profils: lire('profils.json').profils,
  historique: lire('historique.json').seances, predictions: lire('predictions.json') });

test('les séances vont seulement dans les blocs existants, 1/6 quiz + 5/6 exercices', () => {
  const P = creerPlanning(E()), blocs = new Set(P.creneaux.map((c) => c.uid));
  assert.ok(P.plan.affectations.length > 0);
  for (const a of P.plan.affectations) {
    assert.ok(blocs.has(a.uid));
    const [quiz, ex] = a.seance.parties.map((p) => p.minutes);
    assert.equal(quiz, Math.max(5, Math.trunc(a.duree / 6 + 0.5)));
    assert.equal(quiz + ex, a.duree);
  }
});

test('un changement : réorganisation en UNE ligne, puis « Annuler » remet tout', () => {
  const P = creerPlanning(E()), avant = JSON.stringify(P.plan);
  const ligne = P.changer('controle');
  assert.ok(typeof ligne === 'string' && !ligne.includes('\n'));
  P.annuler();
  assert.equal(JSON.stringify(P.plan), avant);
});

test('séances préparées des contrôles probables, annulables ; progression en 3 vues', () => {
  const P = creerPlanning(E()), n = P.preparees().length;
  assert.ok(n > 0);
  P.annulees.add(P.preparees()[0].matiere);
  assert.equal(P.preparees().length, n - 1);
  const g = P.progression();
  assert.ok(Object.keys(g.maitrise).length && Object.keys(g.courbes).length && g.predictions.length);
  assert.ok(g.predictions.every((x) => x.pret >= 0 && x.pret <= 100));
});
