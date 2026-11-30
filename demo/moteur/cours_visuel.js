// COURS VISUELS — jumeau de noyau/regions/cours_visuel.py (V3, lot 3). Voir le Python pour les explications.
export const TYPES = ['definition', 'formule', 'exemple', 'methode', 'erreur', 'retenir'];
export const COULEURS = { definition: '#5EE7FF', formule: '#FFC857', exemple: '#5CF2A6', methode: '#C9A7FF', erreur: '#FF8A8A', retenir: '#F2FAFF' };
export const LIBELLES = { definition: 'Définition', formule: 'Formule', exemple: 'Exemple', methode: 'Méthode', erreur: 'Erreur fréquente', retenir: 'À retenir' };
export const ICONES = { definition: '📘', formule: '🧮', exemple: '💡', methode: '🛠', erreur: '⚠', retenir: '⭐' };
export const CALLOUTS = Object.fromEntries(TYPES.map((t) => [t, `jarvis-${t}`]));
export const SEUIL_CONFIANCE = 0.8;
const MOTS_ERREUR = ['attention', 'erreur fréquente', 'ne pas confondre', 'piège', 'ne jamais', 'on confond', 'à ne pas'];
const MOTS_EXEMPLE = ['par exemple', 'exemple :', 'ex :', 'ex. '];
const MOTS_METHODE = ['méthode', 'étape', "d'abord", 'ensuite', 'puis ', 'pour résoudre', 'pour calculer', 'il faut', 'on forme', 'se forme',
  'se conjugue', 'on utilise', 'on ajoute', 'pour analyser', 'pour réussir'];
const MOTS_RETENIR = ['à retenir', 'retenir', 'important', 'essentiel', 'toujours'];
const FORMULE = /[=≈<>²³√Δ∑→]|\d\s*[×x*/+]\s*\d/u;
const DEFINITION = /^[^,.;:]{2,60}? (est|sont|désigne|désignent|signifie|signifient|correspond à) /u;
const ANNEE = /(?:^|[^0-9])(1[0-9]{3}|20[0-9]{2})(?:[^0-9]|$)/u;
const ARTICLES = ['le ', 'la ', 'les ', "l'", 'l’', 'un ', 'une ', 'des ', 'el ', 'los ', 'las '];
const ANALOGIES = [
  [['fabrication', 'transformation', 'production', 'réaction', 'fabrique', 'transforme', 'produit'], "C'est comme une recette de cuisine : des ingrédients entrent, un plat en sort."],
  [['cycle', 'recommence', 'retour', 'circule'], "C'est comme une roue qui tourne : on revient toujours au point de départ."],
  [['force', 'mouvement', 'vitesse', 'énergie'], "C'est comme pousser un chariot : plus on pousse fort, plus il change de vitesse."],
  [['temps', 'passé', 'conjug', 'verbe', 'forme'], "C'est comme une règle du jeu : on applique toujours la même façon de faire."],
  [['roman', 'récit', 'personnage', 'auteur', 'poème', 'poésie'], "C'est comme une série : un monde, des personnages, une histoire qui avance."],
];
const ANALOGIE_DEFAUT = "C'est comme une étiquette sur une boîte : le mot nomme exactement ce qu'il y a dedans.";
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const bas = (t) => t.toLowerCase().replaceAll('’', "'");

export function classer(texte, genre = 'scientifique') {
  const t = bas(texte).trim();
  if (MOTS_ERREUR.some((m) => t.includes(m))) return 'erreur';
  if (t.startsWith('exemple') || MOTS_EXEMPLE.some((m) => t.includes(m))) return 'exemple';
  if (FORMULE.test(texte)) return genre === 'langue' && texte.includes('=') ? 'definition' : 'formule';
  if (t.startsWith('définition') || DEFINITION.test(t)) return 'definition';
  if (MOTS_METHODE.some((m) => t.includes(m))) return 'methode';
  if (MOTS_RETENIR.some((m) => t.includes(m))) return 'retenir';
  if (t.slice(0, 50).includes(':') && !t.startsWith('partie')) return 'definition';
  return 'contenu';
}
export const nettoyer = (texte) => texte.trim().replace(/^(définition|à retenir|retenir|attention|méthode|exemple|important)\s*:\s*/iu, '');

export function notion(texte) {
  const t = nettoyer(texte);
  const m = t.match(/^(.{2,60}?)( est | sont | désigne | désignent | signifie | signifient | correspond à |\s*:\s*)/u);
  let n = (m ? m[1] : t.split(/\s+/).filter(Boolean).slice(0, 4).join(' ')).trim();
  for (const a of ARTICLES) if (bas(n).startsWith(a)) { n = n.slice(a.length); break; }
  return n.slice(0, 1).toUpperCase() + n.slice(1);
}
export const incertain = (seg) => (seg.confiance ?? 1) < SEUIL_CONFIANCE || (seg.incertitudes || []).length > 0;

export function parties(segments, chapitre) {
  const res = []; let cur = null;
  for (const s of segments) {
    if (s.titre) {
      if (bas(s.texte).trim() === bas(chapitre).trim() && !res.length && cur === null) continue;
      cur = { titre: s.texte.trim(), segments: [] }; res.push(cur); continue;
    }
    if (cur === null) { cur = { titre: "L'essentiel", segments: [] }; res.push(cur); }
    cur.segments.push(s);
  }
  return res.filter((p) => p.segments.length);
}
const element = (seg, genre = 'scientifique') => ({ type: classer(seg.texte, genre), texte: nettoyer(seg.texte), sources: [seg.id], incertain: incertain(seg) });
export function analogie(texte) { const t = bas(texte); for (const [mots, phrase] of ANALOGIES) if (mots.some((m) => t.includes(m))) return phrase; return ANALOGIE_DEFAUT; }

export function explicationSimple(ps, genre = 'scientifique') {
  const res = [];
  for (const p of ps) {
    const els = p.segments.map((s) => element(s, genre)), exemples = els.filter((e) => e.type === 'exemple');
    for (const e of els) {
      if (e.type !== 'definition') continue;
      const ex = exemples[0] || null;
      res.push({ notion: notion(e.texte), partie: p.titre, simple: e.texte, sources: e.sources, incertain: e.incertain,
        exemple: ex ? ex.texte : null, sources_exemple: ex ? ex.sources : [], analogie: analogie(e.texte), analogie_a_verifier: true });
    }
  }
  return res;
}

export function fiche(ps, maximum = 18, genre = 'scientifique') {
  const els = ps.flatMap((p) => p.segments.map((s) => element(s, genre))); let res = [];
  for (const t of ['definition', 'formule', 'methode', 'erreur', 'retenir']) res = res.concat(els.filter((e) => e.type === t));
  res = res.concat(els.filter((e) => e.type === 'exemple').slice(0, 2));
  return res.slice(0, maximum);
}

const court = (texte, mots = 6) => { const m = nettoyer(texte).replace(/[[\]{}()"|<>#;]/g, ' ').split(/\s+/).filter(Boolean); return m.slice(0, mots).join(' ') + (m.length > mots ? '…' : ''); };
const mm = (label) => label.replace(/["[\]{}()|<>]/g, ' ').trim();
const avantTiret = (l) => { const i = l.indexOf(' — '); return i < 0 ? l : l.slice(0, i); };
const apresTiret = (l) => { const i = l.indexOf(' — '); return i < 0 ? l : l.slice(i + 3); };

export function schemas(ps, chapitre, genre = 'scientifique') {
  const res = [];
  for (const p of ps) {
    const etapes = p.segments.filter((s) => classer(s.texte, genre) === 'methode' || /^\s*\d+[.)]\s/u.test(s.texte));
    if (etapes.length >= 2) {
      const noeuds = etapes.map((s, i) => ({ id: `e${i + 1}`, label: court(s.texte, 14), sources: [s.id] }));
      res.push({ type: 'processus', titre: `Les étapes — ${p.titre}`, noeuds, liens: noeuds.slice(0, -1).map((n, i) => [n.id, noeuds[i + 1].id]), sources: etapes.map((s) => s.id) });
    }
    for (const s of p.segments.filter((x) => [' alors que ', ' contrairement ', ' tandis que ', ' à la différence '].some((m) => bas(x.texte).includes(m)))) {
      const t = nettoyer(s.texte), r = / alors que | contrairement à | contrairement au | tandis que | à la différence de /u.exec(t);
      const a = r ? t.slice(0, r.index) : t, b = r ? t.slice(r.index + r[0].length) : '';
      res.push({ type: 'comparaison', titre: `Comparer — ${p.titre}`, noeuds: [{ id: 'a', label: court(a, 8), sources: [s.id] }, { id: 'b', label: court(b, 8) || '…', sources: [s.id] }],
        liens: [['a', 'b']], sources: [s.id] });
    }
  }
  const dates = ps.flatMap((p) => p.segments).filter((s) => ANNEE.test(s.texte)).map((s) => [+ANNEE.exec(s.texte)[1], s])
    .sort((x, y) => x[0] - y[0] || cmp(x[1].id, y[1].id));
  if (dates.length >= 2) {
    const noeuds = dates.map(([a, s], i) => ({ id: `d${i + 1}`, label: `${a} — ${court(s.texte)}`, sources: [s.id] }));
    res.push({ type: 'frise', titre: 'Frise chronologique', noeuds, liens: noeuds.slice(0, -1).map((n, i) => [n.id, noeuds[i + 1].id]), sources: dates.map(([, s]) => s.id) });
  }
  const defs = ps.flatMap((p) => p.segments).filter((s) => classer(s.texte, genre) === 'definition');
  if (defs.length) {
    const noeuds = [{ id: 'racine', label: chapitre, sources: [defs[0].id] }, ...defs.map((s, i) => ({ id: `n${i + 1}`, label: notion(s.texte), sources: [s.id] }))];
    res.push({ type: 'arbre', titre: `Les notions de « ${chapitre} »`, noeuds, liens: noeuds.slice(1).map((n) => ['racine', n.id]), sources: defs.map((s) => s.id) });
  }
  for (const s of res) s.mermaid = mermaid(s);
  return res;
}

export function mermaid(s) {
  if (s.type === 'frise') return 'timeline\n    title ' + mm(s.titre) + '\n' + s.noeuds.map((n) => `    ${mm(avantTiret(n.label))} : ${mm(apresTiret(n.label))}`).join('\n');
  if (s.type === 'arbre') return 'mindmap\n  root((' + mm(s.noeuds[0].label) + '))\n' + s.noeuds.slice(1).map((n) => `    ${mm(n.label)}`).join('\n');
  const sens = s.type === 'processus' ? 'LR' : 'TB';
  return [`flowchart ${sens}`, ...s.noeuds.map((n) => `    ${n.id}["${mm(n.label)}"]`),
    ...s.liens.map(([a, b]) => `    ${a} ${s.type === 'processus' ? '-->' : '<-. comparer .->'} ${b}`)].join('\n');
}

export function carteMentale(ps, chapitre, genre = 'scientifique') {
  const noeuds = [{ id: 'racine', label: chapitre, type: 'chapitre', parent: null, sources: [] }];
  ps.forEach((p, i) => {
    const pid = `p${i + 1}`; noeuds.push({ id: pid, label: p.titre, type: 'partie', parent: 'racine', sources: p.segments.map((s) => s.id).slice(0, 1) });
    let k = 0;
    for (const s of p.segments) {
      const t = classer(s.texte, genre);
      if (['definition', 'formule', 'methode', 'erreur'].includes(t)) { k++; noeuds.push({ id: `${pid}-${k}`, label: t === 'definition' ? notion(s.texte) : court(s.texte, 9), type: t, parent: pid, sources: [s.id], incertain: incertain(s) }); }
    }
  });
  noeuds[0].sources = noeuds.slice(1).filter((n) => n.sources.length).map((n) => n.sources[0]).slice(0, 1);
  return { noeuds, liens: noeuds.filter((n) => n.parent).map((n) => ({ de: n.parent, vers: n.id, type: n.type })) };
}

export function questions(ps, maximum = 3, genre = 'scientifique') {
  return ps.map((p) => {
    const qs = [];
    for (const s of p.segments) {
      const t = classer(s.texte, genre), x = nettoyer(s.texte); let q = null;
      if (t === 'definition') q = { question: `Que signifie « ${notion(s.texte)} » ?`, reponse: x };
      else if (t === 'formule' && x.includes('=')) q = { question: `Complétez : ${x.split('=')[0].trim()} = … ?`, reponse: x };
      else if (t === 'methode') q = { question: `Comment fait-on ? (${court(x, 4)})`, reponse: x };
      else if (t === 'erreur') q = { question: 'Quelle erreur faut-il éviter ici ?', reponse: x };
      if (!q) continue;
      qs.push({ ...q, sources: [s.id], incertain: incertain(s), partie: p.titre });
      if (qs.length >= maximum) break;
    }
    return { partie: p.titre, questions: qs };
  });
}

export function construire(segments, matiere, chapitre, genre = 'scientifique') {
  const ps = parties(segments, chapitre);
  return { matiere, chapitre, genre, legende: TYPES.map((t) => ({ type: t, libelle: LIBELLES[t], couleur: COULEURS[t], icone: ICONES[t] })),
    parties: ps.map((p) => ({ titre: p.titre, elements: p.segments.map((s) => element(s, genre)) })),
    explication: explicationSimple(ps, genre), fiche: fiche(ps, 18, genre), schemas: schemas(ps, chapitre, genre), carte: carteMentale(ps, chapitre, genre),
    questions: questions(ps, 3, genre) };
}

export function valider(cours, segments) {
  const ids = new Set(segments.map((s) => s.id)), pb = [];
  for (const [cle, nom] of [['explication', 'explication simple'], ['fiche', "fiche d'une page"], ['schemas', 'schémas'], ['legende', 'légende']])
    if (!(cours[cle] || []).length) pb.push(`${nom} absente`);
  if (((cours.carte || {}).noeuds || []).length < 3) pb.push('carte mentale trop pauvre');
  if (!(cours.questions || []).some((q) => q.questions.length)) pb.push('aucune question de compréhension');
  const verifier = (liste, nom) => { for (const x of liste) if (!(x.sources || []).length || !x.sources.every((s) => ids.has(s))) pb.push(`${nom} sans source vérifiable : « ${String(x.texte || x.label || x.question || x.notion).slice(0, 40)} »`); };
  verifier(cours.explication || [], 'explication'); verifier(cours.fiche || [], 'fiche');
  for (const s of cours.schemas || []) verifier(s.noeuds, 'schéma');
  verifier(((cours.carte || {}).noeuds || []).filter((n) => n.parent), 'carte');
  for (const q of cours.questions || []) verifier(q.questions, 'question');
  return pb;
}

const callout = (t, texte, sources, alerte = false, pli = '') => [`> [!${CALLOUTS[t]}]${pli} ${ICONES[t]} ${LIBELLES[t]}` + (alerte ? ' ⚠ à vérifier' : ''), `> ${texte} ^[${sources.join(', ')}]`];

export function markdown(c) {
  const L = [`# ${c.chapitre} — comprendre`, '', `*${c.matiere} · généré par JARVIS depuis la transcription ; chaque ligne cite ses passages.*`, '',
    '**Légende** : ' + c.legende.map((x) => `${x.icone} ${x.libelle}`).join(' · '), '', '## 1. Explication simple', ''];
  for (const e of c.explication) {
    L.push(`### ${e.notion}`, '', ...callout('definition', e.simple, e.sources, e.incertain));
    if (e.exemple) L.push('', ...callout('exemple', e.exemple, e.sources_exemple));
    L.push('', '> [!jarvis-retenir] 🔎 Analogie (proposée par JARVIS) ⚠ à vérifier', `> ${e.analogie}`, '');
  }
  L.push("## 2. Fiche d'une page", '');
  for (const e of c.fiche) L.push(...callout(e.type, e.texte, e.sources, e.incertain), '');
  L.push('## 3. Schémas', '');
  for (const s of c.schemas) L.push(`### ${s.titre}`, '', '```mermaid', s.mermaid, '```', `*Passages : ${s.sources.join(', ')}*`, '');
  L.push('## 4. Carte mentale', '', '```mermaid', 'mindmap', `  root((${mm(c.chapitre)}))`);
  for (const n of c.carte.noeuds.slice(1)) L.push((n.type === 'partie' ? '    ' : '      ') + mm(n.label));
  L.push('```', '', '## 5. Questions de compréhension', '');
  for (const p of c.questions) {
    L.push(`### ${p.partie}`, '');
    for (const q of p.questions) L.push(`> [!question]- ${q.question}` + (q.incertain ? ' ⚠' : ''), `> ${q.reponse} ^[${q.sources.join(', ')}]`, '');
  }
  return L.join('\n').replace(/\s+$/, '') + '\n';
}
