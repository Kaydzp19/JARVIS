// PAGE CENTRALE V7 : une seule page qui défile par-dessus la sphère fixe.
//  A Essentiel (widgets du tableau), B Système et mémoire, C une section par projet (widgets FOURNIS par chaque projet :
//  les projets séparés via leur extension ; masquables dans Réglages), D Réglages, E la conversation tout en bas.
//  Le défilement fait réagir la sphère (échelle, rotation, montée) ; écrire ou parler descend à la conversation et
//  efface les sections (12 %) sans changer la hauteur de la page ; « Revoir les widgets » ou remonter les ramène.
// AUCUN contenu propre à un projet ici : le noyau ne connaît que des titres, des chiffres et des lignes.
import * as J from './journee_calculs.js';
import { el, pluriel, mouvementReduit } from './outils.js';
import { regrouper, derniereNuit, DATE_COURTE } from './pages_generales.js';
import { compter, installerApparitions } from './animations.js';
import { dessinerRadar } from './radar.js';

const $ = (id) => document.getElementById(id);
const lire = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const FLECHE = '<svg class="fleche" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 12 12 4M6 4h6v6" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';
export const masques = () => { try { return JSON.parse(lire('jarvis-accueil-masques', '[]')); } catch { return []; } };
let sphere = null, demo = null;

// ---------------------------------------------------------------- un widget : titre, un grand chiffre, une ligne, flèche
export function widget({ titre, valeur, unite, ligne, route, large }) {
  const w = el('article', 'w' + (large ? ' large' : ''));
  w.setAttribute('role', 'button'); w.tabIndex = 0; w.dataset.route = route; w.setAttribute('aria-label', 'Ouvrir ' + titre);
  w.appendChild(el('h3', '', titre));
  if (valeur != null) {
    const g = el('p', 'grand'), s = el('span'); compter(s, String(valeur)); g.appendChild(s);
    if (unite) g.appendChild(el('small', '', unite));
    w.appendChild(g);
  }
  if (ligne) w.appendChild(el('p', 'ligne', ligne));
  w.insertAdjacentHTML('beforeend', FLECHE);
  return w;
}

// ---------------------------------------------------------------- A : santé, idée du matin, radar
async function sante() {
  try {
    const d = await (await fetch(new URL('../donnees/sante.json', import.meta.url))).json();
    const s = J.santeDuJour(d);
    compter($('forme-score'), String(s.forme.score));
    $('forme-ligne').textContent = s.forme.texte.split(/\s*:\s*/)[0].replace(/\.$/, '');
  } catch { $('forme-ligne').textContent = 'Pas de données de santé'; }
}
export function ideeDuMatin(donnees) {
  const props = donnees.projets.flatMap((p) => (p.propositions || []).map((x) => ({ ...x, projet: p.nom })));
  return props.find((x) => /reveur|proposer/.test(x.acteur || '')) || props[0] || null;
}
function idee(donnees) {
  const i = ideeDuMatin(donnees);
  $('idee-texte').textContent = i ? i.titre : 'Pas d’idée gardée cette nuit.';
  $('idee-source').textContent = '';   // V7 : une seule ligne par carte (la source est sur la page)
}
/** Le radar va en tête de la section B s'il ne tient pas dans le premier écran (PC). */
function placerRadar() {
  const r = $('w-radar'), col = $('colonne-droite'), b = $('grille-memoire');
  if (!r || innerWidth < 900) { if (r && r.parentElement !== col) col.appendChild(r); return; }
  if (r.parentElement !== col) col.appendChild(r);
  if (col.getBoundingClientRect().bottom + scrollY > innerHeight - 8) b.prepend(r);
}

// ---------------------------------------------------------------- B : mémoire, notes récentes, dernière nuit, journal
async function sectionMemoire(paquets) {
  const d = demo;
  const memoire = (c) => {
    compter($('mem-notes'), String(c ? c.neurones : d.notes.length));
    $('mem-ligne').textContent = `${pluriel(c ? c.synapses : d.synapses.filter((s) => !s.archivee).length, 'lien')} · ${pluriel(d.projets.length, 'projet')}`;
  };
  memoire(window.__COMPTEURS);
  addEventListener('jarvis-compteurs', (e) => memoire(e.detail));
  const notes = d.notes.filter((n) => !paquets.has(n.projet)).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 3);
  const u = $('notes-liste'); u.textContent = '';
  notes.forEach((n) => { const li = el('li'); li.append(el('b', '', DATE_COURTE(n.date)), el('span', '', n.titre)); u.appendChild(li); });
  const j = $('journal'); j.textContent = '';
  const lignes = regrouper([...d.historique.journal].reverse().filter((x) => !(x.projet && paquets.has(x.projet)))).slice(0, 3);
  lignes.forEach((g) => { const li = el('li'); li.append(el('b', '', DATE_COURTE(g.date)), el('span', '', g.ligne + (g.fois > 1 ? ` ×${g.fois}` : ''))); j.appendChild(li); });
  // la dernière nuit : le même calcul que sa page (chiffres identiques)
  const faire = () => {
    const n = derniereNuit(d);
    compter($('nuit-liens'), String(n.tri.renforcees));
    $('nuit-ligne').textContent = `${n.tri.archivees} mis de côté · ${pluriel(n.reveil.idees.length, 'idée')}`;
  };
  // calcul lourd : seulement quand la carte approche de l'écran (elle est sous le premier écran), au calme
  const plusTard = () => (window.requestIdleCallback || ((f) => setTimeout(f, 200)))(faire);
  const carte = $('w-nuit');
  if (!carte || !('IntersectionObserver' in window)) { plusTard(); return; }
  const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); plusTard(); } }, { rootMargin: '300px 0px' });
  io.observe(carte);
}

// ---------------------------------------------------------------- C : une section par projet
async function sectionsProjets({ source, donnees, projets }) {
  const z = $('projets-sections'); if (!z) return;
  z.textContent = '';
  const caches = new Set(masques());
  let taches = [];
  try { taches = await source.prochaines(40); } catch { /* rien */ }
  const extensions = source.extensions || [];
  for (const p of projets) {
    if (caches.has(p.id)) continue;
    const d = donnees.projets.find((x) => x.nom === p.nom);
    const ext = extensions.find((x) => x.projet === p.nom);
    let liste = [];
    if (ext && ext.widgetsAccueil) { try { liste = await ext.widgetsAccueil(); } catch { liste = []; } }
    else {
      const t = taches.find((x) => x.projet === p.nom);
      if (d) liste.push({ titre: 'Notes', valeur: d.neurones.length, ligne: `${pluriel(d.neurones.filter((n) => n.validee).length, 'validée')}` });
      if (d) liste.push({ titre: 'À valider', valeur: (d.propositions || []).length, ligne: (d.propositions || []).length ? d.propositions[0].titre : 'Rien à valider' });
      liste.push({ titre: 'Prochaine tâche', valeur: t ? (t.heure || t.date.slice(8, 10) + '/' + t.date.slice(5, 7)) : '—', ligne: t ? t.titre : 'Rien de prévu' });
    }
    const bloc = el('div', 'projet'); bloc.dataset.projet = p.id;
    const h = el('div', 'projet-haut');
    const pt = el('span', 'point ' + (d && (d.propositions || []).length ? 'alerte' : 'ok')); pt.setAttribute('aria-hidden', 'true');
    const b = el('button', 'ouvrir'); b.type = 'button'; b.dataset.route = 'projet/' + p.id; b.setAttribute('aria-label', 'Ouvrir le projet ' + p.nom);
    b.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';
    h.append(pt, el('h3', '', p.nom), b);
    const g = el('div', 'grille-w');
    liste.slice(0, 4).forEach((x) => g.appendChild(widget({ titre: x.titre, valeur: x.valeur, ligne: x.ligne, route: 'projet/' + p.id })));
    g.querySelectorAll('.w').forEach((w, i) => w.setAttribute('aria-label', `Ouvrir ${p.nom} : ${liste[i].titre}`));
    bloc.append(h, g); z.appendChild(bloc);
  }
  if (!z.children.length) z.appendChild(el('p', 'vide', 'Tous les projets sont masqués (Réglages).'));
}

// ---------------------------------------------------------------- défilement : la sphère réagit (p de 0 à 1)
function suivreDefilement() {
  let prevu = false;
  const maj = () => {
    prevu = false;
    const max = document.documentElement.scrollHeight - innerHeight;
    const p = max > 0 ? Math.max(0, Math.min(1, scrollY / max)) : 0;
    if (sphere && sphere.defiler) sphere.defiler(p);
  };
  addEventListener('scroll', () => { if (!prevu) { prevu = true; requestAnimationFrame(maj); } }, { passive: true });
  addEventListener('resize', () => { placerRadar(); maj(); }, { passive: true });
  maj();
}

// ---------------------------------------------------------------- conversation en bas
let auto = 0;                       // fin du défilement automatique (les défilements « à la main » restaurent les widgets)
const enBas = (doux = true) => {
  auto = performance.now() + 900;
  const haut = document.documentElement.scrollHeight - innerHeight;
  scrollTo({ top: haut, behavior: doux && !mouvementReduit() ? 'smooth' : 'auto' });
};
export function activerChat() {
  if (!document.body.classList.contains('chat-actif')) {
    document.body.classList.add('chat-actif');
    $('revoir').hidden = false;
  }
  // la zone des messages a maintenant sa hauteur fixe : on descend tout en bas, puis on mesure la zone du chat
  requestAnimationFrame(() => { mesurerChat(); enBas(); });
}
export function revoirWidgets({ remonter = true } = {}) {
  document.body.classList.remove('chat-actif');
  $('revoir').hidden = true;
  const h = window.__JARVIS && window.__JARVIS.holo;   // l'hologramme de la réponse se range : les widgets reviennent en entier
  if (h && h.courant && h.fermer) h.fermer();
  if (remonter) { auto = performance.now() + 900; scrollTo({ top: 0, behavior: mouvementReduit() ? 'auto' : 'smooth' }); }
}
export function allerAuChamp() {
  enBas();
  const q = $('question'); if (q && !q.disabled) q.focus({ preventScroll: true });
}
/** Hauteur de la zone du chat (la sphère se place au-dessus pendant la conversation). */
function mesurerChat() {
  const c = $('chat'); if (!c) return;
  const r = c.getBoundingClientRect(), bas = document.documentElement.scrollHeight - innerHeight - scrollY <= 4;
  // tout en bas : la place réelle prise par le chat (son bord haut) ; sinon sa hauteur et une marge
  const h = bas ? innerHeight - r.top + 16 : r.height + 32;
  document.documentElement.style.setProperty('--h-chat', Math.round(Math.min(h, innerHeight * 0.6)) + 'px');
}
/** Clavier de l'iPhone : la page peut descendre d'autant, et le champ reste juste au-dessus du clavier. */
export function ajusterClavier(h) {
  document.documentElement.style.setProperty('--clavier', Math.max(0, Math.round(h)) + 'px');
  if (h > 0) { auto = performance.now() + 900; scrollTo({ top: document.documentElement.scrollHeight - innerHeight }); }
}
function installerConversation() {
  const q = $('question'), form = $('formulaire'), rond = $('aller-chat');
  q.addEventListener('input', () => { if (q.value.trim()) activerChat(); });
  form.addEventListener('submit', () => { if (q.value.trim()) activerChat(); }, true);
  $('suggestions').addEventListener('click', (e) => { if (e.target.closest('button')) activerChat(); }, true);
  $('revoir').addEventListener('click', () => revoirWidgets());
  rond.addEventListener('click', allerAuChamp);
  // remonter à la main ramène les widgets
  let dernierY = scrollY;
  addEventListener('scroll', () => {
    const y = scrollY, monte = y < dernierY - 2; dernierY = y;
    if (!document.body.classList.contains('chat-actif') || performance.now() < auto) return;
    const bas = document.documentElement.scrollHeight - innerHeight;
    if (monte && y < bas - innerHeight * 0.35) revoirWidgets({ remonter: false });
  }, { passive: true });
  // touche « / » (hors des champs) : aller au champ
  addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    if (t && (t.closest('input,textarea,select,[contenteditable=true]') || t.isContentEditable)) return;
    if (document.body.classList.contains('couche-ouverte') || document.querySelector('dialog[open]')) return;
    e.preventDefault(); allerAuChamp();
  });
  // le bouton rond n'apparaît que si le champ est hors de l'écran
  if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { rond.hidden = e.isIntersecting; }).observe(form);
  if (window.ResizeObserver) new ResizeObserver(() => { if (document.body.classList.contains('chat-actif')) { enBas(false); mesurerChat(); } }).observe($('chat'));
  // le champ n'est jamais caché par le clavier (visualViewport)
  const vv = window.visualViewport;
  if (vv) {
    const suivre = () => { if (document.activeElement === q) ajusterClavier(innerHeight - vv.height - vv.offsetTop); };
    vv.addEventListener('resize', suivre);
    q.addEventListener('blur', () => ajusterClavier(0));
  }
}

export async function installerAccueil({ source, donnees, sphere: sph }) {
  sphere = sph;
  let projets = [];
  try { projets = (await (await fetch(new URL('../donnees/projets.json', import.meta.url))).json()).projets; } catch { projets = []; }
  try { demo = await (await fetch(new URL('../donnees/demo.json', import.meta.url))).json(); } catch { demo = null; }
  const paquets = new Set(projets.filter((p) => p.paquet).map((p) => p.id));
  const b = $('legende-ouvrir');
  b.addEventListener('click', () => { const l = $('legende'); l.hidden = !l.hidden; b.setAttribute('aria-expanded', String(!l.hidden)); });
  idee(donnees); sante();
  try { dessinerRadar($('radar-svg'), await (await fetch(new URL('../donnees/radar.json', import.meta.url))).json()); } catch { /* radar absent */ }
  placerRadar();
  if (demo) await sectionMemoire(paquets);
  await sectionsProjets({ source, donnees, projets });
  installerConversation();
  installerApparitions();
  suivreDefilement();
  // une préférence changée dans Réglages (page ouverte) : les sections de projets suivent
  addEventListener('storage', (e) => { if (e.key === 'jarvis-accueil-masques') sectionsProjets({ source, donnees, projets }).then(() => installerApparitions()); });
  window.__V7 = Object.assign(window.__V7 || {}, { accueil: true, activerChat, revoirWidgets, allerAuChamp, ajusterClavier, projets });
  return { projets, demo, paquets };
}
