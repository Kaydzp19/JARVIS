// Amygdale : score d'importance — jumeau de noyau/regions/amygdale.py.
import * as L from './langage.js';
import { joursEntre, q, reglages } from './commun.js';

const URGENCE = new Set(['urgent', 'urgence', 'vite', 'asap', 'immediat', 'aujourd', 'bloquant', 'critique', 'relance'].map(L.racineMot));
const ENJEU = new Set(['budget', 'contrat', 'client', 'sante', 'decision', 'paiement', 'facture', 'juridique',
  'lancement', 'chiffre', 'investis', 'salaire', 'risque', 'securite'].map(L.racineMot));
const inter = (a, b) => [...a].filter((x) => b.has(x)).length;

export function facteurs(note, aujourdHui, repetitions = 0) {
  const m = new Set(L.mots(note.titre + ' ' + note.texte));
  const urgence = Math.min(1.0, inter(m, URGENCE) / 2), enjeu = Math.min(1.0, inter(m, ENJEU) / 3);
  let echeance = 0.0;
  if (note.echeance) {
    const reste = joursEntre(aujourdHui, note.echeance);
    echeance = reste <= 2 ? 1.0 : (reste >= 30 ? 0.0 : (30 - reste) / 28);
    if (reste < 0) echeance = 0.5;
  }
  const f = { urgence, echeance, enjeu, repetition: Math.min(1.0, repetitions / 5) };
  if (note.surprise !== undefined && note.surprise !== null) f.surprise = Number(note.surprise);
  return f;
}

export function importance(note, aujourdHui, repetitions = 0, r) {
  r = reglages(r);
  const f = facteurs(note, aujourdHui, repetitions), marquage = note.importance ?? null;
  if (!r.amygdale) return { score: Number(marquage || 0.0), facteurs: f, marquage };
  const p = { urgence: r.facteur_urgence, echeance: r.facteur_echeance, enjeu: r.facteur_enjeu, repetition: r.facteur_repetition };
  if ('surprise' in f) p.surprise = r.facteur_surprise;
  const cles = ['urgence', 'echeance', 'enjeu', 'repetition', 'surprise'].filter((k) => k in p);
  let total = 0, somme = 0;
  for (const k of cles) total += p[k];
  for (const k of cles) somme += p[k] * f[k];
  let score = somme / (total || 1.0);
  if (marquage !== null) score = Math.max(score, Number(marquage));
  return { score: Math.min(1.0, score), facteurs: f, marquage };
}

export function importances(notes, aujourdHui, repetitions, r) {
  const res = {};
  for (const n of notes) res[n.id] = importance(n, aujourdHui, (repetitions || {})[n.id] || 0, r).score;
  return res;
}

export function top(notes, aujourdHui, nombre = 5, repetitions, r) {
  const imp = importances(notes, aujourdHui, repetitions, r);
  return notes.slice().sort((a, b) => (q(imp[b.id]) - q(imp[a.id])) || (a.id - b.id)).slice(0, nombre)
    .map((n) => ({ id: n.id, titre: n.titre, score: imp[n.id] }));
}
