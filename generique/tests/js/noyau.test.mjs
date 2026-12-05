// Tests Node du jumeau JS du noyau (node --test). Les comparaisons exactes avec Python sont dans tests/test_croises.py.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { installerNoyau, traducteur, RACINE } from './charger.mjs';
import { D } from '../../interface/js/noyau/donnees.js';
import { configVide, validerConfig, verifierPalette, contraste } from '../../interface/js/noyau/schemas.js';
import { ajouter, exporter, importer, supprimerProjet } from '../../interface/js/noyau/operations.js';
import { executer } from '../../interface/js/noyau/traitement.js';
import { lireIcs, planifier } from '../../interface/js/noyau/planificateur.js';
import { reconnaitre } from '../../interface/js/noyau/intentions.js';
import { autoriser, VERROUS } from '../../interface/js/noyau/garde.js';

installerNoyau();
const t = traducteur('fr');
const donnee = (f) => fs.readFileSync(path.join(RACINE, 'tests', 'fixtures', f), 'utf8');

test('la version vide est valide, sans rien, cerveau seul actif', () => {
  const c = configVide();
  assert.deepEqual(validerConfig(c), []);
  assert.equal(c.projets.length + c.assistants.length, 0);
  // seuls les widgets de base de l'accueil (état vide expliqué)
  assert.deepEqual(c.widgets.map((w) => w.base), D.schemas.accueil_defaut);
  assert.ok(c.widgets.every((w) => w.projet === null));
  assert.deepEqual(Object.keys(c.modules).filter((m) => c.modules[m].actif), ['cerveau']);
});

test('projet, export sans secret, import identique', () => {
  let c = configVide(), p;
  [c, p] = ajouter(c, 'projets', { nom: 'Étude' });
  [c] = ajouter(c, 'services', { nom: 'S', type: 'csv', contenu: 'a,b\n1,2', projet: p });
  const doc = JSON.parse(JSON.stringify(exporter(c)));
  const [c2, e] = importer(doc, validerConfig);
  assert.deepEqual(e, []);
  assert.deepEqual(exporter(c2), doc);
  assert.equal(supprimerProjet(c, p)[1][0].code, 'confirmation');
});

test('palette : contraste 4,5 minimum, correction proposée', () => {
  const app = configVide().reglages.apparence;
  assert.deepEqual(verifierPalette(app), []);
  const e = verifierPalette({ ...app, palette_accent: '#0a0f16' });
  assert.equal(e[0].code, 'contraste');
  assert.ok(contraste(e[0].params.propose, app.palette_fond) >= 4.5);
});

test('traitement : vrai lecteur de texte, PDF rangé sans faux contenu', () => {
  const tr = { etapes: ['extraire', 'verifier', 'valider', 'ranger'], seuil: 0.8, dossier: 'Rangé' };
  const r = executer(tr, { nom: 'cours_fictif.txt', contenu: donnee('cours_fictif.txt') }, { date: '2026-01-05', projet: 'P' }, t);
  assert.equal(r.couverture, 1);
  assert.deepEqual(r.douteux, []);
  const p = executer(tr, { nom: 'document_fictif.pdf', contenu: donnee('document_fictif.pdf') }, {}, t);
  assert.deepEqual([p.statut, p.raison, p.note], ['non_lu', 'lecture_indisponible', null]);
});

test('planificateur : séances de 60 min dans les blocs', () => {
  const blocs = lireIcs(donnee('agenda_fictif.ics'));
  const plan = planifier([{ id: 'r', nom: 'S', duree: 60, frequence: 3, jours: ['lun', 'mar', 'mer', 'jeu', 'ven'], priorite: 2, charge_max: 120 }], blocs, [], '2026-01-05');
  assert.equal(plan.length, 3);
});

test('conversation et verrous', () => {
  assert.equal(reconnaitre('Crée un projet').id, 'creer_projet');
  for (const v of VERROUS) assert.equal(autoriser(v, 'ia', true)[0], false);
});
