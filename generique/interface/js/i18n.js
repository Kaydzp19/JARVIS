// Langue de l'interface : TOUS les textes viennent de i18n/<langue>.json (aucun texte en dur).
let textes = {}, langue = 'fr';
export async function chargerLangue(l) {
  const r = await fetch(`../i18n/${l}.json`);
  textes = await r.json(); langue = l;
  document.documentElement.lang = l;
}
export const langueActuelle = () => langue;
export const existe = (cle) => Object.prototype.hasOwnProperty.call(textes, cle);
export function t(cle, vars = {}) {
  const s = existe(cle) ? textes[cle] : cle;
  return s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}
/** Remplit les éléments marqués data-t (texte) et data-t-aria (étiquette pour lecteur d'écran). */
export function traduire(racine = document) {
  for (const e of racine.querySelectorAll('[data-t]')) e.textContent = t(e.dataset.t);
  for (const e of racine.querySelectorAll('[data-t-aria]')) e.setAttribute('aria-label', t(e.dataset.tAria));
}
export const nombreFr = (x, d = 0) => {
  if (x === null || x === undefined || x === '') return '—';
  if (typeof x !== 'number') return String(x);
  return x.toLocaleString(langue === 'fr' ? 'fr-FR' : 'en-GB', { maximumFractionDigits: d });
};
