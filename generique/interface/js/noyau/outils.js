// Petits outils identiques au Python (arrondi « moitié vers le haut », accents, copie profonde).
export const arrondi = (x, n = 0) => { const f = 10 ** n; return Math.floor(x * f + 0.5) / f; };
export const copie = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
export const sansAccents = (t) => String(t).normalize('NFD').replace(/\p{Mn}/gu, '');
/** Minuscules sans accents, caractère par caractère (positions gardées). */
export function normaliser(t) {
  let o = '';
  for (const c of String(t)) { const d = c.normalize('NFD').replace(/\p{Mn}/gu, '') || c; o += d.toLowerCase()[0]; }
  return o;
}
export const RE_MOT = /\p{L}+/gu;
export const motsDe = (t) => String(t || '').match(RE_MOT) || [];
