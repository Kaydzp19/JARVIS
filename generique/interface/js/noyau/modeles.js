// Jumeau JS de noyau/modeles.py : rendu DÉTERMINISTE d'un modèle de sortie en Markdown, nommage des fichiers.
import { motsDe, sansAccents } from './outils.js';

const RE_PHRASES = /(?<=[.!?])\s+|\n+/;
export function variables(texte, ctx) {
  const v = { sujet: ctx.sujet ?? '', date: ctx.date ?? '', projet: ctx.projet ?? '', sources: String((ctx.sources || []).length) };
  return String(texte || '').replace(/\{(sujet|date|projet|sources)\}/g, (_, k) => v[k]);
}
const nettoie = (p) => p.replace(/^[ \-*#\t]+|[ \-*#\t]+$/g, '');
export function phrases(sources) {
  const out = [];
  for (const s of sources) for (let p of String(s || '').split(RE_PHRASES)) { p = nettoie(p); if (motsDe(p).length >= 3) out.push(p); }
  return out;
}
export function motsCles(sources, n) {
  const compte = new Map(), forme = new Map();
  for (const s of sources) for (const m of motsDe(s)) {
    if ([...m].length >= 6) { const k = m.toLowerCase(); compte.set(k, (compte.get(k) || 0) + 1); if (!forme.has(k)) forme.set(k, m); }
  }
  const tri = [...compte.keys()].sort((a, b) => (compte.get(b) - compte.get(a)) || (a < b ? -1 : a > b ? 1 : 0));
  return tri.slice(0, n).map((k) => forme.get(k));
}
function trou(phrase) {
  const mots = motsDe(phrase).filter((m) => [...m].length >= 4);
  if (!mots.length) return [phrase, ''];
  let m = mots[0];
  for (const x of mots) if ([...x].length > [...m].length) m = x;
  return [phrase.replace(m, '____'), m];
}
function section(sec, ctx, ph, t) {
  const typ = sec.type || 'texte', n = Number(sec.n || 0);
  const titre = variables(sec.titre || t(`section.${typ}`), ctx);
  const l = [`## ${titre}`];
  if (sec.consigne) l.push(`> ${variables(sec.consigne, ctx)}`);
  l.push('');
  if (!ph.length) { l.push(t('rendu.vide')); return l; }
  if (typ === 'quiz') {
    for (let i = 0; i < (n || 5); i++) { const [q, r] = trou(ph[i % ph.length]); l.push(`${i + 1}. ${q}`, `   ${t('rendu.reponse')} : ${r}`); }
  } else if (typ === 'exercices') {
    for (let i = 0; i < (n || 3); i++) l.push(`${i + 1}. ${t('rendu.exercice', { phrase: ph[i % ph.length] })}`);
  } else if (typ === 'fiche') l.push(...ph.slice(0, n || 6).map((p) => `- ${p}`));
  else if (typ === 'explication') l.push(ph.slice(0, n || 2).join(' '));
  else if (typ === 'glossaire') {
    for (const m of motsCles(ctx.sources || [], n || 5)) l.push(`- **${m}** : ${ph.find((p) => p.includes(m)) || ''}`);
  } else if (typ === 'schema') {
    const mots = motsCles(ctx.sources || [], n || 4);
    l.push('```', ctx.sujet ?? '', ...mots.map((m, i) => (i === mots.length - 1 ? '└─ ' : '├─ ') + m), '```');
  } else l.push(...ph.slice(0, n || 3));
  return l;
}
export function rendre(modele, ctx, t) {
  const ph = phrases(ctx.sources || []);
  let l = [`# ${ctx.sujet ?? ''}`, `${ctx.date ?? ''} · ${ctx.projet ?? ''}`, ''];
  for (const s of modele.sections || []) l = l.concat(section(s, ctx, ph, t), ['']);
  return l.join('\n').replace(/\s+$/, '') + '\n';
}
export function nomFichier(nommage, ctx) {
  let n = sansAccents(variables(nommage || '{date}-{sujet}', ctx));
  n = n.replace(/[<>:"/\\|?*\x00-\x1f]+/g, '-');
  n = n.trim().replace(/\s+/g, '-').replace(/^[.-]+|[.-]+$/g, '').slice(0, 80) || 'note';
  return n + '.md';
}
export function modelesFournis(t) {
  const s = (type, n) => ({ type, titre: '', consigne: '', n });
  return [
    { id: 'note-structuree', nom: t('modele.note'), fourni: true, projet: null, nommage: '{date}-{sujet}', sections: [s('explication', 2), s('fiche', 6), s('glossaire', 5)] },
    { id: 'fiche-une-page', nom: t('modele.fiche'), fourni: true, projet: null, nommage: '{sujet}', sections: [s('fiche', 8), s('schema', 4)] },
    { id: 'compte-rendu', nom: t('modele.compte_rendu'), fourni: true, projet: null, nommage: '{date}-{sujet}', sections: [s('texte', 3), s('fiche', 5)] },
    { id: 'quiz', nom: t('modele.quiz'), fourni: true, projet: null, nommage: '{date}-{sujet}-quiz', sections: [s('quiz', 5)] },
  ];
}
