// La page centrale : trois grandes actions guidées (qui disparaissent une fois faites), les widgets sans projet
// (section Essentiel), une section par projet (ses widgets), le mode édition. Les sections vides n'affichent rien.
import { t } from './i18n.js';
import { cfg, don, appliquer, persistance } from './etat.js';
import { creer } from './formulaire.js';
import { carte } from './cartes.js';
import { calculer, moduleDe, moduleActif } from './base.js';
import { icone } from './icones.js';
import { deplacerWidget, modifier, placerWidget, retirer, dispositionParDefaut } from './noyau/operations.js';
import { copie } from './noyau/outils.js';

export const etatPage = { edition: false };
const aller = (route) => { location.hash = '#/' + route; };

export function widgetVisible(w, c = cfg()) {
  if (w.base) {
    const mid = moduleDe(w.base);
    if (mid && (!moduleActif(mid) || c.modules[mid].widgets_visibles === false)) return false;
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
    b.append(creer('strong', '', t(`accueil.action.${k}`)), creer('span', '', t(`accueil.action.${k}.aide`)));
    b.onclick = () => aller(route); z.appendChild(b);
  }
  document.getElementById('debut').hidden = !liste.length;
  document.getElementById('titre-debut').hidden = !liste.length;
}

function grilleDe(ws, projet) {
  const g = creer('div', 'grille'); g.dataset.section = projet || 'essentiel';
  for (const w of ws) {
    const info = calculer(w);
    const ed = etatPage.edition ? {
      taille: (tl) => appliquer(modifier(cfg(), 'widgets', w.id, { taille: tl }), { cle: 'histo.disposition' }),
      monter: () => appliquer(deplacerWidget(cfg(), w.id, -1), { cle: 'histo.disposition' }),
      descendre: () => appliquer(deplacerWidget(cfg(), w.id, 1), { cle: 'histo.disposition' }),
      retirer: () => appliquer(retirer(cfg(), 'widgets', w.id), { cle: 'histo.retire', vars: { nom: info.titre } }),
      renommer: () => renommer(g, w, info),
    } : null;
    g.appendChild(carte(w, info, { ouvrir: () => aller(info.page), edition: ed }));
  }
  if (etatPage.edition) {
    g.addEventListener('dragover', (e) => e.preventDefault());
    g.addEventListener('drop', (e) => {
      e.preventDefault();
      const id = e.dataTransfer.getData('text/plain'), zones = [...g.querySelectorAll('.carte-zone')];
      const cible = e.target.closest('.carte-zone'); const index = cible ? zones.indexOf(cible) : zones.length;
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
  if (v) document.getElementById('panneau-edition').scrollIntoView({ block: 'start' });
}

/** Rappel d'une ligne si le navigateur peut tout effacer ou si rien n'a jamais été exporté (seulement s'il y a quelque chose). */
function rappel() {
  const z = document.getElementById('rappel'), c = cfg(), d = don();
  const quelqueChose = c.projets.length || c.widgets.length || d.notes.length || d.fichiers.length || d.a_valider.length;
  const montrer = !!quelqueChose && (persistance() === false || !d.dernier_export);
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
  if (globaux.length || (etatPage.edition && c.widgets.some((w) => !w.projet))) {
    const s = creer('section', 'section'); s.id = 'essentiel';
    const h = creer('div', 'entete-section'); h.appendChild(creer('h2', 'titre-section', t('accueil.essentiel'))); s.appendChild(h);
    s.appendChild(grilleDe(globaux, null)); z.appendChild(s);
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
}
