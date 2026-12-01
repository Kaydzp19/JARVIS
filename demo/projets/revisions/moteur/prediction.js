// PRÉDICTION DES CONTRÔLES avant leur annonce — jumeau de projets/revisions/planification/prediction/moteur.py.
// Quatre indices (fin de chapitre, appuis du prof, annonces Pronote, rythme), habitudes de chaque prof apprises,
// frise de 4 semaines, séances préparées à 75 % au-dessus de 0,5 dans les 14 jours. Une ESTIMATION, jamais une promesse.
import { isoJour, jourNum } from '../../../moteur/dates.js';

export const PREDICTION = { horizon_semaines: 4, seuil: 0.5, fenetre_preparation: 14, charge: 0.75, p_annonce: 0.97,
  poids_fin: 0.75, poids_rythme: 0.75, bonus_appuis: 0.2, seuil_appuis: 2, voisins: 0.25,
  delai_defaut: 7, intervalle_defaut: 21, taux_defaut: 0.5, delai_max: 14 };
export const METHODE = 'Estimation à partir de quatre indices : fin de chapitre, insistance du prof dans tes cours, annonces Pronote et rythme '
  + 'des contrôles passés ; les habitudes de chaque prof sont apprises et vérifiées avec Pronote. Ce n\'est pas une promesse.';

export const reglages = (r) => ({ ...PREDICTION, ...(r || {}) });
export const r4 = (x) => Math.floor(x * 10000 + 0.5) / 10000;
export const mediane = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : null; };
export const ou = (a, b) => 1 - (1 - a) * (1 - b);
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

export function habitudes(m, jour, r) {
  r = reglages(r);
  const j = jourNum(jour);
  const tests = m.controles.map((c) => jourNum(c.date)).filter((t) => t < j).sort((a, b) => a - b);
  const finis = m.chapitres.filter((c) => c.fin && jourNum(c.fin) <= j - r.delai_max);
  const delais = []; let suivis = 0;
  for (const c of finis) {
    const apres = tests.map((t) => t - jourNum(c.fin)).filter((d) => d >= 0 && d <= r.delai_max);
    if (apres.length) { suivis += 1; delais.push(Math.min(...apres)); }
  }
  const ecarts = tests.slice(1).map((b, i) => b - tests[i]);
  const med = mediane(ecarts);
  const regularite = !ecarts.length ? 0.0 : ecarts.length === 1 ? 0.3 : Math.max(0.0, 1 - (Math.max(...ecarts) - Math.min(...ecarts)) / med);
  return { delai: delais.length ? mediane(delais) : r.delai_defaut, taux_fin: finis.length ? r4(suivis / finis.length) : r.taux_defaut,
    intervalle: med || r.intervalle_defaut, regularite: r4(regularite), dernier: tests.length ? isoJour(tests[tests.length - 1]) : null,
    poids_fin: r.poids_fin, poids_rythme: r.poids_rythme };
}

export function predire(nom, m, jour, hab, r) {
  r = reglages(r);
  hab = hab || habitudes(m, jour, r);
  const j0 = jourNum(jour), n = r.horizon_semaines;
  const pa = Array(n).fill(0.0), pf = Array(n).fill(0.0), pr = Array(n).fill(0.0), attendus = [];
  const semaine = (j) => Math.floor((j - j0) / 7);
  const poser = (tab, jx, force) => {
    const k = semaine(jx);
    for (const [kk, part] of [[k, 1.0], [k - 1, r.voisins], [k + 1, r.voisins]]) if (kk >= 0 && kk < n) tab[kk] = ou(tab[kk], force * part);
  };
  for (const a of m.annonces || []) {
    const ja = jourNum(a.date);
    if (ja - j0 >= 0 && ja - j0 < 7 * n) { pa[semaine(ja)] = ou(pa[semaine(ja)], r.p_annonce); attendus.push([r.p_annonce, a.date, 'annonce Pronote']); }
  }
  const interroges = new Set(m.controles.flatMap((c) => c.chapitres));
  for (const c of m.chapitres) {
    const fin = c.fin || c.fin_prevue;
    if (!fin || interroges.has(c.nom)) continue;
    const jx = jourNum(fin) + hab.delai;
    if (jx < j0) continue;
    let force = hab.taux_fin * hab.poids_fin * (1 + (((m.appuis || {})[c.nom] || 0) >= r.seuil_appuis ? r.bonus_appuis : 0));
    force = Math.min(force, 0.95);
    poser(pf, jx, force);
    attendus.push([force, isoJour(jx), `fin du chapitre « ${c.nom} »`]);
  }
  if (hab.dernier) {
    let jx = jourNum(hab.dernier) + hab.intervalle;
    while (jx < j0) jx += hab.intervalle;
    const force = hab.regularite * hab.poids_rythme;
    while (jx - j0 < 7 * n && force > 0) {
      poser(pr, jx, force);
      attendus.push([force, isoJour(jx), `rythme : un contrôle toutes les ${Math.floor(hab.intervalle / 7)} semaines`]);
      jx += hab.intervalle;
    }
  }
  const semaines = Array.from({ length: n }, (_, k) => ({ debut: isoJour(j0 + 7 * k), p: r4(ou(ou(pa[k], pf[k]), pr[k])),
    indices: { annonce: r4(pa[k]), fin_de_chapitre: r4(pf[k]), rythme: r4(pr[k]) } }));
  let meilleur = null;
  for (const x of attendus) if (!meilleur || x[0] > meilleur[0] || (x[0] === meilleur[0] && jourNum(x[1]) < jourNum(meilleur[1]))) meilleur = x;
  return { matiere: nom, semaines, habitudes: hab, probabilite: Math.max(...semaines.map((s) => s.p)),
    date_probable: meilleur ? meilleur[1] : null, raison: meilleur ? meilleur[2] : 'aucun indice' };
}

export function predireTout(donnees, jour, apprises = {}, r) {
  jour = jour || donnees.aujourd_hui;
  return Object.keys(donnees.matieres).sort(cmp).map((nom) => {
    const m = donnees.matieres[nom], extra = {};
    for (const [k, v] of Object.entries((apprises || {})[nom] || {})) if (k === 'poids_fin' || k === 'poids_rythme') extra[k] = v;
    return predire(nom, m, jour, { ...habitudes(m, jour, r), ...extra }, r);
  });
}

export const jj = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
export function seancesAPreparer(predictions, jour, r) {
  r = reglages(r);
  const res = [];
  for (const p of predictions) {
    for (const s of p.semaines) {
      if (s.p >= r.seuil && jourNum(s.debut) - jourNum(jour) < r.fenetre_preparation) {
        res.push({ matiere: p.matiere, semaine: s.debut, p: s.p, charge: r.charge, annulable: true,
          ligne: `Contrôle probable en ${p.matiere} la semaine du ${jj(s.debut)} (${Math.trunc(s.p * 100 + 0.5)} %) : séances préparées à ${Math.trunc(r.charge * 100)} %. Annuler ?` });
        break;
      }
    }
  }
  return res;
}
export function veriteSemaines(donnees, jour, r) {
  r = reglages(r);
  const j0 = jourNum(jour || donnees.aujourd_hui), res = {};
  for (const nom of Object.keys(donnees.matieres).sort(cmp)) {
    const v = Array(r.horizon_semaines).fill(0);
    for (const d of donnees.matieres[nom].verite || []) { const k = Math.floor((jourNum(d) - j0) / 7); if (k >= 0 && k < r.horizon_semaines) v[k] = 1; }
    res[nom] = v;
  }
  return res;
}
export function brier(predictions, verite) {
  const paires = predictions.flatMap((p) => p.semaines.map((s, k) => [s.p, verite[p.matiere][k]]));
  return paires.length ? r4(paires.reduce((t, [a, b]) => t + (a - b) ** 2, 0) / paires.length) : 0.0;
}
export function brierReference(verite) {
  const v = Object.values(verite).flat();
  if (!v.length) return 0.0;
  const f = v.reduce((a, b) => a + b, 0) / v.length;
  return r4(v.reduce((t, x) => t + (f - x) ** 2, 0) / v.length);
}
export function verifier(predictions, verite, r) {
  r = reglages(r);
  return predictions.map((p) => {
    const v = verite[p.matiere];
    const prevues = new Set(p.semaines.map((s, k) => (s.p >= r.seuil ? k : -1)).filter((k) => k >= 0));
    const reels = new Set(v.map((x, k) => (x ? k : -1)).filter((k) => k >= 0));
    return { matiere: p.matiere, justes: [...prevues].filter((k) => reels.has(k)).length, fausses_alertes: [...prevues].filter((k) => !reels.has(k)).length,
      manques: [...reels].filter((k) => !prevues.has(k)).length };
  });
}
export function apprendre(apprises, predictions, verite, r) {
  r = reglages(r);
  const res = Object.fromEntries(Object.entries(apprises || {}).map(([k, v]) => [k, { ...v }]));
  for (const p of predictions) {
    const h = res[p.matiere] || (res[p.matiere] = { poids_fin: p.habitudes.poids_fin, poids_rythme: p.habitudes.poids_rythme });
    p.semaines.forEach((s, k) => {
      const y = verite[p.matiere][k];
      for (const [indice, cle] of [['fin_de_chapitre', 'poids_fin'], ['rythme', 'poids_rythme']]) {
        if (s.indices[indice] >= r.seuil / 2) h[cle] = r4(y ? Math.min(0.95, h[cle] * 1.1) : Math.max(0.05, h[cle] * 0.8));
      }
    });
  }
  return res;
}
