// Jumeau JS de noyau/widgets.py : valeur affichée par un widget sur mesure.
import { arrondi } from './outils.js';

const NUMERIQUES = ['nombre', 'jauge', 'compteur'];
export function nombre(x) {
  if (typeof x === 'boolean' || x === null || x === undefined) return null;
  if (typeof x === 'number') return Number.isFinite(x) ? x : null;
  const s = String(x).trim().replace(/,/g, '.').replace(/ /g, '');
  if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s)) return null;
  return parseFloat(s);
}
export function lireCsv(texte) {
  const l = String(texte || '').replace(/\r/g, '').split('\n').filter((x) => x.trim());
  if (!l.length) return [];
  const sep = (l[0].split(';').length - 1) > (l[0].split(',').length - 1) ? ';' : ',';
  const tetes = l[0].split(sep).map((c) => c.trim());
  return l.slice(1).map((x) => { const v = x.split(sep).map((c) => c.trim()); const o = {}; tetes.forEach((t, i) => { if (i < v.length) o[t] = v[i]; }); return o; });
}
export function serieDe(texte) {
  const t = String(texte || '').trim();
  if (t.startsWith('[') || t.startsWith('{')) {
    let d; try { d = JSON.parse(t); } catch { return []; }
    if (d && !Array.isArray(d) && typeof d === 'object') d = Object.values(d).find((v) => Array.isArray(v)) || [];
    if (!Array.isArray(d)) return [];
    const out = [];
    for (const x of d) {
      if (x && typeof x === 'object' && !Array.isArray(x)) { const n = Object.values(x).map(nombre).filter((v) => v !== null); if (n.length) out.push(n[n.length - 1]); }
      else if (nombre(x) !== null) out.push(nombre(x));
    }
    return out;
  }
  const l0 = t.split('\n')[0];
  if (t.includes('\n') && (l0.includes(',') || l0.includes(';')) && /\p{L}/u.test(l0)) {
    const rows = lireCsv(t);
    if (!rows.length) return [];
    const cols = Object.keys(rows[0]).filter((c) => rows.every((r) => nombre(r[c]) !== null));
    return cols.length ? rows.map((r) => nombre(r[cols[cols.length - 1]])) : [];
  }
  return t.split(/[,;\n]+/).map(nombre).filter((n) => n !== null);
}
const FONCTIONS = { somme: (v) => v.reduce((a, b) => a + b, 0), sum: (v) => v.reduce((a, b) => a + b, 0),
  moyenne: (v) => v.reduce((a, b) => a + b, 0) / v.length, avg: (v) => v.reduce((a, b) => a + b, 0) / v.length,
  min: (v) => Math.min(...v), max: (v) => Math.max(...v) };
export function calculer(expression) {
  const s = String(expression).toLowerCase().replace(/,/g, '.').replace(/ /g, '').replace(/;/g, ',');
  let i = 0;
  const voir = () => s[i] || '';
  const attendre = (c) => { if (voir() !== c) throw new Error('calcul'); i++; };
  function expr() { let v = terme(); while (voir() === '+' || voir() === '-') { const op = s[i++]; const d = terme(); v = op === '+' ? v + d : v - d; } return v; }
  function terme() {
    let v = facteur();
    while (voir() === '*' || voir() === '/') { const op = s[i++]; const d = facteur(); if (op === '/' && d === 0) throw new Error('division'); v = op === '*' ? v * d : v / d; }
    return v;
  }
  function facteur() {
    const c = voir();
    if (c === '-') { i++; return -facteur(); }
    if (c === '(') { i++; const v = expr(); attendre(')'); return v; }
    let m = /^[a-z]+/.exec(s.slice(i));
    if (m && FONCTIONS[m[0]]) { i += m[0].length; attendre('('); const args = [expr()]; while (voir() === ',') { i++; args.push(expr()); } attendre(')'); return FONCTIONS[m[0]](args); }
    m = /^\d+(?:\.\d+)?/.exec(s.slice(i));
    if (!m) throw new Error('calcul');
    i += m[0].length; return parseFloat(m[0]);
  }
  try { const v = expr(); return i === s.length && Number.isFinite(v) ? arrondi(v, 2) : null; } catch { return null; }
}
function module(cle, d = {}) {
  if (['notes', 'a_valider', 'journal', 'a_classer'].includes(cle)) return (d[cle] || []).length;
  if (cle === 'prochaine') { const p = d.plan || []; return p.length ? `${p[0].titre} · ${p[0].debut.slice(5).replace('T', ' ')}` : ''; }
  return null;
}
export function valeur(w, donnees = {}) {
  const src = w.source || 'manuel', typ = w.type || 'nombre';
  let brut = w.valeur || '';
  const res = { valeur: null, serie: [], liste: [], axes: [], etat: 'normal' };
  if (src === 'module') { const m = module(brut.trim(), donnees); brut = m === null ? '' : String(m); }
  else if (src === 'service') brut = ((donnees.services || {})[brut.trim()] || []).map((r) => String(r.valeur ?? '')).join('\n');
  else if (src === 'note') { const n = (donnees.notes || []).find((x) => x.titre === brut.trim()); brut = n ? n.contenu : ''; }
  else if (src === 'calcul') { const v = calculer(brut); brut = v === null ? '' : String(v); }
  if (NUMERIQUES.includes(typ)) {
    const s = serieDe(brut);
    res.valeur = s.length ? s[s.length - 1] : null;
    if (typ === 'compteur' && (src === 'manuel' || src === 'note') && s.length > 1) res.valeur = s.length;
  } else if (typ === 'courbe') { res.serie = serieDe(brut); res.valeur = res.serie.length ? res.serie[res.serie.length - 1] : null; }
  else if (typ === 'liste' || typ === 'cocher') {
    res.liste = brut.split('\n').map((l) => l.replace(/^[ \-*\t]+|[ \-*\t]+$/g, '')).filter(Boolean).slice(0, 12);
    res.valeur = res.liste.length;
  } else if (typ === 'radar') {
    for (const l of brut.split('\n')) {
      const i = l.lastIndexOf(':');
      if (i >= 0 && nombre(l.slice(i + 1)) !== null) res.axes.push({ nom: l.slice(0, i).trim(), valeur: nombre(l.slice(i + 1)) });
    }
    res.valeur = res.axes.length;
  } else res.valeur = brut.trim();
  const v = res.valeur, seuil = w.seuil;
  if (seuil !== null && seuil !== undefined && typeof v === 'number') {
    if (((w.sens || 'au_dessus') === 'au_dessus' && v > seuil) || (w.sens === 'au_dessous' && v < seuil)) res.etat = 'alerte';
  }
  return res;
}
