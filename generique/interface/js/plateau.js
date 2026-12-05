// Le PLATEAU : la zone exclusive de la sphère. Règle d'or : rien ne le recouvre jamais ; quand il faut de la place,
// c'est la sphère qui rapetisse ou se déplace.
// - PC (≥ 1024 px), accueil : le plateau est DANS la page, dans la case centrale du premier écran (entre les deux
//   voies) ou dans la case au-dessus de la conversation ; il défile avec elle, aucune autre case ne le touche.
// - Mobile, accueil : fixé en haut ; grand au départ (≈ 45 %), petit dès qu'on descend (≈ 22 %), grand en bas.
//   La zone de défilement commence sous lui (son bord haut suit le bas du plateau, avec la même courbe).
// - Page ouverte, hologramme : bande en haut ; la page commence sous la bande.
// - Exploration : le contenu glisse hors de l'écran D'ABORD, puis le plateau grandit.
const $ = (id) => document.getElementById(id);
export const estPC = () => innerWidth >= 1024;
const reduit = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('sans-animation');
export const DUREE = 420;
const GLISSE = 'cubic-bezier(.2,.9,.28,1)'; // même courbe que --glisse (jetons.css)

const E = { mode: 'accueil', taille: 'grand', nid: 'haut', bloque: 0, panneau: false, dernierHaut: 0, ecouteurs: [] };
export const etatPlateau = () => ({ mode: E.mode, taille: E.taille, nid: E.nid, panneau: E.panneau });
export const surChangement = (f) => E.ecouteurs.push(f);

function entete() { return $('entete').getBoundingClientRect().height; }

/** Rectangle du plateau quand il est fixé (mobile, bande, exploration). */
function rectFixe() {
  const w = innerWidth, h = (window.visualViewport ? visualViewport.height : innerHeight), haut = entete();
  if (E.mode === 'exploration') {
    const barre = $('explo-barre').getBoundingClientRect().height || 64;
    const top = haut + barre;
    if (estPC()) { const cote = 380; return { left: 0, top, width: w - cote, height: h - top }; }
    const bas = Math.round((h - top) * 0.42);
    return { left: 0, top, width: w, height: h - top - bas };
  }
  if (E.mode === 'bande') {
    const ph = Math.round(Math.max(120, Math.min(220, h * 0.22)));
    if (estPC()) {
      // la bande garde la largeur de la case où était la sphère : elle rétrécit sans déborder sur les colonnes
      const n = $('nid-' + E.nid).getBoundingClientRect();
      const pw = Math.round(Math.min(680, n.width || w * 0.46)), left = n.width ? Math.round(n.left + (n.width - pw) / 2) : Math.round((w - pw) / 2);
      return { left, top: haut, width: pw, height: ph };
    }
    return { left: 0, top: haut, width: w, height: ph };
  }
  // mobile, accueil
  // clavier ouvert (la hauteur visible fond) : la sphère se fait petite, le champ reste visible
  const clavier = window.visualViewport && visualViewport.height < innerHeight * 0.8;
  const k = E.taille === 'grand' && !clavier ? 0.45 : 0.22;
  return { left: 0, top: haut, width: w, height: Math.round(Math.max(130, (h - haut) * k)) };
}

function poser(r) {
  const s = document.documentElement.style;
  s.setProperty('--pl', r.left + 'px'); s.setProperty('--pt', r.top + 'px');
  s.setProperty('--pw', r.width + 'px'); s.setProperty('--ph', r.height + 'px');
}
/**
 * Bord haut du contenu (zone de défilement, page, hologramme). Animé : le bord est posé tout de suite à sa place
 * finale, et le contenu y GLISSE par une translation (travail de la carte graphique, aucune mise en page par image),
 * avec la même courbe et la même durée que le plateau. Le plateau est au-dessus : jamais recouvert.
 */
function poserHaut(px, anime = false) {
  const avant = E.dernierHaut;
  document.documentElement.style.setProperty('--haut', px + 'px'); E.dernierHaut = px;
  if (!anime || !avant || avant === px) return;
  for (const el of [$('defilement'), $('couche')]) {
    if (el.hidden) continue;
    el.animate([{ transform: `translateY(${avant - px}px)` }, { transform: 'none' }], { duration: DUREE, easing: GLISSE });
  }
}

function nidCible() {
  const haut = $('nid-haut'), bas = $('nid-bas');
  const vis = (n) => { const b = n.getBoundingClientRect(); return Math.max(0, Math.min(b.bottom, innerHeight) - Math.max(b.top, 0)); };
  const vh = vis(haut), vb = vis(bas);
  if (vh || vb) return vb > vh ? 'bas' : 'haut';
  const d = $('defilement');
  return d.scrollTop > d.scrollHeight / 2 ? 'bas' : 'haut';
}
const dansLaVue = (el) => { const b = el.getBoundingClientRect(); return b.bottom > entete() && b.top < innerHeight; };

/** Place le plateau pour le mode courant. anime : transition à ressort (sauf mouvement réduit). */
export function placer(anime = true) {
  const p = $('plateau'), racine = document.documentElement;
  const transition = anime && !reduit();
  racine.classList.toggle('transition-plateau', transition);
  document.body.dataset.mode = E.mode;
  if (E.mode === 'accueil' && estPC()) {
    // dans la page : on passe d'abord par le rectangle final du nid (même courbe que le contenu), puis on s'y loge
    poserHaut(entete());
    const nid = $('nid-' + (E.nid = nidCible()));
    if (p.parentElement === nid) { p.className = 'plateau dans-nid'; finir(); return; }
    if (!transition || !dansLaVue(nid) || p.classList.contains('cache')) { nid.appendChild(p); p.className = 'plateau dans-nid'; finir(); return; }
    // le contenu remonte : le nid arrivera à sa place finale ; le plateau y va directement
    requestAnimationFrame(() => {
      const b = nid.getBoundingClientRect(), d = $('defilement').getBoundingClientRect();
      const finalTop = b.top - (d.top - entete());
      poser({ left: b.left, top: finalTop, width: b.width, height: b.height });
      setTimeout(() => { nid.appendChild(p); p.className = 'plateau dans-nid'; racine.classList.remove('transition-plateau'); finir(); }, DUREE + 30);
    });
    return;
  }
  // fixé : si le plateau était dans un nid, on part de son rectangle actuel (aucun saut)
  if (p.classList.contains('dans-nid')) {
    const b = p.getBoundingClientRect();
    racine.classList.remove('transition-plateau');
    poser({ left: b.left, top: b.top, width: b.width, height: b.height });
    document.body.appendChild(p); p.className = 'plateau fixe';
    void p.offsetWidth;
    racine.classList.toggle('transition-plateau', transition);
  }
  const r = rectFixe();
  poser(r);
  poserHaut(E.mode === 'exploration' ? r.top : r.top + r.height, transition);
  p.className = 'plateau fixe';
  finir();
}
function finir() { E.ecouteurs.forEach((f) => f(E)); }

/** Change de mode : 'accueil' | 'bande' | 'exploration'. Renvoie une promesse résolue à la fin de la transition. */
export async function mode(m) {
  if (m === E.mode) { placer(false); return; }
  const avant = E.mode;
  const attendre = (ms) => new Promise((ok) => setTimeout(ok, reduit() ? 0 : ms));
  if (m === 'exploration') {
    // le contenu glisse hors de l'écran AVANT que la sphère grandisse (jamais dessus)
    document.body.classList.add('retrait');
    await attendre(260);
    document.body.classList.add('retire');
    E.mode = m; placer(true); await attendre(DUREE + 60); // + une image : la transition CSS démarre à l'image suivante
    return;
  }
  if (avant === 'exploration') {
    E.mode = m; placer(true); await attendre(DUREE);
    document.body.classList.remove('retire');
    void document.body.offsetWidth;
    document.body.classList.remove('retrait');
    await attendre(260);
    return;
  }
  E.mode = m; placer(true); await attendre(DUREE);
}
export const modeActuel = () => E.mode;
/** En exploration : un panneau (fiche ou liste) réserve sa place, la sphère se recentre. */
export function panneau(v) { E.panneau = v; if (E.mode === 'exploration') placer(true); }

/** Mobile : grand en haut et en bas de page, petit entre les deux (avec une marge pour ne jamais osciller). */
function suivreDefilement() {
  const d = $('defilement'); let dernier = d.scrollTop;
  d.addEventListener('scroll', () => {
    const delta = d.scrollTop - dernier; dernier = d.scrollTop;
    window.__jarvis.sphere?.defilement(delta);
    if (E.mode !== 'accueil') return;
    if (estPC()) return; // PC : la case de la sphère est suivie par un observateur (aucune mesure pendant le défilement)
    if (performance.now() < E.bloque) return;
    const bas = d.scrollHeight - d.scrollTop - d.clientHeight;
    let t = E.taille;
    if (d.scrollTop <= 4) t = 'grand';
    else if (bas <= 24 && delta > 0) t = 'grand';
    else if (E.taille === 'grand' && ((d.scrollTop > 24 && delta > 0 && bas > 24) || (delta < 0 && bas > 60))) t = 'petit';
    if (t !== E.taille) { E.taille = t; E.bloque = performance.now() + DUREE + 80; placer(true); }
  }, { passive: true });
}

/** PC : quand la case du haut ou celle du bas devient la plus visible, la sphère s'y loge (sans mesurer au défilement). */
function suivreNids() {
  const vis = { haut: 0, bas: 0 };
  const io = new IntersectionObserver((es) => {
    for (const e of es) vis[e.target.id === 'nid-bas' ? 'bas' : 'haut'] = e.isIntersecting ? e.intersectionRect.height : 0;
    if (E.mode !== 'accueil' || !estPC() || (!vis.haut && !vis.bas)) return;
    if ((vis.bas > vis.haut ? 'bas' : 'haut') !== E.nid) placer(false);
  }, { threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1] });
  io.observe($('nid-haut')); io.observe($('nid-bas'));
}

export function installerPlateau() {
  suivreDefilement(); suivreNids();
  let attente = 0;
  const recaler = () => { cancelAnimationFrame(attente); attente = requestAnimationFrame(() => placer(false)); };
  addEventListener('resize', recaler);
  if (window.visualViewport) visualViewport.addEventListener('resize', recaler);
  placer(false);
}
/** Va tout en bas (conversation). */
export function versLeBas(focus = true) {
  const d = $('defilement');
  d.scrollTo({ top: d.scrollHeight, behavior: reduit() ? 'auto' : 'smooth' });
  if (focus) setTimeout(() => $('champ').focus({ preventScroll: true }), reduit() ? 0 : 350);
}
