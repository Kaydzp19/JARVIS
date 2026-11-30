// CRÉNEAUX de révision — jumeau de noyau/regions/creneaux.py (V3, lot 4). Voir le Python pour les explications.
import { absolu, hhmm, isoJour, jourNum, jourSemaine, lienObsidian, minutesMax, mn, reglagesPlanif } from './planif.js';

export const CRENEAUX = { calendrier_revisions: 'Révisions', repli_calendrier_dedie: false, cible: 14.0, duree_min: 20, horizon_jours: 14,
  coefficients: false, base_sans_controle: 0.12, stabilite: 0.7, decroissance: 0.45 };
export const MAITRISE = { facile: 0.8, correct: 0.6, difficile: 0.3 };
export const MAITRISE_INCONNUE = 0.45;
const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const R = (r) => ({ ...CRENEAUX, ...(r || {}) });
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
export const borner = (x, a = 0.0, b = 1.0) => (x < a ? a : x > b ? b : x);
export const arrondi = (x, n = 4) => { const p = 10 ** n; return Math.trunc(x * p + (x >= 0 ? 0.5 : -0.5)) / p; };
const fmt = (x) => (Number.isInteger(x) ? x.toFixed(1) : String(x));          // comme str(float) en Python
export const nomMatiere = (pronote, code) => (pronote.noms_matieres || {})[code] ?? code;

export function moyennes(pronote) {
  const s = {}, c = {};
  for (const n of [...(pronote.notes || [])].sort((a, b) => cmp(a.matiere, b.matiere) || cmp(a.date, b.date))) {
    const v = n.note * 20.0 / (n.sur ?? 20), k = n.coefficient ?? 1;
    s[n.matiere] = (s[n.matiere] || 0.0) + v * k; c[n.matiere] = (c[n.matiere] || 0.0) + k;
  }
  return Object.fromEntries(Object.keys(s).sort().map((k) => [k, arrondi(s[k] / c[k], 2)]));
}

export function profilsMatieres(pronote, profils, r) {
  r = R(r);
  const moy = moyennes(pronote), coefs = pronote.coefficients || {}, cmax = Math.max(...Object.values(coefs), 1), res = {};
  for (const code of pronote.matieres || []) {
    const nom = nomMatiere(pronote, code);
    const p = { poids: 1.0, seances_semaine: 2, duree: 45, difficulte: 'moyenne', ...((profils || {})[nom] || {}) };
    const m = moy[code];
    let faiblesse = m === undefined ? 0.5 : 0.15 + 0.85 * borner((r.cible - m) / (r.cible / 2));
    if (p.difficulte === 'difficile') faiblesse = Math.min(1.0, faiblesse + 0.1);
    else if (p.difficulte === 'facile') faiblesse = Math.max(0.05, faiblesse - 0.1);
    if (r.coefficients) faiblesse *= 0.5 + 0.5 * (coefs[code] ?? 1) / cmax;
    res[nom] = { ...p, code, moyenne: m ?? null, faiblesse: arrondi(faiblesse) };
  }
  return res;
}

export function maitriseChapitre(historique, matiere, chapitre) {
  const h = (historique || []).filter((x) => x.matiere === matiere && x.chapitre === chapitre && x.fait);
  if (!h.length) return MAITRISE_INCONNUE;
  const d = [...h].sort((a, b) => cmp(a.date || '', b.date || ''))[h.length - 1];
  return MAITRISE[d.ressenti] ?? MAITRISE_INCONNUE;
}

export function proximite(dansJours, r) {
  r = R(r);
  if (dansJours === null || dansJours === undefined) return r.base_sans_controle;
  if (dansJours <= 0) return 0.0;
  return 1.0 / (1.0 + Math.max(0, dansJours - 1) / 3.0);
}

const ressenti = (m) => (Object.entries(MAITRISE).find(([, v]) => v === m) || ['?'])[0];

export function besoins(pronote, profils, historique, jour, r) {
  r = R(r);
  const pm = profilsMatieres(pronote, profils, r), n0 = jourNum(jour), controles = new Map();
  const cle = (m, c) => `${m}\u0000${c}`;
  for (const e of [...(pronote.evaluations || [])].sort((a, b) => cmp(a.date, b.date) || cmp(a.id, b.id))) {
    const d = jourNum(e.date) - n0;
    if (d >= 0 && d <= r.horizon_jours) for (const c of e.chapitres || []) { const k = cle(nomMatiere(pronote, e.matiere), c); if (!controles.has(k)) controles.set(k, [d, e.date]); }
  }
  const res = [];
  for (const nom of Object.keys(pm).sort()) {
    const p = pm[nom], chapitres = [...((pronote.chapitres || {})[nom] || [])];
    for (const k of [...controles.keys()].sort()) { const [m, c] = k.split('\u0000'); if (m === nom && !chapitres.includes(c)) chapitres.push(c); }
    for (const c of chapitres) {
      const ctrl = controles.get(cle(nom, c)), maitrise = maitriseChapitre(historique, nom, c), prox = proximite(ctrl ? ctrl[0] : null, r);
      const score = p.faiblesse * (1.0 - maitrise) * prox * p.poids, morceaux = [];
      if (ctrl) morceaux.push('contrôle ' + (ctrl[0] === 0 ? "aujourd'hui" : ctrl[0] === 1 ? 'demain' : `dans ${ctrl[0]} jours`));
      if (p.moyenne !== null && p.moyenne < r.cible) morceaux.push(`moyenne ${fmt(p.moyenne).replace('.', ',')} à remonter`);
      morceaux.push(maitrise === MAITRISE_INCONNUE ? 'chapitre jamais révisé' : `dernière séance jugée « ${ressenti(maitrise)} »`);
      res.push({ matiere: nom, chapitre: c, score: arrondi(score), base: arrondi(p.faiblesse * (1.0 - maitrise) * p.poids),
        controle: ctrl ? ctrl[1] : null, raison: morceaux.join(' ; ') });
    }
  }
  return res.sort((a, b) => b.score - a.score || cmp(a.matiere, b.matiere) || cmp(a.chapitre, b.chapitre));
}

export function creneauxRevision(evenements, nomCalendrier, maintenant, sommeil = [], r) {
  r = R(r);
  const t0 = absolu(maintenant), fin = (jourNum(maintenant.slice(0, 10)) + r.horizon_jours) * 1440;
  return evenements.filter((e) => e.calendrier_nom === nomCalendrier && !e.journee && absolu(e.debut) >= t0 && absolu(e.debut) < fin
    && !sommeil.some(([a, b]) => absolu(e.debut) < absolu(b) && absolu(a) < absolu(e.fin)))
    .sort((a, b) => cmp(a.debut, b.debut) || cmp(a.uid, b.uid));
}

export function seanceUtile(matiere, chapitre, duree) {
  const parts = duree < 30 ? [['Explication simple', 0.4], ['Rappel actif : questions sans regarder le cours', 0.6]]
    : [['Explication simple', 0.3], ['Rappel actif : questions sans regarder le cours', 0.3], ['Exercices', 0.4]];
  const minutes = []; let reste = duree;
  parts.forEach(([nom, part], i) => {
    const m = i === parts.length - 1 ? reste : Math.max(5, Math.trunc(duree * part / 5 + 0.5) * 5);
    minutes.push({ nom, minutes: m }); reste -= m;
  });
  return { objectif: `À la fin, je sais expliquer « ${chapitre} » sans mon cours et réussir un exercice type.`, parties: minutes, duree, matiere, chapitre };
}

export function remplir(creneaux, listeBesoins, profils, pronote, maintenant, r, rp, precedent = null) {
  r = R(r); rp = reglagesPlanif(rp);
  const pm = profilsMatieres(pronote, profils, r), K = (m, c) => `${m}\u0000${c}`;
  const info = new Map(listeBesoins.map((b) => [K(b.matiere, b.chapitre), b])), usure = new Map([...info.keys()].map((k) => [k, 1.0]));
  const scoreDuJour = (k, j) => { const b = info.get(k), d = b.controle ? jourNum(b.controle) - j : null; return arrondi(b.base * proximite(d, r) * usure.get(k)); };
  const budget = {}, compte = {}, affectations = [], libres = [], lendemains = {};
  for (const e of pronote.evaluations || []) for (const k of [0, 1]) { const j = isoJour(jourNum(e.date) + k); (lendemains[j] = lendemains[j] || new Set()).add(nomMatiere(pronote, e.matiere)); }
  const avant = Object.fromEntries(((precedent || {}).affectations || []).map((a) => [a.uid, a]));
  const ordre = (a, b) => cmp(a.split('\u0000')[0], b.split('\u0000')[0]) || cmp(a.split('\u0000')[1], b.split('\u0000')[1]);
  for (const c of creneaux) {
    const j = jourNum(c.debut.slice(0, 10));
    if (!(j in budget)) budget[j] = minutesMax(j, rp);
    const long = absolu(c.fin) - absolu(c.debut), utile = Math.min(long, budget[j]);
    if (utile < r.duree_min) { libres.push({ uid: c.uid, raison: 'limite du jour atteinte (1 h en semaine, 3 h le week-end)' }); continue; }
    const semaine = Math.floor((j - jourNum(maintenant.slice(0, 10))) / 7), repos = lendemains[c.debut.slice(0, 10)] || new Set();
    const scores = new Map([...info.keys()].map((k) => [k, scoreDuJour(k, j)]));
    const permis = (k) => { const m = k.split('\u0000')[0]; return !repos.has(m) && (compte[`${m}|${semaine}`] || 0) < ((pm[m] || {}).seances_semaine ?? 2) && (scores.get(k) || 0) > 0; };
    const candidats = [...scores.keys()].filter(permis).sort((a, b) => scores.get(b) - scores.get(a) || ordre(a, b));
    if (!candidats.length) { libres.push({ uid: c.uid, raison: "rien d'utile à placer ici" }); continue; }
    let choix = candidats[0];
    const p = avant[c.uid];
    if (p && scores.has(K(p.matiere, p.chapitre)) && permis(K(p.matiere, p.chapitre)) && scores.get(K(p.matiere, p.chapitre)) >= r.stabilite * scores.get(choix)) choix = K(p.matiere, p.chapitre);
    const [mat, chap] = choix.split('\u0000');
    const duree = Math.min(utile, Math.max(r.duree_min, (pm[mat] || {}).duree ?? 45));
    budget[j] -= duree; compte[`${mat}|${semaine}`] = (compte[`${mat}|${semaine}`] || 0) + 1;
    const b = info.get(choix);
    affectations.push({ uid: c.uid, debut: c.debut, fin_creneau: c.fin, fin: `${c.debut.slice(0, 10)}T${hhmm(mn(c.debut.slice(11, 16)) + duree)}`,
      matiere: mat, chapitre: chap, duree, score: scores.get(choix), raison: b.raison, seance: seanceUtile(mat, chap, duree) });
    usure.set(choix, arrondi(usure.get(choix) * r.decroissance));
  }
  return { affectations, libres };
}

export function contenu(aff, coffre) {
  const lien = lienObsidian(coffre, `${aff.matiere}/Seances/${aff.chapitre}`);
  const lignes = [`Chapitre : ${aff.chapitre}`, aff.seance.objectif, ...aff.seance.parties.map((p, i) => `${i + 1}. ${p.nom} (${p.minutes} min)`), `Séance : ${lien}`];
  return { titre: `Révision : ${aff.matiere}`, notes: lignes.join('\n'), url: lien };
}

export class HorsCalendrierRevisions extends Error {}

export function operations(affectations, evenementsCalendrier, origines, coffre) {
  origines = Object.fromEntries(Object.entries(origines || {}).map(([k, v]) => [k, { ...v }]));
  const parUid = Object.fromEntries(affectations.map((a) => [a.uid, a])), ops = [];
  for (const e of [...evenementsCalendrier].sort((a, b) => cmp(a.debut, b.debut) || cmp(a.uid, b.uid))) {
    const a = parUid[e.uid];
    if (a) {
      const c = contenu(a, coffre);
      if (!(e.uid in origines)) origines[e.uid] = { titre: e.titre || '', notes: e.notes || '' };
      if (e.titre !== c.titre || (e.notes || '') !== c.notes) ops.push({ op: 'remplir', uid: e.uid, calendrier: e.calendrier, titre: c.titre, notes: c.notes, url: c.url });
    } else if (e.uid in origines) {
      const o = origines[e.uid]; delete origines[e.uid];
      ops.push({ op: 'restaurer', uid: e.uid, calendrier: e.calendrier, titre: o.titre, notes: o.notes, url: '' });
    }
  }
  return { operations: ops, origines };
}

export const annulerTout = (origines, evenementsCalendrier) => [...evenementsCalendrier].sort((a, b) => cmp(a.debut, b.debut) || cmp(a.uid, b.uid))
  .filter((e) => e.uid in origines).map((e) => ({ op: 'restaurer', uid: e.uid, calendrier: e.calendrier, titre: origines[e.uid].titre, notes: origines[e.uid].notes, url: '' }));

export function garde(ops, evenementsCalendrier) {
  const connus = Object.fromEntries(evenementsCalendrier.map((e) => [e.uid, e.calendrier]));
  for (const o of ops) {
    if (!['remplir', 'restaurer'].includes(o.op)) throw new HorsCalendrierRevisions(`opération interdite : ${o.op} (JARVIS ne crée ni ne supprime aucun événement)`);
    if (connus[o.uid] !== o.calendrier) throw new HorsCalendrierRevisions(`« ${o.uid} » n'est pas un créneau du calendrier de révisions`);
  }
  return true;
}

export function appliquer(evenements, ops) {
  const par = Object.fromEntries(ops.map((o) => [o.uid, o]));
  return evenements.map((e) => { const o = par[e.uid]; return o && o.calendrier === e.calendrier ? { ...e, titre: o.titre, notes: o.notes } : { ...e }; });
}

export function causes(pronoteAvant, pronoteApres, creneauxAvant, creneauxApres) {
  const res = {}, poser = (k, v) => { if (!(k in res)) res[k] = v; };
  const av = Object.fromEntries((pronoteAvant.evaluations || []).map((e) => [e.id, e]));
  for (const e of [...(pronoteApres.evaluations || [])].sort((a, b) => cmp(a.id, b.id))) {
    const a = av[e.id], nom = nomMatiere(pronoteApres, e.matiere);
    if (a && a.date !== e.date) poser(nom, e.date < a.date ? 'le contrôle est avancé' : 'le contrôle est reculé');
    else if (!a) poser(nom, 'un nouveau contrôle est annoncé');
  }
  const moy = moyennes(pronoteAvant), vus = new Set((pronoteAvant.notes || []).map((n) => `${n.matiere}|${n.date}|${n.note}`));
  for (const n of [...(pronoteApres.notes || [])].sort((a, b) => cmp(a.date, b.date) || cmp(a.matiere, b.matiere)))
    if (!vus.has(`${n.matiere}|${n.date}|${n.note}`) && n.note * 20.0 / (n.sur ?? 20) < (moy[n.matiere] ?? 20) - 1) poser(nomMatiere(pronoteApres, n.matiere), 'une note plus basse vient de tomber');
  const apres = new Set(creneauxApres.map((c) => c.uid));
  if (creneauxAvant.some((c) => !apres.has(c.uid))) poser('*', 'un créneau a sauté');
  return res;
}

const quand = (iso) => `${JOURS[jourSemaine(jourNum(iso.slice(0, 10)))]} ${+iso.slice(11, 13)} h` + (iso.slice(14, 16) !== '00' ? ' ' + iso.slice(14, 16) : '');
const min = (nom) => (nom === nom.toUpperCase() ? nom : nom[0].toLowerCase() + nom.slice(1));

export function expliquer(avant, apres, listeCauses, creneauxApres = null) {
  const restants = creneauxApres === null ? null : new Set(creneauxApres.map((c) => c.uid));
  const K = (a) => `${a.matiere}\u0000${a.chapitre}`;
  const pa = Object.fromEntries(((avant || {}).affectations || []).map((a) => [K(a), a])), pb = Object.fromEntries(((apres || {}).affectations || []).map((a) => [K(a), a]));
  const defaut = listeCauses['*'] ?? 'pour mieux répartir la semaine', lignes = [];
  const cles = [...new Set([...Object.keys(pa), ...Object.keys(pb)])].sort((x, y) => cmp((pb[x] || pa[x]).debut, (pb[y] || pa[y]).debut) || cmp(x.split('\u0000')[0], y.split('\u0000')[0]) || cmp(x.split('\u0000')[1], y.split('\u0000')[1]));
  for (const k of cles) {
    const a = pa[k], b = pb[k], [mat, chap] = k.split('\u0000');
    let cause = listeCauses[mat] ?? defaut;
    if (a && restants !== null && !restants.has(a.uid)) cause = 'son créneau a sauté';
    if (a && b && a.debut !== b.debut) lignes.push(`J'ai décalé la séance de ${min(mat)} à ${quand(b.debut)}, car ${cause}.`);
    else if (b && !a) lignes.push(`J'ai ajouté une séance de ${min(mat)} (${chap}) ${quand(b.debut)}, car ${cause}.`);
    else if (a && !b) lignes.push(`J'ai retiré la séance de ${min(mat)} (${chap}) prévue ${quand(a.debut)}, car ${cause}.`);
  }
  return lignes;
}
