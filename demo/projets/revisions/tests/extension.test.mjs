// L'extension de démo du projet Révisions : ce que la démo générale montrait du projet (déplacé tel quel).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { creerSourceMoteur, router } from '../../../js/source_moteur.js';
import { valider } from '../../../js/widgets/contrat.js';
import * as EXT from '../extension.js';

const lire = (f) => JSON.parse(readFileSync(new URL('../../../donnees/' + f, import.meta.url), 'utf8'));
const lireP = (f) => JSON.parse(readFileSync(new URL('../donnees/' + f, import.meta.url), 'utf8'));
const donnees = lire('demo.json');
const src = () => creerSourceMoteur(donnees, { heure: '09:00', extensions: [EXT] });
global.fetch = async (u) => ({ ok: true, json: async () => JSON.parse(readFileSync(new URL(u), 'utf8')) });

test('routes du projet : après « nuit » et « note privée », absentes sans le projet', () => {
  assert.equal(router('Relecture des passages', [EXT]), 'relecture');
  assert.equal(router('Que dois-je réviser ?', [EXT]), 'reviser');
  assert.equal(router('Simule une nuit de rêve', [EXT]), 'nuit');
  assert.equal(router('Relecture des passages'), 'se_souvenir');
});

test('scénarios 10 et 11 : dépôt, relecture d’un ⚠, correction de Kayd', async () => {
  const s = src();
  const res = await s.deposer();
  assert.equal(res.cree.length, 4);
  assert.deepEqual(valider(res.affichage), []);
  const rel = (await s.action(res.affichage.id, 'relecture', {})).affichage;
  assert.equal(rel.scene, 'relecture');
  const x = rel.donnees.items[0], n = rel.donnees.items.length;
  const apres = (await s.action(rel.id, 'corriger', { doc: x.doc, seg: x.seg, mot: x.mot, valeur: x.image })).affichage;
  assert.equal(apres.donnees.items.length, n - 1);
  const c = await s.modifierTranscription('photo-cahier-p1.jpg', 'p1-l3', 'dans les chloroplastes des feuilles');
  assert.deepEqual(valider(c.affichage), []);
  assert.ok((await s.aValider()).some((p) => p.titre.startsWith('Mettre à jour le Restructuré')));
});

test('scénario « un document déposé »', () => {
  const noms = ['cours-photosynthese.pdf', 'cours-photosynthese-enregistrement.m4a', 'capture-schema-chloroplaste.png', 'photo-cahier-p1.jpg'];
  const docs = noms.map((n) => lireP(`depot/${n}.json`)), dico = lireP('depot/dictionnaire_exemple.json');
  const s = EXT.scenarioDocument(donnees, docs, dico);
  assert.equal(s.documents.length, 4);
  assert.ok(s.etapes.length === 5);
});
