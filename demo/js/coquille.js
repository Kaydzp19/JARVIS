// JARVIS V5 · COQUILLE commune et sobre : navigation générale (Sphère, Mémoire, Rêve, Laboratoire, Journal, Réglages,
// liste « Projets »), vocabulaire simple appliqué à tout le texte visible (glossaire demo/donnees/vocabulaire.json),
// icônes monochromes à la place des emojis et pictogrammes. Le Laboratoire garde les noms techniques (mode Expert).
// AUCUN élément propre à un projet ici : chaque projet séparé s'ouvre depuis la liste « Projets ».
import * as VO from '../moteur/vocabulaire.js';
import { ICONES, PICTOS } from './icones.js';

export const NAVIGATION = [
  { href: 'index.html', txt: 'Sphère', pages: ['interface'] },
  { href: 'memoire.html', txt: 'Mémoire', pages: ['memoire'] },
  { href: 'reve.html', txt: 'Rêve', pages: ['reve'] },
  { href: 'laboratoire.html', txt: 'Laboratoire', pages: ['laboratoire', 'catalogue'] },
  { href: 'journal.html', txt: 'Journal', pages: ['journal'] },
  { href: 'reglages.html', txt: 'Réglages', pages: ['reglages'] },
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
    if (!expert()) { const s = VO.simplifier(n.nodeValue); if (s !== n.nodeValue) n.nodeValue = s; }
    if (JETON.test(n.nodeValue)) aIconiser.push(n);
  }
  aIconiser.forEach(iconiser);
  if (expert() || !racine.querySelectorAll) return;
  for (const e of [racine, ...racine.querySelectorAll('[title],[aria-label],[placeholder]')]) {
    if (!e.getAttribute) continue;
    for (const a of ['title', 'aria-label', 'placeholder']) { const v = e.getAttribute(a); if (v) { const s = VO.simplifier(v).replace(/\[\[[^\]]+\]\]|[⚠✓✅✗✕＋▶●🌙☀★]/gu, '').trim(); if (s !== v) e.setAttribute(a, s); } }
  }
}

/** Barre de navigation générale (sobre) + liste « Projets » ; sur l'écran principal, elle remplace les anciens liens. */
export function navigation(page, projets = []) {
  const n = document.createElement('nav'); n.className = 'nav-generale'; n.setAttribute('aria-label', 'Navigation générale');
  for (const x of NAVIGATION) {
    const a = document.createElement('a'); a.href = x.href; a.textContent = x.txt;
    if (x.pages.includes(page)) a.setAttribute('aria-current', 'page'); n.appendChild(a);
  }
  const d = document.createElement('details'); d.className = 'nav-projets';
  d.innerHTML = `<summary>${ICONES.projet}<span>Projets</span></summary>`;
  const u = document.createElement('ul');
  for (const p of projets) { const li = document.createElement('li'), a = document.createElement('a'); a.href = p.href; a.textContent = p.nom; a.dataset.projet = p.id; li.appendChild(a); u.appendChild(li); }
  d.appendChild(u); n.appendChild(d);
  return n;
}

export async function demarrer() {
  const page = document.body.dataset.page || 'interface';
  try { VO.charger(await (await fetch(new URL('../donnees/vocabulaire.json', import.meta.url))).json()); } catch { /* sans glossaire : texte d'origine */ }
  let projets = [];
  try { projets = (await (await fetch(new URL('../donnees/projets.json', import.meta.url))).json()).projets; } catch { /* aucune liste */ }
  const place = document.getElementById('nav-generale');
  const sansNav = document.body.dataset.nav === 'aucune';         // page d'un projet : ouverte en panneau, pas de navigation générale
  if (place) place.replaceWith(navigation(page, projets));
  else if (!sansNav && !document.querySelector('.nav-generale')) document.body.prepend(navigation(page, projets));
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
