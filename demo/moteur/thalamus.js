// Thalamus : filtre d'entrée — jumeau de noyau/regions/thalamus.py.
import * as L from './langage.js';
import { max, reglages } from './commun.js';

export const SOURCES_IMPORT = new Set(['claude', 'chatgpt', 'gemini', 'claude-code', 'import', 'mcp']);
const PUB = new Set(['promo', 'promotion', 'gagnez', 'offre', 'exclusive', 'desabonner', 'newsletter', 'soldes', 'cliquez'].map(L.racineMot));
const URG = new Set(['urgent', 'echeance', 'relance', 'bloquant', 'facture'].map(L.racineMot));

export function verdict(element, notesDuProjet, modele, r, vecs) {
  r = reglages(r);
  const sev = r.severite_thalamus, texte = element.titre + '\n' + element.texte;
  const m = new Set(L.mots(texte));
  const pub = [...m].filter((x) => PUB.has(x)).length, urgent = [...m].some((x) => URG.has(x));
  const v = modele.vecteur(texte);
  const sims = notesDuProjet.map((n) => L.cosinus(v, (vecs || {})[n.id] || modele.vecteur(n.titre + '\n' + n.texte)));
  const pertinence = max(sims, 0.0);
  const res = (verdict, raison) => ({ verdict, raison, pertinence });
  if (pub >= 2) return res('ignorer', 'publicité ou lettre commerciale');
  if (SOURCES_IMPORT.has(element.source)) return res('quarantaine', `import (${element.source}) : à valider avant tout effet`);
  if (element.texte.trim().length < 40 && !urgent) return res('ignorer', 'trop court pour être utile');
  if (pertinence >= 0.92) return res('archiver', 'déjà connu (doublon d\'une note)');
  const seuilIgnorer = 0.05 + 0.20 * sev, seuilArchiver = 0.12 + 0.25 * sev;
  if (pertinence < seuilIgnorer && !urgent) return res('ignorer', 'hors sujet pour ce projet');
  if (pertinence < seuilArchiver && !urgent) return res('archiver', 'peu lié au projet : gardé à part');
  return res('transmettre', urgent ? 'urgent' : 'pertinent pour le projet');
}
