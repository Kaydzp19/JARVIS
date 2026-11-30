// Page MA JOURNÉE : les calculs (vrais moteurs, données fictives).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as J from '../js/journee_calculs.js';

const lire = (f) => JSON.parse(readFileSync(new URL('../donnees/' + f, import.meta.url), 'utf8'));
const d = { sante: lire('sante.json'), mails: lire('mails.json'), veille: lire('veille.json'), pronote: lire('revisions/pronote.json') };

test('briefing : forme, veille, mails ; la notification ne contient que des nombres', () => {
  const b = J.briefingDuJour(d);
  assert.match(b.note, /Forme moyenne/);
  assert.match(b.note, /avis médical/);
  assert.match(b.note, /## Veille/);
  assert.doesNotMatch(b.notification.texte, /sommeil|cardiaque|Banque|sécurité/i);
  assert.equal(b.mails.important, 2);
});

test('notifications : silence pendant le sommeil, puis un seul résumé ; sensible masqué', () => {
  const n = J.notifieur(), dort = [{ type: 'coucher', quand: '2026-11-29T23:00' }];
  assert.equal(J.notifier(n, 'Pronote', '7,5/20 en maths', 'urgent', { sensible: true, marqueurs: dort }), 'en_attente');
  assert.equal(n.recus.length, 0);
  assert.equal(J.reveil(n), 'envoye');
  assert.equal(n.recus.length, 3);
  assert.ok(n.recus.every((r) => !r.texte.includes('7,5')));
  assert.equal(J.reveil(n), 'rien');
  assert.deepEqual(J.CANAUX.info, ['pwa']);
});

test('garde : maximum par défaut, ne-pas-toucher refusé, annuler restaure, rien de supprimé', () => {
  const dm = J.decisions(5);
  assert.equal(dm[1].decision, 'ecrire_revue');
  assert.equal(dm[2].decision, 'archiver');
  assert.equal(dm[3].decision, 'refuser');
  assert.equal(J.decisions(1)[0].decision, 'proposer');
  const g = J.journalGarde();
  J.ecrire(g, 'Maths/Cours.md', 'v1', 'vous', 'ma note', 5);
  g.journal[0].annulable = false;
  J.ecrire(g, 'Maths/Cours.md', 'v2', 'agent', 'complète la fiche', 5);
  assert.equal(J.revueDuMatin(g).length, 1);
  assert.ok(J.annuler(g, 2));
  assert.equal(g.notes['Maths/Cours.md'], 'v1');
  assert.ok(!J.annuler(g, 2));
  assert.equal(J.ecrire(g, 'Perso/x.md', 'z', 'agent', 'x', 5, { nePasToucher: true }).decision, 'refuser');
  J.ecrire(g, '_jarvis/nouvelle.md', 'n', 'agent', 'nouvelle', 5);
  J.annuler(g, g.journal.length);
  assert.equal(g.notes['_jarvis/archives/_jarvis/nouvelle.md'], 'n');
});

test('premier lancement : ordre, étape suivante, test simulé', () => {
  const liste = lire('autorisations.json').autorisations;
  let a = J.assistant(liste);
  assert.equal(a.suivante, 'windows');
  assert.equal(a.total, liste.length);
  const coches = { windows: true }, essais = { windows: J.testerFactice(liste[0], true) };
  a = J.assistant(liste, coches, essais);
  assert.equal(a.suivante, 'bios');
  assert.equal(a.faites, 1);
  assert.equal(J.testerFactice(liste[1], false).ok, false);
});

test('scénario « une journée »', () => {
  const s = J.scenarioJournee(d);
  assert.ok(s.etapes.length >= 8 && s.etapes.every((e) => e.ok));
  assert.match(s.etapes[0].detail, /silence/);
  assert.ok(s.notifications.length >= 2);
  assert.ok(s.notifications.every((r) => !/maths/i.test(r.texte)));
});

test('scénario « une nuit de rêve »', () => {
  const s = J.scenarioNuit(d, lire('demo.json'));
  assert.ok(s.etapes.every((e) => e.ok));
  assert.equal(s.fenetre.fin, '05:45');
  assert.ok(s.compte_rendu.reve.candidates > 0);
});

test('scénario « un document déposé »', () => {
  const noms = ['cours-photosynthese.pdf', 'cours-photosynthese-enregistrement.m4a', 'capture-schema-chloroplaste.png', 'photo-cahier-p1.jpg'];
  const docs = noms.map((n) => lire(`depot/${n}.json`)), dico = lire('depot/dictionnaire_exemple.json');
  const s = J.scenarioDocument(lire('demo.json'), docs, dico);
  assert.equal(s.documents.length, 4);
  assert.ok(s.etapes.length === 5);
});
