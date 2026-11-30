// Page COURS (V3, lot 3) : chaque cours devient explication simple, fiche d'une page (imprimable), code couleur,
// schémas (SVG), carte mentale cliquable et questions à correction cachée. Moteur : demo/moteur/cours_visuel.js
// (jumeau du Python, tests croisés). Le scénario « un cours déposé » passe par le vrai moteur de dépôt (demo/moteur/depot.js).
import * as V from '../moteur/cours_visuel.js';
import * as DP from '../moteur/depot.js';

const FICHIERS = ['svt-photosynthese', 'francais-roman-xixe', 'espagnol-preterito'];
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, classe, texte) => { const e = document.createElement(tag); if (classe) e.className = classe; if (texte != null) e.textContent = texte; return e; };
const bouton = (texte, f, classe = 'hud-bouton') => { const b = el('button', classe, texte); b.type = 'button'; b.addEventListener('click', f); return b; };
let COURS = [], actuel = null, vue = 'explication';

// ---------------------------------------------------------------- petits composants
function sources(ids, segments) {
  const z = el('span', 'cv-sources');
  for (const id of ids) {
    const b = bouton(`passage ${id}`, () => montrerPassage(id, segments), 'cv-source');
    b.setAttribute('aria-label', `Voir le passage ${id} du cours`); z.appendChild(b);
  }
  return z;
}
function bloc(type, texte, ids, segments, alerte = false) {
  const d = el('div', `cv-bloc cv-${type}`);
  d.appendChild(el('span', 'cv-type', `${V.ICONES[type]} ${V.LIBELLES[type]}${alerte ? ' · ⚠ à vérifier' : ''}`));
  d.appendChild(el('p', '', texte)); d.appendChild(sources(ids, segments)); return d;
}
function legende() {
  const l = el('div', 'cv-legende'); l.setAttribute('aria-label', 'Légende des couleurs');
  for (const t of V.TYPES) l.appendChild(el('span', `cv-pastille cv-${t}`, `${V.ICONES[t]} ${V.LIBELLES[t]}`));
  return l;
}
function montrerPassage(id, segments) {
  const s = segments.find((x) => x.id === id), p = document.getElementById('cv-passage');
  p.innerHTML = ''; p.hidden = false;
  p.append(el('h3', '', `Passage ${id} du cours`), el('p', '', s ? s.texte : 'Passage introuvable.'));
  if (s && V.incertain(s)) p.appendChild(el('p', 'cv-alerte', '⚠ Passage incertain : relisez-le dans la transcription.'));
  p.appendChild(bouton('Fermer', () => { p.hidden = true; }));
  p.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// ---------------------------------------------------------------- SVG lisible : dessiné à la largeur réelle (texte ≥ 16 px)
function lignes(texte, max) {
  const mots = texte.split(/\s+/), res = []; let l = '';
  for (const m of mots) { if ((l + ' ' + m).trim().length > max && l) { res.push(l); l = m; } else l = (l + ' ' + m).trim(); }
  if (l) res.push(l); return res;
}
function svg(largeur, hauteur, titre) {
  const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', `0 0 ${largeur} ${hauteur}`); s.setAttribute('width', largeur); s.setAttribute('height', hauteur);
  s.setAttribute('role', 'img'); s.setAttribute('aria-label', titre); s.classList.add('cv-svg'); return s;
}
function ajouter(s, tag, attrs, texte) { const e = document.createElementNS(NS, tag); Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v)); if (texte != null) e.textContent = texte; s.appendChild(e); return e; }
function boite(s, x, y, w, texte, couleur, cliquer) {
  const L = lignes(texte, Math.max(8, Math.floor((w - 24) / 9.2))), h = 18 + L.length * 22;
  const g = ajouter(s, 'g', { class: 'cv-noeud', tabindex: cliquer ? 0 : -1 });
  ajouter(g, 'rect', { x, y, width: w, height: h, rx: 12, fill: 'rgba(14,38,68,.95)', stroke: couleur, 'stroke-width': 2 });
  const t = ajouter(g, 'text', { x: x + 12, y: y + 26, fill: '#F2FAFF', 'font-size': 17, 'font-family': 'system-ui, sans-serif' });
  L.forEach((l, i) => { const ts = document.createElementNS(NS, 'tspan'); ts.setAttribute('x', x + 12); ts.setAttribute('dy', i ? 22 : 0); ts.textContent = l; t.appendChild(ts); });
  if (cliquer) { g.style.cursor = 'pointer'; g.addEventListener('click', cliquer); g.addEventListener('keydown', (e) => { if (e.key === 'Enter') cliquer(); }); ajouter(g, 'title', {}, 'Voir le passage du cours'); }
  return h;
}
function fleche(s, x1, y1, x2, y2, couleur = '#5EE7FF') { ajouter(s, 'line', { x1, y1, x2, y2, stroke: couleur, 'stroke-width': 3, 'marker-end': 'url(#cv-pointe)' }); }
function pointe(s) {
  const d = ajouter(s, 'defs', {}), m = ajouter(d, 'marker', { id: 'cv-pointe', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto' });
  ajouter(m, 'path', { d: 'M0,0 L10,5 L0,10 z', fill: '#5EE7FF' });
}

function dessinerSchema(sch, largeur, segments) {
  const voir = (n) => () => montrerPassage(n.sources[0], segments);
  if (sch.type === 'comparaison') {
    const cote = largeur >= 560, w = cote ? (largeur - 80) / 2 : largeur - 8;
    const s = svg(largeur, 10, sch.titre); let h;
    if (cote) { h = Math.max(boite(s, 4, 4, w, sch.noeuds[0].label, V.COULEURS.definition, voir(sch.noeuds[0])), boite(s, w + 76, 4, w, sch.noeuds[1].label, V.COULEURS.formule, voir(sch.noeuds[1]))); ajouter(s, 'text', { x: w + 40, y: 4 + h / 2 + 8, 'text-anchor': 'middle', fill: '#FFC857', 'font-size': 26, 'font-weight': 700 }, '≠'); }
    else { const h1 = boite(s, 4, 4, w, sch.noeuds[0].label, V.COULEURS.definition, voir(sch.noeuds[0])); ajouter(s, 'text', { x: largeur / 2, y: h1 + 34, 'text-anchor': 'middle', fill: '#FFC857', 'font-size': 26, 'font-weight': 700 }, '≠'); h = h1 + 48 + boite(s, 4, h1 + 48, w, sch.noeuds[1].label, V.COULEURS.formule, voir(sch.noeuds[1])); }
    s.setAttribute('viewBox', `0 0 ${largeur} ${h + 8}`); s.setAttribute('height', h + 8); return s;
  }
  if (sch.type === 'arbre') return dessinerArbre(sch.noeuds.map((n, i) => ({ ...n, niveau: i ? 1 : 0, type: i ? 'definition' : 'chapitre' })), largeur, sch.titre, segments);
  // processus et frise : une colonne qui descend, avec des flèches (lisible sur iPhone comme sur grand écran)
  const s = svg(largeur, 10, sch.titre); pointe(s);
  const w = Math.min(largeur - 8, 640), x = sch.type === 'frise' ? 40 : (largeur - w) / 2; let y = 4;
  if (sch.type === 'frise') ajouter(s, 'line', { x1: 18, y1: 10, x2: 18, y2: 10, stroke: '#FFC857', 'stroke-width': 4, id: 'cv-axe' });
  sch.noeuds.forEach((n, i) => {
    if (sch.type === 'frise') ajouter(s, 'circle', { cx: 18, cy: y + 24, r: 8, fill: '#FFC857' });
    const h = boite(s, x, y, sch.type === 'frise' ? largeur - 48 : w, n.label, sch.type === 'frise' ? V.COULEURS.formule : V.COULEURS.methode, voir(n));
    y += h; if (i < sch.noeuds.length - 1) { if (sch.type === 'processus') fleche(s, largeur / 2, y + 2, largeur / 2, y + 34); y += 40; }
  });
  if (sch.type === 'frise') s.querySelector('#cv-axe').setAttribute('y2', y - 10);
  s.setAttribute('viewBox', `0 0 ${largeur} ${y + 8}`); s.setAttribute('height', y + 8); return s;
}

/** Arbre indenté (carte mentale et arbre des notions) : lisible à toute largeur, liens colorés par type, nœuds cliquables. */
function dessinerArbre(noeuds, largeur, titre, segments) {
  const s = svg(largeur, 10, titre), retrait = largeur < 500 ? 22 : 44; let y = 4; const pos = {};
  for (const n of noeuds) {
    const x = 4 + n.niveau * retrait, w = Math.min(largeur - x - 4, 520);
    const couleur = n.type === 'chapitre' ? '#5EE7FF' : n.type === 'partie' ? '#FFC857' : V.COULEURS[n.type] || '#5EE7FF';
    const h = boite(s, x, y, w, (n.incertain ? '⚠ ' : '') + n.label, couleur, n.sources && n.sources.length ? () => montrerPassage(n.sources[0], segments) : null);
    pos[n.id] = { x, y, h, couleur };
    const p = n.parent && pos[n.parent];
    if (p) ajouter(s, 'path', { d: `M${p.x + 14},${p.y + p.h} V${y + h / 2} H${x}`, fill: 'none', stroke: couleur, 'stroke-width': 3, opacity: 0.9 });
    y += h + 12;
  }
  s.setAttribute('viewBox', `0 0 ${largeur} ${y}`); s.setAttribute('height', y); return s;
}
const niveaux = (carte) => { const par = Object.fromEntries(carte.noeuds.map((n) => [n.id, n])); const prof = (n) => (n.parent ? 1 + prof(par[n.parent]) : 0); return carte.noeuds.map((n) => ({ ...n, niveau: prof(n) })); };

// ---------------------------------------------------------------- vues
function largeurUtile() { return Math.max(280, Math.floor(document.getElementById('cv-vue').clientWidth - 8)); }
const VUES = {
  explication(c, z, seg) {
    for (const e of c.explication) {
      const b = el('section', 'cv-notion'); b.appendChild(el('h3', '', e.notion));
      b.appendChild(bloc('definition', e.simple, e.sources, seg, e.incertain));
      if (e.exemple) b.appendChild(bloc('exemple', e.exemple, e.sources_exemple, seg));
      const a = el('div', 'cv-bloc cv-analogie'); a.append(el('span', 'cv-type', '🔎 Analogie proposée par JARVIS · ⚠ à vérifier'), el('p', '', e.analogie)); b.appendChild(a);
      z.appendChild(b);
    }
  },
  fiche(c, z, seg) {
    const f = el('div', 'cv-fiche'); f.id = 'cv-fiche-imprimable';
    f.append(el('h3', '', `${c.matiere} — ${c.chapitre} : fiche d'une page`), legende());
    for (const e of c.fiche) f.appendChild(bloc(e.type, e.texte, e.sources, seg, e.incertain));
    z.appendChild(f);
    z.appendChild(bouton('🖨  Imprimer ou enregistrer en PDF', () => window.print(), 'hud-bouton principal'));
  },
  schemas(c, z, seg) {
    for (const s of c.schemas) {
      const b = el('section', 'cv-schema'); b.appendChild(el('h3', '', s.titre)); z.appendChild(b);
      b.appendChild(dessinerSchema(s, largeurUtile(), seg));
      b.appendChild(el('p', 'sous', `Rattaché aux passages : ${s.sources.join(', ')}`));
      const m = el('details', 'hud-volet'); m.append(el('summary', '', 'Le même schéma en texte (Obsidian)'), el('code', 'cv-mermaid', s.mermaid)); b.appendChild(m);
    }
  },
  carte(c, z, seg) {
    z.appendChild(el('p', 'sous', 'Touchez une bulle pour voir le passage du cours. Les couleurs suivent la légende.'));
    z.appendChild(dessinerArbre(niveaux(c.carte), largeurUtile(), `Carte mentale de ${c.chapitre}`, seg));
  },
  questions(c, z, seg) {
    for (const p of c.questions) {
      const b = el('section', 'cv-partie'); b.appendChild(el('h3', '', p.partie));
      for (const q of p.questions) {
        const d = el('details', 'hud-volet cv-question'); d.appendChild(el('summary', '', q.question + (q.incertain ? ' ⚠' : '')));
        const corps = el('div'); corps.append(el('p', '', q.reponse), sources(q.sources, seg)); d.appendChild(corps); b.appendChild(d);
      }
      z.appendChild(b);
    }
  },
};
const NOMS_VUES = { explication: 'Explication simple', fiche: 'Fiche', schemas: 'Schémas', carte: 'Carte mentale', questions: 'Questions' };

function ouvrir(i, v = 'explication') { actuel = i; vue = v; rendre(); document.getElementById('cartes').scrollIntoView({ behavior: 'smooth' }); }

function rendre() {
  const z = document.getElementById('cartes'); z.innerHTML = '';
  // liste des cours (cartes cliquables)
  const liste = el('section', 'hud-carte large'); liste.dataset.principal = '';
  liste.appendChild(el('h2', '', 'Mes cours restructurés'));
  const l = el('div', 'hud-onglets');
  COURS.forEach((c, i) => { const b = bouton(`${c.cours.matiere} — ${c.cours.chapitre}`, () => ouvrir(i, vue)); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(i === actuel)); l.appendChild(b); });
  liste.appendChild(l);
  liste.appendChild(bouton('Essai : déposer un cours (PDF de SVT)', deposerEssai, 'hud-bouton or'));
  z.appendChild(liste);
  if (actuel === null) return;
  const c = COURS[actuel];
  const v = el('section', 'hud-carte large'); v.dataset.principal = '';
  v.appendChild(el('h2', '', `${c.cours.matiere} — ${c.cours.chapitre}`));
  if (c.problemes.length) v.appendChild(el('p', 'cv-alerte', 'Note refusée par le validateur : ' + c.problemes.join(' ; ')));
  v.appendChild(legende());
  const o = el('div', 'hud-onglets'); o.setAttribute('role', 'tablist');
  for (const [k, nom] of Object.entries(NOMS_VUES)) { const b = bouton(nom, () => { vue = k; rendre(); }); b.setAttribute('role', 'tab'); b.dataset.vue = k; b.setAttribute('aria-selected', String(k === vue)); o.appendChild(b); }
  v.appendChild(o);
  const corps = el('div'); corps.id = 'cv-vue'; v.appendChild(corps);
  const passage = el('aside', 'hud-carte or cv-passage'); passage.id = 'cv-passage'; passage.hidden = true; v.appendChild(passage);
  z.appendChild(v);
  VUES[vue](c.cours, corps, c.segments);
}

/** Scénario « un cours déposé devient fiche + carte mentale + questions » (vrai moteur de dépôt, document FICTIF). */
async function deposerEssai() {
  const doc = await (await fetch('donnees/depot/cours-photosynthese.pdf.json')).json();
  const lec = DP.lireDocument(doc, DP.contexteLecture(doc, [doc.chapitre], [], { abreviations: {} }), {}, false, true);
  const segs = DP.transcrire(doc, lec).map((s) => ({ id: s.id, texte: s.texte, titre: s.titre, confiance: s.confiance, incertitudes: s.incertitudes }));
  const cours = V.construire(segs, doc.matiere || 'SVT', doc.chapitre || 'La photosynthèse', 'scientifique');
  COURS = COURS.filter((x) => !x.depose).concat([{ cours: { ...cours, chapitre: cours.chapitre + ' (déposé)' }, segments: segs, problemes: V.valider(cours, segs), depose: true }]);
  ouvrir(COURS.length - 1, 'fiche');
}

async function demarrer() {
  COURS = await Promise.all(FICHIERS.map(async (f) => {
    const c = await (await fetch(`donnees/eleve/cours/${f}.json`)).json();
    const cours = V.construire(c.segments, c.matiere, c.chapitre, c.type);
    return { cours, segments: c.segments, problemes: V.valider(cours, c.segments) };
  }));
  const h = new URLSearchParams(location.search);
  actuel = h.has('cours') ? +h.get('cours') : 0; vue = NOMS_VUES[h.get('vue')] ? h.get('vue') : 'explication';
  rendre();
  if (h.get('essai') === 'depot') await deposerEssai();
  let t = null; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => { if (['schemas', 'carte'].includes(vue)) rendre(); }, 200); });
  window.__COURS = { pret: true, cours: () => COURS, ouvrir, deposerEssai, vue: (v) => { vue = v; rendre(); } };
}
demarrer().catch((e) => { document.getElementById('cartes').textContent = 'Démarrage impossible : ' + e.message; });
