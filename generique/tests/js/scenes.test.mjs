// Tests Node du validateur de scènes d'hologramme (catalogue fermé, aucune exécution).
// Les scènes ci-dessous sont des DONNÉES DE TEST, écrites ici ; aucune scène d'exemple n'est publiée.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validerScene } from '../../interface/js/noyau/scenes.js';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA = JSON.parse(fs.readFileSync(path.join(ICI, '..', '..', 'interface', 'donnees', 'scene.schema.json'), 'utf8'));
const base = (briques) => ({ format: 'jarvis-scene', version: 1, titre: 'Test', briques });
const codes = (r) => r.erreurs.map((e) => e.code);

test('les sept briques du catalogue sont acceptées', () => {
  const r = validerScene(base([
    { type: 'courbe3d', titre: 'C', valeurs: [1, 2, 3] },
    { type: 'barres3d', titre: 'B', barres: [{ nom: 'a', valeur: 2 }] },
    { type: 'jauge', titre: 'J', valeur: 3, max: 10 },
    { type: 'anneaux', titre: 'A', anneaux: [{ nom: 'x', valeur: 1, max: 2 }] },
    { type: 'reseau', titre: 'R', noeuds: [{ id: 'a', nom: 'A' }, { id: 'b', nom: 'B' }], liens: [['a', 'b']] },
    { type: 'titre', texte: 'T' },
  ]), SCHEMA);
  assert.deepEqual(r.erreurs, []);
  assert.deepEqual(validerScene(base([{ type: 'tableau', titre: 'T', colonnes: ['a', 'b'], lignes: [['x', 1]] }]), SCHEMA).erreurs, []);
});

test('texte JSON accepté ; JSON cassé refusé simplement', () => {
  assert.deepEqual(validerScene(JSON.stringify(base([{ type: 'titre', texte: 'T' }])), SCHEMA).erreurs, []);
  assert.deepEqual(codes(validerScene('{pas du json', SCHEMA)), ['json']);
});

test('brique inconnue, clé inconnue, format faux : refusés', () => {
  assert.deepEqual(codes(validerScene(base([{ type: 'script', code: 'alert(1)' }]), SCHEMA)), ['brique_inconnue']);
  assert.ok(codes(validerScene(base([{ type: 'titre', texte: 'T', html: '<b>x</b>' }]), SCHEMA)).includes('inconnu'));
  assert.ok(codes(validerScene({ ...base([{ type: 'titre', texte: 'T' }]), format: 'autre' }, SCHEMA)).includes('valeur'));
  assert.ok(codes(validerScene({ ...base([{ type: 'titre', texte: 'T' }]), onload: 'x' }, SCHEMA)).includes('inconnu'));
});

test('limites : nombre de briques, de points, longueur des textes, nombres finis', () => {
  assert.ok(codes(validerScene(base([]), SCHEMA)).includes('trop_peu'));
  assert.ok(codes(validerScene(base(Array(7).fill({ type: 'titre', texte: 'T' })), SCHEMA)).includes('trop_nombreux'));
  assert.ok(codes(validerScene(base([{ type: 'courbe3d', titre: 'C', valeurs: Array(366).fill(1) }]), SCHEMA)).includes('trop_nombreux'));
  assert.ok(codes(validerScene(base([{ type: 'titre', texte: 'x'.repeat(61) }]), SCHEMA)).includes('trop_long'));
  assert.ok(codes(validerScene(base([{ type: 'jauge', titre: 'J', valeur: Infinity, max: 1 }]), SCHEMA)).includes('type'));
  assert.ok(codes(validerScene(base([{ type: 'jauge', titre: 'J', valeur: '3', max: 1 }]), SCHEMA)).includes('type'));
});

test('réseau : liens vers des nœuds qui existent, identifiants uniques', () => {
  const r = validerScene(base([{ type: 'reseau', titre: 'R', noeuds: [{ id: 'a', nom: 'A' }, { id: 'a', nom: 'B' }], liens: [['a', 'z']] }]), SCHEMA);
  assert.deepEqual(codes(r).sort(), ['double', 'lien']);
  assert.equal(r.scene, null);
});
