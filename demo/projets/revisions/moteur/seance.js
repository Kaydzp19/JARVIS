// La note de séance « Je veux réviser … » — jumeau de projets/revisions/seances/seance.py (mêmes notes, octet pour octet).
import * as L from '../../../moteur/langage.js';
import { fnv1a } from '../../../moteur/commun.js';

export const FAMILLES = { maths: ['math'], nsi: ['nsi', 'numerique', 'informatique'], sciences: ['scientifique', 'physique', 'svt', 'chimie', 'sciences de la vie'],
  langues: ['anglais', 'espagnol', 'allemand', 'italien', 'lv1', 'lv2'], hgses: ['histoire', 'geographie', 'ses', 'economique', 'amc', 'monde contemporain'],
  francais: ['francais', 'lettres'] };
const SYNONYMES = { maths: 'mathematiques', math: 'mathematiques', nsi: 'numerique sciences informatiques', 'numerique sc inform': 'numerique sciences informatiques',
  'ens sci': 'enseignement scientifique', 'enseign scientifique': 'enseignement scientifique', 'hist geo': 'histoire geographie', hg: 'histoire geographie' };
export const EN_TETES = ['## 1. Quiz de rappel · 0–10 min', '## 2. À réviser · 10–20 min', '### Fiche de synthèse (à lire en 10 minutes)',
  '### Cours complet restructuré (référence)', '### Liens avec les autres chapitres', '## 3. Exercices type contrôle · 20–60 min'];
export const SECTIONS = ['entete', 'objectif', 'quiz', 'fiche', 'cours', 'liens', 'exercices', 'autoeval', 'suites'];
export const EN_TETES_COMPLETS = ['## 0. Objectif de la séance', '## 4. Auto-évaluation', '## 5. Suites', '### Sources du cours'];
export const SOUS_COURS = 'Cours', SOUS_SEANCES = 'Seances';
export const TITRE_CHAPITRE = /^\d{2} │ \d{2} - .+$/;
const COURS_DU = /\(cours du (\d{2})\/(\d{2})\)/;
const RELATIONS = ["Prérequis : ce chapitre s'appuie sur ses notions.", 'Même idée vue autrement, utile pour comparer.',
  'Suite logique : on y réutilise les méthodes de ce chapitre.', 'Application : ses exercices mobilisent ce cours.',
  'Notion voisine à ne pas confondre.', 'Rappel utile avant le contrôle.'];
const PONCT = ',.;:!?«»()"\'';
const DEFAUTS_SECTIONS = new Set();

export const norm = (t) => L.normaliser(t).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const split = (t) => t.split(/\s+/).filter(Boolean);
const mots = (t, n) => split(t).slice(0, n);
export const couper = (t, n) => { const m = split(t); return m.length > n ? m.slice(0, n).join(' ') : t; };
const rstrip = (t, c) => { let b = t.length; while (b > 0 && c.includes(t[b - 1])) b--; return t.slice(0, b); };
const lstrip = (t, c) => { let a = 0; while (a < t.length && c.includes(t[a])) a++; return t.slice(a); };
const strip = (t, c) => rstrip(lstrip(t, c), c);
export const extrait = (t, n) => { const m = split(t); return m.length > n ? m.slice(0, n).join(' ') + ' …' : rstrip(t, '.'); };
const partition = (t, sep) => { const i = t.indexOf(sep); return i < 0 ? [t, '', ''] : [t.slice(0, i), sep, t.slice(i + sep.length)]; };
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const pyStrip = (t) => t.replace(/^\s+|\s+$/g, '');

export function famille(matiere) {
  let n = norm(matiere); n = SYNONYMES[n] ?? n;
  for (const [f, cles] of Object.entries(FAMILLES)) if (cles.some((c) => n.includes(c))) return f;
  return null;
}
function forme(nom) {
  let n = norm(nom.split('.').join(' '));
  n = n.replace(/\b(lv\d|lv|option|spe|specialite)\b/g, ' ').replace(/\s+/g, ' ').trim();
  return SYNONYMES[n] ?? n;
}
export function rapprocherMatiere(nom, dossiers, seuil = 0.5) {
  const a = forme(nom); let meilleur = null, score = 0.0;
  for (const d of [...dossiers].sort(cmp)) {
    const b = forme(d); let s;
    if (a === b || a.startsWith(b) || b.startsWith(a)) s = 1.0;
    else {
      const ta = new Set(a.split(' ')), tb = new Set(b.split(' '));
      const prefixes = [...ta].filter((x) => [...tb].some((y) => x.length >= 3 && y.length >= 3 && (y.startsWith(x.slice(0, 4)) || x.startsWith(y.slice(0, 4))))).length;
      s = ta.size && tb.size ? prefixes / Math.max(ta.size, tb.size) : 0.0;
    }
    if (s > score) { meilleur = d; score = s; }
  }
  return score >= seuil ? [meilleur, score] : [null, score];
}

export const estDemande = (m) => norm(m).startsWith('je veux reviser');
export function analyserDemande(message) {
  if (!estDemande(message)) return null;
  let corps = pyStrip(message);
  corps = corps.split('|')[0].includes(':') ? corps.slice(corps.indexOf(':') + 1) : corps.slice('je veux réviser'.length);
  const parties = corps.split('|').map(pyStrip);
  const d = { chapitre: strip(parties[0], ' :'), date: null, controle: null, existants: [] };
  for (const p of parties.slice(1)) {
    const n = norm(p);
    if (n.startsWith('date')) d.date = pyStrip(partition(p, ':')[2]);
    else if (n.startsWith('controle')) {
      const [tete, , type] = partition(p, ':');
      const date = pyStrip(pyStrip(tete).slice('Contrôle'.length));
      d.controle = { date: date || null, type: pyStrip(type) || null };
    } else if (n.startsWith('chapitres existants')) d.existants = [...p.matchAll(/\[\[([^\]]+)\]\]/g)].map((x) => x[1]);
  }
  return d;
}
export function construireDemande(chapitre, date, controle = null, existants = []) {
  let m = `Je veux réviser : ${chapitre} | Date : ${date}`;
  if (controle) m += ` | Contrôle ${controle.date}` + (controle.type ? ` : ${controle.type}` : '');
  if (existants.length) m += ' | Chapitres existants : ' + existants.map((t) => `[[${t}]]`).join(' ');
  return m;
}
export const jjmmaaaa = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

const nomFichier = (ch) => ch.slice(ch.lastIndexOf('/') + 1);
const nbSlash = (ch) => ch.split('/').length - 1;
export const estProposition = (chemin) => nomFichier(chemin).includes(' · proposition ');
export function estNoteChapitre(chemin) { const n = nomFichier(chemin); return TITRE_CHAPITRE.test(n.endsWith('.md') ? n.slice(0, -3) : n); }
export function dans(chemin, matiere, sous = []) {
  if (!chemin.startsWith(matiere + '/')) return false;
  const reste = chemin.slice(matiere.length + 1);
  return !reste.includes('/') || ((reste.match(/\//g) || []).length === 1 && sous.includes(reste.split('/')[0]));
}
export function chapitresExistants(fichiers, matiere) {
  return fichiers.filter((f) => dans(f.chemin, matiere, [SOUS_SEANCES]) && estNoteChapitre(f.chemin) && !f.marqueur_icloud && !estProposition(f.chemin))
    .map((f) => nomFichier(f.chemin).slice(0, -3)).sort(cmp);
}
export function estConflit(chemin, chemins) {
  const n = L.normaliser(nomFichier(chemin));
  if (n.includes('conflit') || n.includes('conflict')) return true;
  const m = /^(.*) \d\.md$/.exec(chemin);
  return !!(m && chemins.has(`${m[1]}.md`));
}
export function trouverSources(chapitre, matiere, fichiers, coursPronote = [], seuil = 0.34) {
  const cle = new Set(L.mots(chapitre)), sources = [], ignores = [];
  if (!cle.size) return [sources, ignores];
  const chemins = new Set(fichiers.map((f) => f.chemin));
  const inter = (a, b) => [...a].filter((x) => b.has(x)).length;
  for (const f of [...fichiers].sort((a, b) => cmp(a.chemin, b.chemin))) {
    const ch = f.chemin;
    if (!dans(ch, matiere, [SOUS_COURS]) || estNoteChapitre(ch)) continue;
    if (f.marqueur_icloud) { ignores.push({ chemin: ch, raison: 'fichier pas encore téléchargé (marqueur iCloud) : pas lu' }); continue; }
    if (f.conflit || estConflit(ch, chemins)) { ignores.push({ chemin: ch, raison: 'copie en conflit iCloud : signalée, pas utilisée' }); continue; }
    const lignes = f.texte.split('\n');
    const tete = new Set(L.mots(lignes.slice(0, 1).join(' ') + ' ' + nomFichier(ch).slice(0, -3)));
    const tout = new Set(L.mots(f.texte));
    const s = (2 * inter(cle, tete) + inter(cle, tout)) / (3 * cle.size);
    if (s >= seuil) sources.push({ fichier: nomFichier(ch), texte: f.texte, score: Math.round(s * 1e6) / 1e6 });
  }
  for (const c of coursPronote) {
    if (inter(new Set(L.mots(c.titre)), cle) && c.matiere_dossier === matiere) sources.push({ fichier: `Pronote ${c.date} — ${c.titre}`, texte: c.texte, score: 1.0, pronote: true });
  }
  return [sources, ignores];
}

export function elements(sources) {
  const res = []; let titreCours = null, dateCours = null;
  for (const s of sources) {
    const lignes = s.texte.split('\n'); let code = null, table = null, partie = null, premiere = true;
    lignes.forEach((brut, k) => {
      const ligne = brut.replace(/\s+$/, ''), ref = { source: s.fichier, ligne: k + 1 };
      if (code !== null) { if (ligne.startsWith('```')) { res.push({ ...code, partie }); code = null; } else code.lignes.push(ligne); return; }
      if (ligne.startsWith('```')) { code = { type: 'code', langage: pyStrip(ligne.slice(3)) || 'text', lignes: [], ...ref }; return; }
      if (ligne.startsWith('|')) { if (table === null) { table = { type: 'tableau', lignes: [], partie, ...ref }; res.push(table); } table.lignes.push(ligne); return; }
      table = null;
      const t = pyStrip(ligne);
      if (!t) return;
      const m = COURS_DU.exec(t);
      if (t.startsWith('# ') || (premiere && !t.endsWith('.') && !s.pronote)) {
        const titre = pyStrip(lstrip(t, '# ').replace(COURS_DU, ''));
        titreCours = titreCours || titre;
        if (m && !dateCours) dateCours = [m[1], m[2]];
        partie = titre; premiere = false; return;
      }
      premiere = false;
      if (t.startsWith('## ')) { partie = pyStrip(t.slice(3)); return; }
      const n = L.normaliser(t), [gauche, sep, droite] = partition(t, ' : ');
      let e;
      if (n.startsWith('exemple')) e = { type: 'exemple', texte: droite || t };
      else if (n.startsWith('attention') || n.startsWith('piege')) e = { type: 'piege', texte: droite || t };
      else if (n.startsWith('methode')) e = { type: 'methode', texte: droite || t };
      else if (n.startsWith('regle') || n.startsWith('propriete')) e = { type: 'regle', texte: droite || t };
      else if (n.startsWith('formule')) e = { type: 'formule', texte: droite || t, terme: 'Formule' };
      else if (n.startsWith('donnees')) e = { type: 'donnees', texte: droite || t };
      else if (n.startsWith('vocabulaire')) { const [mot, , trad] = partition(droite || t, ' = '); e = { type: 'vocabulaire', texte: droite, mot: pyStrip(mot), traduction: pyStrip(trad) }; }
      else if (t.endsWith(':') && !droite) e = { type: 'point', texte: t };
      else if (sep && split(gauche).length <= 4) e = { type: 'definition', terme: strip(gauche, PONCT + ' '), texte: droite };
      else if (/\b(1[5-9]\d\d|20\d\d)\b/.test(t)) e = { type: 'date', texte: t };
      else if (t.includes('=') || t.includes('√')) e = { type: 'formule', texte: t, terme: 'Formule' };
      else e = { type: 'point', texte: t };
      res.push({ ...e, partie, ...ref });
    });
    if (code !== null) res.push({ ...code, partie });
  }
  return [res, titreCours, dateCours];
}

// ---- petites fractions exactes (pour vérifier un corrigé par le calcul) ----
const pgcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
export class Fraction {
  constructor(n, d = 1) { if (d < 0) { n = -n; d = -d; } const g = pgcd(n, d); this.n = n / g; this.d = d / g; }
  static depuis(t) { const [e, f = ''] = t.replace(',', '.').split('.'); return new Fraction(Number(e + f), 10 ** f.length); }
  add(o) { return new Fraction(this.n * o.d + o.n * this.d, this.d * o.d); }
  sub(o) { return new Fraction(this.n * o.d - o.n * this.d, this.d * o.d); }
  mul(o) { return new Fraction(this.n * o.n, this.d * o.d); }
  div(o) { if (o.n === 0) throw new Error('division par zéro'); return new Fraction(this.n * o.d, this.d * o.n); }
  neg() { return new Fraction(-this.n, this.d); }
}
const maths = (x) => `$${rstrip(pyStrip(x), '.')}$`;
const formule = (e, fam) => (fam === 'maths' || fam === 'sciences' ? maths(e.texte) : e.texte);
export function evaluer(expr, valeurs) {
  let t = expr.split('×').join('*').split('−').join('-').split(' ').join('');
  for (const [k, v] of Object.entries(valeurs)) t = t.replace(new RegExp(`(?<![A-Za-z])${k}(?![A-Za-z])`, 'g'), `(${v})`);
  if (!/^[0-9.,()+\-*/]+$/.test(t)) return null;
  const jetons = t.match(/\d+(?:[.,]\d+)?|[()+\-*/]/g); let pos = 0;
  const lire = () => (pos < jetons.length ? jetons[pos] : null);
  const facteur = () => { const j = lire(); pos++; if (j === '(') { const v = somme(); pos++; return v; } if (j === '-') return facteur().neg(); return Fraction.depuis(j); };
  const produit = () => { let v = facteur(); while (lire() === '*' || lire() === '/') { const op = lire(); pos++; const w = facteur(); v = op === '*' ? v.mul(w) : v.div(w); } return v; };
  const somme = () => { let v = produit(); while (lire() === '+' || lire() === '-') { const op = lire(); pos++; const w = produit(); v = op === '+' ? v.add(w) : v.sub(w); } return v; };
  try { return somme(); } catch (e) { return null; }
}
const fr = (x) => (x.d === 1 ? String(x.n) : rstrip(rstrip((Math.round((x.n / x.d) * 1000) / 1000).toFixed(3), '0'), '.').replace('.', ','));

export function genEntete(ctx, defauts) {
  const [jj, mm] = ctx.date_cours || [ctx.date.slice(0, 2), ctx.date.slice(3, 5)];
  let nom = pyStrip(ctx.nom_chapitre.replace(/[/\\:]/g, ' ')).replace(/\s+/g, ' ');
  if (defauts.includes('titre_deux_points')) nom = nom + ' : rappel';
  const tags = [norm(ctx.nom_chapitre).split(' ').join('_') || 'chapitre', 'revision', norm(ctx.concept).split(' ').join('_') || 'notion'];
  const titre = `${jj} │ ${mm} - ${nom}`;
  return [titre, `---\ndate: ${ctx.date}\nmatiere: ${ctx.matiere}\ntags: [${tags.join(', ')}]\nstatut: ${ctx.statut}\n---\n\n# ${titre}\n`];
}
const sujet = (e) => e.terme || mots(e.texte, 4).join(' ');
export function genQuiz(ctx, defauts) {
  const E = ctx.elements;
  const defs = E.filter((e) => ['definition', 'date', 'regle'].includes(e.type));
  let apps = E.filter((e) => ['exemple', 'formule', 'vocabulaire', 'donnees'].includes(e.type)); if (!apps.length) apps = defs;
  const pieges = E.filter((e) => e.type === 'piege').concat(E.filter((e) => e.type === 'regle' || e.type === 'methode'));
  let qs = [];
  for (let k = 0; k < 3; k++) {
    const e = defs.length ? defs[k % defs.length] : E[k % E.length];
    qs.push([e.type === 'definition' ? `Que désigne « ${couper(e.terme, 6)} » ?` : `Complète : « ${mots(e.texte, 6).join(' ')} … » ?`, couper(e.texte, 25)]);
  }
  for (let k = 0; k < 3; k++) {
    const e = apps[k % apps.length];
    if (e.type === 'vocabulaire') qs.push([`Traduis en anglais : « ${couper(e.traduction, 8)} » ?`, e.mot]);
    else if (e.type === 'formule') qs.push([`Écris la formule qui donne ${couper(pyStrip(e.texte.split('=')[0]), 6)} ?`, couper(formule(e, ctx.famille), 25)]);
    else qs.push([`Application : complète « ${mots(e.texte, 6).join(' ')} … » ?`, couper(e.texte, 25)]);
  }
  for (let k = 0; k < 2; k++) {
    const e = pieges.length ? pieges[k % pieges.length] : E[k % E.length];
    qs.push([k === 0 ? `Quelle erreur éviter : « ${mots(e.texte, 7).join(' ')} … » ?` : `Pourquoi retenir : « ${mots(e.texte, 6).join(' ')} … » ?`, couper(e.texte, 25)]);
  }
  if (defauts.includes('quiz_7')) qs = qs.slice(0, 7);
  const lignes = [EN_TETES[0], ''];
  qs.forEach(([q, r], i) => { q = couper(q.split('  ').join(' '), 15); lignes.push(`> [!question]- ${i + 1}. ${q.endsWith('?') ? q : q + ' ?'}`, `> ${r}`, ''); });
  return lignes.join('\n');
}
export function genFiche(ctx, defauts) {
  const E = ctx.elements, fam = ctx.famille, lignes = [EN_TETES[1], '', EN_TETES[2], ''];
  for (const e of E.filter((x) => x.type === 'definition' || x.type === 'formule').slice(0, 8)) lignes.push(`> [!definition] ${e.terme}`, `> ${e.type === 'formule' ? formule(e, fam) : e.texte}`, '');
  const methodes = E.filter((e) => e.type === 'methode').slice(0, 5);
  if (methodes.length) lignes.push('**Méthodes**', '', ...methodes.map((e, k) => `${k + 1}. ${e.texte}`), '');
  for (const e of E.filter((x) => x.type === 'piege').slice(0, 5)) lignes.push('> [!warning] Piège', `> ${e.texte}`, '');
  const voc = E.filter((e) => e.type === 'vocabulaire').slice(0, 15);
  if (voc.length) lignes.push('**Vocabulaire clé**', '', ...voc.map((e) => `- [[${e.mot}]] : ${e.traduction}`), '');
  if (defauts.includes('citation')) lignes.splice(4, 0, "Selon le cours [1], voici l'essentiel.");
  return lignes.join('\n');
}
export function genCours(ctx, defauts) {
  const E = ctx.elements, fam = ctx.famille;
  let aCouvrir = E.filter((e) => e.type !== 'vocabulaire');
  if (defauts.includes('omission')) aCouvrir = aCouvrir.filter((e) => e.type !== 'exemple').concat(E.filter((e) => e.type === 'exemple').slice(1));
  const lignes = [EN_TETES[3], ''], parties = [];
  for (const e of aCouvrir) { const p = e.partie || ctx.nom_chapitre; if (!parties.includes(p)) parties.push(p); }
  for (const p of parties) {
    lignes.push(`#### ${p}`, '');
    const lies = new Set(), resume = [];
    for (const e of aCouvrir.filter((x) => (x.partie || ctx.nom_chapitre) === p)) {
      const t = e.type;
      if (t === 'definition') {
        const terme = lies.has(e.terme) ? e.terme : `[[${e.terme}]]`; lies.add(e.terme);
        lignes.push(`> [!definition] ${terme}`, `> ${e.texte}`, ''); resume.push(`${e.terme} : ${extrait(e.texte, 14)}`);
      } else if (t === 'formule') { lignes.push('> [!definition] Formule', `> ${formule(e, fam)}`, ''); resume.push(`Formule : ${formule(e, fam)}`); }
      else if (t === 'exemple') lignes.push('> [!example] Exemple', `> ${e.texte}`, '');
      else if (t === 'piege') lignes.push('> [!warning] Piège', `> ${e.texte}`, '');
      else if (t === 'code') lignes.push('```' + e.langage, ...e.lignes, '```', '');
      else if (t === 'tableau') lignes.push(...e.lignes, '');
      else if (t === 'methode') lignes.push(`**Méthode** : ${e.texte}`, '');
      else if (t === 'regle') { lignes.push(`**Règle** : ${e.texte}`, ''); resume.push(extrait(e.texte, 14)); }
      else if (t === 'date') { lignes.push(`- ${e.texte}`, ''); resume.push(extrait(e.texte, 14)); }
      else if (t === 'donnees') lignes.push(`Données : ${e.texte}`, '');
      else lignes.push(e.texte, '');
    }
    if (resume.length) lignes.push('> [!abstract] À retenir', ...resume.slice(0, 3).map((x) => `> ${x}`), '');
    if (defauts.includes('callout_sans_chevron') && resume.length) lignes.splice(lignes.length - 1, 0, 'ligne oubliée sans chevron');
  }
  return lignes.join('\n');
}
export function genLiens(ctx, defauts) {
  let cibles = ctx.existants.length ? [...ctx.existants] : [...ctx.titres_sources];
  const v = new Set(L.mots(ctx.nom_chapitre)), score = (t) => L.mots(t).filter((x, i, l) => l.indexOf(x) === i && v.has(x)).length;
  cibles.sort((a, b) => (score(b) - score(a)) || cmp(a, b));
  cibles = cibles.slice(0, 6);
  if (defauts.includes('lien_inexistant')) cibles = cibles.slice(0, 2).concat(["01 │ 01 - Chapitre qui n'existe pas"]);
  return [EN_TETES[4], '', ...cibles.map((t, k) => `- [[${t}]] : ${RELATIONS[k % RELATIONS.length]}`)].join('\n') + '\n';
}
function exercicesFamille(ctx) {
  const E = ctx.elements, fam = ctx.famille;
  const defs = E.filter((e) => e.type === 'definition'), ex = E.filter((e) => e.type === 'exemple'), pieges = E.filter((e) => e.type === 'piege');
  const meth = E.filter((e) => e.type === 'methode' || e.type === 'regle'), verifs = [], res = [];
  const d2 = defs.length ? defs.slice(0, 2) : E.slice(0, 2);
  res.push(['Définitions', ['Donne la définition des notions suivantes : ' + d2.map(sujet).join(', ') + '.'],
    d2.map((e) => `${sujet(e)} : ${e.texte}`).concat(['Erreur fréquente : réciter sans illustrer ; ajoute un exemple du cours.'])]);
  const sg = (x) => (x >= 0 ? '+' : '') + x;
  if (fam === 'maths') {
    const h = fnv1a(ctx.nom_chapitre + ctx.date), r1 = 1 + (h % 4), r2 = 5 + (Math.floor(h / 7) % 4), b = -(r1 + r2), c = r1 * r2, delta = b * b - 4 * c;
    const ok = [r1, r2].every((x) => x * x + b * x + c === 0);
    verifs.push({ exercice: 2, verifie: ok, calcul: `f(${r1}) = f(${r2}) = 0` });
    res.push(['Calcul du discriminant', [`Soit $f(x) = x^2 ${sg(b)}x ${sg(c)}$. Calcule $\\Delta$ puis les racines de $f$.`],
      [`$\\Delta = b^2 - 4ac = (${b})^2 - 4 \\times 1 \\times ${c} = ${delta}$.`, `$\\Delta > 0$ donc deux racines : $x_1 = ${r1}$ et $x_2 = ${r2}$.`,
        'Erreur fréquente : ' + (pieges.length ? pieges[0].texte : 'oublier le signe de b.')]]);
  } else if (fam === 'sciences' && E.some((e) => e.type === 'formule') && E.some((e) => e.type === 'donnees')) {
    const f = E.find((e) => e.type === 'formule'), don = E.find((e) => e.type === 'donnees');
    const vals = Object.fromEntries(don.texte.split(';').map((x) => { const [k, , v] = partition(x, '='); return [pyStrip(k), pyStrip(v)]; }));
    const [gauche, , expr] = partition(f.texte, '=');
    const v = evaluer(expr, vals);
    verifs.push({ exercice: 2, verifie: v !== null, calcul: `${pyStrip(gauche)} = ${v !== null ? fr(v) : '?'}` });
    res.push(['Calcul avec unités', [`Avec les données du cours (${don.texte}), calcule ${pyStrip(gauche)} à l'aide de la formule ${maths(f.texte)}.`],
      [`On remplace : ${maths(f.texte)}.`, `Résultat : ${pyStrip(gauche)} ≈ ${v !== null ? fr(v) : '?'} W/m².`, 'Erreur fréquente : ' + (pieges.length ? pieges[0].texte : "oublier l'unité.")]]);
  } else if (fam === 'nsi' && E.some((e) => e.type === 'code')) {
    const c = E.find((e) => e.type === 'code');
    verifs.push({ exercice: 2, verifie: false, calcul: "trace d'exécution non vérifiée par le code" });
    res.push(['Lecture de code', ["Lis ce code et donne, ligne par ligne, ce qu'il fait (trace d'exécution) :", '```' + c.langage, ...c.lignes, '```'],
      c.lignes.map((l, k) => `Ligne ${k + 1} : ${pyStrip(l)}`).concat(['Erreur fréquente : ' + (pieges.length ? pieges[0].texte : 'confondre indice et valeur.')])]);
  } else {
    const e = ex.length ? ex[0] : (E.length > 1 ? E[1] : E[0]);
    res.push(['Application directe', [`Explique avec tes mots cet exemple du cours : « ${e.texte} ».`],
      [`Éléments attendus : ${e.texte}`, 'Erreur fréquente : ' + (pieges.length ? pieges[0].texte : 'réciter sans expliquer.')]]);
  }
  const m = meth.length ? meth[0] : (ex.length ? ex[0] : E[0]);
  res.push(['Méthode', [`Applique la méthode du cours : « ${rstrip(m.texte, '.')} » à l'exemple suivant : ` + (ex.length ? rstrip(ex[ex.length - 1].texte, '.') : 'un cas du cours') + '.'],
    [`Étape 1 : ${m.texte}`, "Étape 2 : appliquer pas à pas à l'exemple : " + (ex.length ? ex[ex.length - 1].texte : 'cas du cours'),
      'Erreur fréquente : ' + (pieges.length ? pieges[pieges.length - 1].texte : 'sauter une étape.')]]);
  const synth = { maths: 'Problème de synthèse', nsi: 'Écrire une fonction', sciences: 'Synthèse argumentée', langues: 'Expression écrite (80 à 120 mots)',
    hgses: 'Paragraphe argumenté', francais: 'Plan de commentaire' }[fam] ?? 'Synthèse';
  let enonce;
  if (fam === 'langues') enonce = ['Write 80 to 120 words about an experience that changed you, using the present perfect, since and for.'];
  else if (fam === 'nsi') enonce = ['Sur papier, écris une fonction qui reçoit une liste et renvoie la somme de ses éléments, en suivant la méthode du cours.'];
  else enonce = [`Rédige une synthèse sur « ${ctx.nom_chapitre} » qui mobilise toutes les notions du cours, avec un exemple pour chacune.`];
  let corr = (defs.length ? defs : E).slice(0, 4).map((e) => `${sujet(e)} : ${couper(e.texte, 20)}`);
  if (fam === 'nsi') {
    const code = E.find((e) => e.type === 'code' && e.lignes.some((l) => l.includes('for'))) ?? null;
    corr = ["Méthode : initialiser un accumulateur, parcourir la liste, renvoyer l'accumulateur."].concat(code ? ['Code du cours : ' + code.lignes.map(pyStrip).join(' ; ')] : []);
  }
  res.push([synth, enonce, ['Éléments attendus :', ...corr]]);
  if (ctx.controle) {
    const p = pieges.length ? pieges : (meth.length ? meth : E);
    res.push(['Spécial contrôle : pièges', ["Pour chaque piège du cours, explique l'erreur et comment l'éviter : " + p.slice(0, 3).map((x) => `« ${extrait(x.texte, 12)} »`).join(' ; ') + '.'],
      p.slice(0, 3).map((x) => couper(x.texte, 25))]);
  }
  return [res, verifs];
}
export function genExercices(ctx, defauts) {
  const [exos, verifs] = exercicesFamille(ctx);
  let points = exos.length === 5 ? [2, 3, 4, 5, 6] : [3, 4, 5, 8];
  if (defauts.includes('bareme_19')) points = points.slice(0, -1).concat([points[points.length - 1] - 1]);
  const lignes = [EN_TETES[5], '', `Barème total : ${points.reduce((a, b) => a + b, 0)} points`, ''];
  exos.forEach(([titre, enonce, corrige], i) => {
    if (i >= points.length) return;
    lignes.push(`### Exercice ${i + 1} (${points[i]} pts) · ${titre}`, '', ...enonce, '', '> [!faq]- Voir la solution / corrigé détaillé', ...corrige.map((c) => `> - ${c}`), '');
  });
  ctx.verifications = verifs;
  return lignes.join('\n');
}
export function genObjectif(ctx) {
  const termes = ctx.elements.filter((e) => e.type === 'definition').map((e) => e.terme).slice(0, 4);
  const quand = ctx.controle && ctx.controle.date ? ` avant le contrôle du ${ctx.controle.date}` : '';
  const lignes = [EN_TETES_COMPLETS[0], '', `Savoir expliquer et appliquer « ${ctx.nom_chapitre} »${quand}.`];
  if (termes.length) lignes.push('Notions clés : ' + termes.join(', ') + '.');
  return lignes.join('\n') + '\n';
}
export const genAutoeval = () => [EN_TETES_COMPLETS[1], '', "- [ ] Facile : j'ai tout réussi sans regarder le cours.", '- [ ] Correct : quelques hésitations, corrigées avec la fiche.',
  '- [ ] Difficile : je dois revoir le cours.', '', 'Répondez d\'un geste dans JARVIS, ou photographiez votre copie dans 00_Depot/ : elle sera corrigée.', ''].join('\n');
export function genSuites(ctx, defauts) {
  const lignes = [EN_TETES_COMPLETS[2], '', '- Prochaine révision : planifiée selon votre ressenti (répétition espacée).', '- Si c\'était difficile : une séance de rattrapage vous sera proposée.', '', EN_TETES_COMPLETS[3], ''];
  lignes.push(...(defauts.includes('sans_sources') ? [] : ctx.sources_liste));
  return lignes.join('\n') + '\n';
}
export const GENERATEURS = { objectif: genObjectif, quiz: genQuiz, fiche: genFiche, cours: genCours, liens: genLiens, exercices: genExercices, autoeval: genAutoeval, suites: genSuites };
export const assembler = (s) => rstrip([s.entete, s.objectif, s.quiz, '---', '', s.fiche, s.cours, s.liens, '---', '', s.exercices, '---', '', s.autoeval, s.suites].join('\n'), ' \n\t') + '\n';

function callouts(texte) {
  const err = []; let dans = false;
  for (const l of texte.split('\n')) {
    if (l.startsWith('> [!')) dans = true;
    else if (dans && pyStrip(l) && !l.startsWith('>')) { err.push(`ligne de callout sans « > » : « ${couper(l, 6)} »`); dans = false; }
    else if (!pyStrip(l)) dans = false;
  }
  return err;
}
export function validerSection(nom, texte, ctx) {
  const e = [];
  if (/(^|[\s(])\[\d+\]/m.test(texte)) e.push('citation ou numéro de source interdit');
  if (/\^[pt]\d/.test(texte) || texte.includes('<!--') || texte.includes('{{')) e.push('balise technique interdite');
  if (/`[^`\n]*\[\[[^\]]*\]\][^`\n]*`/.test(texte)) e.push('accents graves autour de [[ ]]');
  if (texte.includes('````')) e.push('conteneur à quatre accents graves dans le fichier');
  e.push(...callouts(texte));
  const notions = new Set(ctx.elements.filter((x) => x.type === 'definition').map((x) => x.terme).concat(ctx.elements.filter((x) => x.type === 'vocabulaire').map((x) => x.mot)));
  for (const t of ctx.titres_sources) notions.add(t);
  const autorises = new Set(ctx.existants.length ? ctx.existants : ctx.titres_sources);
  for (const m of texte.matchAll(/\[\[([^\]]+)\]\]/g)) {
    const cible = m[1];
    if (TITRE_CHAPITRE.test(cible)) { if (!autorises.has(cible)) e.push(`lien vers un chapitre inexistant ou d'une autre matière : ${cible}`); }
    else if (!notions.has(cible)) e.push(`lien vers une notion non définie dans le cours : ${cible}`);
  }
  for (const l of texte.split('\n')) {
    const s = pyStrip(lstrip(l, '> '));
    if (s.startsWith('```') && s !== '```' && !/^```[a-z0-9+#-]+$/.test(s)) e.push('bloc de code sans langage valide');
  }
  if (nom === 'objectif' && (!texte.startsWith(EN_TETES_COMPLETS[0]) || !texte.includes('Savoir'))) e.push('objectif de la séance manquant');
  if (nom === 'autoeval' && !['Facile', 'Correct', 'Difficile'].every((x) => texte.includes(`- [ ] ${x}`))) e.push('auto-évaluation : les trois cases facile / correct / difficile sont attendues');
  if (nom === 'suites' && (!texte.includes(EN_TETES_COMPLETS[3]) || !/^- (\[\[|Pronote)/m.test(texte))) e.push('aucune source du cours citée : la note est refusée');
  if (nom === 'entete') {
    const m = /^---\ndate: (\d{2}\/\d{2}\/\d{4})\nmatiere: (.+)\ntags: \[(.+)\]\nstatut: (optimisé|à relire)\n---\n\n# (.+)\n$/.exec(texte);
    if (!m) e.push('YAML ou titre mal formés (date JJ/MM/AAAA, matiere, tags, statut)');
    else {
      if (!/^\d{2} │ \d{2} - [^/\\:]+$/.test(m[5])) e.push('titre : format « JJ │ MM - Nom » sans / \\ ni :');
      if (m[2] !== ctx.matiere) e.push('matière du YAML différente du dossier');
    }
  } else if (nom === 'quiz') {
    const qs = [...texte.matchAll(/^> \[!question\]- (\d+)\. (.+)\n> (.+)$/gm)].map((x) => [x[1], x[2], x[3]]);
    if (qs.map((q) => Number(q[0])).join(',') !== '1,2,3,4,5,6,7,8') e.push(`le quiz doit avoir exactement 8 questions numérotées (trouvé ${qs.length})`);
    for (const [n, q, r] of qs) {
      if (split(q).length > 15) e.push(`question ${n} : plus de 15 mots`);
      if (split(r).length > 25) e.push(`réponse ${n} : plus de 25 mots`);
    }
    if (qs.length === 8 && ![6, 7].every((k) => qs[k][1].startsWith('Quelle erreur') || qs[k][1].startsWith('Pourquoi'))) e.push('les questions 7 et 8 doivent être des pièges (« Quelle erreur… », « Pourquoi… »)');
  } else if (nom === 'fiche') {
    const n = texte.split('> [!definition]').length - 1;
    if (!(n >= 1 && n <= 8)) e.push(`fiche : 1 à 8 définitions ou formules attendues (trouvé ${n})`);
    if (texte.split('> [!warning]').length - 1 > 5) e.push('fiche : 5 pièges au plus');
    if ((ctx.famille === 'maths' || ctx.famille === 'sciences') && !texte.includes('$')) e.push('fiche : formules en LaTeX ($…$) attendues');
    if (ctx.famille === 'langues') { const voc = texte.match(/^- \[\[[^\]]+\]\] : \S/gm) || []; if (!(voc.length >= 1 && voc.length <= 15)) e.push('langues : vocabulaire clé de 1 à 15 mots en [[ ]] avec traduction'); }
  } else if (nom === 'cours') {
    if (!texte.includes('#### ')) e.push('cours : sous-titres ### ou #### attendus');
    if (!texte.includes('> [!abstract]')) e.push('cours : un [!abstract] par grande partie');
  } else if (nom === 'liens') {
    const liens = [...texte.matchAll(/^- \[\[([^\]]+)\]\] : (.+)$/gm)];
    const possibles = new Set(ctx.existants.length ? ctx.existants : ctx.titres_sources).size;
    if (!(Math.min(3, possibles) <= liens.length && liens.length <= 6)) e.push(`liens : 3 à 6 liens attendus (trouvé ${liens.length})`);
    if (liens.some((x) => split(x[2]).length < 4)) e.push('liens : chaque lien doit être suivi d\'une phrase de relation');
  } else if (nom === 'exercices') {
    const exos = [...texte.matchAll(/^### Exercice (\d+) \((\d+) pts\) · (.+)$/gm)];
    if (!(exos.length >= 4 && exos.length <= 5) || exos.map((x) => Number(x[1])).join(',') !== exos.map((_, i) => i + 1).join(',')) e.push('exercices : 4 ou 5 exercices numérotés « ### Exercice N (X pts) · Titre »');
    if (exos.reduce((s, x) => s + Number(x[2]), 0) !== 20 || !texte.includes('Barème total : 20 points')) e.push('exercices : barème total de 20 points, affiché');
    if (texte.split('> [!faq]- Voir la solution / corrigé détaillé').length - 1 !== exos.length) e.push('exercices : une correction « > [!faq]- Voir la solution / corrigé détaillé » par exercice');
  }
  return e;
}
export function valider(sections, ctx) {
  const res = Object.fromEntries(SECTIONS.map((n) => [n, validerSection(n, sections[n], ctx)]));
  const note = assembler(sections), pos = [EN_TETES_COMPLETS[0], ...EN_TETES, ...EN_TETES_COMPLETS.slice(1)].map((h) => note.indexOf(h));
  if (pos.includes(-1) || pos.some((p, i) => i && p < pos[i - 1])) res.cours = res.cours.concat(['structure : les trois grandes parties doivent être dans l\'ordre']);
  return res;
}

export const TYPES_COUVERTS = ['definition', 'formule', 'regle', 'date', 'exemple', 'code', 'tableau'];
const cleCouv = (t) => norm(t.split('[[').join('').split(']]').join('').split('$').join('').split('**').join(''));
export function couverture(els, cours) {
  const c = cleCouv(cours), attendus = [], manquants = [];
  for (const e of els) {
    if (!TYPES_COUVERTS.includes(e.type)) continue;
    for (const m of (e.type === 'code' || e.type === 'tableau' ? e.lignes : [e.texte])) {
      const k = cleCouv(m);
      if (!k) continue;
      attendus.push(k);
      if (!c.includes(k)) manquants.push({ type: e.type, texte: m, source: e.source, ligne: e.ligne });
    }
  }
  const total = attendus.length;
  return { total, presents: total - manquants.length, manquants, taux: total ? (total - manquants.length) / total : 1.0 };
}

export function preparer(demande, matiere, fichiers, coursPronote = [], r = null, defauts = [], maxRegenerations = 2) {
  r = { etape_validation: true, etape_couverture: true, etape_regeneration: true, statut_a_relire_si_incertain: true, ...(r || {}) };
  const d = typeof demande === 'string' ? analyserDemande(demande) : demande;
  if (d === null) return { statut: 'conversation', message: 'Pas de « Je veux réviser » : réponse normale, sans format.' };
  const [sources, ignores] = trouverSources(d.chapitre, matiere, fichiers, coursPronote);
  if (!sources.length) return { statut: 'introuvable', message: `CHAPITRE_INTROUVABLE : il te manque le cours de « ${d.chapitre} » en ${matiere}.`, ignores, demande: d };
  const [els, titreCours, dateCours] = elements(sources), fam = famille(matiere), incert = [];
  if (fam === null) incert.push({ type: 'matiere_inconnue', texte: `matière « ${matiere} » inconnue : gabarit générique`, note: false });
  if (d.controle && !d.controle.type) incert.push({ type: 'type_epreuve', texte: "type d'épreuve inconnu : exercices de consolidation ; à renseigner une fois", note: false });
  for (const i of ignores) incert.push({ type: 'icloud', texte: `${i.chemin} : ${i.raison}`, note: false });
  const ctx = { matiere, famille: fam || 'generique', date: d.date, controle: d.controle, existants: d.existants,
    titres_sources: sources.filter((s) => s.fichier.endsWith('.md')).map((s) => s.fichier.slice(0, -3)).sort(cmp),
    elements: els, nom_chapitre: titreCours || d.chapitre, date_cours: dateCours, concept: (els.find((e) => e.type === 'definition') || {}).terme ?? d.chapitre, statut: 'optimisé',
    sources_liste: sources.filter((s) => s.fichier.endsWith('.md')).map((s) => `- [[${s.fichier.slice(0, -3)}]]`).concat(sources.filter((s) => s.pronote).map((s) => `- Pronote : ${s.fichier.slice(8)}`)) };
  const sections = {};
  let titre;
  [titre, sections.entete] = genEntete(ctx, defauts.includes('titre_deux_points') ? defauts : []);
  for (const [n, g] of Object.entries(GENERATEURS)) sections[n] = g(ctx, defauts);
  const tentatives = Object.fromEntries(SECTIONS.map((n) => [n, 1]));
  const verifierTout = () => {
    const v = valider(sections, ctx);
    if (r.etape_couverture && r.refuser_si_couverture_incomplete !== false) {
      const cv = couverture(els, sections.cours);
      if (cv.manquants.length) v.cours = v.cours.concat([`couverture incomplète : ${cv.manquants.length} élément(s) du cours absent(s)`]);
    }
    return v;
  };
  let validation = r.etape_validation ? verifierTout() : Object.fromEntries(SECTIONS.map((n) => [n, []]));
  const regenerations = [];
  while (r.etape_validation && r.etape_regeneration && Object.values(validation).some((v) => v.length)) {
    const fautives = SECTIONS.filter((n) => validation[n].length);
    if (fautives.some((n) => tentatives[n] > maxRegenerations)) break;
    for (const n of fautives) {
      regenerations.push({ section: n, erreurs: validation[n], tentative: tentatives[n] + 1 });
      if (n === 'entete') [titre, sections.entete] = genEntete(ctx, []); else sections[n] = GENERATEURS[n](ctx, []);
      tentatives[n] += 1;
    }
    validation = verifierTout();
  }
  const erreurs = Object.fromEntries(Object.entries(validation).filter(([, v]) => v.length));
  const cov = r.etape_couverture ? couverture(els, sections.cours) : null;
  for (const v of ctx.verifications || []) if (!v.verifie) incert.push({ type: 'corrige', texte: `exercice ${v.exercice} : ${v.calcul}`, note: true });
  if (cov && cov.manquants.length) for (const m of cov.manquants) incert.push({ type: 'couverture', texte: `absent du cours : « ${couper(m.texte, 10)} » (${m.source}, ligne ${m.ligne})`, note: true });
  if (r.statut_a_relire_si_incertain && incert.some((i) => i.note)) { ctx.statut = 'à relire'; [titre, sections.entete] = genEntete(ctx, []); }
  if (Object.keys(erreurs).length) return { statut: 'refusee', message: "La note ne respecte pas le gabarit après 2 régénérations : rien n'est écrit.", erreurs, regenerations, incertitudes: incert, demande: d };
  const note = assembler(sections);
  const trace = els.filter((e) => TYPES_COUVERTS.includes(e.type)).map((e) => ({ element: couper(e.texte || (e.lignes || []).join(' '), 8), source: e.source, ligne: e.ligne }));
  const cartes = [...sections.quiz.matchAll(/^> \[!question\]- \d+\. (.+)\n> (.+)$/gm)].map((x) => ({ question: x[1], reponse: x[2] }));
  return { statut: 'ok', titre, fichier: `${matiere}/${r.dossier_seances ?? SOUS_SEANCES}/${titre}.md`.replace('//', '/'), note, sections, regenerations, premier_coup: !regenerations.length, couverture: cov,
    incertitudes: incert, tracabilite: trace, sources: sources.map((s) => s.fichier), cartes, verifications: ctx.verifications || [], demande: d, famille: ctx.famille };
}
