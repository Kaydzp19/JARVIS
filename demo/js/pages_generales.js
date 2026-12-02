// Pages générales V6 : Projets (une carte par projet), Mémoire (3 chiffres, graphe, recherche), Rêve (la dernière nuit),
// Journal (frise par jour, filtres, une ligne par événement, détail au clic). Données FICTIVES (demo/donnees/demo.json),
// vrais moteurs. Les projets « paquets » étanches n'exposent ici que leur nom et leurs nombres.
import * as R from '../moteur/reve.js';
import * as N from '../moteur/neocortex.js';
import * as L from '../moteur/langage.js';
import { reglages } from '../moteur/commun.js';
import { pluriel, sansParentheses } from './outils.js';

const el = (tag, classe, texte) => { const e = document.createElement(tag); if (classe) e.className = classe; if (texte != null) e.textContent = texte; return e; };
const carte = (titre) => { const c = el('section', 'carte'); c.dataset.principal = ''; c.appendChild(el('h2', '', titre)); return c; };
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const date = (iso) => `${+iso.slice(8, 10)} ${MOIS[+iso.slice(5, 7) - 1]}`;
const jourNum = (iso) => Math.round(Date.parse(iso.slice(0, 10) + 'T12:00:00Z') / 864e5);

function entete(z, titre, apercu) { z.append(el('h1', '', titre)); if (apercu) z.append(el('p', 'apercu', apercu)); }
function chiffres(liste) {
  const d = el('div', 'chiffres');
  liste.forEach(([n, mot]) => { const x = el('div'); x.append(el('b', '', String(n)), el('span', '', mot)); d.appendChild(x); });
  return d;
}

// ---------------------------------------------------------------- journal : catégories, lignes courtes, regroupement
export const FILTRES = [['tout', 'Tout'], ['nuit', 'Nuit'], ['question', 'Questions'], ['ecriture', 'Écritures'], ['alerte', 'Alertes']];
export function categorie(j) {
  const e = (j.evenement || '').toLowerCase();
  if (/^nuit|sommeil|rêve|reve/.test(e)) return 'nuit';
  if (/^demande|question/.test(e)) return 'question';
  if (/refus|bloqu|alerte|sensible|erreur|conflit/.test(e + ' ' + (j.raison || '').toLowerCase())) return 'alerte';
  return 'ecriture';
}
/** Une ligne courte : « Nuit · 20 liens renforcés », « Question · Où en est … ? ». */
export function ligneCourte(j) {
  const c = categorie(j);
  if (c === 'nuit') return 'Nuit · ' + sansParentheses(j.raison || '').replace(/synapses?/g, (m) => (m.endsWith('s') ? 'liens' : 'lien')).replace(/renforcée/g, 'renforcé').replace(/archivée/g, 'archivé').split(',')[0];
  if (c === 'question') return 'Question · ' + (j.evenement.match(/«\s*(.*?)\s*»/) || [, j.evenement])[1];
  return sansParentheses(j.evenement);
}
/** Doublons consécutifs regroupés (« ×2 »). */
export function regrouper(lignes) {
  const res = [];
  for (const j of lignes) {
    const l = ligneCourte(j), d = res[res.length - 1];
    if (d && d.ligne === l && d.projet === j.projet) d.fois += 1;
    else res.push({ ligne: l, projet: j.projet, raison: j.raison, categorie: categorie(j), date: j.date, fois: 1 });
  }
  return res;
}
export function nomDuJour(iso, aujourdhui) {
  const e = jourNum(aujourdhui) - jourNum(iso);
  return e === 0 ? 'Aujourd’hui' : e === 1 ? 'Hier' : date(iso);
}

const PAGES = {
  projets(d, paquets, z, liste) {
    entete(z, 'Projets', 'Un clic ouvre le projet. Chaque projet reste séparé des autres.');
    const g = el('div', 'cartes-projets');
    for (const p of liste) {
      const notes = d.notes.filter((n) => n.projet === p.id), props = d.propositions.filter((x) => x.projet === p.id && x.statut === 'en attente');
      const a = el('a', 'carte-projet'); a.href = p.href || `index.html?projet=${encodeURIComponent(p.id)}`;
      const h = el('div', 'haut-carte'); h.append(el('span', '', p.nom));
      const pt = el('span', 'point ' + (props.length ? 'alerte' : 'ok')); pt.setAttribute('aria-hidden', 'true'); h.append(pt);
      a.append(h, el('span', 'grand', String(notes.length)), el('span', 'ligne', props.length ? `notes · ${pluriel(props.length, 'proposition')} à valider` : 'notes · rien à valider'));
      a.setAttribute('aria-label', `${p.nom} : ${pluriel(notes.length, 'note')}, ${props.length ? pluriel(props.length, 'proposition') + ' à valider' : 'rien à valider'}`);
      g.appendChild(a);
    }
    z.appendChild(g);
  },
  memoire(d, paquets, z) {
    entete(z, 'Mémoire', 'Tes notes, projet par projet. Les projets ne se mélangent jamais.');
    const liens = d.synapses.filter((s) => !s.archivee).length;
    z.appendChild(chiffres([[d.notes.length, 'notes'], [liens, 'liens entre notes'], [d.projets.length, 'projets']]));
    // petit graphe : un disque par projet (taille = nombre de notes), aucun lien entre projets
    // autant de colonnes que la largeur le permet (120 px chacune) : le nom de chaque projet reste à 16 px, même sur iPhone
    const n = d.projets.length, cols = Math.max(1, Math.min(n, Math.floor(((z.clientWidth || innerWidth) - 80) / 120)));
    const lignes = Math.ceil(n / cols), CW = 120, LH = 150;
    const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), W = cols * CW, H = lignes * LH;
    s.setAttribute('viewBox', `0 0 ${W} ${H}`); s.setAttribute('role', 'img'); s.setAttribute('aria-label', 'Un disque par projet, taille selon le nombre de notes');
    s.style.width = W + 'px'; s.style.maxWidth = '100%'; s.style.height = 'auto';
    d.projets.forEach((p, i) => {
      const nb = d.notes.filter((x) => x.projet === p.nom).length, cx = CW * ((i % cols) + 0.5), y0 = LH * Math.floor(i / cols);
      const c = document.createElementNS(NS, 'circle'); Object.entries({ cx, cy: y0 + 62, r: Math.min(52, 10 + Math.sqrt(nb) * 5), fill: 'none', stroke: p.couleur || '#4CC9FF', 'stroke-width': 1.5 }).forEach(([k, v]) => c.setAttribute(k, v));
      const t = document.createElementNS(NS, 'text'); Object.entries({ x: cx, y: y0 + 140, 'text-anchor': 'middle', fill: '#B3C7D9', 'font-size': 16, 'font-family': 'Rajdhani, sans-serif' }).forEach(([k, v]) => t.setAttribute(k, v));
      t.textContent = p.nom; s.append(c, t);
    });
    const graphe = carte('Les projets'); graphe.appendChild(s); z.appendChild(graphe);
    // recherche dans les titres (projets non scellés)
    const rech = carte('Chercher une note'), champ = el('input'), res = el('ul', 'liste');
    champ.type = 'search'; champ.placeholder = 'Un mot du titre'; champ.setAttribute('aria-label', 'Chercher une note');
    const cherche = () => {
      res.textContent = '';
      const q = champ.value.trim().toLowerCase();
      if (q.length < 2) return;
      const t = d.notes.filter((n) => !paquets.has(n.projet) && n.titre.toLowerCase().includes(q)).slice(0, 8);
      if (!t.length) { res.appendChild(el('li', 'vide', 'Aucune note.')); return; }
      t.forEach((n) => { const li = el('li'); li.append(el('span', '', n.titre), el('span', 'meta', n.projet)); res.appendChild(li); });
    };
    champ.addEventListener('input', cherche);
    rech.append(champ, res); z.appendChild(rech);
  },
  reve(d, paquets, z) {
    entete(z, 'Rêve', 'Chaque nuit, JARVIS trie les souvenirs et garde les meilleures idées pour le matin.');
    const modele = new L.FauxModele(), vecs = N.vecteurs(d.notes, modele);
    const cr = R.nuitComplete(d.notes, d.synapses, modele, d.aujourd_hui, [], d.rejetees, reglages(), vecs).compte_rendu;
    z.appendChild(chiffres([[cr.tri.renforcees, 'liens renforcés'], [cr.tri.archivees, 'mis de côté'], [cr.reve.candidates, 'rapprochements essayés']]));
    const g = el('div', 'grille');
    const i = carte('Idées gardées pour le matin'), u = el('ul', 'liste');
    const idees = cr.reveil.idees.filter((x) => !paquets.has(x.projet));
    idees.forEach((x) => { const li = el('li'); li.append(el('span', '', x.idee), el('span', 'meta', x.projet)); u.appendChild(li); });
    const autres = cr.reveil.idees.length - idees.length;
    i.appendChild(idees.length ? u : el('p', '', 'Aucune idée assez solide cette nuit.'));
    if (autres) i.appendChild(el('p', 'meta', `${pluriel(autres, 'idée')} dans un projet séparé : voir son panneau.`));
    g.appendChild(i);
    const h = carte('Les 30 dernières nuits'), nuits = d.historique.nuits.slice(-30);
    h.appendChild(el('p', '', `${pluriel(nuits.reduce((s, n) => s + n.renforcees, 0), 'lien renforcé')}, ${nuits.reduce((s, n) => s + n.archivees, 0)} mis de côté. Rien n’est supprimé.`));
    g.appendChild(h);
    z.appendChild(g);
  },
  journal(d, paquets, z) {
    entete(z, 'Journal');
    const toutes = [...d.historique.journal].reverse().filter((j) => !(j.projet && paquets.has(j.projet)));
    const puces = el('div', 'puces'); puces.setAttribute('role', 'group'); puces.setAttribute('aria-label', 'Filtrer');
    const frise = el('div');
    let filtre = 'tout', plusDeJours = false;
    const ouverts = new Set();
    const rendre = () => {
      frise.textContent = '';
      const lignes = toutes.filter((j) => filtre === 'tout' || categorie(j) === filtre);
      if (!lignes.length) { frise.appendChild(el('p', 'vide', 'Rien dans ce filtre pour l’instant.')); return; }
      const tousJours = [...new Set(lignes.map((j) => j.date))], jours = plusDeJours ? tousJours : tousJours.slice(0, 5);
      for (const jour of jours) {
        const bloc = el('section', 'frise-jour'), groupe = regrouper(lignes.filter((j) => j.date === jour));
        bloc.appendChild(el('h2', '', nomDuJour(jour, d.aujourd_hui)));
        const ol = el('ol');
        const max = ouverts.has(jour) ? groupe.length : 8;
        groupe.slice(0, max).forEach((g) => {
          const li = el('li', g.categorie), det = el('details'), s = el('summary');
          s.append(el('span', '', g.ligne));
          if (g.fois > 1) s.append(el('span', 'x', `×${g.fois}`));
          det.append(s, el('p', 'detail', [g.projet || 'JARVIS', sansParentheses(g.raison || '')].filter(Boolean).join(' · ')));
          li.appendChild(det); ol.appendChild(li);
        });
        bloc.appendChild(ol);
        if (groupe.length > max) {
          const b = el('button', 'lien', `Voir tout (${groupe.length})`); b.type = 'button';
          b.addEventListener('click', () => { ouverts.add(jour); rendre(); });
          bloc.appendChild(b);
        }
        frise.appendChild(bloc);
      }
      if (jours.length < tousJours.length) {
        const b = el('button', 'lien', 'Jours plus anciens'); b.type = 'button';
        b.addEventListener('click', () => { plusDeJours = true; rendre(); });
        frise.appendChild(b);
      }
    };
    FILTRES.forEach(([id, nom]) => {
      const b = el('button', 'puce', nom); b.type = 'button'; b.dataset.filtre = id; b.setAttribute('aria-pressed', String(id === filtre));
      b.addEventListener('click', () => { filtre = id; puces.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.filtre === filtre))); rendre(); });
      puces.appendChild(b);
    });
    z.append(puces, frise);
    rendre();
  },
};

async function demarrer() {
  const page = document.body.dataset.page, z = document.getElementById('page');
  const [d, liste] = await Promise.all([fetch('donnees/demo.json').then((r) => r.json()), fetch('donnees/projets.json').then((r) => r.json())]);
  const paquets = new Set(liste.projets.filter((p) => p.paquet).map((p) => p.id));
  z.innerHTML = '';
  PAGES[page](d, paquets, z, liste.projets);
  window.__PAGE = { pret: true };
}
if (typeof document !== 'undefined' && document.getElementById('page')) {
  demarrer().catch((e) => { document.getElementById('page').textContent = 'Démarrage impossible : ' + e.message; });
}
