// Correction de copies — jumeau de projets/revisions/copies/copies.py. Jamais présenté comme certain.
import { norm } from './seance.js';

const ENTETE = /^### Exercice (\d+) \((\d+) pts\) · (.+)$/;
const NOMBRE = /-?\d+(?:[.,]\d+)?/g;
const RESULTAT = /[=≈]\s*\$?\s*(-?\d+(?:[.,]\d+)?)/g; // les résultats
export const SEUIL_LECTURE = 0.7;
const MOTS_GABARIT = new Set(['attendus', 'elements', 'appliquer', 'exemple', 'remplace', 'resultat', 'erreur', 'frequente', 'solution', 'applique']);
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const r2 = (x) => Math.round(x * 100) / 100, r1 = (x) => Math.round(x * 10) / 10;

export function corriges(note) {
  const res = {}; let cur = null;
  for (const l of note.split('\n')) {
    const m = ENTETE.exec(l);
    if (m) { cur = +m[1]; res[cur] = { points: +m[2], titre: m[3], lignes: [] }; continue; }
    if (cur && l.startsWith('> - ')) res[cur].lignes.push(l.slice(4));
  }
  for (const c of Object.values(res)) {
    const texte = c.lignes.filter((x) => !x.startsWith('Erreur fréquente')).join(' ');
    const nombres = [...new Set([...texte.matchAll(RESULTAT)].map((m) => m[1].replace(',', '.')))].sort(cmp);
    const mots = [...new Set(norm(texte).split(' ').filter((w) => w.length >= 7 && !MOTS_GABARIT.has(w)))].sort(cmp).slice(0, 6);
    c.attendus = { nombres, mots };
  }
  return res;
}
export function lireCopie(lignes) {
  const res = {}; let cur = null;
  for (const l of lignes) {
    const m = /^\s*(?:ex(?:ercice)?\.?)\s*(\d+)\s*[:)]\s*(.*)$/i.exec(l.texte);
    const c = l.confiance ?? 1.0;
    if (m) { cur = +m[1]; res[cur] = { texte: m[2], confiance: c }; }
    else if (cur) { res[cur].texte += ' ' + l.texte; res[cur].confiance = Math.min(res[cur].confiance, c); }
  }
  return res;
}
export function corriger(note, lignes) {
  const cs = corriges(note), copie = lireCopie(lignes), details = [];
  let total = 0, obtenu = 0.0;
  for (const n of Object.keys(cs).map(Number).sort((a, b) => a - b)) {
    const c = cs[n], rep = copie[n];
    total += c.points;
    if (!rep) { details.push({ exercice: n, verdict: 'absent', confiance: 1.0, points: 0, sur: c.points, explication: 'pas de réponse trouvée sur la copie' }); continue; }
    const nombres = new Set((rep.texte.match(NOMBRE) || []).map((x) => x.replace(',', '.'))), mots = new Set(norm(rep.texte).split(' '));
    const attendus = c.attendus.nombres.concat(c.attendus.mots);
    const trouves = c.attendus.nombres.filter((a) => nombres.has(a)).concat(c.attendus.mots.filter((a) => mots.has(a)));
    const taux = attendus.length ? trouves.length / attendus.length : 0.5;
    let conf = r2(Math.min(rep.confiance, 0.95) * (0.6 + 0.4 * (attendus.length ? 1 : 0))), verdict;
    if (rep.confiance < SEUIL_LECTURE) { verdict = 'incertain'; conf = r2(rep.confiance); }
    else verdict = taux >= 0.75 ? 'juste' : taux >= 0.34 ? 'partiel' : 'faux';
    const pts = r1(c.points * (verdict === 'juste' ? 1.0 : verdict === 'partiel' || verdict === 'incertain' ? 0.5 : 0.0));
    obtenu += pts;
    const manque = attendus.filter((a) => !trouves.includes(a));
    details.push({ exercice: n, verdict, confiance: conf, points: pts, sur: c.points,
      explication: verdict === 'incertain' ? 'lecture douteuse : à vérifier vous-même' : !manque.length ? 'éléments attendus trouvés' : 'manque : ' + manque.slice(0, 4).join(', ') });
  }
  const part = total ? obtenu / total : 0.0;
  return { details, estimation_sur_20: r1(20 * part), sur: 20, ressenti: part >= 0.8 ? 'facile' : part >= 0.5 ? 'correct' : 'difficile',
    avertissement: "Correction proposée avec un niveau de confiance : ce n'est jamais une note certaine.",
    a_verifier: details.filter((d) => d.verdict === 'incertain').map((d) => d.exercice) };
}
