import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { creerMonde } from '../js/monde.js';

const donnees = JSON.parse(readFileSync(new URL('../donnees/demo.json', import.meta.url), 'utf8'));
const nouveau = (o) => creerMonde(donnees, { heure: '09:00', ...o });

test('vue de la sphère : 3 projets, imports en quarantaine, aucune synapse entre projets', () => {
  const m = nouveau(), v = m.vueSphere();
  assert.deepEqual(v.projets.map((p) => p.nom), ['Atelier', 'Veille', 'Coach', 'Révisions']);
  assert.equal(v.projets.reduce((s, p) => s + p.neurones.filter((n) => n.quarantaine).length, 0), 42);
  assert.equal(m.entreProjets().length, 0);
  assert.equal(m.aValider().length, 3);
  assert.ok(m.aValider().every((p) => p.jaune === false));      // sphère propre au repos
});

test('question simple : niveau 1, gratuit, trace au format de la vague', () => {
  const m = nouveau(), r = m.demander('Quel prix pour une tasse ?', 'Atelier');
  assert.equal(r.niveau, 1);
  assert.match(r.parole, /Prix de revient des tasses|Grille des prix/);
  assert.ok(r.trace.retenues.length > 0 && r.trace.retenues.every((x) => x.titre));
  assert.equal(m.depense().session, 0);
});

test('note sensible : reste locale', () => {
  const r = nouveau().demander('Que dit la note sur la banque de l’atelier ?', 'Atelier');
  assert.ok(r.bilan.fiche.sensible);
  assert.ok(r.niveau <= 4);
  assert.match(r.parole, /resté sur la machine/);
});

test('budget : bloqué à 100 %', () => {
  const m = nouveau();
  m.budget = { api_eur: 10 };
  const r = m.demander('Rédige le rapport annuel', 'Coach', { pieces_jointes_jetons: 90000 });
  assert.equal(r.niveau, null);
  assert.match(r.parole, /Je bloque/);
  assert.equal(m.depense().palier, 100);
});

test('nuit simulée : propositions jaunes, idées refusées jamais reproposées', () => {
  const m = nouveau();
  const { bilan } = m.dormir();
  assert.ok(bilan.propositions.length >= 1);
  assert.ok(bilan.propositions.every((p) => p.jaune));
  const refusees = donnees.rejetees.map((x) => `${x.a}-${x.b}`);
  assert.ok(bilan.propositions.every((p) => !refusees.includes(p.notes.join('-'))));
});

test('thalamus : un import entre en quarantaine, une publicité est ignorée', () => {
  const m = nouveau();
  assert.equal(m.recevoir({ source: 'chatgpt', titre: 'Idée de slogan', texte: 'Un slogan pour la boutique de tasses.', projet: 'Atelier' }).verdict, 'quarantaine');
  assert.equal(m.recevoir({ source: 'mail', titre: 'Promo', texte: 'Gagnez une offre exclusive, cliquez pour les soldes !', projet: 'Atelier' }).verdict, 'ignorer');
});

test('agent sur une note de Kayd : refusé, devient une proposition (niveaux 1 à 4)', () => {
  const m = nouveau({ reglages: { autonomie: 4 } });
  const note = donnees.notes.find((n) => n.titre === 'Grille des prix');
  const r = m.demander('Corrige la grille des prix', 'Atelier', { action: { geste: 'modifier', zone: 'coffre', origine_note: 'humain', note: note.id } });
  assert.equal(r.bilan.garde.decision, 'proposer');
  assert.equal(m.aValider().length, 4);
});

test('garde « maximum » (défaut) : écrit partout, archive au lieu de supprimer, respecte « ne-pas-toucher »', async () => {
  const { garde } = await import('../moteur/prefrontal.js');
  const a = { acteur: 'agent:proposer', zone: 'coffre', origine_note: 'humain' };
  assert.equal(garde({ ...a, geste: 'modifier' }).decision, 'ecrire_revue');
  assert.equal(garde({ ...a, geste: 'supprimer' }).decision, 'archiver');
  assert.equal(garde({ ...a, geste: 'modifier', ne_pas_toucher: true }).decision, 'refuser');
  assert.equal(garde({ ...a, geste: 'modifier' }, { autonomie: 4 }).decision, 'proposer');
});
