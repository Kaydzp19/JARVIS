// Page MA PROGRESSION (V3, lot 5) : les trois vues ensemble — maîtrise, courbes de notes, préparation avant chaque contrôle.
// Moteur : demo/moteur/progression.js (jumeau du Python, tests croisés). Données FICTIVES (élève inventé).
import * as P from '../moteur/progression.js';
import * as RV from './reviser_calculs.js';

const NS = 'http://www.w3.org/2000/svg';
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const el = (tag, classe, texte) => { const e = document.createElement(tag); if (classe) e.className = classe; if (texte != null) e.textContent = texte; return e; };
const jour = (iso) => { const d = new Date(iso.slice(0, 10) + 'T12:00'); return `${JOURS[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`; };
const virgule = (x) => String(x).replace('.', ',');
const COULEUR_STATUT = { 'à revoir': 'rouge', 'en cours': 'or', 'maîtrisé': 'vert', 'pas commencé': 'contour' };
let D = null, matiereCourbe = null;

function carte(titre, classe = '') { const c = el('section', 'hud-carte ' + classe); c.dataset.principal = ''; c.appendChild(el('h2', '', titre)); return c; }
function volet(titre, ...enfants) { const d = el('details', 'hud-volet'), corps = el('div'); d.append(el('summary', '', titre), corps); enfants.forEach((x) => corps.appendChild(x)); return d; }
function jauge(nom, v, classe, texte) {
  const j = el('div', 'hud-jauge ' + classe), b = el('div', 'barre'), s = el('span');
  s.style.width = `${Math.round(100 * v)}%`; b.appendChild(s); b.setAttribute('role', 'meter'); b.setAttribute('aria-valuenow', String(Math.round(100 * v))); b.setAttribute('aria-label', nom);
  j.append(el('span', '', nom), b, el('span', '', texte)); return j;
}

function courbe(c, largeur) {
  const H = 260, g = 46, d = 20, haut = 16, bas = 40, s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', `0 0 ${largeur} ${H}`); s.setAttribute('width', largeur); s.setAttribute('height', H); s.setAttribute('role', 'img');
  s.setAttribute('aria-label', `Notes de ${matiereCourbe} dans le temps, moyenne ${virgule(c.moyenne)}`);
  const add = (tag, a, t) => { const e = document.createElementNS(NS, tag); Object.entries(a).forEach(([k, v]) => e.setAttribute(k, v)); if (t != null) e.textContent = t; s.appendChild(e); return e; };
  const t0 = new Date(c.points[0].date).getTime(), t1 = new Date(c.points.at(-1).date).getTime() || t0 + 1;
  const X = (date) => g + (largeur - g - d) * ((new Date(date).getTime() - t0) / Math.max(1, t1 - t0));
  const Y = (n) => haut + (H - haut - bas) * (1 - n / 20);
  for (const v of [0, 10, 20]) { add('line', { x1: g, x2: largeur - d, y1: Y(v), y2: Y(v), stroke: 'rgba(196,220,238,.25)' }); add('text', { x: g - 8, y: Y(v) + 6, 'text-anchor': 'end', fill: '#C4DCEE', 'font-size': 16 }, String(v)); }
  add('line', { x1: g, x2: largeur - d, y1: Y(c.moyenne), y2: Y(c.moyenne), stroke: '#FFC857', 'stroke-width': 2, 'stroke-dasharray': '8 6' });
  add('text', { x: largeur - d, y: Y(c.moyenne) - 8, 'text-anchor': 'end', fill: '#FFC857', 'font-size': 16, 'font-weight': 700 }, `moyenne ${virgule(c.moyenne)}`);
  add('polyline', { points: c.points.map((p) => `${X(p.date)},${Y(p.note)}`).join(' '), fill: 'none', stroke: '#5EE7FF', 'stroke-width': 4, filter: 'drop-shadow(0 0 6px rgba(94,231,255,.7))' });
  for (const p of c.points) { add('circle', { cx: X(p.date), cy: Y(p.note), r: 7, fill: '#5EE7FF' }); }
  add('text', { x: g, y: H - 12, fill: '#C4DCEE', 'font-size': 16 }, c.points[0].date.slice(8, 10) + '/' + c.points[0].date.slice(5, 7));
  add('text', { x: largeur - d, y: H - 12, 'text-anchor': 'end', fill: '#C4DCEE', 'font-size': 16 }, c.points.at(-1).date.slice(8, 10) + '/' + c.points.at(-1).date.slice(5, 7));
  return s;
}

export function calculer(donnees) {
  const etat = RV.creerEtat(donnees), jour0 = RV.MAINTENANT.slice(0, 10);
  const maitrise = P.maitrise(etat.historique, donnees.pronote.chapitres, jour0);
  return { maitrise, courbes: P.courbes(donnees.pronote), predictions: P.predictions(donnees.pronote, maitrise, etat.plan.affectations, jour0) };
}

function rendre() {
  const z = document.getElementById('cartes'); z.innerHTML = '';
  const { maitrise, courbes, predictions } = calculer(D);
  // 1. Avant les prochains contrôles (prédiction = estimation, avec sa méthode)
  const a = carte('Avant les prochains contrôles', 'or large');
  a.appendChild(el('p', 'sous', P.METHODE));
  const bloc = (p) => {
    const b = el('div', 'pg-controle');
    b.appendChild(el('p', 'hud-chiffre', `${p.pret} %`));
    b.appendChild(el('p', '', `${p.matiere} — ${p.libelle}, ${jour(p.date)} (estimation)`));
    b.appendChild(jauge('préparation', p.pret / 100, p.pret >= 80 ? 'vert' : p.pret >= 60 ? 'or' : 'rouge', ''));
    if (p.a_faire.length) { const u = el('ul'); p.a_faire.forEach((x) => u.appendChild(el('li', '', x))); b.appendChild(u); }
    if (p.seances.length) b.appendChild(el('p', 'sous', 'Séances prévues qui y contribuent : ' + p.seances.map((s) => `${jour(s.debut)} ${s.debut.slice(11, 16).replace(':', ' h ')} (${s.chapitre})`).join(' ; ')));
    return b;
  };
  const grille = el('div', 'pg-grille'); predictions.slice(0, 2).forEach((p) => grille.appendChild(bloc(p))); a.appendChild(grille);
  if (predictions.length > 2) a.appendChild(volet(`Les ${predictions.length - 2} autres contrôles`, ...predictions.slice(2).map(bloc)));
  z.appendChild(a);
  // 2. Maîtrise par matière (à revoir / en cours / maîtrisé)
  const m = carte('Maîtrise par matière');
  const ordre = Object.entries(maitrise).sort((x, y) => (x[1].maitrise ?? -1) - (y[1].maitrise ?? -1));
  for (const [nom, v] of ordre) m.appendChild(jauge(nom, v.maitrise ?? 0, COULEUR_STATUT[v.statut], v.statut));
  const detail = el('div');
  for (const [nom, v] of ordre) {
    const p = el('p'); p.appendChild(el('b', '', nom + ' : '));
    Object.entries(v.chapitres).forEach(([c, x]) => { const e = el('span', `hud-etiquette ${COULEUR_STATUT[x.statut]}`, `${c} · ${x.statut}`); e.style.margin = '4px'; p.appendChild(e); });
    detail.appendChild(p);
  }
  m.appendChild(volet('Détail par chapitre', detail));
  z.appendChild(m);
  // 3. Mes notes dans le temps (courbe, moyenne, tendance)
  const n = carte('Mes notes dans le temps');
  const sel = el('select'); sel.setAttribute('aria-label', 'Matière');
  Object.keys(courbes).forEach((k) => { const o = el('option', '', k); o.value = k; if (k === matiereCourbe) o.selected = true; sel.appendChild(o); });
  sel.addEventListener('change', () => { matiereCourbe = sel.value; rendre(); });
  const lab = el('label', '', 'Matière : '); lab.appendChild(sel); n.appendChild(lab);
  const c = courbes[matiereCourbe];
  const zone = el('div', 'pg-courbe'); n.appendChild(zone); z.appendChild(n);
  zone.appendChild(courbe(c, Math.max(280, zone.clientWidth - 4)));
  const fleche = c.tendance === 'en hausse' ? '↗' : c.tendance === 'en baisse' ? '↘' : '→';
  n.appendChild(el('p', '', `${fleche} Tendance ${c.tendance} (${c.pente_par_mois > 0 ? '+' : ''}${virgule(c.pente_par_mois)} point par mois) · moyenne ${virgule(c.moyenne)} sur 20.`));
  n.appendChild(el('p', 'sous', 'Vos notes restent sur votre appareil : elles ne partent jamais dans une notification ni dans l’agenda.'));
}

async function demarrer() {
  const lire = async (f) => (await fetch('donnees/eleve/' + f)).json();
  const [pronote, agenda, profils, historique] = await Promise.all(['pronote.json', 'agenda.json', 'profils.json', 'historique.json'].map(lire));
  D = { pronote, agenda, profils, historique };
  matiereCourbe = 'Mathématiques';
  rendre();
  let t = null; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(rendre, 200); });
  window.__PROGRESSION = { pret: true, calculer: () => calculer(D) };
}
demarrer().catch((e) => { document.getElementById('cartes').textContent = 'Démarrage impossible : ' + e.message; });
