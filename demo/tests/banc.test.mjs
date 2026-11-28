import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { jouerTout } from '../moteur/banc.js';

const banc = JSON.parse(readFileSync(new URL('../banc/scenarios.json', import.meta.url), 'utf8'));

test('banc : 30 scénarios, tous réussis en JavaScript', () => {
  assert.equal(banc.scenarios.length, 30);
  const res = jouerTout(banc);
  for (const [id, echecs] of Object.entries(res)) assert.deepEqual(echecs, [], id);
});
