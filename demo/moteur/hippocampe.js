// Hippocampe : mémoire récente, rejeu, consolidation — jumeau de noyau/regions/hippocampe.py.
import { joursEntre, reglages } from './commun.js';

export const recentes = (notes, aujourdHui, jours = 7) =>
  notes.filter((n) => { const d = joursEntre(n.date, aujourdHui); return d >= 0 && d <= jours && !n.quarantaine; }).map((n) => n.id);

export function rejeu(notes, synapses, aujourdHui, r, jours = 7) {
  r = reglages(r);
  if (!r.rejeu_renforce) return [];
  const rec = new Set(recentes(notes, aujourdHui, jours));
  return synapses.slice().sort((a, b) => a.id - b.id).filter((s) => !s.archivee && (rec.has(s.a) || rec.has(s.b))).map((s) => [s.a, s.b]);
}

export const consolider = (elements, seuil = 3) => elements.filter((e) => e.rappels >= seuil)
  .map((e) => ({ cle: e.cle, raison: `rappelé ${e.rappels} fois : à garder en mémoire durable` }));
