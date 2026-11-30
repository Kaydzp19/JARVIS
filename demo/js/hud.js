// JARVIS V3 · la COQUILLE commune à toutes les pages : en-tête (logo, badge « données fictives », bascule DÉMO/RÉEL),
// menu simple (Aujourd'hui, Révisions, Cours, Progression, Plus) et VOCABULAIRE SIMPLE appliqué à tout le texte visible
// (glossaire demo/donnees/vocabulaire.json). Les noms techniques ne se voient qu'en mode Expert, dans le Laboratoire.
import * as VO from '../moteur/vocabulaire.js';

export const MENU = [
  { href: 'index.html', ico: '◉', txt: 'Accueil', pages: ['aujourdhui'] },
  { href: 'revisions.html', ico: '✎', txt: 'Réviser', pages: ['revisions'] },
  { href: 'cours.html', ico: '▤', txt: 'Cours', pages: ['cours'] },
  { href: 'progression.html', ico: '↗', txt: 'Progrès', pages: ['progression'] },
  { href: 'plus.html', ico: '☰', txt: 'Plus', pages: ['plus', 'journee', 'laboratoire', 'cerveau', 'catalogue'] },
];
const LOGO = '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="26" fill="none" stroke="#5EE7FF" stroke-width="4"/><circle cx="32" cy="32" r="15" fill="none" stroke="#5EE7FF" stroke-width="2" opacity=".6"/><circle cx="32" cy="32" r="7" fill="#5EE7FF"/><path d="M32 2v10M32 52v10M2 32h10M52 32h10" stroke="#FFC857" stroke-width="4" stroke-linecap="round"/></svg>';
const lire = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const ecrire = (k, v) => { try { localStorage.setItem(k, v); } catch { /* navigation privée */ } };
const IGNORER = 'script,style,code,kbd,textarea,input,.expert,[data-technique],svg title';

export const expert = () => document.body.dataset.page === 'laboratoire' && lire('jarvis-expert', '0') === '1';

/** Remplace les mots techniques dans les textes et les attributs visibles d'un sous-arbre. */
export function simplifierDom(racine = document.body) {
  if (expert()) return;
  const marche = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT);
  for (let n = marche.nextNode(); n; n = marche.nextNode()) {
    if (!n.parentElement || n.parentElement.closest(IGNORER)) continue;
    const s = VO.simplifier(n.nodeValue);
    if (s !== n.nodeValue) n.nodeValue = s;
  }
  const els = racine.querySelectorAll ? [racine, ...racine.querySelectorAll('[title],[aria-label],[placeholder]')] : [];
  for (const e of els) {
    if (!e.getAttribute || e.closest?.(IGNORER)) continue;
    for (const a of ['title', 'aria-label', 'placeholder']) {
      const v = e.getAttribute(a); if (v) { const s = VO.simplifier(v); if (s !== v) e.setAttribute(a, s); }
    }
  }
}

function entete(page) {
  const t = document.createElement('header'); t.className = 'hud-tete';
  const reel = lire('jarvis-mode', 'demo') === 'reel';
  t.innerHTML = `<a class="hud-logo" href="index.html" aria-label="JARVIS, accueil">${LOGO}<b>JARVIS</b></a>
    <div class="hud-badges"><span class="hud-badge" title="Toutes les données affichées sont inventées">● Données fictives</span>
    <button type="button" class="hud-bascule" id="hud-bascule" aria-pressed="${reel}">${reel ? 'Mode RÉEL' : 'Mode DÉMO'}</button></div>`;
  t.querySelector('#hud-bascule').addEventListener('click', (e) => {
    const b = e.currentTarget, vers = b.getAttribute('aria-pressed') !== 'true';
    if (vers && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
      annoncer('Le mode RÉEL tourne sur votre PC (python jarvis.py interface). Ici, en ligne, tout reste en DÉMO avec des données fictives.');
      return;
    }
    ecrire('jarvis-mode', vers ? 'reel' : 'demo'); b.setAttribute('aria-pressed', String(vers)); b.textContent = vers ? 'Mode RÉEL' : 'Mode DÉMO';
  });
  return t;
}

function menu(page) {
  const n = document.createElement('nav'); n.className = 'hud-menu'; n.setAttribute('aria-label', 'Menu principal');
  for (const m of MENU) {
    const a = document.createElement('a'); a.href = m.href;
    a.innerHTML = `<span class="ico" aria-hidden="true">${m.ico}</span><span class="txt">${m.txt}</span>`;
    if (m.pages.includes(page)) a.setAttribute('aria-current', 'page');
    n.appendChild(a);
  }
  return n;
}

export function annoncer(texte) {
  let z = document.getElementById('hud-annonce');
  if (!z) {
    z = document.createElement('div'); z.id = 'hud-annonce'; z.setAttribute('role', 'status');
    z.style.cssText = 'position:fixed;left:50%;bottom:110px;transform:translateX(-50%);z-index:80;max-width:min(560px,92vw);padding:14px 18px;border-radius:14px;background:var(--hud-verre-fort);border:1px solid var(--hud-bord);box-shadow:var(--hud-lueur);font-size:17px';
    document.body.appendChild(z);
  }
  z.textContent = VO.simplifier(texte); z.hidden = false;
  clearTimeout(annoncer.t); annoncer.t = setTimeout(() => { z.hidden = true; }, 6000);
}

export async function demarrerHud() {
  const page = document.body.dataset.page || 'aujourdhui';
  document.body.classList.add('hud');
  if (!document.querySelector('.hud-tete')) document.body.prepend(entete(page));
  if (!document.querySelector('.hud-menu')) document.body.appendChild(menu(page));
  if (expert()) document.body.classList.add('mode-expert');
  if (page === 'laboratoire') {                       // le mode Expert n'existe que dans le Laboratoire
    const l = document.createElement('label'); l.className = 'hud-bascule'; l.title = 'Montre les noms techniques (pour les curieux)';
    l.innerHTML = `<input type="checkbox" id="hud-expert" ${expert() ? 'checked' : ''}> Mode Expert`;
    l.querySelector('input').addEventListener('change', (e) => { ecrire('jarvis-expert', e.target.checked ? '1' : '0'); location.reload(); });
    document.querySelector('.hud-badges')?.appendChild(l);
  }
  try {
    VO.charger(await (await fetch('donnees/vocabulaire.json')).json());
  } catch { return; }
  simplifierDom();
  new MutationObserver((muts) => {
    if (expert()) return;
    for (const m of muts) {
      if (m.type === 'characterData') { const s = VO.simplifier(m.target.nodeValue); if (s !== m.target.nodeValue && !m.target.parentElement?.closest(IGNORER)) m.target.nodeValue = s; }
      else for (const x of m.addedNodes) {
        if (x.nodeType === 1) simplifierDom(x);
        else if (x.nodeType === 3 && !x.parentElement?.closest(IGNORER)) { const s = VO.simplifier(x.nodeValue); if (s !== x.nodeValue) x.nodeValue = s; }
      }
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true });
  document.documentElement.dataset.hudPret = '1';
}

demarrerHud();
