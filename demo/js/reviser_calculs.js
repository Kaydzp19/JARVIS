// Page RÉVISER (V3, lot 4) : le calendrier de révisions EXISTANT de l'élève fictif, rempli par le vrai moteur
// (demo/moteur/creneaux.js, jumeau du Python). Calculs PURS, testés dans Node (demo/tests/reviser.test.mjs).
import * as C from '../moteur/creneaux.js';

export const MAINTENANT = '2026-11-30T07:00';
const copie = (x) => JSON.parse(JSON.stringify(x));

/** Le monde de départ : agenda de l'élève, Pronote fictif, profils ; premier remplissage du calendrier « Révisions ». */
export function creerEtat(D, { nomCalendrier = 'Révisions', coefficients = false } = {}) {
  const noms = Object.fromEntries(D.agenda.calendriers.map((c) => [c.id, c.nom]));
  const e = { pronote: copie(D.pronote), profils: copie(D.profils.profils), historique: copie((D.historique || {}).seances || []), nomCalendrier, coefficients,
    evenements: D.agenda.evenements.map((x) => ({ ...x, calendrier_nom: noms[x.calendrier] })), calendriers: D.agenda.calendriers,
    plan: null, origines: {}, lignes: [], pile: [], maintenant: MAINTENANT };
  replanifier(e, 'premier remplissage');
  return e;
}
const reglages = (e) => ({ coefficients: e.coefficients });
export const creneaux = (e) => C.creneauxRevision(e.evenements, e.nomCalendrier, e.maintenant, [], reglages(e));
export const besoins = (e) => C.besoins(e.pronote, e.profils, e.historique, e.maintenant.slice(0, 10), reglages(e));
export const duCalendrier = (e) => e.evenements.filter((x) => x.calendrier_nom === e.nomCalendrier);

/** Replanifie, écrit dans les SEULS créneaux du calendrier de révisions, explique ce qui a bougé (une ligne par changement). */
export function replanifier(e, raison = 'mise à jour', { pronoteAvant = null, creneauxAvant = null } = {}) {
  const cr = creneaux(e), avant = e.plan;
  e.pile.push({ plan: copie(e.plan), evenements: copie(e.evenements), origines: copie(e.origines), pronote: copie(pronoteAvant || e.pronote), raison });
  e.plan = C.remplir(cr, besoins(e), e.profils, e.pronote, e.maintenant, reglages(e), null, avant);
  const ops = C.operations(e.plan.affectations, duCalendrier(e), e.origines, 'Révisions');
  C.garde(ops.operations, duCalendrier(e));
  e.evenements = C.appliquer(e.evenements, ops.operations);
  e.origines = ops.origines;
  e.lignes = avant ? C.expliquer(avant, e.plan, C.causes(pronoteAvant || e.pronote, e.pronote, creneauxAvant || cr, cr), cr) : [];
  return e.lignes;
}

/** Scénario « un contrôle est avancé » : JARVIS réorganise seul et prévient en une ligne. */
export function avancerControle(e, code, nouvelleDate) {
  const avantP = copie(e.pronote), cr = creneaux(e);
  for (const x of e.pronote.evaluations) if (x.matiere === code) x.date = nouvelleDate;
  return replanifier(e, `contrôle de ${C.nomMatiere(e.pronote, code)} avancé`, { pronoteAvant: avantP, creneauxAvant: cr });
}

/** Scénario « une mauvaise note tombe ». */
export function mauvaiseNote(e, code, note) {
  const avantP = copie(e.pronote);
  e.pronote.notes.push({ matiere: code, date: e.maintenant.slice(0, 10), note, sur: 20, coefficient: 1 });
  return replanifier(e, 'nouvelle note', { pronoteAvant: avantP });
}

/** Scénario « un créneau saute » : l'élève supprime un créneau de son calendrier. */
export function creneauSaute(e, uid) {
  const cr = creneaux(e);
  e.evenements = e.evenements.filter((x) => x.uid !== uid);
  delete e.origines[uid];
  return replanifier(e, 'créneau supprimé', { creneauxAvant: cr });
}

/** Après la séance : un geste (facile / correct / difficile) ; la suite du planning s'adapte. */
export function retour(e, uid, ressenti) {
  const a = e.plan.affectations.find((x) => x.uid === uid);
  if (!a) return [];
  e.historique.push({ matiere: a.matiere, chapitre: a.chapitre, fait: true, ressenti, date: a.debut.slice(0, 10) });
  return replanifier(e, `séance jugée ${ressenti}`);
}

/** « Annuler » la dernière réorganisation (bouton à côté de la ligne d'explication). */
export function annulerDernier(e) {
  const p = e.pile.pop();
  if (!p || !p.plan) return false;
  Object.assign(e, { plan: p.plan, evenements: p.evenements, origines: p.origines, pronote: p.pronote, lignes: [] });
  return true;
}

/** « Tout annuler » : chaque créneau retrouve son titre et sa description d'origine. */
export function annulerTout(e) {
  const ops = C.annulerTout(e.origines, duCalendrier(e));
  C.garde(ops, duCalendrier(e));
  e.evenements = C.appliquer(e.evenements, ops);
  e.origines = {}; e.plan = { affectations: [], libres: [] }; e.lignes = [];
  return ops.length;
}

export function changerProfil(e, matiere, cle, valeur) {
  e.profils[matiere] = { ...(e.profils[matiere] || {}), [cle]: valeur };
  return replanifier(e, `profil de ${matiere}`);
}
export function changerCalendrier(e, nom) { e.nomCalendrier = nom; e.origines = {}; e.plan = null; return replanifier(e, 'calendrier choisi'); }
export function basculerCoefficients(e, actif) { e.coefficients = actif; return replanifier(e, 'coefficients'); }

/** La semaine, jour par jour, pour l'affichage (créneaux remplis et créneaux laissés libres). */
export function semaine(e) {
  const par = Object.fromEntries(e.plan.affectations.map((a) => [a.uid, a])), libres = Object.fromEntries(e.plan.libres.map((l) => [l.uid, l]));
  const jours = {};
  for (const c of creneaux(e)) (jours[c.debut.slice(0, 10)] = jours[c.debut.slice(0, 10)] || []).push({ creneau: c, affectation: par[c.uid] || null, libre: libres[c.uid] || null });
  return Object.entries(jours).sort(([a], [b]) => (a < b ? -1 : 1)).map(([jour, l]) => ({ jour, creneaux: l }));
}
export const prochaine = (e) => [...e.plan.affectations].sort((a, b) => (a.debut < b.debut ? -1 : 1))[0] || null;
