// Tests croisés Python / JavaScript du projet Révisions (déplacés de demo/tests/croises.test.mjs, sans changement) :
// python3 -m projets.revisions.tests.croises écrit les attendus ; ce test recalcule tout avec les jumeaux JS du projet.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as L from '../../../moteur/langage.js';
import * as BR from '../../../moteur/briefing.js';
import * as TO from '../../../moteur/ton.js';
import * as DP from '../moteur/depot.js';
import * as SE from '../moteur/seance.js';
import * as PL from '../moteur/planif.js';
import * as PN from '../moteur/pronote.js';
import * as AT from '../moteur/atelier.js';
import * as CP from '../moteur/copies.js';
import * as BRR from '../moteur/briefing_revisions.js';
import * as RR from '../moteur/reve_revisions.js';
import * as RV from '../moteur/reviseur.js';

const attendus = JSON.parse(readFileSync(new URL('../../../../projets/revisions/tests/attendus_croises.json', import.meta.url), 'utf8'));
const json = (x) => JSON.parse(JSON.stringify(x));
function egal(a, b, chemin = '') {
  if (typeof a === 'number' && typeof b === 'number') {
    assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b)), `${chemin} : ${a} ≠ ${b}`);
  } else if (Array.isArray(a) || Array.isArray(b)) {
    assert.ok(Array.isArray(a) && Array.isArray(b), `${chemin} : liste attendue`);
    assert.equal(a.length, b.length, `${chemin} : longueur`);
    a.forEach((x, i) => egal(x, b[i], `${chemin}[${i}]`));
  } else if (a && b && typeof a === 'object' && typeof b === 'object') {
    assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort(), `${chemin} : clés`);
    for (const k of Object.keys(a)) egal(a[k], b[k], `${chemin}.${k}`);
  } else assert.equal(a, b, chemin);
}

test('dépôt de documents : mêmes lectures, mêmes transcriptions, même couverture', () => {
  const lire = (f) => JSON.parse(readFileSync(new URL('../donnees/depot/' + f, import.meta.url), 'utf8'));
  const noms = ['cours-photosynthese.pdf', 'cours-photosynthese-enregistrement.m4a', 'capture-schema-chloroplaste.png', 'photo-cahier-p1.jpg'];
  const docs = noms.map((n) => lire(n + '.json')), dico = lire('dictionnaire_exemple.json');
  const res = {};
  for (const [cas, r] of [['tous', {}], ...DP.LEVIERS.map((k) => [`sans_${k}`, { [k]: false }])]) {
    const autres = [], sortie = [];
    for (const doc of docs.slice().sort((a, b) => DP.ORDRE_TYPES[a.type] - DP.ORDRE_TYPES[b.type])) {
      const ctx = DP.contexteLecture(doc, ['La photosynthèse', 'Biologie cellule respiration'], autres, dico);
      const lec = DP.lireDocument(doc, ctx, r, false, true);
      autres.push(DP.texteLu(lec));
      const segs = DP.transcrire(doc, lec), rs = DP.restructurer(doc, segs, ['Cellule végétale'], r);
      sortie.push({ mesure: DP.mesureLecture(lec), couverture: DP.couverture(segs, rs),
        ...(cas === 'tous' ? { md_t: DP.mdTranscription(doc, segs, DP.titreRestructure(doc)), md_r: DP.mdRestructure(doc, rs, segs), cartes: DP.cartes(doc, rs) } : {}) });
    }
    res[cas] = sortie;
  }
  const avant = res.tous[3].md_t, apres = avant.replace('ds les chloroplastes', 'dans les chloroplastes');
  const diffs = DP.differences(avant, apres);
  res.correction = { diffs, apprises: DP.correctionsApprises(diffs), revisions: [[1, true], [2.5, true], [6.25, true], [15.62, false]].map(([s, ok]) => DP.prochaineRevision(s, ok)) };
  egal(json(res), attendus.depot, 'depot');
});

test('séance : mêmes notes de séance, mêmes validations, même couverture', () => {
  const c = JSON.parse(readFileSync(new URL('../donnees/revisions/coffre.json', import.meta.url), 'utf8')).fichiers;
  const SEANCES = [['Mathématiques', 'Second degré', null], ['NSI', 'Listes et boucles', null],
    ['Enseignement scientifique', 'bilan radiatif', { date: '04/12/2026', type: 'devoir surveillé' }], ['Anglais', 'present perfect', { date: '03/12/2026', type: null }],
    ['Histoire-Géographie', 'Révolution française', null], ['Français', 'le roman et le récit', null], ['Mathématiques', 'la photosynthèse', null]];
  const pick = (r, ks) => Object.fromEntries(ks.map((k) => [k, r[k] ?? null]));
  const res = { notes: [], defauts: [], demandes: [], matieres: [] };
  for (const [mat, chap, ctrl] of SEANCES) {
    const r = SE.preparer(SE.construireDemande(chap, '01/12/2026', ctrl, SE.chapitresExistants(c, mat)), mat, c);
    res.notes.push(pick(r, ['statut', 'titre', 'note', 'couverture', 'incertitudes', 'regenerations', 'cartes', 'verifications', 'message']));
  }
  for (const dft of ['quiz_7', 'lien_inexistant', 'callout_sans_chevron', 'titre_deux_points', 'bareme_19', 'citation', 'omission']) {
    const r = SE.preparer(SE.construireDemande('Second degré', '01/12/2026', null, SE.chapitresExistants(c, 'Mathématiques')), 'Mathématiques', c, [], null, [dft]);
    res.defauts.push(pick(r, ['statut', 'regenerations', 'couverture', 'note']));
  }
  for (const m of ['Je veux réviser : Second degré | Date : 01/12/2026 | Contrôle 04/12/2026 : DS | Chapitres existants : [[13 │ 10 - Dérivation]]',
    'je VEUX reviser le roman', "Peux-tu m'aider ?", 'Je veux réviser : x | Contrôle 05/12/2026']) res.demandes.push(SE.analyserDemande(m));
  for (const n of ['MATHEMATIQUES', 'Maths', 'NUMERIQUE SC.INFORM.', 'ENSEIGN.SCIENTIFIQUE', 'ANGLAIS LV1', 'HISTOIRE-GEOGRAPHIE', 'FRANCAIS', 'PHILOSOPHIE']) {
    res.matieres.push(SE.rapprocherMatiere(n, ['Mathématiques', 'NSI', 'Enseignement scientifique', 'Anglais', 'Histoire-Géographie', 'Français']));
  }
  egal(json(res), attendus.seance, 'seance');
});

test('planif : mêmes plans, mêmes différences, mêmes opérations de calendrier', () => {
  const lire = (n) => JSON.parse(readFileSync(new URL('../donnees/revisions/' + n, import.meta.url), 'utf8'));
  const pr = lire('pronote.json'), ag = lire('agenda.json'), co = lire('coffre.json').fichiers;
  const noms = Object.fromEntries(ag.calendriers.map((c) => [c.id, c.nom]));
  const ev = ag.evenements.map((e) => ({ ...e, calendrier_nom: noms[e.calendrier] }));
  const doss = [...new Set(co.filter((f) => f.chemin.includes('/')).map((f) => f.chemin.split('/')[0]))].sort();
  const ex = Object.fromEntries(doss.map((d) => [d, SE.chapitresExistants(co, d)]));
  const t0 = '2026-11-30T07:00';
  const stage = [{ uid: 'sport-x', calendrier: 'cal-sport', calendrier_nom: 'Sport', debut: '2026-12-01T15:00', fin: '2026-12-01T18:00', titre: 'Stage', disponibilite: 'occupé', journee: false }];
  const res = {};
  const p1 = PL.planifier(pr, ev, doss, ex, [], t0);
  res.p1 = p1;
  res.stable = PL.planifier(pr, ev, doss, ex, [], t0, null, p1).differences;
  const p2 = PL.planifier(pr, ev.concat(stage), doss, ex, [], t0, null, p1);
  res.p2 = p2;
  res.p2_sans_stabilite = PL.planifier(pr, ev.concat(stage), doss, ex, [], t0, { stabilite: false }, p1).differences;
  res.autonomie = [1, 2, 3, 4].map((n) => PL.planApplique(p1, p2, n));
  const [p1b, h] = PL.enregistrerRetour(p1, [], p1.seances[0].id, false);
  res.rattrapage = PL.planifier(pr, ev, doss, ex, h, '2026-11-30T20:00', null, p1b);
  res.serre = PL.planifier(pr, ev, doss, ex, [], t0, { max_seances_jour: 1, max_minutes_jour: 60, journee_entiere: 'bloquant', poids_oubli: 0.5, calendriers_exclus: ['Famille'], jours_off: [2] });
  res.glisser = [PL.deplacerParToi(p1, p1.seances[3].id, '2026-12-05T10:00'), PL.deplacerParToi(p1, p1.seances[2].id, p1.seances[0].debut.slice(0, 10) + 'T20:30'),
    PL.deplacerParToi(p1, p1.seances.at(-1).id, '2026-12-06T21:40')];
  const dedie = ev.filter((e) => e.calendrier === 'cal-rev');
  const o = PL.operationsCalendrier(p1, {}, dedie, t0, 'cal-rev', 'Révisions');
  const [evts, idx, journal] = PL.appliquerOperations(dedie, {}, o.operations, t0);
  const cible = evts.filter((e) => e.jarvis);
  const bouge = evts.filter((e) => e.uid !== cible[1].uid).map((e) => (e.uid === cible[0].uid ? { ...e, debut: '2026-12-05T10:00', fin: '2026-12-05T11:00' } : e));
  const ch = PL.changementsUtilisateur(idx, bouge);
  const p3 = PL.integrerChangements(p1, ch);
  const p4 = PL.planifier(pr, ev, doss, ex, [], t0, null, p3);
  res.calendrier = { o, evts, idx, journal, rejeu: PL.operationsCalendrier(p1, idx, evts, t0, 'cal-rev', 'Révisions'), ch, p4,
    o4: PL.operationsCalendrier(p4, ch.index, bouge, t0, 'cal-rev', 'Révisions', null, { [p1.seances[2].id]: 'Mathématiques/24 │ 11 - Second degré.md' }),
    ech: PL.operationsCalendrier(p1, {}, dedie, t0, 'cal-rev', 'Révisions', { echeances: true, quota_calendrier: 5 }, null, pr),
    empreinte: [PL.empreinte(ev, ['cal-sport', 'cal-fam']), PL.empreinte(evts, ['cal-rev'])] };
  const e = PL.contenuEvenement(p1.seances[0], 'cal-rev', 'Révisions');
  res.sensible = [e, { ...e, notes: '13/20 et moyenne' }, { ...e, notes: pr.appreciations.MATHEMATIQUES }, { ...e, notes: pr.contenu_cours[0].texte }, { ...e, note_eleve: 13 }]
    .map((x) => PL.controleSensible(x, pr));
  res.dates = ['1970-01-01', '2028-02-29', '2026-12-31'].map((d) => PL.isoJour(PL.jourNum(d))).concat([PL.jourSemaine(PL.jourNum('2026-12-06'))]);
  res.encodage = PL.lienObsidian('Mon coffre é', 'Maths/24 │ 11 - Second degré.md');
  egal(json(res), attendus.planif, 'planif');
});

test('pronote : même normalisation, mêmes changements, même rythme, même rattachement', () => {
  const b = JSON.parse(readFileSync(new URL('../donnees/revisions/pronote.json', import.meta.url), 'utf8'));
  const b2 = JSON.parse(JSON.stringify(b));
  b2.evaluations.push({ id: 'ev4', matiere: 'NUMERIQUE SC.INFORM.', date: '2026-12-08', coefficient: 1, libelle: 'Interro', type: null, chapitres: [] });
  b2.edt[0].statut = 'annulé';
  b2.devoirs = b2.devoirs.slice(1);
  b2.notes.push({ ...b2.notes[0], date: '2026-11-28', note: 7.5 });
  b2.appreciations.MATHEMATIQUES = 'Bien.';
  b2.informations = [];
  const n1 = PN.normaliser(b), n2 = PN.normaliser(b2), d = PN.differences(n1, n2);
  const doss = ['Mathématiques', 'NSI', 'Enseignement scientifique', 'Anglais', 'Histoire-Géographie', 'Français'];
  let e = {}; const rythme = [];
  for (const [t, raison, ok] of [['2026-11-30T07:00', 'rythme', true], ['2026-11-30T08:00', 'rythme', null], ['2026-11-30T07:05', 'manuel', null],
    ['2026-11-30T07:30', 'avant_seance', true], ['2026-11-30T10:31', 'rythme', false], ['2026-11-30T10:35', 'manuel', null],
    ['2026-11-30T10:41', 'manuel', false], ['2026-11-30T10:52', 'manuel', false], ['2026-11-30T11:00', 'manuel', null], ['2026-11-30T11:12', 'rythme', true]]) {
    rythme.push(PN.autorise(e, t, raison));
    if (ok !== null) e = PN.apresTentative(e, t, ok);
    rythme.push({ ...e });
  }
  const res = { n1, d, replan: PN.aReplanifier(d), compte: PN.compter(d), vide: PN.differences({}, n1).slice(0, 5),
    rattache: b.pieces_jointes.map((x) => PN.rattacher('pieces_jointes', x, doss, b.contenu_cours))
      .concat(b.contenu_cours.map((x) => PN.rattacher('contenu_cours', x, doss, b.contenu_cours)))
      .concat(b.devoirs.map((x) => PN.rattacher('devoirs', x, doss, b.contenu_cours)))
      .concat([PN.rattacher('pieces_jointes', { matiere: 'PHILOSOPHIE', date: '2026-11-30', nom: 'x.pdf' }, doss, b.contenu_cours)]),
    rythme, recul: [0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => PN.recul(k)),
    canon: [PN.canon({ b: [1, 2.5, null, true], a: 'é' + String.fromCharCode(34, 92, 10, 1), c: { z: 12.0, y: -3 } }), PN.empreinte(b.notes[0])] };
  egal(json(res), attendus.pronote, 'pronote');
});

test('atelier : mêmes passages, mêmes réponses citées, mêmes refus, mêmes résumés', () => {
  const c = JSON.parse(readFileSync(new URL('../donnees/revisions/coffre.json', import.meta.url), 'utf8')).fichiers;
  const ps = AT.passages(c);
  const chap = [['Second degré', 'Mathématiques'], ['La Révolution française', 'Histoire-Géographie'], ['present perfect', 'Anglais'],
    ['bilan radiatif', 'Enseignement scientifique'], ['listes python', 'NSI'], ['le roman et le récit', 'Français']];
  const res = { passages: ps, mesure: AT.mesurer(ps), avant: AT.mesurer(ps, AT.AVANT), anglais: AT.passages(c, 'Anglais', { atelier_poids_non_valide: false }).slice(0, 3),
    questions: AT.QUESTIONS_CONNUES.slice(0, 4).map(([x]) => AT.repondre(x, ps)).concat([AT.repondre(AT.HORS_COURS[1], ps), AT.repondre('', ps)]) };
  for (const [nom, m] of chap) res[nom] = { resume: AT.resume(nom, ps, m), plan: AT.plan(nom, ps, m), frise: AT.frise(nom, ps, m), glossaire: AT.glossaire(nom, ps, m),
    fiche: AT.fiche(nom, ps, m), quiz: AT.quiz(nom, ps, m), carte: AT.carteMentale(nom, ps, m), dix: AT.dixAns(nom, ps, m), audio: AT.scriptAudio(nom, ps, m, { atelier_audio: true }) };
  res.comparer = AT.comparer('Second degré', 'Fonctions de référence', ps, 'Mathématiques');
  res.comparer2 = AT.comparer('present perfect', 'Les Temps du Passé', ps, 'Anglais');
  res.audio_off = AT.scriptAudio('Second degré', ps);
  egal(json(res), attendus.atelier, 'atelier');
});

test('copies : mêmes corrigés, mêmes verdicts', () => {
  const c = JSON.parse(readFileSync(new URL('../donnees/revisions/coffre.json', import.meta.url), 'utf8')).fichiers;
  const note = SE.preparer(SE.construireDemande('Second degré', '01/12/2026', null, SE.chapitresExistants(c, 'Mathématiques')), 'Mathématiques', c).note;
  const COPIES = [[{ texte: "Ex 1 : polynôme du second degré, forme canonique d'une fonction", confiance: 0.9 }, { texte: 'Ex 2 : Δ = 16, racines 4 et 8', confiance: 0.92 },
    { texte: 'Ex 3 : je ne sais pas', confiance: 0.95 }], [{ texte: 'Exercice 2) delta = 15 ; x = 3', confiance: 0.88 }, { texte: 'Ex 4 : discriminant canonique', confiance: 0.5 }], []];
  egal(json({ corriges: CP.corriges(note), copies: COPIES.map((x) => CP.corriger(note, x)) }), attendus.copies, 'copies');
});

test('nuit des révisions : même rêve, mêmes briefings', () => {
  const lire = (n) => JSON.parse(readFileSync(new URL('../donnees/revisions/' + n, import.meta.url), 'utf8'));
  const c = lire('coffre.json').fichiers, pr = lire('pronote.json');
  const MAT = { MATHEMATIQUES: 'Mathématiques', 'NUMERIQUE SC.INFORM.': 'NSI', 'ENSEIGN.SCIENTIFIQUE': 'Enseignement scientifique', 'ANGLAIS LV1': 'Anglais', 'HISTOIRE-GEOGRAPHIE': 'Histoire-Géographie', FRANCAIS: 'Français' };
  const h = [{ matiere: 'Mathématiques', chapitre: 'Second degré', fait: false, date: '2026-11-29' }, { matiere: 'Anglais', chapitre: 'Present Perfect', fait: true, ressenti: 'difficile', date: '2026-11-29' }];
  const plan = { seances: [{ id: 'a', debut: '2026-12-01T17:00', statut: 'prevue' }, { id: 'b', debut: '2026-12-01T18:00', statut: 'faite' }] };
  const E = [{ date: '2026-12-01', agenda: [{ debut: '2026-12-01T18:00', titre: 'Entraînement' }, { debut: '2026-12-01T08:00', titre: 'Cours' }],
    seances: [{ debut: '2026-12-01T17:00', matiere: 'Maths', type: 'complete' }], controles: [{ matiere: 'Anglais', dans_jours: 2 }, { matiere: 'Maths', dans_jours: 1 }, { matiere: 'Histoire', dans_jours: 8 }],
    alertes: ['⚠ 1 copie en conflit'], a_valider: 2, a_relire: 3, idees: [{ projet: 'Atelier', idee: 'relier prix et budget' }], forme: { texte: 'Sommeil 7 h 10, forme correcte.' }, veille: [{ theme: 'IA', titre: 'x' }] },
  { date: '2026-12-05' }];
  egal(json({ reve: RR.rever(plan, h, c, pr, MAT, '2026-12-01'), briefings: E.flatMap((e) => ['monsieur', 'tutoiement'].map((t) => BR.construire(BRR.entree(e), t))) }), attendus.nuit_revisions, 'nuit_revisions');
});


test('reviseur : même file, même nuit, même classement, même note du chapitre, même validation', () => {
  const lire = (f) => JSON.parse(readFileSync(new URL('../donnees/depot/' + f, import.meta.url), 'utf8'));
  const noms = ['cours-photosynthese.pdf', 'cours-photosynthese-enregistrement.m4a', 'capture-schema-chloroplaste.png', 'photo-cahier-p1.jpg'];
  const dico = lire('dictionnaire_exemple.json'), docs = [], autres = [];
  for (const n of noms) {
    const doc = lire(n + '.json');
    const lec = DP.lireDocument(doc, DP.contexteLecture(doc, ['La photosynthèse'], autres, dico), {}, false, true);
    autres.push(DP.texteLu(lec));
    docs.push({ nom: doc.nom, segs: DP.transcrire(doc, lec) });
  }
  const MAT = { Biologie: ['photosynthèse', 'chloroplaste', 'cellule', 'lumière'], Histoire: ['guerre', 'révolution', 'roi'], Anglais: ['the', 'present', 'perfect'] };
  const CHA = { Biologie: ['La photosynthèse', 'La respiration cellulaire'], Anglais: ['Present perfect'] };
  const LANG = ['La photosynthèse est la fabrication de matière par la plante.', 'The present perfect is used with have.',
    'El agua es necesaria para la vida.', 'Die Zelle ist die kleinste Einheit des Lebens.', '', '12 = 3 × 4'];
  let file = [];
  for (const [chemin, h, voie, quand] of [['Biologie/00_Depot/photo-cahier-p1.jpg', 'a', 'matiere', '2026-12-01T18:00'],
    ['depot/cours.pdf', 'b', 'general', '2026-12-01T17:00'], ['capture.png', 'c', 'page', '2026-12-01T19:00'],
    ['depot/autre.pdf', 'b', 'general', '2026-12-01T20:00'], ['Anglais/00_Depot/oral.m4a', 'd', 'matiere', '2026-12-01T17:00']]) {
    [file] = RV.ajouter(file, RV.entree(chemin, h.repeat(64), voie, quand));
  }
  const tours = Object.fromEntries(['2026-12-01T20:00', '2026-12-02T00:00', '2026-12-02T05:44', '2026-12-02T05:45'].map((t) => [t, RV.aTraiter(file, t)]));
  tours.force = RV.aTraiter(file, '2026-12-01T20:00', { reviseur_par_tour: 2 }, true);
  file = RV.passer(file, 'dddddddddddd', 'traite', '2026-12-02T01:00', { dossier: 'Anglais/' });
  const textes = docs.map((d) => d.segs.map((s) => s.brut).join(' '));
  const classes = file.flatMap((e) => [textes[0], "rien d'utile ici"].map((x) => RV.classer(e, x, MAT, CHA)));
  const note = RV.restructurerChapitre('Biologie', 'La photosynthèse', docs);
  const propre = docs[0].segs.map((s) => ({ ...s, incertitudes: [], confiance: 0.85 }));
  let fc = RV.passer(RV.passer(file, 'bbbbbbbbbbbb', 'traite', '2026-11-01T01:00'), 'aaaaaaaaaaaa', 'traite', '2026-11-20T01:00');
  fc = fc.map((e) => (e.id === 'bbbbbbbbbbbb' ? { ...e, type: 'photo' } : e));
  const compression = Object.fromEntries(['2026-11-25T08:00', '2026-12-01T08:00', '2026-12-20T08:00'].map((j) => [j, RV.planCompression(fc, j)]));
  compression.pdf = RV.planCompression(fc.map((e) => ({ ...e, type: 'pdf' })), '2026-12-20T08:00', { compression_pdf: true });
  compression.verif = [[400, [10, 20]], [1200, [10, 20]], [400, [5, 10]]].map(([t, dims]) => RV.verifierCompression({ taille: 1000, type: 'photo', dimensions: [10, 20], duree: null },
    { taille: t, type: 'photo', dimensions: dims, duree: null }));
  const nommage = [];
  for (const ty of ['cours', 'transcription', 'seance']) for (const ctx of [{ chapitre: 'La photosynthèse', fichier: 'photo:1.jpg', date: '2026-12-02', numero: 3 }, { chapitre: 'Les « Lumières » ?', fichier: 'sans-extension' }])
    for (const r of [{}, { nommage_notes: 'numerote' }, { nommage_modeles: { cours: '{matiere}/{chapitre} (cours)' }, nommage_notes: 'x' }]) nommage.push(RV.nommer(ty, ctx, r));
  const calcule = { file, tours, langues: LANG.concat(textes).map(RV.langue), fidelite: docs.map((d) => RV.fidelite(d.segs)), classes, note,
    couverture: RV.couvertureChapitre(docs, note), md: RV.mdChapitre(note),
    un_fichier: RV.mdChapitre(RV.restructurerChapitre('Biologie', 'Schéma', docs.slice(2, 3))),
    validations: [propre, docs[3].segs, docs[0].segs].flatMap((s) => [{}, { reviseur_validation: 'strict' }, { reviseur_validation: 'aucune' }, { reviseur_seuil_minimum: 0.9 }]
      .map((r) => RV.validation(s, r))),
    a_relire: RV.aRelire(docs), compression, nommage,
    seances: [20, 60, 90].map((d) => RV.seanceDepuisSources(note, d, '2026-12-02')) };
  egal(json(calcule), attendus.reviseur, 'reviseur');
});
test('créneaux : même remplissage du calendrier de révisions existant, mêmes réorganisations expliquées', async () => {
  const C = await import('../moteur/creneaux.js');
  const lire = (n) => JSON.parse(readFileSync(new URL('../donnees/eleve/' + n, import.meta.url), 'utf8'));
  const pr = lire('pronote.json'), ag = lire('agenda.json'), profils = lire('profils.json').profils;
  const noms = Object.fromEntries(ag.calendriers.map((c) => [c.id, c.nom]));
  const ev = ag.evenements.map((e) => ({ ...e, calendrier_nom: noms[e.calendrier] }));
  const t = '2026-11-30T07:00';
  const hist = [{ matiere: 'Mathématiques', chapitre: 'Dérivation', fait: true, ressenti: 'difficile', date: '2026-11-28' },
    { matiere: 'Espagnol', chapitre: 'El pretérito indefinido', fait: true, ressenti: 'facile', date: '2026-11-27' }];
  const b = C.besoins(pr, profils, hist, t.slice(0, 10));
  const cr = C.creneauxRevision(ev, 'Révisions', t, [['2026-12-01T22:30', '2026-12-02T07:00']]);
  const p1 = C.remplir(cr, b, profils, pr, t);
  const cal = ev.filter((e) => e.calendrier_nom === 'Révisions');
  const o1 = C.operations(p1.affectations, cal, {}, 'Révisions'), cal2 = C.appliquer(cal, o1.operations);
  const res = { besoins: b.slice(0, 12), plan: p1, ops: o1, annuler: C.annulerTout(o1.origines, cal2), seances: [20, 25, 45, 60, 90].map((d) => C.seanceUtile('SVT', 'Photosynthèse', d)) };
  const pr2 = json(pr);
  for (const e of pr2.evaluations) if (e.matiere === 'MATHEMATIQUES') e.date = '2026-12-02';
  pr2.notes.push({ matiere: 'PHYSIQUE-CHIMIE', date: '2026-11-29', note: 6, sur: 20, coefficient: 1 });
  const cr2 = cr.filter((c) => c.uid !== 'rev-02');
  const p2 = C.remplir(cr2, C.besoins(pr2, profils, hist, t.slice(0, 10)), profils, pr2, t, null, null, p1);
  const cz = C.causes(pr, pr2, cr, cr2), o2 = C.operations(p2.affectations, cal2, o1.origines, 'Révisions');
  Object.assign(res, { plan2: p2, causes: cz, lignes: C.expliquer(p1, p2, cz, cr2), ops2: o2,
    stable: C.expliquer(p1, C.remplir(cr, b, profils, pr, t, null, null, p1), {}),
    coefficients: C.besoins(pr, profils, hist, t.slice(0, 10), { coefficients: true }).slice(0, 5) });
  try { C.garde([{ op: 'creer', uid: 'x', calendrier: 'cal-mes-revisions' }], cal); res.garde = 'accepté'; } catch (e) { res.garde = e.message; }
  try { C.garde([{ op: 'remplir', uid: 'sport-2026-11-30', calendrier: 'cal-sport' }], cal); res.garde_autre = 'accepté'; } catch (e) { res.garde_autre = e.message; }
  egal(json(res), attendus.creneaux, 'creneaux');
});

test('cours visuels : mêmes explications, fiches, schémas, cartes mentales, questions et notes Obsidian', async () => {
  const V = await import('../moteur/cours_visuel.js');
  const { readdirSync } = await import('node:fs');
  const dir = new URL('../donnees/eleve/cours/', import.meta.url), res = {};
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
    const c = JSON.parse(readFileSync(new URL(f, dir), 'utf8')), r = V.construire(c.segments, c.matiere, c.chapitre, c.type);
    res[f.replace('.json', '')] = { cours: r, valide: V.valider(r, c.segments), markdown: V.markdown(r) };
  }
  res.incomplet = V.valider(V.construire([{ id: 'x1', texte: 'Un texte sans rien à retenir.', confiance: 1 }], 'SVT', 'Vide'), [{ id: 'x1' }]);
  res.classes = ['Ayer = hier', 'a² + b² = c²', 'Attention : piège', 'Le cycle est une roue.', "Méthode : d'abord"].flatMap((t) => ['scientifique', 'langue'].map((g) => V.classer(t, g)));
  egal(json(res), attendus.cours_visuel, 'cours_visuel');
});

test('progression : même maîtrise, mêmes courbes, mêmes prédictions « prêt à X % »', async () => {
  const C = await import('../moteur/creneaux.js'), P = await import('../moteur/progression.js');
  const lire = (n) => JSON.parse(readFileSync(new URL('../donnees/eleve/' + n, import.meta.url), 'utf8'));
  const pr = lire('pronote.json'), ag = lire('agenda.json'), profils = lire('profils.json').profils, hist = lire('historique.json').seances;
  const noms = Object.fromEntries(ag.calendriers.map((c) => [c.id, c.nom])), ev = ag.evenements.map((e) => ({ ...e, calendrier_nom: noms[e.calendrier] }));
  const t = '2026-11-30T07:00';
  const plan = C.remplir(C.creneauxRevision(ev, 'Révisions', t), C.besoins(pr, profils, hist, t.slice(0, 10)), profils, pr, t);
  const m = P.maitrise(hist, pr.chapitres, t.slice(0, 10)), pd = P.predictions(pr, m, plan.affectations, t.slice(0, 10));
  egal(json({ maitrise: m, courbes: P.courbes(pr), predictions: pd, sans_seance: P.predictions(pr, m, [], t.slice(0, 10)),
    briefing: P.ligneBriefing(pd), notification: P.ligneNotification(pd), vide: [P.ligneBriefing([]), P.ligneNotification([])],
    statuts: [null, 0.2, 0.5, 0.79, 0.8, 1.0].map((x) => P.statut(x)), plan: plan.affectations.map((a) => [a.debut, a.matiere, a.chapitre]) }), attendus.progression, 'progression');
});

test('predictions : mêmes frises, mêmes habitudes, mêmes séances préparées, même Brier, même apprentissage', async () => {
  const P = await import('../moteur/prediction.js');
  const d = JSON.parse(readFileSync(new URL('../donnees/eleve/predictions.json', import.meta.url), 'utf8')), res = {};
  for (const jour of ['2026-11-30', '2026-12-07', '2026-10-01']) {
    const pr = P.predireTout(d, jour), v = P.veriteSemaines(d, jour), appr = P.apprendre({}, pr, v);
    res[jour] = { predictions: pr, verite: v, brier: P.brier(pr, v), reference: P.brierReference(v), verifier: P.verifier(pr, v),
      seances: P.seancesAPreparer(pr, jour), apprises: appr, apres: P.predireTout(d, jour, appr),
      sans_rythme: P.brier(P.predireTout(d, jour, {}, { poids_rythme: 0 }), v) };
  }
  res.mediane = [[], [3], [4, 1], [5, 1, 3], [2, 2, 9, 1]].map(P.mediane);
  egal(json(res), attendus.predictions, 'predictions');
});
