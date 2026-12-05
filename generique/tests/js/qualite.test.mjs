// Tests Node du régulateur de qualité de la sphère (fonction pure).
import test from 'node:test';
import assert from 'node:assert/strict';
import { creerRegulateur, niveauDuTest, POINTS } from '../../interface/js/qualite.js';

const jouer = (r, dt, n, t0 = 0) => { let t = t0; for (let i = 0; i < n; i++) { t += dt; r.image(dt, t); } return t; };

test('mini-test : le niveau dépend du temps moyen des images', () => {
  assert.equal(niveauDuTest(10), 'eleve');
  assert.equal(niveauDuTest(22), 'moyen');
  assert.equal(niveauDuTest(40), 'leger');
  for (const [dt, attendu] of [[8, 'eleve'], [24, 'moyen'], [45, 'leger']]) {
    const r = creerRegulateur('auto', 'moyen');
    assert.equal(r.enTest, true);
    jouer(r, dt, 60);
    assert.equal(r.enTest, false);
    assert.equal(r.niveau, attendu);
  }
});

test('les 10 premières images (chargement) ne comptent pas', () => {
  const r = creerRegulateur('auto', 'moyen');
  let t = 0;
  for (let i = 0; i < 10; i++) { t += 200; r.image(200, t); }
  jouer(r, 8, 50, t);
  assert.equal(r.niveau, 'eleve');
});

test('baisse d’un niveau après 2 s au-dessus de 20 ms, jamais en dessous de léger', () => {
  const r = creerRegulateur('auto', 'moyen');
  let t = jouer(r, 8, 60); // test : élevé
  assert.equal(r.niveau, 'eleve');
  t = jouer(r, 25, 60, t); // 1,5 s : pas encore
  assert.equal(r.niveau, 'eleve');
  t = jouer(r, 25, 40, t); // au-delà de 2 s
  assert.equal(r.niveau, 'moyen');
  t = jouer(r, 25, 200, t);
  assert.equal(r.niveau, 'leger');
  jouer(r, 25, 400, t);
  assert.equal(r.niveau, 'leger');
});

test('remonte seulement après 10 s fluides et 20 s après la dernière baisse', () => {
  const r = creerRegulateur('auto', 'moyen');
  let t = jouer(r, 8, 60);
  t = jouer(r, 25, 100, t);
  assert.equal(r.niveau, 'moyen');
  const baisse = t;
  t = jouer(r, 10, 1100, t); // 11 s fluides, mais moins de 20 s depuis la baisse
  assert.ok(t - baisse < 20000);
  assert.equal(r.niveau, 'moyen');
  jouer(r, 10, 1000, t);
  assert.equal(r.niveau, 'eleve');
});

test('choix fixe : le régulateur ne change jamais le niveau', () => {
  const r = creerRegulateur('leger');
  jouer(r, 50, 500);
  assert.equal(r.niveau, 'leger');
  assert.equal(r.changements, 0);
});

test('un onglet revenu de pause (image très longue) est ignoré', () => {
  const r = creerRegulateur('auto', 'moyen');
  let t = jouer(r, 8, 60);
  r.image(5000, t + 5000);
  assert.equal(r.niveau, 'eleve');
});

test('nombre de points par niveau : 30 000, 12 000, 5 000', () => {
  assert.deepEqual(POINTS, { eleve: 30000, moyen: 12000, leger: 5000 });
});
