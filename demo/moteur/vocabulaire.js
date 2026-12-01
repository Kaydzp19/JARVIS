// VOCABULAIRE SIMPLE — jumeau de noyau/vocabulaire.py. Le glossaire vient de demo/donnees/vocabulaire.json
// (mot technique → mot simple → explication). simplifier() remplace les mots techniques dans un texte affiché ;
// les noms techniques restent dans le code et ne se voient qu'en mode Expert.

let ENTREES = [];
const L = '[\\p{L}\\p{N}]';

export function charger(glossaire) {
  ENTREES = [...glossaire.mots].sort((a, b) => b.technique.length - a.technique.length)
    .map((m) => ({ ...m, re: new RegExp(`(?<!${L})(?:(le |la |l'|l’))?${m.technique.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!${L})`, 'giu') }));
  return ENTREES.length;
}

const majuscule = (modele, mot) => (modele[0] && modele[0] !== modele[0].toLowerCase() && modele !== modele.toUpperCase()
  ? mot[0].toUpperCase() + mot.slice(1) : (modele.length > 1 && modele === modele.toUpperCase() && /\p{Ll}/u.test(mot) && modele.length > 3 ? mot.toUpperCase() : mot));

const VOYELLE = 'aeiouyhâàéèêëîïôûœ';
function remplacer(trouve, article, m) {
  const mot = trouve.slice((article || '').length), simple = majuscule(mot, m.simple);
  if (article === undefined) return simple;
  let nouveau = VOYELLE.includes(simple[0].toLowerCase()) ? "l'" : (m.genre === 'f' ? 'la ' : 'le ');
  if (article[0] !== article[0].toLowerCase()) nouveau = nouveau[0].toUpperCase() + nouveau.slice(1);
  return nouveau + simple;
}

export function simplifier(texte) {
  if (!texte || !ENTREES.length) return texte;
  let t = String(texte);
  for (const m of ENTREES) t = t.replace(m.re, (trouve, article) => remplacer(trouve, article, m));
  return t;
}

/** Les mots techniques encore présents dans un texte (pour le test « liste noire »). */
export function motsTechniques(texte) {
  return ENTREES.filter((m) => { m.re.lastIndex = 0; return m.re.test(texte); }).map((m) => m.technique);
}

export const explication = (motSimple) => (ENTREES.find((m) => m.simple.toLowerCase() === String(motSimple).toLowerCase()) || {}).explication || null;
