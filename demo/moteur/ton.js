// Le ton de JARVIS — jumeau de noyau/regions/ton.py (vouvoiement « Monsieur » par défaut, tutoiement en réglage).
import { fnv1a } from './commun.js';
import { simplifier } from './vocabulaire.js';

export const TONS = ['monsieur', 'tutoiement'];
const B = '(?<![\\p{L}\\p{N}_])', F = '(?![\\p{L}\\p{N}_])';
const VOUS = [['Tu peux', 'Vous pouvez'], ['tu peux', 'vous pouvez'], ['Tu as', 'Vous avez'], ['tu as', 'vous avez'], ['Tu es', 'Vous êtes'], ['tu es', 'vous êtes'],
  ['Tu dois', 'Vous devez'], ['tu dois', 'vous devez'], ['Tu veux', 'Vous voulez'], ['tu veux', 'vous voulez'], ['Tu', 'Vous'], ['tu', 'vous'],
  ['Ton', 'Votre'], ['ton', 'votre'], ['Ta', 'Votre'], ['ta', 'votre'], ['Tes', 'Vos'], ['tes', 'vos'], ['toi', 'vous']];
export const PHRASES = {
  bonjour: { monsieur: ['Bonjour, Monsieur.', 'Monsieur. Le monde a tenu pendant votre sommeil.', 'Bonjour, Monsieur. Tout est en ordre, ou presque.'], tutoiement: ['Salut.', 'Bonjour.'] },
  briefing: { monsieur: ['Voici votre journée, Monsieur.', 'Le point du matin, Monsieur. Court, comme promis.'], tutoiement: ['Voici ta journée.', 'Le point du matin.'] },
  rien: { monsieur: ['Rien à signaler, Monsieur. Profitez-en.', 'Calme plat, Monsieur.'], tutoiement: ['Rien à signaler.'] },
  fait: { monsieur: ["C'est fait, Monsieur.", 'Fait. Sans drame, Monsieur.'], tutoiement: ["C'est fait."] },
  refus_sensible: { monsieur: ["Donnée sensible, Monsieur : elle reste ici. Je ne l'envoie nulle part."], tutoiement: ['Donnée sensible : elle reste ici.'] },
  pas_dans_les_sources: { monsieur: ["Ce n'est pas dans vos sources, Monsieur. Je préfère le dire que l'inventer."], tutoiement: ["Ce n'est pas dans tes sources."] },
  panne: { monsieur: ["Petit souci, Monsieur : {quoi}. Je m'en occupe ; rien n'est perdu."], tutoiement: ["Petit souci : {quoi}. Rien n'est perdu."] },
  seance: { monsieur: ['Séance de {matiere} dans {minutes} minutes, Monsieur. La note est prête.'], tutoiement: ['Séance de {matiere} dans {minutes} min. La note est prête.'] },
  nuit: { monsieur: ['Je travaille pendant que vous dormez, Monsieur. Bonne nuit.'], tutoiement: ['Bonne nuit.'] },
};
export const tonValide = (t) => (TONS.includes(t) ? t : 'monsieur');
export function habiller(texte, ton = 'monsieur') {
  ton = tonValide(ton);
  let t = simplifier((texte || '').trim());   // mots simples partout (glossaire chargé par vocabulaire.charger)
  if (ton === 'tutoiement' || !t) return t;
  for (const [a, b] of VOUS) t = t.replace(new RegExp(B + a + F, 'gu'), b);
  t = t.replace(new RegExp(B + "t'", 'gu'), 'vous ');
  if (t.includes('Monsieur')) return t;
  const maj = (c) => c && c === c.toUpperCase() && c !== c.toLowerCase();
  return 'Monsieur, ' + (maj(t[0]) && !maj(t[1]) ? t[0].toLowerCase() + t.slice(1) : t);
}
export function phrase(cle, ton = 'monsieur', graine = '', valeurs = {}) {
  const v = PHRASES[cle][tonValide(ton)];
  return v[fnv1a(`${cle}|${graine}`) % v.length].replace(/\{(\w+)\}/g, (_, k) => String(valeurs[k]));
}
