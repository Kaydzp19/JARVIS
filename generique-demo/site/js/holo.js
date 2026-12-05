// Hologrammes à la demande. Une SCÈNE est une donnée (scene.schema.json) : un titre et 1 à 6 briques d'un catalogue
// fermé (courbe 3D, barres 3D, jauge, anneaux, réseau, tableau lumineux, titre). Rien n'est exécuté : la scène est
// validée, puis dessinée en points et filaments lumineux. Aucune scène d'exemple : une scène vient
// - de la conversation (« montre mes notes », « affiche mes objectifs », « montre <widget> ») à partir des VRAIES données ;
// - d'un fichier ou d'un texte importé (par exemple écrit plus tard par une IA, voir docs/SCENES_IA.md).
// À l'ouverture, la sphère rapetisse en bande (jamais recouverte), puis la scène apparaît avec un balayage.
// « Épingler » en fait un widget de l'accueil (gardé dans la configuration, donc exporté avec elle).
import { t, nombreFr } from './i18n.js';
import { cfg, don, appliquer } from './etat.js';
import { creer } from './formulaire.js';
import { validerScene } from './noyau/scenes.js';
import { nouvelId } from './noyau/operations.js';
import { normaliser } from './noyau/outils.js';
import { score } from './noyau/objectifs.js';
import { telecharger } from './sauvegarde.js';
import { avis } from './avis.js';

const S = { attente: null, schema: null };
const COUL = { bleu: [76, 201, 255], orange: [255, 138, 61], jaune: [255, 216, 74], texte: [241, 248, 255] };
const reduit = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('sans-animation');
const $ = (id) => document.getElementById(id);
export const TAILLE_MAX = 60000;

async function schema() {
  if (!S.schema) S.schema = await fetch('./donnees/scene.schema.json').then((r) => r.json());
  return S.schema;
}
/** Montre une scène (déjà construite à partir des données) : ouvre la page de l'hologramme. */
export async function montrerScene(scene) {
  const r = validerScene(scene, await schema());
  if (!r.scene) return r.erreurs;
  S.attente = r.scene; location.hash = '#/holo';
  return [];
}

// ---------- la conversation demande un visuel : seulement à partir des vraies données ----------
const RE_VISUEL = /\b(montre|montrer|affiche|afficher|visualise|visualiser|hologramme|graphique|dessine|show|display|visuali[sz]e|chart|hologram|draw)\b/;
/** Renvoie {cle, vars, boutons} si le texte demande un visuel, sinon null. N'invente jamais de donnée. */
export function demandeVisuel(texte) {
  const n = normaliser(texte);
  if (!RE_VISUEL.test(n)) return null;
  const c = cfg(), d = don();
  let scene = null;
  if (/\b(depense|depenses|cout|couts|spend|spending|cost|costs)\b/.test(n)) return { cle: 'holo.depense_indisponible' };
  if (/\b(note|notes|memoire|reseau|cerveau|memory|network|brain)\b/.test(n)) {
    if (!d.notes.length) return { cle: 'holo.rien_notes' };
    const ns = d.notes.slice(-300), ids = new Set(ns.map((x) => x.id)), projet = (id) => (c.projets.find((p) => p.id === id) || {}).nom || '';
    const de = new Map(ns.map((x) => [x.id, x.projet]));
    scene = { format: 'jarvis-scene', version: 1, titre: t('holo.notes_titre'), briques: [{ type: 'reseau', titre: t('holo.notes_brique', { n: ns.length }),
      noeuds: ns.map((x) => ({ id: String(x.id).slice(0, 40), nom: String(x.titre || '—').slice(0, 40), groupe: projet(x.projet).slice(0, 24) })),
      liens: d.liens.filter((l) => ids.has(l[0]) && ids.has(l[1]) && de.get(l[0]) === de.get(l[1])).slice(0, 1000).map((l) => [String(l[0]).slice(0, 40), String(l[1]).slice(0, 40)]) }] };
  } else if (/\b(objectif|objectifs|radar|goal|goals)\b/.test(n)) {
    if (!c.objectifs.length) return { cle: 'holo.rien_objectifs' };
    scene = { format: 'jarvis-scene', version: 1, titre: t('holo.objectifs_titre'), briques: [{ type: 'barres3d', titre: t('holo.objectifs_brique'), unite: '/100',
      barres: c.objectifs.slice(0, 24).map((o) => ({ nom: String(o.nom).slice(0, 24), valeur: score(o) })) }] };
  } else {
    const w = c.widgets.find((x) => !x.base && x.titre && n.includes(normaliser(x.titre)));
    if (!w) return { cle: 'holo.quoi' };
    const h = ((d.valeurs || {})[w.id] || []).map((x) => x.v);
    if (h.length < 2) return { cle: 'holo.pas_assez', vars: { titre: w.titre } };
    scene = { format: 'jarvis-scene', version: 1, titre: w.titre.slice(0, 60), briques: [{ type: 'courbe3d', titre: t('holo.historique'), valeurs: h.slice(-365) }] };
  }
  setTimeout(() => montrerScene(scene), reduit() ? 0 : 500);
  return { cle: 'holo.pret', vars: { titre: scene.titre }, boutons: [['holo.voir', () => montrerScene(scene)]] };
}

// ---------- la page ----------
export function pageHolo(_arg, params = {}) {
  $('couche-titre').textContent = t('holo.titre');
  const z = $('couche-corps');
  const page = creer('div', 'holo-page'); page.dataset.page = 'holo'; z.appendChild(page);
  const w = params.widget ? cfg().widgets.find((x) => x.id === params.widget && x.type === 'hologramme') : null;
  schema().then((sc) => {
    if (!page.isConnected) return;
    let scene = null;
    if (w) scene = validerScene(w.valeur, sc).scene;
    else scene = S.attente;
    if (scene) dessinerScene(page, scene, w);
    else page.appendChild(creer('p', 'vide', t(w ? 'holo.illisible' : 'holo.vide')));
    if (!w) page.appendChild(blocImport(page, sc));
  });
}

function blocImport(page, sc) {
  const d = creer('details', 'bloc import-scene'); d.open = !S.attente;
  d.appendChild(creer('summary', '', t('holo.importer')));
  const id = 'scene-texte', l = creer('label', 'lib', t('holo.coller')); l.htmlFor = id;
  const zt = creer('textarea', 'zone-texte'); zt.id = id; zt.rows = 5; zt.spellcheck = false;
  const fl = creer('label', 'lib', t('holo.fichier')), f = creer('input'); f.type = 'file'; f.accept = '.json,application/json'; f.id = 'scene-fichier'; fl.htmlFor = f.id;
  const erreurs = creer('div', 'message-erreur'); erreurs.setAttribute('role', 'alert');
  const ok = creer('button', 'bouton principal', t('holo.afficher')); ok.type = 'button';
  const essayer = (texte) => {
    erreurs.replaceChildren();
    const r = validerScene(texte, sc);
    if (!r.scene) {
      erreurs.appendChild(creer('p', '', t('holo.refusee')));
      const ul = creer('ul', 'liste');
      for (const e of r.erreurs.slice(0, 5)) ul.appendChild(creer('li', '', `${e.chemin} : ${t('holo.err.' + e.code, e.params)}`));
      erreurs.appendChild(ul); return;
    }
    S.attente = r.scene;
    page.querySelector('.scene')?.remove(); page.querySelector('.holo-actions')?.remove(); page.querySelector('.vide')?.remove();
    dessinerScene(page, r.scene, null, true); d.open = false; $('couche').scrollTop = 0;
  };
  ok.onclick = () => essayer(zt.value);
  f.onchange = () => { const x = f.files[0]; if (!x) return; if (x.size > 200000) { erreurs.replaceChildren(creer('p', '', t('holo.err.trop_long', { max: 200000 }))); return; } x.text().then(essayer); };
  d.append(l, zt, fl, f, creer('div', 'rangee'), erreurs);
  d.querySelector('.rangee').appendChild(ok);
  return d;
}

/** Dessine la scène, avec le balayage d'apparition et les actions (épingler, exporter). */
function dessinerScene(page, scene, widget, enTete = false) {
  const z = creer('section', 'scene' + (reduit() ? '' : ' balayage')); z.setAttribute('aria-label', scene.titre);
  const h = creer('h3', 'scene-titre', scene.titre); z.appendChild(h);
  if (scene.legende) z.appendChild(creer('p', 'aide', scene.legende));
  const g = creer('div', 'briques');
  for (const b of scene.briques) g.appendChild(brique(b));
  z.appendChild(g);
  const r = creer('div', 'rangee holo-actions');
  if (!widget) { const e = creer('button', 'bouton principal', t('holo.epingler')); e.type = 'button'; e.dataset.epingler = '1'; e.onclick = () => epingler(scene); r.appendChild(e); }
  const x = creer('button', 'bouton', t('holo.exporter')); x.type = 'button'; x.onclick = () => telecharger(scene, 'scene.json'); r.appendChild(x);
  if (enTete) page.prepend(z, r); else page.append(z, r);
  animer(z);
}

function epingler(scene) {
  const texte = JSON.stringify(scene);
  if (texte.length > TAILLE_MAX) { avis(t('holo.trop_grande')); return; }
  const c = JSON.parse(JSON.stringify(cfg())), id = nouvelId(c, 'widgets', 'holo ' + scene.titre);
  c.widgets.push({ id, titre: scene.titre.slice(0, 32), type: 'hologramme', source: 'manuel', valeur: texte, seuil: null, sens: 'au_dessus', rafraichir: 'jamais', projet: null, taille: 'L' });
  const errs = appliquer(c, { cle: 'histo.cree', vars: { quoi: t('editeur.widget.nom'), nom: scene.titre } });
  if (errs.length) { avis(t('holo.trop_grande')); return; }
  S.attente = null;
  avis(t('holo.epingle'));
  history.replaceState({ jarvis: true }, '', `#/holo?widget=${id}`); dispatchEvent(new HashChangeEvent('hashchange'));
}

// ---------- les briques : un dessin en points et filaments, et un texte équivalent pour les lecteurs d'écran ----------
function brique(b) {
  const f = creer('figure', 'brique'); f.dataset.brique = b.type;
  if (b.type === 'titre') { f.append(creer('p', 'grand-titre', b.texte)); if (b.legende) f.append(creer('p', 'aide', b.legende)); return f; }
  f.appendChild(creer('figcaption', '', b.titre));
  if (b.type === 'tableau') {
    const tb = creer('table', 'tableau holo-tableau'), tr = creer('tr');
    for (const c of b.colonnes) tr.appendChild(creer('th', '', c));
    tb.appendChild(tr);
    for (const l of b.lignes) { const r = creer('tr'); for (const c of l) r.appendChild(creer('td', '', typeof c === 'number' ? nombreFr(c, 2) : c)); tb.appendChild(r); }
    f.appendChild(tb); return f;
  }
  const cv = creer('canvas', 'holo-toile'); cv.setAttribute('aria-hidden', 'true'); f.appendChild(cv);
  f.appendChild(creer('p', 'invisible', texteDe(b)));
  f._dessin = b;
  return f;
}
function texteDe(b) {
  const u = b.unite ? ' ' + b.unite : '';
  if (b.type === 'courbe3d') return t('holo.alt.courbe', { n: b.valeurs.length, a: nombreFr(b.valeurs[0], 2) + u, b: nombreFr(b.valeurs[b.valeurs.length - 1], 2) + u, min: nombreFr(Math.min(...b.valeurs), 2), max: nombreFr(Math.max(...b.valeurs), 2) });
  if (b.type === 'barres3d') return b.barres.map((x) => `${x.nom} : ${nombreFr(x.valeur, 2)}${u}`).join(' ; ');
  if (b.type === 'jauge') return t('holo.alt.jauge', { v: nombreFr(b.valeur, 2) + u, max: nombreFr(b.max, 2) + u });
  if (b.type === 'anneaux') return b.anneaux.map((x) => `${x.nom} : ${nombreFr(x.valeur, 2)} / ${nombreFr(x.max, 2)}`).join(' ; ');
  if (b.type === 'reseau') return t('holo.alt.reseau', { n: b.noeuds.length, l: b.liens.length });
  return '';
}

// projection : rotation lente autour de l'axe vertical, légère inclinaison, perspective
function projeter(p, a, W, H, echelle) {
  const ca = Math.cos(a), sa = Math.sin(a), ci = Math.cos(0.32), si = Math.sin(0.32);
  const x = p[0] * ca + p[2] * sa, z0 = -p[0] * sa + p[2] * ca;
  const y = p[1] * ci - z0 * si, z = p[1] * si + z0 * ci;
  const k = 2.8 / (2.8 + z);
  return [W / 2 + x * k * echelle, H / 2 - y * k * echelle, k];
}
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
function point(cx, x, y, r, c, a) { cx.fillStyle = rgba(c, a); cx.beginPath(); cx.arc(x, y, r, 0, Math.PI * 2); cx.fill(); }

function dessiner(f, a) {
  const b = f._dessin, cv = f.querySelector('canvas');
  const W = cv.clientWidth, H = cv.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
  if (!W || !H) return;
  if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const cx = cv.getContext('2d'); cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  cx.globalCompositeOperation = 'source-over'; cx.clearRect(0, 0, W, H);
  cx.globalCompositeOperation = 'lighter';
  const E = Math.min(W * 0.4, H * 0.36), P = (p) => projeter(p, a, W, H, E);
  const sol = () => { for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const q = P([i / 4, -0.8, j / 4]); point(cx, q[0], q[1], 0.9 * q[2], COUL.bleu, 0.22); } };
  if (b.type === 'courbe3d') {
    sol();
    const v = b.valeurs, mn = Math.min(...v), mx = Math.max(...v), ec = mx - mn || 1;
    const pts = v.map((x, i) => P([-1 + (2 * i) / (v.length - 1), -0.8 + 1.5 * ((x - mn) / ec), 0]));
    for (const [w, al] of [[5, 0.12], [2, 0.5], [1, 0.9]]) { cx.strokeStyle = rgba(COUL.bleu, al); cx.lineWidth = w; cx.beginPath(); pts.forEach((q, i) => (i ? cx.lineTo(q[0], q[1]) : cx.moveTo(q[0], q[1]))); cx.stroke(); }
    const pas = Math.max(1, Math.ceil(v.length / 40));
    pts.forEach((q, i) => {
      if (i % pas) return;
      const bas = P([-1 + (2 * i) / (v.length - 1), -0.8, 0]);
      cx.strokeStyle = rgba(COUL.bleu, 0.16); cx.lineWidth = 1; cx.beginPath(); cx.moveTo(q[0], q[1]); cx.lineTo(bas[0], bas[1]); cx.stroke();
      point(cx, q[0], q[1], 2.2 * q[2], COUL.texte, 0.9);
    });
    const d = pts[pts.length - 1]; point(cx, d[0], d[1], 4, COUL.orange, 0.95);
  } else if (b.type === 'barres3d') {
    sol();
    const n = b.barres.length, mx = Math.max(...b.barres.map((x) => Math.abs(x.valeur)), 1e-9);
    b.barres.forEach((x, i) => {
      const px = n === 1 ? 0 : -0.9 + (1.8 * i) / (n - 1), haut = 1.6 * (Math.abs(x.valeur) / mx);
      const c = x.valeur < 0 ? COUL.orange : COUL.bleu;
      for (let k = 0; k <= 24; k++) { const q = P([px, -0.8 + (haut * k) / 24, 0]); point(cx, q[0], q[1], 1.6 * q[2], c, 0.35 + 0.6 * (k / 24)); }
      const s = P([px, -0.8 + haut, 0]); point(cx, s[0], s[1], 4.5 * s[2], COUL.texte, 0.85);
      if (n <= 12) { const l = P([px, -0.95, 0]); cx.fillStyle = rgba(COUL.texte, 0.8); cx.font = '12px sans-serif'; cx.textAlign = 'center'; cx.fillText(x.nom.slice(0, 10), l[0], l[1] + 12); }
    });
  } else if (b.type === 'jauge' || b.type === 'anneaux') {
    const as = b.type === 'jauge' ? [{ valeur: b.valeur, max: b.max }] : b.anneaux;
    as.forEach((x, i) => {
      const r = 0.95 - i * 0.17, part = Math.max(0, Math.min(1, x.valeur / x.max)), depasse = x.valeur > x.max;
      const N = 120;
      for (let k = 0; k < N; k++) {
        const ang = -Math.PI * 0.75 + (k / (N - 1)) * Math.PI * 1.5, on = k / (N - 1) <= part;
        const q = projeter([Math.cos(ang) * r, Math.sin(ang) * r, 0], a * 0.25, W, H, E);
        point(cx, q[0], q[1], on ? 2 : 1.1, depasse ? COUL.jaune : on ? (i % 2 ? COUL.orange : COUL.bleu) : COUL.bleu, on ? 0.9 : 0.18);
      }
    });
    if (b.type === 'jauge') { cx.globalCompositeOperation = 'source-over'; cx.fillStyle = rgba(COUL.texte, 1); cx.font = `600 ${Math.round(E * 0.32)}px Rajdhani, sans-serif`; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(nombreFr(b.valeur, 1), W / 2, H / 2); }
  } else if (b.type === 'reseau') {
    const n = b.noeuds.length, pos = new Map(), groupes = [...new Set(b.noeuds.map((x) => x.groupe || ''))];
    b.noeuds.forEach((x, i) => { // répartition régulière sur une sphère (spirale de Fibonacci), stable
      const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), th = i * 2.39996323;
      pos.set(x.id, [Math.cos(th) * r * 0.95, y * 0.95, Math.sin(th) * r * 0.95]);
    });
    for (const [p, q] of b.liens) {
      const A = pos.get(p), B = pos.get(q); if (!A || !B) continue;
      const M = [(A[0] + B[0]) * 0.65, (A[1] + B[1]) * 0.65, (A[2] + B[2]) * 0.65];
      const a1 = P(A), m = P(M), b1 = P(B);
      cx.strokeStyle = rgba(COUL.bleu, 0.35); cx.lineWidth = 1; cx.beginPath(); cx.moveTo(a1[0], a1[1]); cx.quadraticCurveTo(m[0], m[1], b1[0], b1[1]); cx.stroke();
    }
    const vus = [];
    b.noeuds.forEach((x) => {
      const q = P(pos.get(x.id)), g = groupes.indexOf(x.groupe || '');
      const c = [COUL.bleu, COUL.orange, COUL.jaune][g % 3];
      point(cx, q[0], q[1], 5 * q[2], c, 0.16); point(cx, q[0], q[1], 2.2 * q[2], c, 0.95);
      vus.push([q, x.nom]);
    });
    // titres seulement des nœuds les plus proches (lisible)
    cx.globalCompositeOperation = 'source-over'; cx.fillStyle = rgba(COUL.texte, 0.9); cx.font = '12px sans-serif'; cx.textAlign = 'left';
    vus.sort((u, v) => v[0][2] - u[0][2]).slice(0, Math.min(10, vus.length)).forEach(([q, nom]) => cx.fillText(nom.slice(0, 18), q[0] + 6, q[1] - 4));
  }
}

/** Boucle d'animation : rotation lente, seulement tant que la scène est affichée (arrêt sinon). */
function animer(z) {
  const figs = [...z.querySelectorAll('figure')].filter((f) => f._dessin);
  if (!figs.length) return;
  let a = 0.6, avant = performance.now();
  const tour = (m) => {
    if (!z.isConnected || $('couche').hidden) return;
    const dt = Math.min(50, m - avant); avant = m;
    if (!document.hidden) { a += dt * 0.00025; figs.forEach((f) => dessiner(f, a)); }
    requestAnimationFrame(tour);
  };
  if (reduit()) { requestAnimationFrame(() => figs.forEach((f) => dessiner(f, a))); new ResizeObserver(() => figs.forEach((f) => dessiner(f, a))).observe(z); return; }
  requestAnimationFrame(tour);
}
