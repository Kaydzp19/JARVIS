// Tests croisés : le moteur JavaScript (demo/moteur) doit donner EXACTEMENT les mêmes résultats
// que le moteur Python (noyau/regions) sur le même jeu de données (tests_croises/*.json).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as C from '../moteur/commun.js';
import * as L from '../moteur/langage.js';
import * as N from '../moteur/neocortex.js';
import * as A from '../moteur/amygdale.js';
import * as T from '../moteur/thalamus.js';
import * as M from '../moteur/memoire.js';
import * as G from '../moteur/ganglions.js';
import * as P from '../moteur/prefrontal.js';
import * as CV from '../moteur/cervelet.js';
import * as H from '../moteur/hippocampe.js';
import * as R from '../moteur/reve.js';
import * as O from '../moteur/orchestrateur.js';
import * as DG from '../moteur/digestion.js';
import * as TO from '../moteur/ton.js';
import * as BR from '../moteur/briefing.js';

const dossier = fileURLToPath(new URL('../../tests_croises/', import.meta.url));
const cas = JSON.parse(readFileSync(dossier + 'cas.json', 'utf8'));
const attendus = JSON.parse(readFileSync(dossier + 'attendus.json', 'utf8'));
const json = (x) => JSON.parse(JSON.stringify(x));
import * as VO from '../moteur/vocabulaire.js';
VO.charger(JSON.parse(readFileSync(new URL('../donnees/vocabulaire.json', import.meta.url), 'utf8')));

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

const AUJ = cas.aujourd_hui, NOTES = cas.notes, m = new L.FauxModele();
const vecs = N.vecteurs(NOTES, m), syn = N.synapsesDeDepart(NOTES), imp = A.importances(NOTES, AUJ);
const verifier = (nom, calcule) => test(nom, () => egal(json(calcule), attendus[nom], nom));

test('réglages identiques', () => egal(C.REGLAGES, attendus.reglages, 'reglages'));

verifier('langage', {
  mots: ['Les prix des boissons, à 2,50 € !', 'Œuvre déjà-vu, ÉTÉ', 'Programme débutant : trois séances', ''].map(L.mots),
  vecteur: ['prix des mugs', 'séances de course'].map((t) => m.vecteur(t)),
  cosinus: [[1, 2], [1, 3], [8, 9], [2, 10]].map(([a, b]) => L.cosinus(vecs[a], vecs[b])),
  fnv1a: ['', 'café', 'Atelier|2027-03-15', 'm:prix'].map(C.fnv1a),
  hasard: [1, 42, 123456789].map((g) => { const h = new C.Hasard(g); return [0, 1, 2, 3, 4].map(() => h.suivant()); }),
  jetons: ['', 'abcd', 'abcde'].map(L.jetons),
});

verifier('neocortex', {
  synapses: syn, entre_projets: N.synapsesEntreProjets(NOTES, syn),
  traces: cas.requetes.map(([p, q]) => N.solliciter(NOTES, q, syn, m, p, imp, undefined, vecs)),
  traces_sans_amygdale: cas.requetes.slice(0, 1).map(([p, q]) => N.solliciter(NOTES, q, syn, m, p, imp, { amygdale: false }, vecs)),
});

{
  const [apres, bilan] = N.nuit(syn, [[1, 2], [4, 3]], imp);
  const [unSens] = N.nuit(syn, [[1, 2], [4, 3]], imp, { deux_sens: false });
  const epingle = syn.map((s) => ({ ...s, epinglee: s.id === 1 }));
  const [, hist] = N.simulerNuits(epingle, 90, { 0: [[1, 2]], 5: [[8, 9]] }, imp, { oubli: 0.02 });
  const [, hist1] = N.simulerNuits(syn, 90, {}, {}, { oubli: 0.01 });
  verifier('plasticite', { apres, bilan, un_sens: unSens, historique_2pc: hist, historique_1pc: hist1 });
}

verifier('amygdale', {
  importances: imp, facteurs: NOTES.map((n) => A.importance(n, AUJ, n.id % 6)), top: A.top(NOTES, AUJ, 3),
  reglee: A.importances(NOTES, AUJ, null, { facteur_enjeu: 3, facteur_urgence: 0 }),
});

verifier('thalamus', Object.fromEntries([0.0, 0.5, 1.0].map((sev) => [sev === 0 ? '0.0' : sev === 1 ? '1.0' : '0.5',
  cas.elements.map((e) => T.verdict(e, NOTES.filter((n) => n.projet === 'Atelier'), m, { severite_thalamus: sev }, vecs))])));

{
  const conv = [['retenir', 'a'], ['retenir', 'b'], ['rappeler', 'a'], ['retenir', 'c'], ['retenir', 'd'], ['retenir', 'e'],
    ['retenir', 'f'], ['rappeler', 'b'], ['rappeler', 'c'], ['retenir', 'g'], ['rappeler', 'a']];
  let etat = M.vide(); const pas = [];
  for (const [geste, cle] of conv) {
    let oublies, autre;
    [etat, oublies] = M.tour(etat);
    if (geste === 'retenir') [etat, autre] = M.retenir(etat, cle, cle.toUpperCase());
    else [etat, autre] = M.rappeler(etat, cle);
    pas.push({ etat, oublies, autre });
  }
  verifier('memoire', { pas, simulations: Object.fromEntries([3, 5, 9].map((c) => [String(c), M.simuler(conv, c)])) });
}

{
  let scores = {};
  for (const [t, k, ok] of [['resume', 3, false], ['resume', 3, false], ['resume', 5, true], ['resume', 5, true], ['chercher', 1, true]])
    scores = G.apprendre(scores, t, k, ok);
  const choix = cas.fiches.map(([f, b]) => G.choisir(f, b));
  verifier('ganglions', {
    choix, escalade: choix.map((c) => (c.niveau ? G.escalader(c) : null)), scores,
    appris: cas.fiches.slice(1, 3).map(([f, b]) => G.choisir(f, b, scores)),
    sans_apprentissage: G.choisir(cas.fiches[1][0], {}, scores, { apprentissage_routeur: false }),
    contexte: G.contexte([1, 2, 3, 4], 2, { 1: 800, 2: 900, 3: 400, 4: 100 }),
    paliers: [0.0, 0.49, 0.5, 0.8, 0.99, 1.0, 1.2].map(G.palier),
    depenses: [[4.9, 10000], [7.9, 10000], [9.95, 10000], [1.0, 100]].map(([a, j]) => G.depense({ api_eur: a }, 6, j)),
  });
}

verifier('prefrontal', {
  fiches: [['Où en est le budget ?', 300], ['Compare les deux fournisseurs', 2000], ['Résume le projet', 8000],
    ['Planifie ma semaine', 100], ['Rédige un brouillon de mail', 40000], ['Que dit la note banque ?', 100],
    ['Rédige le rapport annuel', 90000]].map(([d, j]) => P.fiche(d, 'Atelier', d.includes('banque') ? [NOTES[5]] : [], j)),
  garde: Object.fromEntries([1, 2, 3, 4].map((n) => [String(n), cas.actions.map((a) => P.garde(a, { autonomie: n }))])),
  quota_epuise: P.garde(cas.actions[2], { autonomie: 2 }, 0),
  contrat: P.contrat(P.fiche('Compare les deux fournisseurs', 'Atelier'), 3, [1, 3]),
});

{
  const hist = [['trier mails', true], ['trier mails', true], ['résumer', true], ['trier mails', true], ['résumer', false],
    ['résumer', true], ['résumer', true], ['trier mails', true]].map(([action, reussi]) => ({ action, reussi }));
  verifier('cervelet', Object.fromEntries([2, 3, 4].map((s) => [String(s), CV.routines(hist, [], { seuil_routine: s })])));
}

verifier('hippocampe', { recentes: H.recentes(NOTES, AUJ), rejeu: H.rejeu(NOTES, syn, AUJ),
  consolider: H.consolider([{ cle: 'x', rappels: 3 }, { cle: 'y', rappels: 1 }]) });

{
  const rejetees = [{ projet: 'Atelier', a: 2, b: 5, raison: 'déjà essayé l\'an dernier' }];
  verifier('reve', {
    moments: ['23:59', '00:00', '05:44', '05:45', '06:00', '12:00'].map((h) => R.moment(h)),
    candidates: R.candidates(NOTES, syn, vecs, imp, 'Atelier', AUJ, rejetees),
    nuit: R.nuitComplete(NOTES, syn, m, AUJ, [[1, 2]], rejetees, undefined, vecs),
    nuit_une_idee: R.nuitComplete(NOTES, syn, m, AUJ, [], [], { une_idee_par_projet: false, nb_candidates: 3 }, vecs),
  });
}

test('orchestrateur : même journée, mêmes événements', () => {
  const m2 = new L.FauxModele();
  let e = O.etatInitial(cas.notes), evs, cr, bilan;
  const pas = [];
  for (const [d, p, opt] of cas.demandes_journee) { [e, evs, bilan] = O.traiter(e, d, p, m2, AUJ, undefined, opt); pas.push({ evenements: evs, bilan }); }
  [e, evs, cr] = O.dormir(e, m2, AUJ); pas.push({ evenements: evs, bilan: cr });
  const idee = e.propositions.filter((p) => p.acteur === 'agent:reveur')[0];
  [e, evs] = O.decider(e, idee.id, false, 'pas le moment'); pas.push({ evenements: evs });
  [e, evs, cr] = O.dormir(e, m2, '2027-03-16'); pas.push({ evenements: evs, bilan: cr });
  [, evs, bilan] = O.traiter({ ...e, budget: { api_eur: 10.0, abonnement: 0.15 } }, 'Rédige le rapport annuel', 'Coach', m2, AUJ,
    undefined, { pieces_jointes_jetons: 90000 });
  pas.push({ evenements: evs, bilan });
  const final = Object.fromEntries(['budget', 'scores', 'memoire', 'servies', 'journal', 'propositions', 'ecritures_jour',
    'rejetees', 'synapses'].map((k) => [k, e[k]]));
  egal(json({ pas, final }), attendus.orchestrateur, 'orchestrateur');
});

test('digestion du contexte : mêmes notes dérivées, mêmes scores', () => {
  const lire = (f) => JSON.parse(readFileSync(new URL('../donnees/' + f, import.meta.url), 'utf8'));
  const d = lire('demo.json'), c = lire('conversations.json'), m2 = new L.FauxModele();
  const convs = c.conversations.slice(0, 80);
  const vecs = N.vecteurs(d.notes, m2);
  const calcule = { digestion: DG.digerer(convs, d.notes, d.synapses, m2),
    etapes: DG.mesurerEtapes(convs, d.notes, d.synapses, c.questions, m2, d.aujourd_hui),
    reconsolider: d.notes.slice(0, 40).map((n) => DG.reconsolider(n, d.aujourd_hui)),
    reflexion: DG.reflexionJour(d.notes, d.synapses, vecs, 12), reflexion_trop_tot: DG.reflexionJour(d.notes, d.synapses, vecs, 3),
    phrases: DG.phrases('Bonjour. Le prix est 16 € ! Vraiment ? Oui... fin'),
    entites: DG.entites('Le testeur Basile a vu le 15 janvier à 7 h 30 un taux de 54 % chez Colibri Express.') };
  egal(json(calcule), attendus.digestion, 'digestion');
});

test('ton : même vouvoiement « Monsieur », mêmes phrases', () => {
  const T = ["Tu peux l'ouvrir toi-même dans l'éditeur local.", "J'ai retenu 3 note(s) dans « Atelier » : Prix, Budget.", 'Il fait 12 °C.',
    'Ton budget est à 3 € ; tes notes et ta liste sont à jour.', 'NSI : contrôle jeudi.', 'Monsieur est servi.', '', "Tu as raison, t'inquiète.",
    "Une étude de l'équipe : tuteur, tutu, tonton."];
  const res = { habille: T.map((t) => ['monsieur', 'tutoiement', 'autre'].map((x) => TO.habiller(t, x))),
    phrases: Object.keys(TO.PHRASES).sort().flatMap((c) => TO.TONS.flatMap((x) => ['a', 'b', 'c'].map((g) => TO.phrase(c, x, g, { quoi: 'Le service ne répond pas', sujet: 'Maths', minutes: 30 })))) };
  egal(json(res), attendus.ton, 'ton');
});

test('santé et sommeil : mêmes récupérations, même forme, même fenêtre du rêve', async () => {
  const S = await import('../moteur/sante.js'), Z = await import('../moteur/sommeil.js');
  const d = JSON.parse(readFileSync(new URL('../donnees/sante.json', import.meta.url), 'utf8'));
  const res = { recup: [], forme: [], seance: [] };
  for (let k = 4; k <= d.jours.length; k++) {
    const j = d.jours.slice(0, k), rec = S.recuperation(d.seances, j, j[j.length - 1].date + 'T07:30');
    res.recup.push(rec); res.forme.push(S.formeDuJour(j)); res.seance.push(S.seanceDuJour(rec, { jambes: '2026-11-28', pectoraux: '2026-11-25' }));
  }
  res.repos = S.seanceDuJour(Object.fromEntries(S.GROUPES.map((g) => [g, 50])), {});
  res.vide = S.formeDuJour([]);
  res.progression = S.progression(d.seances);
  const m = [...d.marqueurs, { type: 'x' }, { type: 'coucher', quand: 'court' }, 'texte'].map(Z.lireMarqueur);
  res.marqueurs = m;
  res.en_sommeil = Array.from({ length: m.length + 1 }, (_, i) => Z.enSommeil(m.slice(0, i)));
  res.habitudes = Z.habitudes(m);
  res.fenetre = Z.fenetreReve(m);
  res.fenetre_tard = Z.fenetreReve([{ type: 'coucher', quand: '2026-11-30T01:20' }, { type: 'reveil', quand: '2026-11-30T06:00' }]);
  res.fenetre_vide = Z.fenetreReve([]);
  res.creneaux = Z.creneauxSommeil(m, ['2026-11-30', '2026-12-31']);
  res.notifier = Array.from({ length: m.length + 1 }, (_, i) => Z.notifierMaintenant('urgent', m.slice(0, i)));
  egal(json(res), attendus.sante_sommeil, 'sante_sommeil');
});

test('vocabulaire simple : mêmes remplacements', () => {
  const T = ['La note est en quarantaine.', '151 neurones · 87 synapses', 'Quarantaine : 3 éléments', 'Le MCP distant et ses jetons',
    "Garde d'écriture : niveau 5", 'THALAMUS', "Le routeur choisit ; l'orchestrateur décide.", 'Synapses consolidées cette nuit',
    'autonomie 4 : hors _jarvis/', 'Un vecteur est un segment orienté.', 'neuronesque', ''];
  egal(json({ simple: T.map(VO.simplifier), restants: T.map(VO.motsTechniques) }), attendus.vocabulaire, 'vocabulaire');
});
