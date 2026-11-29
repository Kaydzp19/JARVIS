// Néocortex : graphe, parcours d'une sollicitation, plasticité — jumeau de noyau/regions/neocortex.py.
import * as L from './langage.js';
import { max, q, reglages, trier } from './commun.js';

export function synapsesDeDepart(notes, r) {
  r = reglages(r);
  const index = new Map();
  for (const n of notes) { const k = n.projet + '\u0000' + L.normaliser(n.titre); if (!index.has(k)) index.set(k, n.id); }
  const res = [], vues = new Set();
  for (const n of notes.slice().sort((a, b) => a.id - b.id)) {
    for (const titre of n.liens || []) {
      const b = index.get(n.projet + '\u0000' + L.normaliser(titre));
      if (b == null || b === n.id || vues.has(n.id + ',' + b)) continue;
      vues.add(n.id + ',' + b);
      res.push({ id: res.length + 1, a: n.id, b, poids: r.poids_initial, epinglee: false, archivee: false, projet: n.projet });
    }
  }
  return res;
}

export function synapsesEntreProjets(notes, synapses) {
  const projet = new Map(notes.map((n) => [n.id, n.projet]));
  return synapses.filter((s) => projet.get(s.a) !== projet.get(s.b));
}

export function vecteurs(notes, modele) {
  const v = {};
  for (const n of notes) v[n.id] = modele.vecteur(n.titre + '\n' + n.texte);
  return v;
}

export function noter(notes, requete, synapses, modele, importances, r, vecs) {
  r = reglages(r); importances = importances || {}; vecs = vecs || vecteurs(notes, modele);
  const qv = modele.vecteur(requete), qm = new Set(L.mots(requete)), bruts = {};
  for (const n of notes) {
    const titre = new Set(L.mots(n.titre)), texte = new Set(L.mots(n.texte));
    let s = 0;
    for (const m of qm) s += (titre.has(m) ? 3 : 0) + (texte.has(m) ? 1 : 0);
    bruts[n.id] = s;
  }
  const mmax = max(Object.values(bruts), 0) || 1;
  const force = {};
  for (const s of synapses) {
    if (s.archivee) continue;
    force[s.a] = (force[s.a] || 0.0) + s.poids;
    force[s.b] = (force[s.b] || 0.0) + s.poids;
  }
  const fmax = max(Object.values(force), 0.0) || 1.0;
  const pImp = r.amygdale ? r.poids_importance : 0.0;
  const res = notes.map((n) => {
    const sens = Math.max(0.0, L.cosinus(qv, vecs[n.id]));
    const m = bruts[n.id] / mmax, f = (force[n.id] || 0.0) / fmax, imp = importances[n.id] || 0.0;
    let score = r.poids_sens * sens + r.poids_mots * m + r.poids_force * f + pImp * imp;
    if (n.quarantaine) score = score * r.poids_non_valide;
    return { id: n.id, score, sens, mots: m, force: f, importance: imp };
  });
  return trier(res, 'score');
}

export function propager(notation, synapses, notes, r) {
  r = reglages(r);
  const quarantaine = new Set(notes.filter((n) => n.quarantaine).map((n) => n.id));
  const score = {};
  for (const x of notation) score[x.id] = x.score;
  const voisins = new Map();
  const ajouter = (k, v) => { if (!voisins.has(k)) voisins.set(k, []); voisins.get(k).push(v); };
  for (const s of synapses) {
    if (s.archivee || quarantaine.has(s.a) || quarantaine.has(s.b)) continue;
    ajouter(s.a, [s.b, s.poids, s.id]); ajouter(s.b, [s.a, s.poids, s.id]);
  }
  for (const v of voisins.values()) v.sort((x, y) => (x[2] - y[2]) || (x[0] - y[0]));
  const graines = notation.slice(0, r.nb_graines).filter((x) => x.score > 0 && !quarantaine.has(x.id)).map((x) => x.id);
  const gset = new Set(graines);
  const activation = {}, parent = {}, traversees = [];
  for (const g of graines) activation[g] = score[g];
  let front = graines.slice();
  for (let pas = 1; pas <= r.pas; pas++) {
    const suivant = [];
    for (const u of front) {
      for (const [v, w, sid] of voisins.get(u) || []) {
        const apport = activation[u] * w * r.amorti;
        if (apport < r.seuil_propagation) continue;
        traversees.push({ synapse: sid, de: u, vers: v, poids: w, apport, pas });
        if (!gset.has(v) && q(apport) > q(activation[v] ?? 0.0)) { activation[v] = apport; parent[v] = u; suivant.push(v); }
      }
    }
    front = suivant;
  }
  return { graines, activation, parent, traversees };
}

export function selectionner(notation, propagation, r) {
  r = reglages(r);
  const graines = new Set(propagation.graines);
  const finals = notation.map((x) => ({ id: x.id, score: x.score + (graines.has(x.id) ? 0.0 : 0.5 * (propagation.activation[x.id] ?? 0.0)) }));
  const retenues = trier(finals, 'score').filter((x) => x.score > 0).slice(0, r.limite);
  const ids = retenues.map((x) => x.id), inter = new Set();
  for (const i of ids) {
    let n = i, garde = 0;
    while (n in propagation.parent && garde < 10) { n = propagation.parent[n]; garde++; if (!ids.includes(n)) inter.add(n); }
  }
  return { retenues: retenues.map((x, k) => ({ ...x, rang: k + 1 })), intermediaires: [...inter].sort((a, b) => a - b) };
}

export function solliciter(notes, requete, synapses, modele, projet, importances, r, vecs) {
  r = reglages(r);
  const du = notes.filter((n) => n.projet === projet), ids = new Set(du.map((n) => n.id));
  const syn = synapses.filter((s) => ids.has(s.a) && ids.has(s.b));
  const notation = noter(du, requete, syn, modele, importances, r, vecs);
  const prop = propager(notation, syn, du, r);
  const sel = selectionner(notation, prop, r);
  const utiles = new Set([...sel.retenues.map((x) => x.id), ...sel.intermediaires]);
  return { projet, requete, modele: modele.nom, appel_ia: false, notation, graines: prop.graines,
    synapses_traversees: prop.traversees.filter((t) => utiles.has(t.de) && utiles.has(t.vers)),
    retenues: sel.retenues, intermediaires: sel.intermediaires };
}

export function nuit(synapses, servies, importances, r) {
  r = reglages(r); importances = importances || {};
  const couples = new Set();
  for (const g of servies) for (let i = 0; i < g.length; i++) for (const b of g.slice(i + 1)) {
    couples.add(g[i] + ',' + b); if (r.deux_sens) couples.add(b + ',' + g[i]);
  }
  const nouvelles = [], renforcees = [], archivees = [];
  for (const s0 of synapses) {
    const s = { ...s0 };
    if (s.archivee) { nouvelles.push(s); continue; }
    const servie = couples.has(s.a + ',' + s.b);
    let oubli;
    if (s.epinglee && r.epinglage) oubli = 0.0;
    else {
      const ralenti = r.amygdale ? r.amygdale_ralentit_oubli * Math.max(importances[s.a] || 0.0, importances[s.b] || 0.0) : 0.0;
      oubli = r.oubli * (1 - ralenti);
      if (r.oubli_en_courbe) oubli = oubli / (s.stabilite ?? 1);
    }
    if (r.oubli_en_courbe) {
      if (servie) {
        if ((s.repos ?? 0) >= r.espacement_min) s.stabilite = (s.stabilite ?? 1) + 1;
        s.repos = 0;
      } else s.repos = (s.repos ?? 0) + 1;
    }
    s.poids = Math.min(r.plafond, (1 - oubli) * s.poids + (servie ? r.apprentissage : 0.0));
    if (servie) renforcees.push(s.id);
    else if (s.poids < r.seuil_archivage && !(s.epinglee && r.epinglage)) { s.archivee = true; archivees.push(s.id); }
    nouvelles.push(s);
  }
  return [nouvelles, { renforcees, archivees }];
}

export function simulerNuits(synapses, nb, serviesParNuit, importances, r) {
  const historique = [];
  for (let k = 0; k < nb; k++) {
    const [s2, bilan] = nuit(synapses, (serviesParNuit || {})[k] || [], importances, r);
    synapses = s2;
    const actives = synapses.filter((s) => !s.archivee);
    let somme = 0;
    for (const s of actives) somme += s.poids;
    historique.push({ nuit: k + 1, actives: actives.length, archivees: synapses.length - actives.length,
      renforcees: bilan.renforcees.length, poids_moyen: actives.length ? somme / actives.length : 0.0 });
  }
  return [synapses, historique];
}
