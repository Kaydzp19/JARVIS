// Pronote, partie pure — jumeau de projets/revisions/pronote/pronote_moteur.py (lecture seule : rien n'écrit sur Pronote).
import { fnv1a } from '../../../moteur/commun.js';
import { norm, rapprocherMatiere } from './seance.js';
import { isoJour, jourNum, absolu } from './planif.js';

export const CATEGORIES = ['evaluations', 'edt', 'devoirs', 'notes', 'contenu_cours', 'pieces_jointes', 'informations', 'absences'];
export const LIBELLES = { evaluations: 'contrôle', edt: 'cours', devoirs: 'devoir', notes: 'note', contenu_cours: 'contenu de cours',
  pieces_jointes: 'pièce jointe', informations: 'information', absences: 'absence' };
export const RYTHME = { intervalle_min: 180, avant_seance_min: 15, ecart_min: 10, recul_min: 5, recul_max: 360 };
const PLANNING = new Set(['evaluations', 'edt', 'devoirs', 'notes', 'contenu_cours', 'pieces_jointes']);
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function chaine(t) {
  let r = '"';
  for (const ch of t) {
    if (ch === '"' || ch === '\\') r += '\\' + ch;
    else if (ch === '\n') r += '\\n'; else if (ch === '\t') r += '\\t'; else if (ch === '\r') r += '\\r';
    else if (ch.codePointAt(0) < 0x20) r += '\\u' + ch.codePointAt(0).toString(16).padStart(4, '0');
    else r += ch;
  }
  return r + '"';
}
export function canon(x) {
  if (x === null || x === undefined) return 'null';
  if (x === true) return 'true';
  if (x === false) return 'false';
  if (typeof x === 'number') return String(x);
  if (typeof x === 'string') return chaine(x);
  if (Array.isArray(x)) return '[' + x.map(canon).join(',') + ']';
  return '{' + Object.keys(x).sort(cmp).map((k) => chaine(k) + ':' + canon(x[k])).join(',') + '}';
}
export const empreinte = (x) => fnv1a(canon(x)).toString(16).padStart(8, '0');

export function cle(categorie, e) {
  if (e.id) return `${categorie}:${e.id}`;
  const g = (k) => (e[k] === undefined ? null : e[k]);
  const m = {
    edt: [g('date'), g('debut'), g('matiere')],
    devoirs: [g('matiere'), g('pour_le'), (e.description || '').slice(0, 60)],
    notes: [g('matiere'), g('date'), g('sur'), g('coefficient'), g('libelle')],
    contenu_cours: [g('matiere'), g('date'), g('titre')],
    pieces_jointes: [g('matiere'), g('date'), g('nom')],
    informations: [g('date'), (e.titre || e.texte || '').slice(0, 60)],
    absences: [g('date'), g('debut')],
    evaluations: [g('matiere'), g('date'), g('libelle')],
  }[categorie];
  return `${categorie}:${empreinte(m)}`;
}
export function normaliser(brut) {
  const res = Object.fromEntries(CATEGORIES.map((c) => [c, {}]));
  for (const c of CATEGORIES) {
    for (let e of brut[c] || []) {
      e = { ...e };
      if (c === 'edt' && !('date' in e) && brut.semaine) e.date = isoJour(jourNum(brut.semaine) + e.jour);
      res[c][cle(c, e)] = e;
    }
  }
  if (brut.appreciations && typeof brut.appreciations === 'object' && !Array.isArray(brut.appreciations)) {
    res.appreciations = Object.fromEntries(Object.entries(brut.appreciations).sort((a, b) => cmp(a[0], b[0])).map(([m, t]) => [`appreciations:${m}`, { matiere: m, texte: t }]));
  }
  return res;
}
const jjmm = (iso) => (iso && iso.length >= 10 ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '?');
export function resume(categorie, e, action) {
  const m = e.matiere || '';
  const trois = (a, b, c) => (action === 'nouveau' ? a : action === 'modifie' ? b : c);
  if (categorie === 'evaluations') return `${trois('nouveau contrôle', 'contrôle modifié', 'contrôle retiré')} en ${m} le ${jjmm(e.date)}`;
  if (categorie === 'edt') {
    if (action === 'modifie' && e.statut === 'annulé') return `cours annulé : ${m} le ${jjmm(e.date)} à ${e.debut}`;
    return `${trois('nouveau cours', 'cours modifié', 'cours retiré')} : ${m} le ${jjmm(e.date)} à ${e.debut}`;
  }
  if (categorie === 'devoirs') return `${trois('nouveau devoir', 'devoir modifié', 'devoir retiré')} en ${m} pour le ${jjmm(e.pour_le)}`;
  if (categorie === 'notes') return trois(`nouvelle note en ${m}`, `note modifiée en ${m}`, `note retirée en ${m}`);
  if (categorie === 'appreciations') return `appréciation mise à jour en ${m}`;
  if (categorie === 'contenu_cours') return `${trois('nouveau contenu', 'contenu modifié', 'contenu retiré')} de cours en ${m} (${jjmm(e.date)})`;
  if (categorie === 'pieces_jointes') return `${trois('nouvelle pièce jointe', 'pièce jointe modifiée', 'pièce jointe retirée')} en ${m}`;
  if (categorie === 'informations') return `${trois('nouvelle information', 'information modifiée', 'information retirée')} du ${jjmm(e.date)}`;
  return `${trois('nouvelle absence', 'absence modifiée', 'absence retirée')} du ${jjmm(e.date)}`;
}
export function differences(avant, apres) {
  const res = [];
  for (const c of CATEGORIES.concat(['appreciations'])) {
    const a = (avant || {})[c] || {}, b = apres[c] || {};
    for (const k of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort(cmp)) {
      if (k in a && k in b) {
        if (empreinte(a[k]) === empreinte(b[k])) continue;
        const champs = [...new Set([...Object.keys(a[k]), ...Object.keys(b[k])])].filter((x) => canon(a[k][x]) !== canon(b[k][x])).sort(cmp);
        res.push({ categorie: c, action: 'modifie', cle: k, champs, resume: resume(c, b[k], 'modifie') });
      } else if (k in b) res.push({ categorie: c, action: 'nouveau', cle: k, champs: [], resume: resume(c, b[k], 'nouveau') });
      else res.push({ categorie: c, action: 'supprime', cle: k, champs: [], resume: resume(c, a[k], 'supprime') });
    }
  }
  return res;
}
export function aReplanifier(diff) { const r = diff.filter((d) => PLANNING.has(d.categorie)).map((d) => d.resume); return [r.length > 0, r]; }
export function compter(diff) {
  const n = { nouveaux: 0, modifies: 0, supprimes: 0 };
  for (const d of diff) n[{ nouveau: 'nouveaux', modifie: 'modifies', supprime: 'supprimes' }[d.action]] += 1;
  return n;
}
export function recul(echecs, r = null) {
  r = { ...RYTHME, ...(r || {}) };
  return echecs <= 0 ? 0 : Math.min(r.recul_max, r.recul_min * 2 ** (echecs - 1));
}
export function autorise(etat, maintenant, raison = 'rythme', r = null) {
  r = { ...RYTHME, ...(r || {}) };
  const t = absolu(maintenant);
  if (etat.derniere_tentative) {
    const attente = absolu(etat.derniere_tentative) + Math.max(r.ecart_min, recul(etat.echecs || 0, r)) - t;
    if (attente > 0) return [false, attente, etat.echecs ? `recul après ${etat.echecs} erreur${etat.echecs > 1 ? 's' : ''}` : 'limite : une lecture toutes les 10 min au plus'];
  }
  if (raison === 'manuel' || !etat.derniere) return [true, 0, !etat.derniere ? 'première lecture' : 'demandé'];
  const ecart = t - absolu(etat.derniere), seuil = raison === 'avant_seance' ? r.avant_seance_min : r.intervalle_min;
  if (ecart >= seuil) return [true, 0, raison === 'avant_seance' ? 'avant la séance' : 'toutes les 3 h'];
  return [false, seuil - ecart, 'déjà à jour'];
}
export function apresTentative(etat, maintenant, reussi) {
  const e = { ...etat, derniere_tentative: maintenant };
  if (reussi) { e.derniere = maintenant; e.echecs = 0; } else e.echecs = (etat.echecs || 0) + 1;
  return e;
}
export function rattacher(categorie, e, dossiers, cours) {
  const [dossier, score] = rapprocherMatiere(e.matiere || '', dossiers);
  if (dossier === null) return { dossier: null, chapitre: null, certain: false, raison: `matière « ${e.matiere} » sans dossier dans le coffre` };
  if (categorie === 'contenu_cours' && e.titre) return { dossier, chapitre: e.titre, certain: score >= 1.0, raison: 'titre du cours' };
  const date = e.date || e.pour_le || '';
  const memes = cours.filter((c) => c.matiere === e.matiere && c.titre).sort((a, b) => cmp(a.date, b.date) || cmp(a.titre, b.titre));
  const jour = memes.filter((c) => c.date === date);
  if (jour.length) return { dossier, chapitre: jour.at(-1).titre, certain: score >= 1.0, raison: 'cours du même jour' };
  const nom = norm((e.nom || '') + ' ' + (e.description || ''));
  const parNom = memes.filter((c) => norm(c.titre) && nom.includes(norm(c.titre)));
  if (parNom.length) return { dossier, chapitre: parNom.at(-1).titre, certain: score >= 1.0, raison: 'titre du chapitre dans le nom' };
  const avant = memes.filter((c) => c.date <= date);
  if (avant.length) return { dossier, chapitre: avant.at(-1).titre, certain: false, raison: 'déduit du dernier cours avant cette date' };
  return { dossier, chapitre: null, certain: false, raison: 'aucun cours de cette matière avant cette date' };
}
