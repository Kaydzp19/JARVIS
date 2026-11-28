import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as LB from '../js/labo_calculs.js';
import { reglages } from '../moteur/commun.js';

const d = JSON.parse(readFileSync(new URL('../donnees/demo.json', import.meta.url), 'utf8'));
const r = (o) => reglages(o);

test('épinglage : les synapses épinglées gardent leur poids', () => {
  const x = LB.epinglage(d, r({ epinglage: true }));
  assert.ok(x.apres.epinglees.every((p, i) => p >= x.avant.epinglees[i]));
});
test('oubli 1 % garde plus de synapses que 2 % sur 90 nuits', () => {
  const x = LB.oubli(d, r({ oubli: 0.01 }));
  assert.ok(x.apres[89] > x.avant[89]);
});
test('deux sens : le retour est renforcé seulement en mode deux sens', () => {
  const x = LB.sens(d, r({ deux_sens: false }));
  assert.ok(x.avant.retour[29] > x.apres.retour[29]);
});
test('rêve : une seule idée par matin si on le demande', () => {
  const x = LB.reve(d, r({ une_idee_par_projet: false, nb_candidates: 3 }));
  assert.equal(x.apres.idees.length, 1);
  assert.ok(x.avant.idees.length >= 2);
});
test('thalamus : plus sévère = plus d’éléments ignorés', () => {
  const x = LB.thalamus(d, r({ severite_thalamus: 1 }));
  assert.ok(x.apres.compte.ignorer >= x.avant.compte.ignorer);
  assert.ok(x.avant.compte.quarantaine >= 1);
});
test('mémoire : plus de capacité = plus de rappels réussis', () => {
  const x = LB.memoire(r());
  assert.ok(x.capacites[2].reussis >= x.capacites[0].reussis);
});
test('routeur : un coût cumulé croissant, des escalades', () => {
  const x = LB.routeur(d, r({ apprentissage_routeur: false }), 6);
  assert.ok(x.avant.cumul[5] >= x.avant.cumul[0]);
  assert.ok(x.avant.escalades[5] >= 1);
});
test('autonomie, étanchéité, routines, jour 30, export', () => {
  const a = LB.autonomie(r());
  assert.deepEqual(a[3].niveaux, ['proposer', 'proposer', 'proposer', 'proposer']);     // note de Kayd
  const e = LB.etancheite(d);
  assert.equal(e.entre_projets, 0);
  assert.equal(e.lien_piege.synapses_creees, 0);
  assert.ok(LB.routines(r())[0].routines.length >= LB.routines(r())[3].routines.length);
  assert.equal(LB.jour30(d, r()).historique.length, 30);
  assert.deepEqual(LB.exporter(r({ oubli: 0.01 })).modifies, { oubli: 0.01 });
});
