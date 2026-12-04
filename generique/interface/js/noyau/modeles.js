// Jumeau JS de noyau/modeles.py : rendu DÉTERMINISTE d'un modèle de sortie en Markdown, nommage des fichiers.
// Sans IA, rien n'est inventé : gabarit vide « à compléter » puis le texte source tel quel.
import { sansAccents } from './outils.js';

const N_DEFAUT = { quiz: 5, exercices: 3, fiche: 6, explication: 2, glossaire: 5, schema: 4, texte: 3 };
export function variables(texte, ctx) {
  const v = { sujet: ctx.sujet ?? '', date: ctx.date ?? '', projet: ctx.projet ?? '', sources: String((ctx.sources || []).length) };
  return String(texte || '').replace(/\{(sujet|date|projet|sources)\}/g, (_, k) => v[k]);
}
function section(sec, ctx, t) {
  const typ = sec.type || 'texte', n = Number(sec.n || 0) || (N_DEFAUT[typ] ?? 3);
  const l = [`## ${variables(sec.titre || t(`section.${typ}`), ctx)}`];
  if (sec.consigne) l.push(`> ${variables(sec.consigne, ctx)}`);
  l.push('', t(`rendu.attendu.${typ}`, { n }));
  return l;
}
export function rendre(modele, ctx, t) {
  let l = [`# ${ctx.sujet ?? ''}`, `${ctx.date ?? ''} · ${ctx.projet ?? ''}`, '', t('rendu.sans_ia'), ''];
  for (const s of modele.sections || []) l = l.concat(section(s, ctx, t), ['']);
  const sources = (ctx.sources || []).map((s) => String(s || '').trim()).filter(Boolean);
  if (sources.length) { l.push(`## ${t('rendu.source')}`, ''); for (const s of sources) l.push(s, ''); }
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
