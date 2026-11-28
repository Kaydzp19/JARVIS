import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { valider, creerBus } from '../moteur/evenements.js';

const lire = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const schema = lire('../contrat/evenements.json');
const ex = lire('../contrat/exemples.json');

test('mêmes verdicts que Python sur les exemples du contrat', () => {
  for (const ev of ex.valides) assert.deepEqual(valider(schema, ev), [], ev.type);
  for (const c of ex.invalides) assert.ok(valider(schema, c.ev).length > 0, c.cas);
});

test('le bus refuse un événement invalide et distribue les autres', () => {
  const bus = creerBus(schema), recus = [];
  bus.abonner((e) => recus.push(e.type));
  bus.emettre('etat', { etat: 'ANALYSE' });
  assert.throws(() => bus.emettre('etat', { etat: 'DORT' }));
  assert.deepEqual(bus.recevoir({ type: 'parole', donnees: { texte: 'ok', fin: true } }), []);
  assert.deepEqual(recus, ['etat', 'parole']);
});
