// Jumeau JS de noyau/intentions.py : correspondance d'intentions (sans IA, déterministe). JARVIS PROPOSE, tu valides.
import { D } from './donnees.js';
import { normaliser } from './outils.js';

function argument(texte, n, marqueurs) {
  for (const m of marqueurs) {
    const i = n.indexOf(m);
    if (i >= 0) return texte.slice(i + m.length).replace(/^[ .!?»«"']+|[ .!?»«"']+$/g, '');
  }
  return '';
}
export function typeWidget(arg) {
  const a = normaliser(arg);
  for (const tw of D.intentions.types_widget) if (tw.mots.some((m) => a.includes(m))) return tw.type;
  return 'nombre';
}
export const mots = (t) => (normaliser(t).match(/[a-z0-9]+/g) || []).filter((m) => m.length >= 3);
export function reglageLePlusProche(texte, libelles) {
  const vus = new Set(mots(texte)); let meilleur = null, score = 0;
  for (const [cle, lib] of Object.entries(libelles)) {
    const m = mots(lib);
    if (!m.length) continue;
    const s = m.filter((x) => vus.has(x)).length / m.length;
    if (s > score) { meilleur = cle; score = s; }
  }
  return score >= 0.5 ? meilleur : null;
}
export function reconnaitre(texte, libelles = {}) {
  const n = normaliser(texte);
  for (const it of D.intentions.intentions) {
    if (!it.motifs.some((m) => n.includes(m))) continue;
    const r = { id: it.id };
    if (it.id === 'ajouter_widget') {
      const arg = argument(texte, n, it.marqueurs);
      const titre = arg ? (arg.slice(0, 1).toUpperCase() + arg.slice(1)).slice(0, 32).trim() : '';
      Object.assign(r, { argument: arg, widget: { titre, type: typeWidget(arg), source: 'manuel' } });
    } else if (it.id === 'renommer_assistant') {
      let arg = argument(texte, n, it.marqueurs);
      if (!arg) { const m = it.motifs.find((x) => n.includes(x)); arg = texte.slice(n.indexOf(m) + m.length).replace(/^[ .!?»«"']+|[ .!?»«"']+$/g, ''); }
      r.argument = arg ? arg.split(' ')[0].slice(0, 24) : '';
    } else if (it.id === 'expliquer_reglage') r.cle = reglageLePlusProche(texte, libelles);
    return r;
  }
  return { id: 'inconnu' };
}
