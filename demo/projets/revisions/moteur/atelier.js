// L'Atelier de cours (remplace NotebookLM) — jumeau de projets/revisions/atelier/atelier.py. Règle d'or : jamais de réponse sans citation.
import * as L from '../../../moteur/langage.js';
import { q } from '../../../moteur/commun.js';
import { TITRE_CHAPITRE, couper, estConflit, extrait, norm } from './seance.js';

export const ATELIER = { atelier_idf: true, atelier_seuil: 0.75, atelier_voisins: true, atelier_poids_non_valide: true, poids_non_valide: 0.8,
  atelier_max_passages: 3, atelier_audio: false, atelier_classement: true, atelier_derive_reduit: true, poids_derive: 0.85 };
export const AVANT = { atelier_idf: false, atelier_seuil: 0.0, atelier_poids_non_valide: false, atelier_classement: false, atelier_voisins: false };
const BLOC = /\s\^([pt])(\d+)-(?:l(\d+)|(\d+)-(\d+))$/;
const QUESTION = new Set(L.mots('quoi quel quelle quels quelles comment pourquoi quand combien où qui que qu est ce c définition définis '
  + 'donne explique dis rappelle signifie veut dire cela vaut valent fait font utilise utiliser sert faut dit disent ete etait etaient'));
const ANNEE = /\b(1[5-9]\d\d|20\d\d)\b/;
const COURS_DU = /\s*\(cours du \d{2}\/\d{2}\)/g;
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const lstrip = (t, c) => { let i = 0; while (i < t.length && c.includes(t[i])) i++; return t.slice(i); };
const strip = (t, c) => { let a = 0, b = t.length; while (a < b && c.includes(t[a])) a++; while (b > a && c.includes(t[b - 1])) b--; return t.slice(a, b); };
const partition = (t, sep) => { const i = t.indexOf(sep); return i < 0 ? [t, '', ''] : [t.slice(0, i), sep, t.slice(i + sep.length)]; };
const uniq = (l) => [...new Set(l)];
const p2 = (n) => String(n).padStart(2, '0');
export const reglagesAtelier = (s) => ({ ...ATELIER, ...(s || {}) });

function front(texte) {
  if (texte.startsWith('---\n')) { const fin = texte.indexOf('\n---', 4); if (fin > 0) return [texte.slice(4, fin), texte.slice(fin + 4)]; }
  return ['', texte];
}
export function citation(p) {
  if (p.page) return `${p.fichier}, page ${p.page}`;
  if (p.minute) return `${p.fichier}, à ${p.minute}`;
  return `${p.fichier}, ligne ${p.ligne}`;
}
const nomSans = (ch) => ch.slice(ch.lastIndexOf('/') + 1).slice(0, -3);

export function passages(fichiers, matiere = null, r = null) {
  r = reglagesAtelier(r);
  const chemins = new Set(fichiers.map((f) => f.chemin)), res = [];
  for (const f of [...fichiers].sort((a, b) => cmp(a.chemin, b.chemin))) {
    const ch = f.chemin;
    if (f.marqueur_icloud || f.conflit || estConflit(ch, chemins) || !ch.endsWith('.md')) continue;
    if (matiere && !ch.startsWith(matiere + '/')) continue;
    const [tete, corps] = front(f.texte);
    const decal = (f.texte.slice(0, f.texte.length - corps.length).match(/\n/g) || []).length;
    const aRelire = tete.includes('statut: à relire') || !!f.quarantaine;
    let poids = aRelire && r.atelier_poids_non_valide ? r.poids_non_valide : 1.0;
    const derive = tete.includes('statut:') && TITRE_CHAPITRE.test(nomSans(ch)); // note de séance générée : dérivée du cours
    if (derive && r.atelier_derive_reduit) poids *= r.poids_derive;
    let titre = null, partie = null, code = false, consignes = false;
    corps.split('\n').forEach((brut, k) => {
      const ligne = brut.replace(/\s+$/, '');
      if (ligne.startsWith('```')) { code = !code; return; }
      let t = ligne.trim();
      if (!t || code || t.startsWith('|') || t === '---') return;
      if (t.startsWith('# ')) { const x = t.slice(2).replace(COURS_DU, '').trim(); titre = titre || x; partie = x; return; }
      if (t.startsWith('## ') && derive) consignes = t.startsWith('## 1. Quiz') || t.startsWith('## 3. Exercices');
      if (t.startsWith('#')) { partie = lstrip(t, '# ').trim(); return; }
      if (consignes) return;
      const p = { fichier: ch, ligne: decal + k + 1, matiere: ch.split('/')[0], titre: titre || nomSans(ch), partie: partie || titre || nomSans(ch), poids, a_relire: aRelire, derive };
      const m = BLOC.exec(t);
      if (m) {
        t = t.slice(0, m.index).replace(/\s+$/, '');
        if (m[1] === 'p') p.page = +m[2]; else p.minute = `${p2(+m[2])}:${p2(+m[4])}:${p2(+m[5])}`;
      }
      p.texte = lstrip(t, '> ').trim();
      if (p.texte.startsWith('[!')) return;
      p.mots = uniq(L.mots(p.texte)).sort(cmp);
      p.mots_titre = uniq(L.mots(p.titre + ' ' + p.partie)).sort(cmp);
      res.push(p);
    });
  }
  return res;
}
function df_(ps) {
  const df = {};
  for (const p of ps) for (const w of new Set([...p.mots, ...p.mots_titre])) df[w] = (df[w] || 0) + 1;
  return df;
}
function variante(w, df) {
  if (w in df) return w;
  const vs = [];
  if ((w.endsWith('er') || w.endsWith('ir') || w.endsWith('re')) && w.length > 5) vs.push(w.slice(0, -2));
  if ((w.endsWith('e') || w.endsWith('s')) && w.length > 4) vs.push(w.slice(0, -1));
  for (const v of vs) if (v in df) return v;
  return w;
}
function voisinsDe(ps) {
  return ps.map((p, i) => {
    const v = new Set();
    for (const j of [i - 1, i + 1]) if (j >= 0 && j < ps.length && ps[j].fichier === p.fichier && ps[j].partie === p.partie) for (const w of ps[j].mots) v.add(w);
    return v;
  });
}
export function chercher(question, ps, r = null) {
  r = reglagesAtelier(r);
  let qm = uniq(L.mots(question)).filter((w) => !QUESTION.has(w));
  if (!qm.length || !ps.length) return [[], qm];
  const df = df_(ps), n = ps.length;
  qm = uniq(qm.map((w) => variante(w, df)));
  const voisins = r.atelier_voisins ? voisinsDe(ps) : ps.map(() => new Set());
  const poids = Object.fromEntries(qm.map((w) => [w, r.atelier_idf ? (n + 1) / ((df[w] || 0) + 1) : 1.0]));
  const total = qm.reduce((a, w) => a + poids[w], 0), res = [];
  ps.forEach((p, i) => {
    const m = new Set(p.mots), t = new Set(p.mots_titre), vo = voisins[i];
    const s = qm.filter((w) => m.has(w)).reduce((a, w) => a + poids[w], 0)
      + 0.75 * qm.filter((w) => t.has(w) && !m.has(w)).reduce((a, w) => a + poids[w], 0)
      + 0.5 * qm.filter((w) => vo.has(w) && !m.has(w) && !t.has(w)).reduce((a, w) => a + poids[w], 0);
    if (s > 0) res.push({ ...p, score: Math.min(1.0, s / total) * p.poids });
  });
  if (r.atelier_classement) res.sort((a, b) => -q(a.score) + q(b.score) || cmp(a.fichier, b.fichier) || a.ligne - b.ligne);
  else res.sort((a, b) => cmp(a.fichier, b.fichier) || a.ligne - b.ligne);
  return [res, qm];
}
export function repondre(question, ps, r = null) {
  r = reglagesAtelier(r);
  const [trouves, qm] = chercher(question, ps, r);
  if (!trouves.length || trouves[0].score < r.atelier_seuil) {
    const proche = trouves[0] || null;
    return { statut: 'hors_sources', message: "Ce n'est pas dans tes sources de révision : je ne réponds pas sans citation.",
      proche: proche ? { texte: couper(proche.texte, 20), citation: citation(proche), score: proche.score } : null, mots: qm };
  }
  const meilleurs = (r.atelier_classement ? trouves.filter((p) => p.score >= 0.75 * trouves[0].score) : trouves).slice(0, r.atelier_max_passages);
  return { statut: 'reponse', reponse: meilleurs.map((p) => ({ texte: p.texte, citation: citation(p), score: p.score, a_relire: p.a_relire })),
    avertissement: meilleurs.some((p) => p.a_relire) ? 'Une source est encore « à relire » : vérifie-la.' : null, mots: qm };
}

export function chapitre(nom, ps, matiere = null, seuil = 0.34) {
  const cle = new Set(L.mots(nom));
  if (!cle.size) return [];
  const parFichier = {};
  for (const p of ps) { if (matiere && p.matiere !== matiere) continue; (parFichier[p.fichier] ??= []).push(p); }
  const inter = (a, b) => [...a].filter((x) => b.has(x)).length, garde = [];
  for (const f of Object.keys(parFichier).sort(cmp)) {
    const tete = new Set(L.mots(parFichier[f][0].titre + ' ' + nomSans(f)));
    const tout = new Set(parFichier[f].flatMap((p) => p.mots));
    if ((2 * inter(cle, tete) + inter(cle, tout)) / (3 * cle.size) >= seuil) garde.push(...parFichier[f]);
  }
  return garde;
}
function genre(p) {
  const n = L.normaliser(p.texte), [gauche, sep, droite] = partition(p.texte, ' : ');
  for (const [prefixe, g] of [['exemple', 'exemple'], ['attention', 'piege'], ['piege', 'piege'], ['methode', 'methode'], ['regle', 'regle'],
    ['formule', 'formule'], ['donnees', 'donnees'], ['vocabulaire', 'vocabulaire']]) if (n.startsWith(prefixe)) return [g, null, droite || p.texte];
  if (sep && gauche.split(/\s+/).filter(Boolean).length <= 4) return ['definition', strip(gauche, ',.;:!?«»()"\' '), droite];
  if (ANNEE.test(p.texte)) return ['date', null, p.texte];
  return ['point', null, p.texte];
}
export const elements = (ps) => ps.map((p) => { const [g, terme, texte] = genre(p); return { genre: g, terme, texte, citation: citation(p), partie: p.partie, titre: p.titre }; });
export function resume(nom, ps, matiere = null) {
  const els = elements(chapitre(nom, ps, matiere)), parties = [], res = [];
  for (const e of els) if (!parties.includes(e.partie)) parties.push(e.partie);
  for (const pa of parties) {
    let cles = els.filter((e) => e.partie === pa && ['definition', 'regle', 'date', 'formule'].includes(e.genre)).slice(0, 3);
    if (!cles.length) cles = els.filter((e) => e.partie === pa).slice(0, 1);
    res.push({ partie: pa, phrases: cles.map((e) => ({ texte: (e.terme ? `${e.terme} : ` : '') + extrait(e.texte, 22), citation: e.citation })) });
  }
  return { chapitre: nom, parties: res, vide: !res.length };
}
export function plan(nom, ps, matiere = null) {
  const res = [];
  for (const p of chapitre(nom, ps, matiere)) {
    if (!res.length || res.at(-1).titre !== p.titre) res.push({ titre: p.titre, fichier: p.fichier, parties: [] });
    if (p.partie !== p.titre && !res.at(-1).parties.includes(p.partie)) res.at(-1).parties.push(p.partie);
  }
  return res;
}
export function frise(nom, ps, matiere = null) {
  let res = [];
  for (const e of elements(chapitre(nom, ps, matiere))) for (const m of e.texte.matchAll(new RegExp(ANNEE.source, 'g'))) res.push({ annee: +m[1], texte: extrait(e.texte, 16), citation: e.citation });
  res.sort((a, b) => a.annee - b.annee || cmp(a.citation, b.citation));
  const vus = new Set();
  return res.filter((x) => { const k = x.annee + '|' + x.texte; if (vus.has(k)) return false; vus.add(k); return true; });
}
export function glossaire(nom, ps, matiere = null) {
  const res = [];
  for (const e of elements(chapitre(nom, ps, matiere))) {
    if (e.genre === 'definition' && e.terme) res.push({ terme: e.terme, definition: e.texte, citation: e.citation });
    else if (e.genre === 'vocabulaire') { const [mot, , trad] = partition(e.texte, ' = '); res.push({ terme: mot.trim(), definition: trad.trim(), citation: e.citation }); }
  }
  return res.sort((a, b) => cmp(norm(a.terme), norm(b.terme)) || cmp(a.citation, b.citation));
}
export function fiche(nom, ps, matiere = null) {
  const els = elements(chapitre(nom, ps, matiere));
  const pick = (g, n) => els.filter((e) => e.genre === g).slice(0, n).map((e) => ({ texte: (e.terme ? `${e.terme} : ` : '') + e.texte, citation: e.citation }));
  return { definitions: pick('definition', 8), formules: pick('formule', 5), regles: pick('regle', 5), methodes: pick('methode', 5), pieges: pick('piege', 5), exemples: pick('exemple', 3) };
}
export function quiz(nom, ps, matiere = null, n = 8) {
  const res = [];
  for (const e of elements(chapitre(nom, ps, matiere))) {
    if (e.genre === 'definition' && e.terme) res.push({ question: `Que désigne « ${couper(e.terme, 6)} » ?`, reponse: couper(e.texte, 25), citation: e.citation });
    else if (e.genre === 'vocabulaire') { const [mot, , trad] = partition(e.texte, ' = '); res.push({ question: `Traduis : « ${trad.trim()} »`, reponse: mot.trim(), citation: e.citation }); }
    else if (['regle', 'piege', 'date', 'formule'].includes(e.genre)) res.push({ question: `Complète : « ${e.texte.split(/\s+/).filter(Boolean).slice(0, 6).join(' ')} … »`, reponse: couper(e.texte, 25), citation: e.citation });
  }
  return res.slice(0, n);
}
export function carteMentale(nom, ps, matiere = null) {
  const els = elements(chapitre(nom, ps, matiere)), branches = [];
  for (const e of els) {
    let b;
    if (!branches.length || branches.at(-1).partie !== e.partie) {
      b = branches.find((x) => x.partie === e.partie);
      if (!b) { b = { partie: e.partie, feuilles: [] }; branches.push(b); }
    } else b = branches.at(-1);
    const feuille = e.terme || extrait(e.texte, 5);
    if (!b.feuilles.includes(feuille)) b.feuilles.push(feuille);
  }
  const lignes = ['mindmap', `  root((${nom}))`];
  for (const b of branches) { lignes.push(`    ${b.partie}`); lignes.push(...b.feuilles.slice(0, 6).map((f) => `      ${f}`)); }
  return { racine: nom, branches, mermaid: lignes.join('\n') };
}
export function dixAns(nom, ps, matiere = null) {
  const res = [];
  for (const e of elements(chapitre(nom, ps, matiere))) {
    if (e.genre === 'definition' && e.terme) res.push({ texte: `« ${e.terme} », c'est ${extrait(e.texte, 12)}`, citation: e.citation });
    else if (e.genre === 'exemple') res.push({ texte: `Par exemple : ${extrait(e.texte, 14)}`, citation: e.citation });
    else if (e.genre === 'piege') res.push({ texte: `Attention : ${extrait(e.texte, 12)}`, citation: e.citation });
  }
  return { avertissement: 'Version simplifiée : phrases raccourcies, mots du cours seulement.', phrases: res.slice(0, 8) };
}
export function comparer(a, b, ps, matiere = null) {
  const ga = Object.fromEntries(glossaire(a, ps, matiere).map((x) => [norm(x.terme), x])), gb = Object.fromEntries(glossaire(b, ps, matiere).map((x) => [norm(x.terme), x]));
  const ka = Object.keys(ga), kb = Object.keys(gb), communs = ka.filter((k) => k in gb).sort(cmp);
  const motsA = new Set(chapitre(a, ps, matiere).flatMap((p) => p.mots)), motsB = new Set(chapitre(b, ps, matiere).flatMap((p) => p.mots));
  return { a, b, communs: communs.map((k) => ({ terme: ga[k].terme, a: ga[k].definition, citation_a: ga[k].citation, b: gb[k].definition, citation_b: gb[k].citation })),
    propres_a: ka.filter((k) => !(k in gb)).sort(cmp).map((k) => ga[k].terme), propres_b: kb.filter((k) => !(k in ga)).sort(cmp).map((k) => gb[k].terme),
    mots_communs: [...motsA].filter((w) => motsB.has(w)).sort(cmp).slice(0, 20), vide: !motsA.size || !motsB.size };
}
export function scriptAudio(nom, ps, matiere = null, r = null) {
  r = reglagesAtelier(r);
  if (!r.atelier_audio) return { actif: false, raison: 'résumé audio désactivé (réglage atelier_audio)' };
  const rs = resume(nom, ps, matiere);
  return { actif: true, texte: [`Résumé de ${nom}.`].concat(rs.parties.map((x) => `${x.partie}. ` + x.phrases.map((p) => p.texte).join(' '))).join('\n'), local: true };
}
export const QUESTIONS_CONNUES = [
  ["Qu'est-ce que le discriminant ?", 'Mathématiques/'], ['Quand a été prise la Bastille ?', 'Histoire-Géographie/revolution.md'],
  ["Que vaut l'albédo de la Terre ?", 'Enseignement scientifique/bilan radiatif.md'], ['Quand utilise-t-on since ?', 'Anglais/'],
  ['Comment répéter un bloc en Python ?', 'NSI/listes python.md'], ['Quelle est la formule de la puissance reçue ?', 'Enseignement scientifique/bilan radiatif.md'],
  ["Que dit l'article 1 de la Déclaration ?", 'Histoire-Géographie/revolution.md'], ["Qu'est-ce qu'une analepse ?", 'Français/roman recit.md'],
  ['Comment forme-t-on le present perfect ?', 'Anglais/'], ['Quand la République est-elle proclamée ?', 'Histoire-Géographie/revolution.md'],
];
export const HORS_COURS = ['Qui a gagné la coupe du monde 2018 ?', 'Quelle est la masse de la Terre ?', "Qui a écrit la Déclaration des droits de l'homme ?",
  "Qu'est-ce qu'une intégrale ?", 'Quand a eu lieu la bataille de Waterloo ?'];
export function mesurer(ps, r = null) {
  let justes = 0, refus = 0; const detail = [];
  for (const [question, attendu] of QUESTIONS_CONNUES) {
    const x = repondre(question, ps, r), ok = x.statut === 'reponse' && x.reponse[0].citation.startsWith(attendu);
    justes += ok ? 1 : 0;
    detail.push({ question, ok, citation: x.statut === 'reponse' ? x.reponse[0].citation : null });
  }
  for (const question of HORS_COURS) { const x = repondre(question, ps, r); refus += x.statut === 'hors_sources' ? 1 : 0; detail.push({ question, ok: x.statut === 'hors_sources', citation: null }); }
  return { justes, sur: QUESTIONS_CONNUES.length, refus, hors_cours: HORS_COURS.length, detail };
}
