// Animations d'affichage de la page centrale (V7). Rien ne bouge en permanence :
//  - une carte apparaît UNE fois quand elle entre à l'écran (fondu + 16 px, 450 ms), 60 ms d'écart, 3 au plus à la fois ;
//  - ses chiffres montent de 0 à leur valeur en 500 ms ;
//  - le trait d'une section se dessine quand elle arrive.
// « Réduire les animations » (système) : tout est affiché tout de suite, rien ne bouge.

import { mouvementReduit } from './outils.js';

const NOMBRE = /-?\d+(?:[,.]\d+)?/;

/** Écrit une valeur ; si la carte n'est pas encore apparue, la montée se fera à son arrivée. */
export function compter(el, valeur) {
  el.dataset.cible = valeur;
  if (!el._anim) el.textContent = valeur;
}

/** Fait monter le premier nombre du texte de 0 à sa valeur (500 ms), en gardant le format (virgule, unité). */
export function monter(el, duree = 500) {
  const final = el.dataset.cible ?? el.textContent, m = String(final).match(NOMBRE);
  if (!m || mouvementReduit()) return;
  const n = Number(m[0].replace(',', '.')), dec = (m[0].split(/[,.]/)[1] || '').length;
  if (!n) return;
  const t0 = performance.now();
  el._anim = true;
  const pas = (t) => {
    const k = Math.min(1, (t - t0) / duree), v = n * (1 - Math.pow(1 - k, 3));
    const cible = String(el.dataset.cible ?? final), mm = cible.match(NOMBRE);
    if (k >= 1 || !mm) { el._anim = false; el.textContent = cible; return; }
    el.textContent = cible.replace(NOMBRE, v.toFixed(dec).replace('.', mm[0].includes(',') ? ',' : '.'));
    requestAnimationFrame(pas);
  };
  requestAnimationFrame(pas);
}

/** Observe les cartes (.w) et les sections (.sec) de la page : apparition une seule fois. */
export function installerApparitions(racine = document) {
  const cartes = [...racine.querySelectorAll('.w:not([data-vu])')];
  if (mouvementReduit() || !('IntersectionObserver' in window)) {
    cartes.forEach((c) => { c.dataset.vu = '1'; });
    racine.querySelectorAll('.sec').forEach((s) => s.classList.add('vu'));
    return;
  }
  const file = [];
  let enCours = 0, dernier = 0, prevu = false;
  const lancer = () => {
    prevu = false;
    while (file.length && enCours < 3) {
      const now = performance.now();
      if (now - dernier < 60) { planifier(60 - (now - dernier)); return; }
      const c = file.shift(); dernier = now; enCours++;
      c.classList.remove('a-venir');
      c.querySelectorAll('.grand span').forEach((s) => monter(s));
      setTimeout(() => { enCours--; if (file.length) planifier(0); }, 450);
    }
  };
  const planifier = (ms) => { if (!prevu) { prevu = true; setTimeout(lancer, ms); } };
  const io = new IntersectionObserver((entrees) => {
    entrees.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left)
      .forEach((e) => { io.unobserve(e.target); file.push(e.target); });
    planifier(0);
  }, { threshold: 0.12 });
  cartes.forEach((c) => { c.dataset.vu = '1'; c.classList.add('a-venir'); io.observe(c); });
  const ios = new IntersectionObserver((entrees) => entrees.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('vu'); ios.unobserve(e.target); } }), { threshold: 0.2 });
  racine.querySelectorAll('.sec:not(.vu)').forEach((s) => ios.observe(s));
}
