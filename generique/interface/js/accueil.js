// L'accueil : au premier écran, le plateau (la sphère) au centre et deux VOIES de 3 widgets de chaque côté (les 6
// premiers widgets globaux, ordre réglable en mode édition) ; une rangée fine d'actions guidées sous le plateau tant
// que rien n'est créé. En descendant : les autres widgets globaux, une section par projet, puis la conversation.
// Les blocs hors de l'écran apparaissent en fondu quand on y arrive. Le mode édition est gardé tel quel.
import { t } from './i18n.js';
import { cfg, don, appliquer, persistance, estFictif } from './etat.js';
import { creer } from './formulaire.js';
import { carte } from './cartes.js';
import { calculer, moduleDe } from './base.js';
import { icone } from './icones.js';
import { deplacerWidget, modifier, placerWidget, retirer, dispositionParDefaut } from './noyau/operations.js';
import { copie } from './noyau/outils.js';

export const etatPage = { edition: false };
const aller = (route) => { location.hash = '#/' + route; };
/** Ouvre la page d'un widget : la carte cliquée sert de point de départ à la transition (js/transitions.js). */
const ouvrirDepuis = (route) => (el) => { window.__jarvis.source = el; aller(route); };
const reduit = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('sans-animation');
let observateur = null;
/** Apparition douce des blocs qui arrivent dans l'écran (seulement ceux qui n'y sont pas déjà : rien ne clignote). */
function reveler(els) {
  if (reduit() || !('IntersectionObserver' in window)) return;
  if (!observateur) observateur = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { e.target.classList.add('vu'); observateur.unobserve(e.target); } }, { root: document.getElementById('defilement'), rootMargin: '0px 0px -6% 0px' });
  const bas = document.getElementById('defilement').getBoundingClientRect().bottom;
  for (const el of els) { if (el.getBoundingClientRect().top > bas) { el.classList.add('apparait'); observateur.observe(el); } }
}

export function widgetVisible(w, c = cfg()) {
  if (w.base) {
    const mid = moduleDe(w.base);
    // module coupé : la carte reste (état vide + « Activer ») ; seulement cachée si on l'a choisi en mode édition
    if (mid && c.modules[mid] && c.modules[mid].widgets_visibles === false) return false;
  }
  if (w.projet) {
    const p = c.projets.find((x) => x.id === w.projet);
    if (!p || p.archive || p.widgets_visibles === false) return false;
  }
  return true;
}

function actions() {
  const c = cfg(), z = document.getElementById('actions');
  z.replaceChildren();
  const liste = [['projet', 'nouveau-projet'], ['widgets', 'catalogue'], ['service', 'services']].filter(([k]) => !c.accueil[k]);
  for (const [k, route] of liste) {
    const b = creer('button', 'action'); b.type = 'button'; b.dataset.action = k;
    b.append(creer('strong', '', t(`accueil.action.${k}`)), creer('span', 'invisible', t(`accueil.action.${k}.aide`)));
    b.onclick = () => aller(route); z.appendChild(b);
  }
  document.getElementById('debut').hidden = !liste.length;
}

function grilleDe(ws, projet, g = creer('div', 'grille'), decalage = 0) {
  g.dataset.section = g.dataset.section || projet || 'essentiel';
  g.replaceChildren();
  for (const w of ws) {
    const info = calculer(w);
    const ed = etatPage.edition ? {
      taille: (tl) => appliquer(modifier(cfg(), 'widgets', w.id, { taille: tl }), { cle: 'histo.disposition' }),
      monter: () => appliquer(deplacerWidget(cfg(), w.id, -1), { cle: 'histo.disposition' }),
      descendre: () => appliquer(deplacerWidget(cfg(), w.id, 1), { cle: 'histo.disposition' }),
      retirer: () => appliquer(retirer(cfg(), 'widgets', w.id), { cle: 'histo.retire', vars: { nom: info.titre } }),
      renommer: () => renommer(g, w, info),
    } : null;
    g.appendChild(carte(w, info, { ouvrir: ouvrirDepuis(info.page), edition: ed }));
  }
  if (etatPage.edition) {
    g.addEventListener('dragover', (e) => e.preventDefault());
    g.addEventListener('drop', (e) => {
      e.preventDefault();
      const id = e.dataTransfer.getData('text/plain'), zones = [...g.querySelectorAll('.carte-zone')];
      const cible = e.target.closest('.carte-zone'); const index = decalage + (cible ? zones.indexOf(cible) : zones.length);
      if (id) appliquer(placerWidget(cfg(), id, index), { cle: 'histo.disposition' });
    });
  }
  return g;
}
function renommer(g, w, info) {
  const zone = g.querySelector(`[data-widget="${w.id}"]`);
  const f = creer('form', 'rangee'); const i = creer('input'); i.type = 'text'; i.value = info.titre; i.maxLength = 32;
  i.setAttribute('aria-label', t('edition.nouveau_titre')); i.className = 'zone-texte'; i.style.minHeight = '44px';
  const ok = creer('button', 'bouton principal', t('app.ok')); ok.type = 'submit';
  f.append(i, ok); zone.appendChild(f); i.focus(); i.select();
  f.onsubmit = (e) => { e.preventDefault(); appliquer(modifier(cfg(), 'widgets', w.id, { titre: i.value.trim() }), { cle: 'histo.renomme', vars: { nom: i.value.trim() } }); };
}

function sectionEdition() {
  const c = cfg(), s = creer('section', 'section'); s.id = 'panneau-edition';
  const h = creer('div', 'entete-section'); h.appendChild(creer('h2', 'titre-section', t('edition.titre')));
  const r = creer('div', 'rangee');
  const bt = (cle, f, cls = 'bouton') => { const b = creer('button', cls, t(cle)); b.type = 'button'; b.onclick = f; r.appendChild(b); return b; };
  bt('edition.ajouter', () => aller('catalogue'));
  bt('edition.reinitialiser', () => appliquer(dispositionParDefaut(cfg()), { cle: 'histo.disposition' }));
  bt('edition.terminer', () => basculerEdition(false), 'bouton principal');
  h.appendChild(r); s.appendChild(h);
  s.appendChild(creer('p', 'phrase', t('edition.phrase')));
  const inter = creer('div', 'rangee');
  const sw = (nom, coche, f) => {
    const l = creer('label', 'interrupteur'); const i = creer('input'); i.type = 'checkbox'; i.checked = coche; i.onchange = () => f(i.checked);
    l.append(i, creer('span', '', nom)); inter.appendChild(l);
  };
  for (const [mid, m] of Object.entries(c.modules)) {
    if (!m.actif || !window.__jarvis.modules[mid] || !window.__jarvis.modules[mid].widgets.length) continue;
    sw(t('edition.widgets_de', { nom: t(`module.${mid}.nom`) }), m.widgets_visibles !== false, (v) => {
      const n = copie(cfg()); n.modules[mid].widgets_visibles = v; appliquer(n, { cle: 'histo.disposition' });
    });
  }
  for (const p of c.projets.filter((x) => !x.archive)) {
    sw(t('edition.widgets_de', { nom: p.nom }), p.widgets_visibles !== false, (v) => appliquer(modifier(cfg(), 'projets', p.id, { widgets_visibles: v }), { cle: 'histo.disposition' }));
  }
  s.appendChild(inter);
  return s;
}

export function basculerEdition(v = !etatPage.edition) {
  etatPage.edition = v; document.body.classList.toggle('edition', v);
  const b = document.getElementById('basculer-edition'); b.textContent = t(v ? 'edition.terminer' : 'edition.entrer'); b.setAttribute('aria-pressed', String(v));
  dessinerAccueil();
  if (v) document.getElementById('accueil').scrollIntoView({ block: 'start' });
}

/** Rappel d'une ligne si le navigateur peut tout effacer ou si rien n'a jamais été exporté (seulement s'il y a quelque chose). */
function rappel() {
  const z = document.getElementById('rappel'), c = cfg(), d = don();
  const quelqueChose = c.projets.length || c.widgets.some((w) => !w.base) || d.notes.length || d.fichiers.length || d.a_valider.length;
  // données fictives : rien à toi à sauvegarder (l'étiquette du haut le dit déjà)
  const montrer = !!quelqueChose && !estFictif() && (persistance() === false || !d.dernier_export);
  z.hidden = !montrer; z.replaceChildren();
  if (!montrer) return;
  const b = creer('button', 'bouton', t('rappel.exporter')); b.type = 'button'; b.onclick = () => aller('reglages?ouvrir=echange');
  z.append(creer('p', '', t('rappel.texte')), b);
}
export function dessinerAccueil() {
  const c = cfg(), z = document.getElementById('sections');
  actions(); rappel();
  z.replaceChildren();
  if (etatPage.edition) z.appendChild(sectionEdition());
  const globaux = c.widgets.filter((w) => !w.projet && widgetVisible(w));
  // les 6 premiers occupent les voies, de part et d'autre du plateau
  grilleDe(globaux.slice(0, 3), null, document.getElementById('voie-g'), 0);
  grilleDe(globaux.slice(3, 6), null, document.getElementById('voie-d'), 3);
  const autres = globaux.slice(6);
  if (autres.length) {
    const s = creer('section', 'section'); s.id = 'essentiel';
    const h = creer('div', 'entete-section'); h.appendChild(creer('h2', 'titre-section', t('accueil.essentiel'))); s.appendChild(h);
    s.appendChild(grilleDe(autres, null, creer('div', 'grille'), 6)); z.appendChild(s);
  }
  for (const p of c.projets.filter((x) => !x.archive)) {
    const ws = c.widgets.filter((w) => w.projet === p.id && widgetVisible(w));
    const s = creer('section', 'section'); s.dataset.projet = p.id;
    const h = creer('div', 'entete-section');
    const titre = creer('h2', 'titre-section'); titre.append(icone(p.icone, p.couleur), document.createTextNode(p.nom));
    h.appendChild(titre);
    const r = creer('div', 'rangee');
    const ouvrir = creer('button', 'bouton', t('accueil.ouvrir_projet')); ouvrir.type = 'button'; ouvrir.dataset.ouvrirProjet = p.id;
    ouvrir.setAttribute('aria-label', t('accueil.ouvrir_projet_aria', { nom: p.nom })); ouvrir.onclick = () => aller(`projet/${p.id}`);
    r.appendChild(ouvrir);
    if (etatPage.edition) {
      const aj = creer('button', 'bouton', t('edition.ajouter')); aj.type = 'button'; aj.onclick = () => aller(`catalogue?projet=${p.id}`); r.appendChild(aj);
    }
    h.appendChild(r); s.appendChild(h);
    if (ws.length) s.appendChild(grilleDe(ws, p.id));
    z.appendChild(s);
  }
  const nv = don().a_valider.length, bv = document.getElementById('ouvrir-valider');
  bv.hidden = !nv; bv.textContent = t('accueil.a_valider', { n: nv });
  reveler([...z.querySelectorAll('.section > .entete-section, .carte-zone')]);
}
