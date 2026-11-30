// Page RÉVISER : calendrier existant rempli, réorganisation expliquée, annuler, rien de sensible (données FICTIVES).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as R from '../js/reviser_calculs.js';

const lire = (n) => JSON.parse(readFileSync(new URL('../donnees/eleve/' + n, import.meta.url), 'utf8'));
const D = { pronote: lire('pronote.json'), agenda: lire('agenda.json'), profils: lire('profils.json') };

test('premier remplissage : seuls les créneaux « Révisions » changent, heure gardée, titre neutre', () => {
  const e = R.creerEtat(D);
  const avant = Object.fromEntries(D.agenda.evenements.map((x) => [x.uid, x]));
  assert.ok(e.plan.affectations.length >= 15);
  for (const x of e.evenements) {
    assert.equal(x.debut, avant[x.uid].debut); assert.equal(x.fin, avant[x.uid].fin);
    if (x.calendrier !== 'cal-mes-revisions') assert.equal(x.titre, avant[x.uid].titre);
    if (x.titre.startsWith('Révision')) { assert.match(x.titre, /^Révision : [^\d]+$/); assert.doesNotMatch(x.notes, /\/\s*20|moyenne/); }
  }
  assert.equal(e.evenements.length, D.agenda.evenements.length);
  const s = R.semaine(e);
  assert.ok(s.length >= 10 && s.every((j) => j.creneaux.length >= 1));
});

test('limites : 1 h en semaine, 3 h le week-end ; séance en 3 parties au plus', () => {
  const e = R.creerEtat(D), parJour = {};
  for (const a of e.plan.affectations) parJour[a.debut.slice(0, 10)] = (parJour[a.debut.slice(0, 10)] || 0) + a.duree;
  for (const [j, m] of Object.entries(parJour)) assert.ok(m <= ([0, 6].includes(new Date(j + 'T12:00').getDay()) ? 180 : 60), `${j} : ${m} min`);
  for (const a of e.plan.affectations) { assert.ok(a.seance.parties.length <= 3); assert.equal(a.seance.parties.reduce((s, p) => s + p.minutes, 0), a.duree); }
});

test('« un contrôle est avancé » : réorganisation seule, une ligne par changement, Annuler', () => {
  const e = R.creerEtat(D), avant = JSON.stringify(e.plan);
  const lignes = R.avancerControle(e, 'PHYSIQUE-CHIMIE', '2026-12-03');
  assert.ok(lignes.length >= 1);
  assert.ok(lignes.some((l) => /contrôle est avancé/.test(l)), lignes.join(' | '));
  assert.ok(R.annulerDernier(e));
  assert.equal(JSON.stringify(e.plan), avant);
});

test('mauvaise note, créneau qui saute, retour après séance', () => {
  const e = R.creerEtat(D);
  assert.ok(R.mauvaiseNote(e, 'SVT', 5).some((l) => /note plus basse/.test(l)) || e.plan.affectations.some((a) => a.matiere === 'SVT'));
  const uid = e.plan.affectations[0].uid;
  assert.ok(R.creneauSaute(e, uid).some((l) => /créneau a sauté/.test(l)));
  const p = R.prochaine(e);
  R.retour(e, p.uid, 'difficile');
  assert.equal(e.historique.at(-1).ressenti, 'difficile');
});

test('tout annuler : chaque créneau retrouve son titre d’origine', () => {
  const e = R.creerEtat(D);
  assert.ok(R.annulerTout(e) >= 15);
  const avant = Object.fromEntries(D.agenda.evenements.map((x) => [x.uid, x]));
  for (const x of e.evenements) { assert.equal(x.titre, avant[x.uid].titre); assert.equal(x.notes, avant[x.uid].notes); }
});
