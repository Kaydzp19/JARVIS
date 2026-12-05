// Widget → page → retour, sans jamais recouvrir la sphère :
// 1. la sphère rapetisse en bande en haut (le contenu descend sous elle, même courbe) ;
// 2. la carte cliquée s'agrandit jusqu'à devenir la page (zoom uniforme et fondu : transform et opacity seulement) ;
// Retour (bouton, Échap, bouton précédent du navigateur) : la page redevient la carte, puis la sphère reprend sa place ;
// l'accueil revient à l'identique, position de défilement comprise, et le focus revient sur la carte.
// Mouvement réduit : un simple fondu.
import { mode, modeActuel } from './plateau.js';

const $ = (id) => document.getElementById(id);
const reduit = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('sans-animation');
const E = { position: 0, source: null, enCours: Promise.resolve(), ouverte: false };
export const pageOuverte = () => E.ouverte;

function rect(el) { const b = el.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; }
const GLISSE = 'cubic-bezier(.2,.9,.28,1)';
/**
 * Zoom carte ⇄ page : la page part de la place de la carte (même largeur, échelle UNIFORME, donc aucun texte
 * déformé) et s'étend jusqu'à sa place, en apparaissant. Seulement transform et opacity : la carte graphique fait
 * tout, aucune capture d'écran, aucune mise en page par image. inverse : la page retourne vers la carte.
 */
function zoom(carte, el, inverse = false) {
  if (!carte || !carte.w) return Promise.resolve();
  const p = rect(el);
  const k = Math.max(0.2, Math.min(1, carte.w / p.w));
  const depart = { transform: `translate(${Math.round(carte.x - p.x)}px, ${Math.round(carte.y - p.y)}px) scale(${k})`, opacity: 0 };
  const arrivee = { transform: 'none', opacity: 1 };
  el.style.transformOrigin = '0 0';
  const images = inverse ? [arrivee, { opacity: 1, offset: 0.35 }, depart] : [depart, { opacity: 1, offset: 0.55 }, arrivee];
  const an = el.animate(images, { duration: inverse ? 300 : 380, easing: GLISSE, fill: inverse ? 'forwards' : 'none' });
  return an.finished.catch(() => {}).then(() => { el.style.transformOrigin = ''; if (inverse) an.cancel(); });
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
    else { const d = rect(src); finir(); await zoom(d, couche); }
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
    if (!reduit() && src) { await zoom(rect(src), couche, true); cacher(); }
    else cacher();
    if (E.ouverte) return; // une autre page a été ouverte entre-temps
    await mode('accueil');
    def.scrollTop = E.position;
    const cible = src || (document.activeElement === document.body ? null : null);
    if (cible) cible.focus({ preventScroll: true });
  })();
  return E.enCours;
}
