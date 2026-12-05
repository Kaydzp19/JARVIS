// Jumeau JS de noyau/cerveau.py : rêve de nuit (liens dans un même projet seulement) et idée du matin.
import { motsDe } from './outils.js';

export const motsImportants = (t) => new Set(motsDe(t).filter((m) => [...m].length >= 6).map((m) => m.toLowerCase()));
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
export function rever(notes, plafond = 100) {
  const choisies = [...notes].sort((a, b) => cmp(b.date || '', a.date || '') || cmp(b.id, a.id)).slice(0, plafond);
  const mots = Object.fromEntries(choisies.map((n) => [n.id, motsImportants((n.titre || '') + ' ' + (n.contenu || ''))]));
  const liens = [];
  choisies.forEach((a, i) => {
    for (const b of choisies.slice(i + 1)) {
      if ((a.projet ?? null) !== (b.projet ?? null)) continue;
      const communs = [...mots[a.id]].filter((m) => mots[b.id].has(m)).length;
      if (communs >= 2) { const [x, y] = [a.id, b.id].sort(); liens.push([x, y, communs]); }
    }
  });
  liens.sort((p, q) => (q[2] - p[2]) || cmp(p[0], q[0]) || cmp(p[1], q[1]));
  return { relues: choisies.length, liens };
}
export function idee(notes, jour) {
  if (!notes.length) return null;
  const tri = [...notes].sort((a, b) => cmp(a.id, b.id));
  const k = [...jour].filter((c) => c >= '0' && c <= '9').reduce((s, c) => s + +c, 0);
  return tri[k % tri.length].id;
}
