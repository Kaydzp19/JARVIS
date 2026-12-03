// JARVIS V7 · COQUILLE commune : AUCUNE barre (ni latérale, ni en bas, ni menu) — les pages s'ouvrent en touchant un
// widget de la page centrale. En-tête fin (JARVIS, point d'état, heure, « Démo ») sur les pages qui n'ont pas le leur,
// avec un lien « JARVIS » de retour sur les pages Expert ; aucune en-tête dans une page ouverte en cadre (?dans=1).
// Vocabulaire simple appliqué au texte visible (glossaire demo/donnees/vocabulaire.json), pluriels propres (jamais
// « (s) »), icônes monochromes à la place des emojis. Le Laboratoire garde les noms techniques (mode Expert).
// AUCUN élément propre à un projet ici.
import * as VO from '../moteur/vocabulaire.js';
import { ICONES, PICTOS } from './icones.js';
import { heureMinute, sansParentheses } from './outils.js';

const IGNORER = 'script,style,code,kbd,textarea,input,option,.expert,[data-technique],svg';
const JETON = /\[\[(!|ok|non|\+|>|o|lune|soleil|\*|x|micro|envoyer|projet)\]\]|[⚠✓✅✗✕＋▶●🌙☀★]/u;
const lire = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
// Simplification mémorisée (même texte → même résultat) ; un texte sans lettre (chiffre qui monte, heure) est laissé tel quel.
const MEMO = new Map(), LETTRE = /\p{L}/u;
let FILTRE = null;   // un seul test rapide « contient au moins un mot technique ? » avant le remplacement complet
function simplifier(t) {
  if (!t || !LETTRE.test(t) || (FILTRE && !FILTRE.test(t))) return t;
  let r = MEMO.get(t);
  if (r === undefined) { r = VO.simplifier(t); if (MEMO.size > 3000) MEMO.clear(); MEMO.set(t, r); }
  return r;
}
export const expert = () => document.body.dataset.page === 'laboratoire';
const EXPERT_PAGES = ['laboratoire', 'catalogue'];

/** Remplace jetons et pictogrammes par des icônes SVG monochromes ; « ⚠ » devient icône + « à vérifier ». */
function iconiser(noeud) {
  const t = noeud.nodeValue; if (!JETON.test(t)) return;
  const frag = document.createDocumentFragment(), re = new RegExp(JETON.source, 'gu'); let i = 0, m;
  while ((m = re.exec(t))) {
    if (m.index > i) frag.appendChild(document.createTextNode(t.slice(i, m.index)));
    const nom = m[1] || PICTOS[m[0]], s = document.createElement('span'); s.className = 'ico-boite'; s.innerHTML = ICONES[nom] || '';
    frag.appendChild(s);
    if (m[0] === '⚠' && !/à vérifier|à relire/.test(t)) frag.appendChild(document.createTextNode(' à vérifier '));
    i = re.lastIndex;
  }
  if (i < t.length) frag.appendChild(document.createTextNode(t.slice(i)));
  noeud.parentNode.replaceChild(frag, noeud);
}

export function adapter(racine = document.body) {
  const marche = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT), aIconiser = [];
  for (let n = marche.nextNode(); n; n = marche.nextNode()) {
    if (!n.parentElement || n.parentElement.closest(IGNORER)) continue;
    if (!expert()) { const s = sansParentheses(simplifier(n.nodeValue)); if (s !== n.nodeValue) n.nodeValue = s; }
    else if (n.nodeValue.includes('(s)')) n.nodeValue = sansParentheses(n.nodeValue);
    if (JETON.test(n.nodeValue)) aIconiser.push(n);
  }
  aIconiser.forEach(iconiser);
  if (expert() || !racine.querySelectorAll) return;
  for (const e of [racine, ...racine.querySelectorAll('[title],[aria-label],[placeholder]')]) {
    if (!e.getAttribute) continue;
    for (const a of ['title', 'aria-label', 'placeholder']) { const v = e.getAttribute(a); if (v) { const s = simplifier(v).replace(/\[\[[^\]]+\]\]|[⚠✓✅✗✕＋▶●🌙☀★]/gu, '').trim(); if (s !== v) e.setAttribute(a, s); } }
  }
}

const RETOUR = '<a class="retour-jarvis" href="index.html#/reglages"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M13 8H3M7 4 3 8l4 4" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>JARVIS</a>';
/** En-tête fin sur les pages qui n'ont pas le leur : JARVIS (lien de retour), point d'état, heure, repère « Démo ». */
function entete() {
  const existe = document.querySelector('.entete');
  if (existe) { if (EXPERT_PAGES.includes(document.body.dataset.page)) existe.querySelector('.nom').outerHTML = RETOUR; return; }
  const h = document.createElement('header'); h.className = 'entete';
  h.innerHTML = RETOUR + '<div class="etat" data-s="VEILLE" role="status"><i></i><span>Veille</span></div>'
    + '<span class="horloge"></span><span class="repere-demo">Démo</span>';
  document.body.prepend(h);
  const hr = h.querySelector('.horloge'), maj = () => { hr.textContent = heureMinute(new Date()); };
  maj(); setInterval(maj, 15000);
}

export async function demarrer() {
  const page = document.body.dataset.page || 'interface';
  try {
    const g = await (await fetch(new URL('../donnees/vocabulaire.json', import.meta.url))).json();
    VO.charger(g);
    const L = '[\\p{L}\\p{N}]';
    FILTRE = new RegExp(`(?<!${L})(?:${g.mots.map((m) => m.technique.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?!${L})`, 'iu');
  } catch { /* sans glossaire : texte d'origine */ }
  // page ouverte dans un cadre de la page centrale (?dans=1) : ni en-tête, ni marge
  if (new URLSearchParams(location.search).get('dans') === '1') document.body.dataset.nav = 'aucune';
  if (document.body.dataset.nav !== 'aucune') entete();
  else { const h = document.querySelector('body > .entete'); if (h && page !== 'interface') h.remove(); }
  adapter();
  new MutationObserver((muts) => {
    for (const m of muts) {
      if (m.type === 'characterData') { const p = m.target.parentElement; if (p && !p.closest(IGNORER)) { if (!expert()) { const s = simplifier(m.target.nodeValue); if (s !== m.target.nodeValue) m.target.nodeValue = s; } if (JETON.test(m.target.nodeValue)) iconiser(m.target); } }
      else for (const x of m.addedNodes) {
        if (x.nodeType === 1) adapter(x);
        else if (x.nodeType === 3 && x.parentElement && !x.parentElement.closest(IGNORER)) { if (!expert()) { const s = simplifier(x.nodeValue); if (s !== x.nodeValue) x.nodeValue = s; } if (x.parentNode && JETON.test(x.nodeValue)) iconiser(x); }
      }
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true });
  document.documentElement.dataset.coquille = 'prete';
}
demarrer();
