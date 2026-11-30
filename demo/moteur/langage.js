// Aires du langage : adaptateur de modèle (faux modèle) — jumeau de noyau/regions/langage.py.
import { fnv1a } from './commun.js';

export const MOTS_VIDES = new Set(`les des une un le la de du et ou en au aux sur pour par avec dans que qui quoi est sont
sais tu je il elle nous vous ils ce cette ces mon ma mes ton ta tes son sa ses leur leurs pas plus moins tout
tous fait faire voir comment quel quelle quels quelles quand pourquoi cest est-ce estce`.split(/\s+/));
const SUFFIXES = ['issements', 'issement', 'ations', 'ation', 'ements', 'ement', 'ments', 'ment',
  'euses', 'euse', 'eurs', 'eur', 'ives', 'ive', 'ifs', 'if', 'es', 's', 'e'];

export const normaliser = (t) => String(t).toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

export function racineMot(m) {
  for (const s of SUFFIXES) if (m.length > s.length + 3 && m.endsWith(s)) return m.slice(0, -s.length);
  return m;
}

export function mots(texte) {
  return (normaliser(texte).match(/[\p{L}\p{N}]+/gu) || [])
    .filter((m) => m.length >= 3 && !MOTS_VIDES.has(m) && !/^\p{Nd}+$/u.test(m)).map(racineMot);
}

export function cosinus(a, b) {
  if (!a || !b || !a.length || !b.length) return 0.0;
  let na = 0, nb = 0, s = 0;
  for (const x of a) na += x * x;
  for (const x of b) nb += x * x;
  na = Math.sqrt(na); nb = Math.sqrt(nb);
  if (na === 0 || nb === 0) return 0.0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) s += a[i] * b[i];
  return s / (na * nb);
}

export class FauxModele {
  constructor(dimension = 256) { this.nom = 'faux-fnv-v2'; this.dimension = dimension; }
  _case(element) { const h = fnv1a(element); return [h % this.dimension, ((h >>> 16) & 1) ? 1.0 : -1.0]; }
  vecteur(texte) {
    const v = new Array(this.dimension).fill(0.0);
    for (const m of mots(texte)) {
      let [i, s] = this._case('m:' + m);
      v[i] += s;
      for (let k = 0; k < m.length - 2; k++) { [i, s] = this._case('t:' + m.slice(k, k + 3)); v[i] += s * 0.1; }
    }
    let n = 0;
    for (const x of v) n += x * x;
    n = Math.sqrt(n);
    return n ? v.map((x) => x / n) : v;
  }
  repondre(consigne, ids) { return `[faux modèle] réponse à « ${consigne.slice(0, 60)} » à partir de ${ids.length} note(s).`; }
}

export const jetons = (texte) => Math.floor((texte.length + 3) / 4);
