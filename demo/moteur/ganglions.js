// Ganglions de la base : routeur à 6 niveaux, budget, apprentissage — jumeau de noyau/regions/ganglions.py.
import { reglages } from './commun.js';

export const NIVEAUX = [
  { niveau: 1, nom: 'code seul', local: true, contexte: 0, eur_par_1000: 0.0 },
  { niveau: 2, nom: 'petit modèle local (7-8 B)', local: true, contexte: 2000, eur_par_1000: 0.0 },
  { niveau: 3, nom: 'modèle local 14 B', local: true, contexte: 6000, eur_par_1000: 0.0 },
  { niveau: 4, nom: 'gros modèle local de nuit (~30 B)', local: true, contexte: 16000, eur_par_1000: 0.0 },
  { niveau: 5, nom: 'abonnement Claude', local: false, contexte: 50000, eur_par_1000: 0.0 },
  { niveau: 6, nom: 'API payante', local: false, contexte: 100000, eur_par_1000: 0.012 },
];
const PALIERS = [0.5, 0.8, 1.0];

export function palier(part) { let f = 0; for (const p of PALIERS) if (part >= p) f = Math.trunc(p * 100); return f; }

export function niveauxPermis(fiche, budget, r) {
  r = reglages(r);
  const permis = [], refus = {};
  const abo = palier((budget.abonnement || 0.0) / r.part_abonnement), api = palier((budget.api_eur || 0.0) / r.budget_api_eur);
  for (const n of NIVEAUX) {
    const k = n.niveau;
    if (k < fiche.difficulte) refus[k] = 'trop faible pour cette tâche';
    else if (fiche.sensible && !n.local) refus[k] = 'note sensible : jamais hors de la machine';
    else if (k === 4 && !budget.nuit) refus[k] = 'le gros modèle local ne tourne que la nuit';
    else if (k === 5 && abo >= 100) refus[k] = 'part réservée de l\'abonnement épuisée (100 %)';
    else if (k === 5 && abo >= 80 && fiche.difficulte < 5) refus[k] = 'abonnement au-delà de 80 % : réservé aux tâches difficiles';
    else if (k === 6 && api >= 100) refus[k] = `plafond de ${r.budget_api_eur.toFixed(0)} € atteint (100 %) : bloqué`;
    else if (k === 6 && fiche.difficulte < 6 && fiche.contexte_jetons < 50000) refus[k] = 'API payante réservée aux grosses tâches';
    else permis.push(k);
  }
  return [permis, refus];
}

export function reussiteEstimee(scores, type, niveau) {
  const s = scores[`${type}|${niveau}`] || { succes: 0, echecs: 0 };
  return (s.succes + 1) / (s.succes + s.echecs + 2);
}

export function choisir(fiche, budget, scores, r) {
  r = reglages(r);
  const [permis, refus] = niveauxPermis(fiche, budget, r);
  if (!permis.length) return { niveau: null, raison: 'aucun niveau permis : tâche bloquée', refus, permis: [] };
  let choix = permis[0], raison = 'le moins coûteux suffisant';
  if (r.apprentissage_routeur && scores && Object.keys(scores).length) {
    const sur = permis.find((k) => reussiteEstimee(scores, fiche.type, k) >= r.seuil_escalade);
    if (sur !== undefined) { choix = sur; raison = `réussite apprise ≥ ${Math.round(r.seuil_escalade * 100)}%`; }
    else {
      // aucun niveau prouvé : le moins cher pas encore en échec ; sinon le plus fort permis
      const pasMauvais = permis.filter((k) => reussiteEstimee(scores, fiche.type, k) >= 0.5);
      if (pasMauvais.length) { choix = pasMauvais[0]; raison = 'aucun niveau prouvé : le moins cher pas encore en échec'; }
      else { choix = permis[permis.length - 1]; raison = 'tous en échec : le plus fort permis'; }
    }
  }
  return { niveau: choix, raison, refus, permis };
}

export function escalader(choix) { const s = choix.permis.filter((k) => k > choix.niveau); return s.length ? s[0] : null; }

export function apprendre(scores, type, niveau, reussi) {
  const s = { ...scores }, cle = `${type}|${niveau}`, e = { ...(s[cle] || { succes: 0, echecs: 0 }) };
  e[reussi ? 'succes' : 'echecs'] += 1;
  s[cle] = e;
  return s;
}

export const cout = (niveau, jetons) => NIVEAUX[niveau - 1].eur_par_1000 * jetons / 1000;

export function contexte(notesRetenues, niveau, longueurs) {
  const limite = NIVEAUX[niveau - 1].contexte;
  let total = 0; const ids = [];
  for (const id of notesRetenues) { if (total + longueurs[id] > limite) break; total += longueurs[id]; ids.push(id); }
  return { ids, jetons: total, limite };
}

export function depense(budget, niveau, jetons, r) {
  r = reglages(r);
  const b = { ...budget }, avant = palier((b.api_eur || 0.0) / r.budget_api_eur);
  if (niveau === 6) b.api_eur = (b.api_eur || 0.0) + cout(6, jetons);
  if (niveau === 5) b.abonnement = (b.abonnement || 0.0) + jetons / 2000000;
  const apres = palier((b.api_eur || 0.0) / r.budget_api_eur);
  return [b, apres > avant ? apres : null];
}
