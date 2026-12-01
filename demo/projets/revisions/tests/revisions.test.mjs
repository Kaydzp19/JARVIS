// La page RÉVISIONS sans navigateur : scénarios, mesures, contrat d'événements, Laboratoire (données FICTIVES).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as RC from '../js/revisions_calculs.js';
import { valider } from '../../../moteur/evenements.js';

const lire = (n) => JSON.parse(readFileSync(new URL('../donnees/revisions/' + n, import.meta.url), 'utf8'));
const D = { pronote: lire('pronote.json'), agenda: lire('agenda.json'), coffre: lire('coffre.json') };
const schema = JSON.parse(readFileSync(new URL('../../../contrat/evenements.json', import.meta.url), 'utf8'));

test('les 28 scénarios réussissent', () => {
  const r = RC.jouerScenarios(D);
  assert.equal(r.length, 28);
  assert.deepEqual(r.filter((x) => !x.ok).map((x) => `${x.titre} : ${x.detail}`), []);
});

test('mesures : zéro fuite, zéro doublon, zéro lien cassé, zéro note tronquée', () => {
  const m = RC.mesures(D);
  assert.equal(m.premier_coup.valeur, 6);
  assert.equal(m.couverture.valeur, 1);
  assert.equal(m.controles_couverts.valeur, m.controles_couverts.sur);
  for (const k of ['liens_absents', 'notes_tronquees', 'marqueurs_lus', 'hors_dedie_modifies', 'doublons', 'sensibles']) assert.equal(m[k], 0, k);
  assert.deepEqual([m.atelier.apres.justes, m.atelier.apres.refus], [10, 5]);
  assert.ok(m.atelier.avant.justes + m.atelier.avant.refus < 15);
});

test('chaque événement émis respecte le contrat (jamais le texte d’une note)', () => {
  const m = RC.creerMonde(D);
  RC.synchroniser(m, { modifier: (p) => p.evaluations.push({ id: 'ev9', matiere: 'NUMERIQUE SC.INFORM.', date: '2026-12-05', coefficient: 1, libelle: 'x', type: null, chapitres: [] }), maintenant: '2026-11-30T10:30' });
  RC.synchroniser(m, { panne: true, maintenant: '2026-11-30T16:00' });
  RC.retour(m, m.plan.seances[0].id, false);
  RC.preparerSeance(m, m.plan.seances[1]);
  RC.preparerSeance(m, { ...m.plan.seances[1], chapitre: 'La photosynthèse' });
  assert.ok(m.evenementsJournal.length >= 6);
  for (const e of m.evenementsJournal) assert.deepEqual(valider(schema, e), [], JSON.stringify(e));
  assert.ok(new Set(m.evenementsJournal.map((e) => e.donnees.action)).size >= 5);
});

test('Laboratoire : chaque réglage de chaque carte se calcule (avant / après)', () => {
  for (const c of RC.CARTES) {
    for (const k of c.ctrl) {
      const choix = k.type === 'bool' ? [true, false] : k.type === 'range' ? [k.min, k.max] : k.valeurs.map((v) => v[0]);
      for (const v of choix) {
        const x = c.calculer(D, { ...RC.defautsCarte(c), [k.cle]: v });
        assert.equal(typeof x.avant, 'number', `${c.id}.${k.cle}`);
        assert.equal(typeof x.apres, 'number', `${c.id}.${k.cle}`);
      }
    }
  }
});

test('valider / refuser une proposition', () => {
  const m = RC.creerMonde(D);
  RC.retour(m, m.plan.seances[0].id, false); RC.replanifier(m, 'x');
  assert.ok(m.propositions.length > 0);
  const premier = m.propositions[0];
  RC.refuser(m, premier.id);
  assert.ok(!m.propositions.some((x) => x.id === premier.id && x.action === premier.action));
  while (m.propositions.length) RC.valider(m, m.propositions[0].id);
  assert.ok(m.plan.seances.some((s) => s.type === 'rattrapage') || m.refusees.length);
});
