// Rêve de nuit (4 phases, 00 h 00 – 05 h 45) — jumeau de noyau/regions/reve.py.
import * as L from './langage.js';
import * as N from './neocortex.js';
import * as A from './amygdale.js';
import * as H from './hippocampe.js';
import { Hasard, graine, joursEntre, q, reglages, trier } from './commun.js';

export const minutes = (hhmm) => { const [h, m] = hhmm.split(':'); return +h * 60 + +m; };

export function moment(hhmm, r) {
  r = reglages(r);
  const t = minutes(hhmm);
  if (minutes(r.debut_nuit) <= t && t < minutes(r.fin_nuit)) return 'nuit';
  if (minutes(r.fin_nuit) <= t && t < minutes(r.veille)) return 'reveil';
  return 'veille';
}

export function doublons(notes, vecs, seuil = 0.9) {
  const res = [];
  notes.forEach((a, i) => { for (const b of notes.slice(i + 1)) if (a.projet === b.projet && L.cosinus(vecs[a.id], vecs[b.id]) >= seuil) res.push([a.id, b.id]); });
  return res;
}

export function analyse(notes, synapses, aujourdHui) {
  const liees = new Set();
  for (const s of synapses) if (!s.archivee) { liees.add(s.a); liees.add(s.b); }
  return { relues: notes.length,
    orphelines: notes.filter((n) => !liees.has(n.id) && !n.quarantaine).map((n) => n.id).sort((a, b) => a - b),
    a_revoir: notes.filter((n) => joursEntre(n.date, aujourdHui) > 90).map((n) => n.id).sort((a, b) => a - b) };
}

export function candidates(notes, synapses, vecs, importances, projet, aujourdHui, rejetees = [], r) {
  r = reglages(r);
  const du = notes.filter((n) => n.projet === projet && !n.quarantaine && !n.sensible);
  const voisins = new Map(du.map((n) => [n.id, new Set()]));
  for (const s of synapses) if (!s.archivee && voisins.has(s.a) && voisins.has(s.b)) { voisins.get(s.a).add(s.b); voisins.get(s.b).add(s.a); }
  let paires = [];
  du.forEach((a, i) => {
    for (const b of du.slice(i + 1)) {
      const va = voisins.get(a.id), vb = voisins.get(b.id);
      if (va.has(b.id) || [...va].some((x) => vb.has(x))) continue;
      const sens = L.cosinus(vecs[a.id], vecs[b.id]);
      if (sens >= 0.05 && sens <= 0.7) paires.push({ a: a.id, b: b.id, sens });
    }
  });
  paires = paires.sort((x, y) => (q(y.sens) - q(x.sens)) || (x.a - y.a) || (x.b - y.b)).slice(0, 4 * r.nb_candidates);
  const h = new Hasard(graine(projet, aujourdHui));
  for (let k = paires.length - 1; k > 0; k--) { const j = Math.floor(h.suivant() * (k + 1)); [paires[k], paires[j]] = [paires[j], paires[k]]; }
  const titres = Object.fromEntries(du.map((n) => [n.id, n.titre]));
  const res = paires.slice(0, r.nb_candidates).map((p) => {
    const mb = new Set(L.mots(titres[p.b]));
    const commun = [...new Set(L.mots(titres[p.a]))].filter((x) => mb.has(x)).sort();
    const idee = `Rapprocher « ${titres[p.a]} » et « ${titres[p.b]} »` + (commun.length ? ` (piste : ${commun[0]})` : '');
    const imp = Math.max(importances[p.a] || 0.0, importances[p.b] || 0.0);
    let penalite = 0.0, raisonPenalite = null;
    for (const rej of rejetees) {
      const meme = (rej.a === p.a || rej.a === p.b) && (rej.b === p.a || rej.b === p.b);
      if (meme) { penalite = 0.5; raisonPenalite = rej.raison; }
      else if (rej.projet === projet && [rej.a, rej.b].some((x) => x === p.a || x === p.b)) { penalite = Math.max(penalite, 0.2); raisonPenalite = rej.raison; }
    }
    const score = 0.4 * (1 - p.sens) + 0.4 * p.sens * 2 + 0.2 * imp - penalite;
    return { projet, a: p.a, b: p.b, idee, sens: p.sens, importance: imp, score, penalite, raison_penalite: raisonPenalite };
  });
  res.forEach((c, k) => { c.id = k + 1; });
  return res;
}

export function reveil(toutes, r) {
  r = reglages(r);
  if (!r.une_idee_par_projet) return trier(toutes, 'score').slice(0, 1);
  const gardees = [];
  for (const projet of [...new Set(toutes.map((c) => c.projet))].sort()) {
    const du = trier(toutes.filter((c) => c.projet === projet), 'score');
    if (du.length) gardees.push(du[0]);
  }
  return gardees;
}

export function nuitComplete(notes, synapses, modele, aujourdHui, servies = [], rejetees = [], r, vecs) {
  r = reglages(r);
  vecs = vecs || N.vecteurs(notes, modele);
  const imp = A.importances(notes, aujourdHui, null, r);
  const groupes = [...servies, ...H.rejeu(notes, synapses, aujourdHui, r)];
  const [nouvelles, bilan] = N.nuit(synapses, groupes, imp, r);
  let toutes = [];
  for (const p of [...new Set(notes.map((n) => n.projet))].sort()) toutes = toutes.concat(candidates(notes, nouvelles, vecs, imp, p, aujourdHui, rejetees, r));
  const gardees = reveil(toutes, r);
  return { synapses: nouvelles, compte_rendu: {
    tri: { renforcees: bilan.renforcees.length, archivees: bilan.archivees.length, rejouees: groupes.length - servies.length, doublons: doublons(notes, vecs) },
    analyse: analyse(notes, nouvelles, aujourdHui), reve: { candidates: toutes.length },
    reveil: { idees: gardees.map((c) => ({ projet: c.projet, idee: c.idee, sources: [c.a, c.b], score: c.score })) },
    ids_renforcees: bilan.renforcees, ids_archivees: bilan.archivees } };
}
