// JARVIS V6 · COQUILLE commune : barre d'icônes à gauche (PC) ou en bas (iPhone) — Accueil, Conversation, Projets,
// Mémoire, Journal, Réglages —, en-tête presque vide (JARVIS, point d'état, heure, repère « Démo »), vocabulaire simple
// appliqué au texte visible (glossaire demo/donnees/vocabulaire.json), pluriels propres (jamais « (s) »), icônes
// monochromes à la place des emojis. Le Laboratoire garde les noms techniques (mode Expert).
// AUCUN élément propre à un projet ici : chaque projet séparé s'ouvre depuis la liste « Projets ».
import * as VO from '../moteur/vocabulaire.js';
import { ICONES, PICTOS } from './icones.js';
import { heureMinute, sansParentheses } from './outils.js';

export const NAVIGATION = [
  { href: 'index.html', txt: 'Accueil', icone: 'accueil', pages: ['interface'] },
  { href: 'conversation.html', txt: 'Conversation', icone: 'conversation', pages: ['conversation', 'catalogue'] },
  { href: 'projets.html', txt: 'Projets', icone: 'projets', pages: ['projets'] },
  { href: 'memoire.html', txt: 'Mémoire', icone: 'memoire', pages: ['memoire', 'reve'] },
  { href: 'journal.html', txt: 'Journal', icone: 'journal', pages: ['journal'] },
  { href: 'reglages.html', txt: 'Réglages', icone: 'reglages', pages: ['reglages', 'laboratoire'] },
];
const IGNORER = 'script,style,code,kbd,textarea,input,option,.expert,[data-technique],svg';
const JETON = /\[\[(!|ok|non|\+|>|o|lune|soleil|\*|x|micro|envoyer|projet)\]\]|[⚠✓✅✗✕＋▶●🌙☀★]/u;
const lire = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
export const expert = () => document.body.dataset.page === 'laboratoire';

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
    if (!expert()) { const s = sansParentheses(VO.simplifier(n.nodeValue)); if (s !== n.nodeValue) n.nodeValue = s; }
    else if (n.nodeValue.includes('(s)')) n.nodeValue = sansParentheses(n.nodeValue);
    if (JETON.test(n.nodeValue)) aIconiser.push(n);
  }
  aIconiser.forEach(iconiser);
  if (expert() || !racine.querySelectorAll) return;
  for (const e of [racine, ...racine.querySelectorAll('[title],[aria-label],[placeholder]')]) {
    if (!e.getAttribute) continue;
    for (const a of ['title', 'aria-label', 'placeholder']) { const v = e.getAttribute(a); if (v) { const s = VO.simplifier(v).replace(/\[\[[^\]]+\]\]|[⚠✓✅✗✕＋▶●🌙☀★]/gu, '').trim(); if (s !== v) e.setAttribute(a, s); } }
  }
}

/** Barre de navigation générale : une icône par page (le nom apparaît au survol ; il est lu par les lecteurs d'écran). */
export function navigation(page) {
  const n = document.createElement('nav'); n.className = 'nav-generale'; n.setAttribute('aria-label', 'Navigation générale');
  const base = document.body.dataset.base || '';
  const logo = document.createElement('span'); logo.className = 'logo'; logo.setAttribute('aria-hidden', 'true');
  logo.innerHTML = '<svg width="34" height="34" viewBox="0 0 40 40" fill="none"><circle cx="20" cy="20" r="17" stroke="#4CC9FF" stroke-opacity=".45"/><circle cx="20" cy="20" r="11" stroke="#4CC9FF" stroke-width="1.5" stroke-dasharray="2 3"/><circle cx="20" cy="20" r="3.5" fill="#4CC9FF"/></svg>';
  n.appendChild(logo);
  for (const x of NAVIGATION) {
    const a = document.createElement('a'); a.href = base + x.href; a.setAttribute('aria-label', x.txt);
    a.innerHTML = ICONES[x.icone] + `<span class="nom-nav" aria-hidden="true">${x.txt}</span>`;
    if (x.pages.includes(page)) a.setAttribute('aria-current', 'page');
    n.appendChild(a);
  }
  return n;
}

/** En-tête presque vide sur les pages qui n'ont pas le leur : JARVIS, point d'état, heure, repère « Démo ». */
function entete() {
  if (document.querySelector('.entete')) return;
  const h = document.createElement('header'); h.className = 'entete';
  h.innerHTML = '<span class="nom">JARVIS</span><div class="etat" data-s="VEILLE" role="status"><i></i><span>Veille</span></div>'
    + '<span class="horloge"></span><span class="repere-demo">Démo</span>';
  document.body.prepend(h);
  const hr = h.querySelector('.horloge'), maj = () => { hr.textContent = heureMinute(new Date()); };
  maj(); setInterval(maj, 15000);
}

export async function demarrer() {
  const page = document.body.dataset.page || 'interface';
  try { VO.charger(await (await fetch(new URL('../donnees/vocabulaire.json', import.meta.url))).json()); } catch { /* sans glossaire : texte d'origine */ }
  const place = document.getElementById('nav-generale');
  const sansNav = document.body.dataset.nav === 'aucune';         // page d'un projet ouverte en panneau : pas de navigation générale
  if (!sansNav) entete();
  if (place) place.replaceWith(navigation(page));
  else if (!sansNav && !document.querySelector('.nav-generale')) document.body.prepend(navigation(page));
  adapter();
  new MutationObserver((muts) => {
    for (const m of muts) {
      if (m.type === 'characterData') { const p = m.target.parentElement; if (p && !p.closest(IGNORER)) { if (!expert()) { const s = VO.simplifier(m.target.nodeValue); if (s !== m.target.nodeValue) m.target.nodeValue = s; } if (JETON.test(m.target.nodeValue)) iconiser(m.target); } }
      else for (const x of m.addedNodes) {
        if (x.nodeType === 1) adapter(x);
        else if (x.nodeType === 3 && x.parentElement && !x.parentElement.closest(IGNORER)) { if (!expert()) { const s = VO.simplifier(x.nodeValue); if (s !== x.nodeValue) x.nodeValue = s; } if (x.parentNode && JETON.test(x.nodeValue)) iconiser(x); }
      }
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true });
  document.documentElement.dataset.coquille = 'prete';
}
demarrer();
