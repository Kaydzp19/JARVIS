import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { creerMonde } from '../../../js/monde.js';
import * as EXT from '../extension.js';

const lire = (f) => JSON.parse(readFileSync(new URL('../../../donnees/' + f, import.meta.url), 'utf8'));
const lireP = (f) => JSON.parse(readFileSync(new URL('../donnees/' + f, import.meta.url), 'utf8'));
const donnees = lire('demo.json');
const NOMS = ['cours-photosynthese.pdf', 'cours-photosynthese-enregistrement.m4a', 'capture-schema-chloroplaste.png', 'photo-cahier-p1.jpg'];
const docs = () => NOMS.map((n) => lireP(`depot/${n}.json`));

test('dépôt : trois éléments par document, couverture 100 %, aucune erreur silencieuse', () => {
  const m = creerMonde(donnees, { heure: '09:00', extensions: [EXT] });
  const cree = m.deposer(docs(), lireP('depot/dictionnaire_exemple.json'));
  assert.equal(cree.length, 4);
  for (const d of cree) {
    assert.equal(d.couverture.taux, 1);
    assert.equal(d.notes.length, 2);
    assert.match(d.md_t, /\^/);
    assert.equal(d.mesure.silencieuses, 0);
  }
  assert.equal(m.deposer(docs()).length, 0);              // même empreinte : doublon
});

test('relecture : corriger un ⚠ met à jour la transcription et nourrit le dictionnaire', () => {
  const m = creerMonde(donnees, { heure: '09:00', extensions: [EXT] });
  m.deposer(docs());
  const liste = m.aRelire();
  assert.ok(liste.length > 0);
  const x = liste[0], n = liste.length;
  const r = m.corriger(x.doc, x.seg, x.mot, x.image);
  assert.equal(m.aRelire().length, n - 1);
  assert.equal(m.dictionnaire.corrections.length, 1);
  assert.ok(r.diffs.length >= 1);
});

test('Kayd corrige la transcription : version gardée, Restructuré proposé, jamais écrasé', () => {
  const m = creerMonde(donnees, { heure: '09:00', extensions: [EXT] });
  m.deposer(docs(), lireP('depot/dictionnaire_exemple.json'));
  const r = m.modifierTranscription('photo-cahier-p1.jpg', 'p1-l3', 'dans les chloroplastes des feuilles');
  assert.equal(r.versions, 1);
  assert.ok(r.proposition && r.proposition.jaune);
  const d = m.documents.find((x) => x.doc.nom === 'photo-cahier-p1.jpg');
  assert.match(d.md_t, /modifiee_par_kayd: oui/);
  assert.match(d.versions[0].md, /modifiee_par_kayd: non/);
});

test('10 questions : meilleur score après intégration des documents', () => {
  const m = creerMonde(donnees, { heure: '09:00', extensions: [EXT] });
  m.deposer(docs(), lireP('depot/dictionnaire_exemple.json'));
  const s = m.mesurerDocuments(lireP('depot/questions.json').questions);
  assert.equal(s.total, 10);
  assert.ok(s.apres > s.avant, JSON.stringify(s));
});
