// Widget → page → retour, sans jamais recouvrir la sphère :
// 1. la sphère rapetisse en bande en haut (le contenu descend sous elle, même courbe) ;
// 2. la carte cliquée s'agrandit jusqu'à devenir la page (View Transitions si le navigateur les connaît, sinon FLIP) ;
// Retour (bouton, Échap, bouton précédent du navigateur) : la page redevient la carte, puis la sphère reprend sa place ;
// l'accueil revient à l'identique, position de défilement comprise, et le focus revient sur la carte.
// Mouvement réduit : un simple fondu.
import { mode, modeActuel } from './plateau.js';

const $ = (id) => document.getElementById(id);
const reduit = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('sans-animation');
const E = { position: 0, source: null, enCours: Promise.resolve(), ouverte: false };
export const pageOuverte = () => E.ouverte;

function rect(el) { const b = el.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; }
/** FLIP : la page part du rectangle de la carte et s'étend jusqu'au sien. */
function flip(depuis, vers, el, inverse = false) {
  if (!depuis || !depuis.w) return Promise.resolve();
  const a = inverse ? rect(el) : depuis, b = inverse ? depuis : rect(el);
  const base = inverse ? a : b;
  const k = (r) => `translate(${r.x - base.x}px, ${r.y - base.y}px) scale(${r.w / base.w}, ${r.h / base.h})`;
  el.style.transformOrigin = '0 0';
  const an = el.animate([{ transform: k(a), opacity: inverse ? 1 : 0.4 }, { transform: k(b), opacity: inverse ? 0 : 1 }],
    { duration: 380, easing: 'cubic-bezier(.2,.9,.28,1.04)' });
  return an.finished.catch(() => {}).then(() => { el.style.transformOrigin = ''; });
}

/** Ouvre la page. remplir() écrit son contenu (tout de suite, pour qu'il existe dès maintenant). */
export function ouvrirPage(remplir) {
  const couche = $('couche'), def = $('defilement');
  const premiere = !E.ouverte;
  if (premiere) { E.position = def.scrollTop; E.source = window.__jarvis.source || null; }
  window.__jarvis.source = null;
  remplir();
  E.ouverte = true;
  if (!premiere) { couche.hidden = false; return E.enCours; }
  couche.classList.add('attente'); couche.hidden = false;
  const src = E.source && E.source.isConnected ? E.source : null;
  E.enCours = (async () => {
    if (modeActuel() !== 'bande') await mode('bande');
    if (!E.ouverte) return;
    const finir = () => { couche.classList.remove('attente'); document.body.classList.add('page-ouverte'); };
    if (reduit() || !src) { finir(); couche.classList.add('entre'); setTimeout(() => couche.classList.remove('entre'), 400); }
    else if (document.startViewTransition) {
      src.style.viewTransitionName = 'widget';
      const vt = document.startViewTransition(() => { src.style.viewTransitionName = ''; couche.style.viewTransitionName = 'widget'; finir(); });
      await vt.finished.catch(() => {}); couche.style.viewTransitionName = '';
    } else { const d = rect(src); finir(); await flip(d, null, couche); }
    $('retour').focus({ preventScroll: true });
  })();
  return E.enCours;
}

/** Referme la page : retour à l'accueil exactement comme avant. */
export function fermerPage() {
  if (!E.ouverte) return Promise.resolve();
  E.ouverte = false;
  const couche = $('couche'), def = $('defilement'), src = E.source && E.source.isConnected ? E.source : null;
  E.enCours = (async () => {
    await E.enCours.catch?.(() => {});
    document.body.classList.remove('page-ouverte');
    def.scrollTop = E.position;
    const cacher = () => { couche.hidden = true; couche.classList.remove('attente'); };
    if (!reduit() && src && document.startViewTransition) {
      couche.style.viewTransitionName = 'widget';
      const vt = document.startViewTransition(() => { couche.style.viewTransitionName = ''; cacher(); src.style.viewTransitionName = 'widget'; });
      await vt.finished.catch(() => {}); src.style.viewTransitionName = '';
    } else if (!reduit() && src) { await flip(rect(src), null, couche, true); cacher(); }
    else cacher();
    if (E.ouverte) return; // une autre page a été ouverte entre-temps
    await mode('accueil');
    def.scrollTop = E.position;
    const cible = src || (document.activeElement === document.body ? null : null);
    if (cible) cible.focus({ preventScroll: true });
  })();
  return E.enCours;
}
