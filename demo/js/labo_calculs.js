// Les expériences du LABORATOIRE : chaque fonction compare « avant » (réglages par défaut) et
// « après » (réglages choisis) sur les données fictives, avec le vrai moteur. Pur : testé dans Node.

import * as A from '../moteur/amygdale.js';
import * as CV from '../moteur/cervelet.js';
import * as DG from '../moteur/digestion.js';
import * as DP from '../moteur/depot.js';
import { creerMonde } from './monde.js';
import * as L from '../moteur/langage.js';
import * as M from '../moteur/memoire.js';
import * as N from '../moteur/neocortex.js';
import * as O from '../moteur/orchestrateur.js';
import * as P from '../moteur/prefrontal.js';
import * as R from '../moteur/reve.js';
import * as T from '../moteur/thalamus.js';
import { Hasard, REGLAGES, graine, reglages } from '../moteur/commun.js';

const modele = new L.FauxModele();
const actives = (syn) => syn.filter((s) => !s.archivee);

/** 1. Épinglage : 90 nuits sans usage ; les 5 synapses les plus fortes sont épinglées (ou non). */
export function epinglage(d, r) {
  const fortes = actives(d.synapses).slice().sort((a, b) => b.poids - a.poids || a.id - b.id).slice(0, 5).map((s) => s.id);
  const serie = (avec) => {
    const syn = d.synapses.map((s) => ({ ...s, epinglee: avec && fortes.includes(s.id) }));
    const [fin, hist] = N.simulerNuits(syn, 90, {}, {}, { ...r, epinglage: avec });
    return { actives: hist.map((h) => h.actives), epinglees: fortes.map((id) => fin.find((s) => s.id === id).poids) };
  };
  return { avant: serie(false), apres: serie(r.epinglage), fortes };
}

/** 2. Renforcement dans un sens ou dans les deux : un groupe de notes sert tous les 3 jours. */
export function sens(d, r) {
  const s0 = actives(d.synapses).find((s) => d.synapses.some((t) => t.a === s.b && t.b === s.a && !t.archivee)) || actives(d.synapses)[0];
  const servies = {};
  for (let k = 0; k < 30; k += 3) servies[k] = [[s0.a, s0.b]];
  const courbe = (deuxSens) => {
    let syn = d.synapses.map((s) => ({ ...s })); const aller = [], retour = [];
    for (let k = 0; k < 30; k++) {
      [syn] = N.nuit(syn, servies[k] || [], {}, { ...r, deux_sens: deuxSens });
      aller.push(syn.find((s) => s.a === s0.a && s.b === s0.b).poids);
      const rt = syn.find((s) => s.a === s0.b && s.b === s0.a); retour.push(rt ? rt.poids : 0);
    }
    return { aller, retour };
  };
  return { synapse: s0, avant: courbe(REGLAGES.deux_sens), apres: courbe(r.deux_sens) };
}

/** 3. Oubli : synapses actives sur 90 nuits sans usage, à 2 % (défaut) et au taux choisi. */
export function oubli(d, r) {
  const s = (taux) => N.simulerNuits(d.synapses.map((x) => ({ ...x })), 90, {}, {}, { ...r, oubli: taux })[1].map((h) => h.actives);
  return { avant: s(REGLAGES.oubli), apres: s(r.oubli) };
}

/** 4. Le rêve : nombre de candidates par projet, une idée par projet ou une seule par matin. */
export function reve(d, r) {
  const vecs = N.vecteurs(d.notes, modele);
  const nuit = (rr) => R.nuitComplete(d.notes, d.synapses, modele, d.aujourd_hui, [], d.rejetees, rr, vecs).compte_rendu;
  const a = nuit(reglages()), b = nuit(r);
  return { avant: { candidates: a.reve.candidates, idees: a.reveil.idees }, apres: { candidates: b.reve.candidates, idees: b.reveil.idees } };
}

/** 5. Amygdale : les notes les plus importantes, et l'effet sur une recherche. */
export function amygdale(d, r, requete = 'Quel prix pour une tasse ?', projet = 'Atelier') {
  const top = (rr) => A.top(d.notes.filter((n) => !n.quarantaine), d.aujourd_hui, 6, undefined, rr).map((x) => ({ id: x.id, titre: x.titre ?? d.notes.find((n) => n.id === x.id).titre, score: x.score ?? x.importance }));
  const retenues = (rr) => {
    const imp = A.importances(d.notes, d.aujourd_hui, undefined, rr);
    return N.solliciter(d.notes, requete, d.synapses, modele, projet, imp, rr).retenues.map((x) => d.notes.find((n) => n.id === x.id).titre);
  };
  return { avant: { top: top(reglages()), retenues: retenues(reglages()) }, apres: { top: top(r), retenues: retenues(r) } };
}

export const ARRIVEES = [
  { source: 'mail', titre: 'Facture du fournisseur d’émail', texte: 'Urgent : facture de la commande d’émail de novembre à régler avant vendredi.', projet: 'Atelier' },
  { source: 'mail', titre: 'Promo flash', texte: 'Gagnez une offre exclusive, cliquez vite pour les soldes du week-end !', projet: 'Atelier' },
  { source: 'veille', titre: 'Article sur les tasses en céramique', texte: 'Le prix des tasses en céramique émaillée et les délais de cuisson chez les artisans.', projet: 'Atelier' },
  { source: 'mail', titre: 'Re : merci', texte: 'ok merci', projet: 'Atelier' },
  { source: 'veille', titre: 'Recette de cuisine', texte: 'Une recette de gâteau au chocolat avec beaucoup de beurre et de sucre.', projet: 'Atelier' },
  { source: 'fichier', titre: 'Notes sur les tote bags', texte: 'Idées de motifs pour les tote bags noirs et naturels, impression chez l’imprimeur textile.', projet: 'Atelier' },
  { source: 'veille', titre: 'Étude sur les lettres d’information', texte: 'Le taux d’ouverture des lettres d’information augmente avec une accroche chiffrée.', projet: 'Veille' },
  { source: 'mail', titre: 'Lecteur : question', texte: 'Un lecteur demande comment calculer le prix de ses bougies avec la TVA.', projet: 'Veille' },
  { source: 'veille', titre: 'Résultats sportifs du week-end', texte: 'Les résultats du championnat de football et les buteurs de la journée.', projet: 'Veille' },
  { source: 'fichier', titre: 'Retour d’un testeur', texte: 'Le rappel d’entraînement est arrivé deux fois hier soir, et le graphique est clair.', projet: 'Coach' },
  { source: 'veille', titre: 'Article sur le fractionné', texte: 'Le fractionné court améliore la vitesse des coureurs débutants en huit semaines.', projet: 'Coach' },
  { source: 'claude', titre: 'Conversation : idées de badges', texte: 'Trois idées de badges pour récompenser la régularité des séances.', projet: 'Coach' },
];

/** 6. Thalamus : verdicts des éléments qui arrivent, selon la sévérité. */
export function thalamus(d, r) {
  const compter = (sev) => {
    const c = { ignorer: 0, archiver: 0, quarantaine: 0, transmettre: 0 }, details = [];
    ARRIVEES.forEach((e) => {
      const v = T.verdict(e, d.notes.filter((n) => n.projet === e.projet && !n.quarantaine), modele, { ...r, severite_thalamus: sev });
      c[v.verdict]++; details.push({ titre: e.titre, verdict: v.verdict, raison: v.raison });
    });
    return { compte: c, details };
  };
  return { avant: compter(REGLAGES.severite_thalamus), apres: compter(r.severite_thalamus),
    courbe: [0, 0.25, 0.5, 0.75, 1].map((s) => ({ severite: s, ...compter(s).compte })) };
}

/** 7. Mémoire de travail : une conversation qui jongle avec 2 à 7 sujets à la fois.
 * Capacité 3 / 5 / 9 ; le déclin (0,7 par tour) limite aussi ce qu'une grande capacité apporte. */
export function memoire(r) {
  const conv = [];
  for (const k of [2, 3, 4, 5, 6, 7]) {
    const sujets = Array.from({ length: k }, (_, i) => `s${k}-${i}`);
    sujets.forEach((x) => conv.push(['retenir', x]));
    for (let tourK = 0; tourK < 2; tourK++) sujets.forEach((x) => conv.push(['rappeler', x]));
  }
  const pour = (c, rr) => ({ capacite: c, ...M.simuler(conv, c, rr) });
  return { capacites: [3, 5, 9].map((c) => pour(c, r)), defaut: [3, 5, 9].map((c) => pour(c, reglages())),
    choisie: r.memoire_capacite, resultat: pour(r.memoire_capacite, r) };
}

/** 8. Routeur : 30 jours de questions ; coût cumulé et escalades, avec ou sans apprentissage. */
export function routeur(d, r, jours = 30) {
  const questions = [['Atelier', 'Compare les fournisseurs', 4], ['Coach', 'Compare les programmes 5 km et 10 km', 4],
    ['Veille', 'Quels sujets pour mardi ?', 1], ['Atelier', 'Rédige le catalogue des produits', 0], ['Coach', 'Résume la bêta', 4]];
  const simuler = (rr) => {
    let e = O.etatInitial(d.notes, d.synapses.map((s) => ({ ...s })), rr);
    const cumul = [], escalades = [], niveaux = {};
    let total = 0, esc = 0;
    for (let j = 0; j < jours; j++) {
      questions.forEach(([p, q, reelle], k) => {
        if ((j + k) % 2) return;
        const opt = reelle ? { difficulte_reelle: reelle } : (k === 3 && j % 6 === 1 ? { pieces_jointes_jetons: 70000 } : {});
        let evs, bilan;
        [e, evs, bilan] = O.traiter(e, q, p, modele, d.aujourd_hui, rr, opt);
        evs.filter((x) => x.type === 'depense').forEach((x) => { total += x.donnees.cout_eur; });
        bilan.essais.forEach((x) => { niveaux[x.niveau] = (niveaux[x.niveau] || 0) + 1; });
        if (bilan.essais.length > 1) esc++;
      });
      e = { ...e, propositions: [], servies: [] };
      cumul.push(Math.round(total * 1000) / 1000); escalades.push(esc);
    }
    return { cumul, escalades, niveaux, total, abonnement: e.budget.abonnement };
  };
  return { avant: simuler(reglages()), apres: simuler(r) };
}

export const ACTIONS = [
  { nom: 'Créer une synthèse dans _jarvis/', action: { acteur: 'agent:proposer', geste: 'creer', zone: '_jarvis', origine_note: null } },
  { nom: 'Créer une note dans le coffre', action: { acteur: 'agent:proposer', geste: 'creer', zone: 'coffre', origine_note: null } },
  { nom: 'Modifier une note d’agent', action: { acteur: 'agent:verifier', geste: 'modifier', zone: 'coffre', origine_note: 'agent' } },
  { nom: 'Modifier une note de Kayd', action: { acteur: 'agent:verifier', geste: 'modifier', zone: 'coffre', origine_note: 'humain' } },
  { nom: 'Supprimer une note d’agent', action: { acteur: 'agent:archiviste', geste: 'supprimer', zone: '_jarvis', origine_note: 'agent' } },
];

/** 9. Garde d'écriture : la décision pour chaque action, aux 4 niveaux d'autonomie. */
export function autonomie(r) {
  return ACTIONS.map((x) => ({ nom: x.nom, niveaux: [1, 2, 3, 4].map((n) => P.garde(x.action, { ...r, autonomie: n }).decision) }));
}

/** 10. Preuve de la vue croisée : un lien écrit vers un autre projet ne crée AUCUNE synapse. */
export function etancheite(d) {
  const atelier = d.notes.find((n) => n.projet === 'Atelier' && !n.quarantaine);
  const coach = d.notes.find((n) => n.projet === 'Coach' && !n.quarantaine);
  const piege = [{ ...atelier, liens: [...atelier.liens, coach.titre] }, coach];
  return { entre_projets: N.synapsesEntreProjets(d.notes, d.synapses).length, total: d.synapses.length,
    lien_piege: { de: atelier.titre, vers: coach.titre, synapses_creees: N.synapsesDeDepart(piege).filter((s) => s.b === coach.id).length } };
}

/** 11. Cervelet : routines proposées selon le seuil (2 à 5 succès de suite). */
export function routines(r) {
  const hist = [['trier les sources du lundi', [1, 1, 1, 1]], ['préparer les expéditions', [1, 1, 0, 1, 1]], ['résumé hebdomadaire des séances', [1, 1, 1]],
    ['relancer les testeurs', [1, 0, 1]]].flatMap(([a, l]) => l.map((ok) => ({ action: a, reussi: !!ok })));
  return [2, 3, 4, 5].map((s) => ({ seuil: s, routines: CV.routines(hist, [], { ...r, seuil_routine: s }).map((x) => x.action) }));
}

/** 12. « Jour 30 » : 30 nuits d'affilée avec un usage quotidien simulé. */
export function jour30(d, r) {
  const h = new Hasard(graine('jour30', 30)), du = (p) => d.notes.filter((n) => n.projet === p && !n.quarantaine).map((n) => n.id);
  const groupes = ['Atelier', 'Veille', 'Coach'].map(du);
  const servies = {};
  for (let k = 0; k < 30; k++) servies[k] = groupes.map((g) => { const i = Math.floor(h.suivant() * (g.length - 3)); return g.slice(i, i + 3); });
  const imp = A.importances(d.notes, d.aujourd_hui, undefined, r);
  const [fin, hist] = N.simulerNuits(d.synapses.map((s) => ({ ...s })), 30, servies, imp, r);
  const resume = (syn) => ({ actives: actives(syn).length, archivees: syn.length - actives(syn).length,
    poids_moyen: actives(syn).reduce((s, x) => s + x.poids, 0) / Math.max(1, actives(syn).length), fortes: actives(syn).filter((s) => s.poids >= 0.5).length });
  return { avant: resume(d.synapses), apres: resume(fin), historique: hist };
}

/** Les réglages qui diffèrent des valeurs par défaut (export JSON). */
export function exporter(r) {
  const diff = Object.fromEntries(Object.entries(r).filter(([k, v]) => REGLAGES[k] !== v));
  return { genere_par: 'Laboratoire JARVIS (démo)', reglages: { ...REGLAGES, ...r }, modifies: diff };
}

/** 13. Digestion du contexte : bonnes réponses avant / après chaque étape, réglages par défaut vs choisis. */
export function digestion(d, lot, r) {
  const DGm = DG;
  const avant = DGm.mesurerEtapes(lot.conversations, d.notes, d.synapses, lot.questions, modele, d.aujourd_hui, reglages());
  const apres = DGm.mesurerEtapes(lot.conversations, d.notes, d.synapses, lot.questions, modele, d.aujourd_hui, r);
  const valides = d.notes.filter((n) => !n.quarantaine);
  const vecs = N.vecteurs(valides, modele);
  return { avant, apres,
    reflexion: DGm.reflexionJour(valides, d.synapses, vecs, 15, r),
    reconsolider: d.notes.filter((n) => DGm.reconsolider(n, d.aujourd_hui, r)).length };
}

/** 14. Oubli fixe ou en courbe : des synapses réactivées de façon espacée pendant 30 nuits, puis plus rien. */
export function oubliCourbe(d, r) {
  const ids = actives(d.synapses).slice(0, 12);
  const servies = {};
  for (let k = 0; k < 30; k += 3) servies[k] = ids.map((s) => [s.a, s.b]);
  const courbe = (enCourbe) => N.simulerNuits(d.synapses.map((s) => ({ ...s })), 90, servies, {}, { ...r, oubli_en_courbe: enCourbe })[1].map((h) => h.poids_moyen);
  return { fixe: courbe(false), courbe: courbe(true), choisi: r.oubli_en_courbe };
}

/** 15. Lecture : taux d'erreur, erreurs silencieuses et « à vérifier », avec tous les leviers, sans chacun, sans aucun. */
export function lecture(docs, dico, r, consentement = true) {
  const mesurer = (rr) => {
    const autres = [], tot = { mots: 0, erreurs: 0, silencieuses: 0, incertains: 0, cloud: 0 }, photo = {};
    for (const doc of docs.slice().sort((a, b) => DP.ORDRE_TYPES[a.type] - DP.ORDRE_TYPES[b.type])) {
      const ctx = DP.contexteLecture(doc, ['La photosynthèse', 'Biologie cellule respiration'], autres, dico);
      const lec = DP.lireDocument(doc, ctx, rr, false, consentement);
      autres.push(DP.texteLu(lec));
      const m = DP.mesureLecture(lec);
      for (const k of Object.keys(tot)) tot[k] += m[k];
      if (doc.type === 'photo') Object.assign(photo, m);
    }
    return { tous_docs: { ...tot, taux_erreur: tot.erreurs / tot.mots, taux_incertains: tot.incertains / tot.mots }, photo };
  };
  const tous = Object.fromEntries(DP.LEVIERS.map((k) => [k, true]));
  return {
    lignes: [{ nom: 'les 7 leviers', ...mesurer(reglages(tous)) }, { nom: 'aucun levier', ...mesurer(reglages(Object.fromEntries(DP.LEVIERS.map((k) => [k, false])))) },
      ...DP.LEVIERS.map((k) => ({ nom: `sans ${DP.NOMS_LEVIERS[k]}`, ...mesurer(reglages({ ...tous, [k]: false })) })),
      ...DP.LEVIERS.map((k) => ({ nom: `seulement ${DP.NOMS_LEVIERS[k]}`, ...mesurer(reglages({ ...Object.fromEntries(DP.LEVIERS.map((x) => [x, false])), [k]: true })) }))],
    choisi: mesurer(r),
  };
}

/** 16. Les étapes du dépôt : couverture, statut, questions à réponse connue avant / après. */
export function pipeline(d, docs, dico, questions, r) {
  const m = creerMonde(d, { heure: '09:00', reglages: r });
  const cree = m.deposer(docs, dico);
  return { documents: cree.map((x) => ({ nom: x.doc.nom, couverture: x.couverture ? x.couverture.taux : null, statut: x.statut,
    incertains: x.mesure.incertains, restructure: !!x.rs })), questions: m.mesurerDocuments(questions) };
}

/** 17. Révisions actives : cartes tirées des fiches, et calendrier de répétition espacée. */
export function revisions(docs, dico) {
  const autres = [], cartes = [];
  for (const doc of docs.slice().sort((a, b) => DP.ORDRE_TYPES[a.type] - DP.ORDRE_TYPES[b.type])) {
    const lec = DP.lireDocument(doc, DP.contexteLecture(doc, ['La photosynthèse'], autres, dico), {}, false, true);
    autres.push(DP.texteLu(lec));
    const segs = DP.transcrire(doc, lec);
    cartes.push(...DP.cartes(doc, DP.restructurer(doc, segs)));
  }
  const calendrier = [];
  let s = 1, jour = 0;
  for (let k = 0; k < 6; k++) { jour += s; calendrier.push(Math.round(jour * 10) / 10); s = DP.prochaineRevision(s, true); }
  return { cartes, calendrier };
}
