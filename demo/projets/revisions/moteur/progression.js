// PROGRESSION — jumeau de noyau/regions/progression.py (V3, lot 5). Voir le Python pour les explications.
import { jourNum } from '../../../moteur/dates.js';

export const PROGRESSION = { demi_vie_jours: 14.0, seuil_maitrise: 0.8, seuil_en_cours: 0.5, maitrise_inconnue: 0.35, gain_seance: 0.2, plafond: 0.95, stable: 0.3 };
export const RESSENTI = { facile: 0.85, correct: 0.65, difficile: 0.35 };
export const METHODE = 'Estimation : la maîtrise des chapitres du contrôle (vos séances, questions et copies, les plus récentes comptent plus), '
  + "plus ce que les séances déjà prévues devraient apporter. Ce n'est pas une promesse.";
const R = (r) => ({ ...PROGRESSION, ...(r || {}) });
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
export const arrondi = (x, n = 2) => { const p = 10 ** n; return Math.trunc(x * p + (x >= 0 ? 0.5 : -0.5)) / p; };

export function statut(m, r) {
  r = R(r);
  if (m === null || m === undefined) return 'pas commencé';
  return m >= r.seuil_maitrise ? 'maîtrisé' : m >= r.seuil_en_cours ? 'en cours' : 'à revoir';
}

function faits(historique) {
  const res = [];
  for (const h of historique || []) {
    if (h.fait === false) continue;
    const v = [];
    if (h.ressenti in RESSENTI) v.push(RESSENTI[h.ressenti]);
    if (h.quiz && h.quiz[1]) v.push(h.quiz[0] / h.quiz[1]);
    if (h.copie_sur_20 !== undefined && h.copie_sur_20 !== null) v.push(h.copie_sur_20 / 20.0);
    if (h.repetition) v.push(Math.min(1.0, 0.5 + 0.15 * h.repetition));
    if (v.length) res.push([h.matiere, h.chapitre, h.date, v.reduce((a, b) => a + b, 0) / v.length]);
  }
  return res.sort((a, b) => cmp(a[0], b[0]) || cmp(a[1], b[1]) || cmp(a[2], b[2]));
}

export function maitrise(historique, chapitres, jour, r) {
  r = R(r);
  const n0 = jourNum(jour), poids = new Map(), somme = new Map(), K = (m, c) => `${m}\u0000${c}`;
  for (const [m, c, d, v] of faits(historique)) {
    const age = Math.max(0, n0 - jourNum(d)), w = 0.5 ** (age / r.demi_vie_jours), k = K(m, c);
    poids.set(k, (poids.get(k) || 0.0) + w); somme.set(k, (somme.get(k) || 0.0) + w * v);
  }
  const res = {};
  for (const m of Object.keys(chapitres).sort()) {
    const cs = {};
    for (const c of chapitres[m]) { const k = K(m, c), x = poids.has(k) ? arrondi(somme.get(k) / poids.get(k)) : null; cs[c] = { maitrise: x, statut: statut(x, r) }; }
    const connus = Object.values(cs).map((v) => v.maitrise).filter((x) => x !== null);
    const moy = connus.length ? arrondi(connus.reduce((a, b) => a + b, 0) / connus.length) : null;
    res[m] = { chapitres: cs, maitrise: moy, statut: statut(moy, r),
      compte: Object.fromEntries(['à revoir', 'en cours', 'maîtrisé', 'pas commencé'].map((s) => [s, Object.values(cs).filter((v) => v.statut === s).length])) };
  }
  return res;
}

export function courbes(pronote) {
  const noms = pronote.noms_matieres || {}, par = {};
  for (const n of [...(pronote.notes || [])].sort((a, b) => cmp(a.matiere, b.matiere) || cmp(a.date, b.date))) (par[n.matiere] = par[n.matiere] || []).push(n);
  const res = {};
  for (const code of Object.keys(par).sort()) {
    const pts = par[code].map((n) => ({ date: n.date, note: arrondi(n.note * 20.0 / (n.sur ?? 20)), coefficient: n.coefficient ?? 1 }));
    const moy = arrondi(pts.reduce((s, p) => s + p.note * p.coefficient, 0) / pts.reduce((s, p) => s + p.coefficient, 0));
    let pente = 0.0;
    if (pts.length >= 2) {
      const xs = pts.map((p) => (jourNum(p.date) - jourNum(pts[0].date)) / 30.0), ys = pts.map((p) => p.note);
      const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length;
      const den = xs.reduce((s, x) => s + (x - mx) ** 2, 0);
      pente = den ? arrondi(xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / den) : 0.0;
    }
    res[noms[code] ?? code] = { points: pts, moyenne: moy, pente_par_mois: pente,
      tendance: Math.abs(pente) < PROGRESSION.stable ? 'stable' : pente > 0 ? 'en hausse' : 'en baisse' };
  }
  return res;
}

export function predictions(pronote, carte, seancesPrevues, jour, r) {
  r = R(r);
  const noms = pronote.noms_matieres || {}, res = [];
  for (const e of [...(pronote.evaluations || [])].sort((a, b) => cmp(a.date, b.date) || cmp(a.id, b.id))) {
    const d = jourNum(e.date) - jourNum(jour);
    if (d < 0) continue;
    const m = noms[e.matiere] ?? e.matiere, chap = e.chapitres || [], mc = (carte[m] || {}).chapitres || {};
    const valeurs = Object.fromEntries(chap.map((c) => [c, (mc[c] || {}).maitrise ?? null]));
    const vs = Object.values(valeurs);
    const base = vs.length ? vs.reduce((s, v) => s + (v === null ? r.maitrise_inconnue : v), 0) / vs.length : r.maitrise_inconnue;
    const contrib = seancesPrevues.filter((s) => s.matiere === m && chap.includes(s.chapitre) && s.debut.slice(0, 10) < e.date);
    const pret = Math.min(r.plafond, 1.0 - (1.0 - base) * (1.0 - r.gain_seance) ** contrib.length);
    const manque = chap.filter((c) => (valeurs[c] || 0) < r.seuil_maitrise).sort((a, b) => (valeurs[a] || 0) - (valeurs[b] || 0) || cmp(a, b));
    const aFaire = manque.map((c) => `Revoir « ${c} » (${valeurs[c] === null ? 'jamais travaillé' : statut(valeurs[c], r)})`);
    let besoin = 0, x = pret;
    while (x < r.seuil_maitrise && besoin < 10) { besoin++; x = 1.0 - (1.0 - x) * (1.0 - r.gain_seance); }
    if (besoin) aFaire.push(`Encore ${besoin} séance(s) pour viser ${Math.trunc(r.seuil_maitrise * 100)} %`);
    res.push({ matiere: m, date: e.date, dans_jours: d, libelle: e.libelle ?? 'Contrôle', chapitres: chap, pret: Math.trunc(pret * 100 + 0.5), a_faire: aFaire,
      seances: contrib.map((s) => ({ debut: s.debut, chapitre: s.chapitre })), methode: METHODE });
  }
  return res;
}

export function ligneBriefing(liste) {
  if (!liste.length) return null;
  const p = liste[0], quand = p.dans_jours === 0 ? "aujourd'hui" : p.dans_jours === 1 ? 'demain' : `dans ${p.dans_jours} jours`;
  const m = p.matiere === p.matiere.toUpperCase() ? p.matiere : p.matiere[0].toLowerCase() + p.matiere.slice(1);
  const de = 'aeiouyéèêàâîïôûh'.includes(m.slice(0, 1).toLowerCase()) ? "d'" : 'de ';
  return `Contrôle ${de}${m} ${quand} : prêt à ${p.pret} % (estimation).`;
}
export const ligneNotification = (liste) => (!liste.length ? null : `Préparation du prochain contrôle : ${liste[0].pret} % (estimation).`);
