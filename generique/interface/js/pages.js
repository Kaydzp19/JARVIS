// Pages ouvertes SOUS la sphère (adresse #/nom) : la sphère se range en bande en haut, la carte s'agrandit en page
// (js/transitions.js). Retour, Échap ou la flèche du navigateur ramènent au même endroit, défilement compris.
// Un seul sujet par écran ; « Simple » d'abord, « Avancé » replié.
import { t, nombreFr, chargerLangue, traduire } from './i18n.js';
import { cfg, don, appliquer, annuler, retablir, peutAnnuler, peutRetablir, donnees, toutEffacer, remplacerTout, journal, estFictif } from './etat.js';
import { D } from './noyau/donnees.js';
import { defauts, validerConfig } from './noyau/schemas.js';
import { copie } from './noyau/outils.js';
import { ajouterWidgetBase, modifier, supprimerProjet, archiverProjet, exporter, importer, retirer } from './noyau/operations.js';
import { registreActiver, registreDesactiver } from './modules_ui.js';
import { modelesFournis } from './noyau/modeles.js';
import { scenario, radar as radarObjectifs } from './noyau/objectifs.js';
import { VERROUS } from './noyau/garde.js';
import { valeur as valeurWidget } from './noyau/widgets.js';
import { creer, champ, blocErreurs, lisible, appliquerPalette } from './formulaire.js';
import { ouvrirEditeur, COLLECTION_DE } from './pas_a_pas.js';
import { CATALOGUE, INDISPONIBLES, calculer, moduleDe, moduleActif, infosNavigateur } from './base.js';
import { courbe, jauge, radar } from './dessins.js';
import { icone } from './icones.js';
import { basculerEdition } from './accueil.js';
import { deposerFichier, retirerFichier, oublierProjet, traiterMaintenant, valider, refuser, planifierProjet, deplacerSeance, annulerPlan, reverMaintenant, importerService } from './actions.js';
import { avis } from './avis.js';
import { lire as lireBlob } from './fichiers.js';
import { exporterTout, importerFichier, telecharger } from './sauvegarde.js';
import { ouvrirPage, fermerPage, pageOuverte } from './transitions.js';
import { pageHistorique } from './conversation.js';
import { pageHolo } from './holo.js';

const corps = () => document.getElementById('couche-corps');
const aller = (r) => { location.hash = '#/' + r; };
let titrePage = '';
const poserTitre = (s) => { titrePage = s; document.getElementById('couche-titre').textContent = s; };
const bouton = (cle, f, cls = 'bouton', vars = {}) => { const b = creer('button', cls, t(cle, vars)); b.type = 'button'; b.onclick = f; return b; };
const bloc = (titreCle, vars) => { const b = creer('div', 'bloc'); if (titreCle) b.appendChild(creer('h3', '', t(titreCle, vars))); return b; };
const vide = (cle) => creer('p', 'vide', t(cle));
/** Carte « pas encore disponible dans la version web », avec sa raison en une phrase. */
export function indisponible(raison) {
  const z = creer('div', 'indisponible'); z.dataset.indisponible = raison;
  z.append(creer('strong', '', t('indisponible.titre')), creer('span', '', t(raison)));
  return z;
}

export function routeActuelle() {
  const h = location.hash.replace(/^#\/?/, '');
  const [chemin, q] = h.split('?');
  return { chemin, params: Object.fromEntries(new URLSearchParams(q || '')) };
}

export function rendrePage() {
  const { chemin, params } = routeActuelle(), couche = document.getElementById('couche');
  if (chemin === 'exploration') { if (pageOuverte()) fermerPage(); window.__jarvis.exploration?.entrer(); return; }
  if (window.__jarvis.exploration?.active()) window.__jarvis.exploration.sortir();
  if (!chemin) { fermerPage(); return; }
  ouvrirPage(() => {
    corps().replaceChildren();
    const [nom, ...reste] = chemin.split('/'), arg = reste.join('/');
    const P = { 'nouveau-projet': pageNouveauProjet, catalogue: pageCatalogue, services: pageServices, editeur: pageEditeur, widget: pageWidget,
      projet: pageProjet, base: pageBase, module: pageModule, reglages: pageReglages, a_valider: pageAValider, glossaire: pageGlossaire,
      historique: pageHistorique, holo: pageHolo };
    (P[nom] || pageReglages)(arg, params);
    majAnnuler(); couche.scrollTop = 0;
  });
}
export function majAnnuler() {
  document.getElementById('annuler').disabled = !peutAnnuler();
  document.getElementById('retablir').disabled = !peutRetablir();
}
export function installerCouche() {
  document.getElementById('retour').onclick = () => fermer();
  document.getElementById('annuler').onclick = () => { if (annuler()) avis(t('avis.annule')); };
  document.getElementById('retablir').onclick = () => { if (retablir()) avis(t('avis.retabli')); };
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && pageOuverte()) fermer(); });
}
export function fermer() {
  if (history.state && history.state.jarvis) history.back();
  else { history.replaceState(null, '', location.pathname + location.search); rendrePage(); }
}

// ---------- Créer un projet : soi-même ou par entretien ----------
function pageNouveauProjet() {
  poserTitre(t('nouveau_projet.titre'));
  const z = creer('div', 'actions');
  const choix = (cle, f) => { const b = creer('button', 'action'); b.type = 'button'; b.append(creer('strong', '', t(cle)), creer('span', '', t(cle + '.aide'))); b.onclick = f; z.appendChild(b); };
  choix('nouveau_projet.moi', () => aller('editeur/projet'));
  choix('nouveau_projet.entretien', () => { fermer(); setTimeout(() => window.__jarvis.conversation.demarrerEntretien(), 50); });
  corps().appendChild(z);
}

// ---------- Catalogue de widgets ----------
function pageCatalogue(_a, params) {
  poserTitre(t('catalogue.titre'));
  const projet = params.projet || null, c = cfg();
  const sur = creer('button', 'action'); sur.type = 'button'; sur.dataset.action = 'sur-mesure';
  sur.append(creer('strong', '', t('catalogue.sur_mesure')), creer('span', '', t('catalogue.sur_mesure.aide')));
  sur.onclick = () => aller(`editeur/widget${projet ? '?projet=' + projet : ''}`);
  corps().appendChild(sur);
  const b = bloc('catalogue.base'); const ul = creer('ul', 'liste');
  for (const base of CATALOGUE) {
    const mid = moduleDe(base), li = creer('li');
    li.append(creer('span', 'n', t(`base.${base}.titre`)));
    if (INDISPONIBLES.includes(base)) li.appendChild(indisponible(`base.${base}.indisponible`));
    else if (mid && !moduleActif(mid)) li.appendChild(bouton('catalogue.activer_module', () => aller(`module/${mid}`), 'bouton', { nom: t(`module.${mid}.nom`) }));
    else {
      const deja = c.widgets.some((w) => w.base === base && (w.projet ?? null) === projet);
      const ajout = bouton(deja ? 'catalogue.ajoute' : 'catalogue.ajouter', () => {
        const [n] = ajouterWidgetBase(cfg(), base, projet); appliquer(n, { cle: 'histo.cree', vars: { quoi: t('editeur.widget.nom'), nom: t(`base.${base}.titre`) } });
        avis(t('avis.ajoute', { nom: t(`base.${base}.titre`) })); pageCatalogueRafraichir(params);
      });
      ajout.dataset.base = base; ajout.disabled = deja; li.appendChild(ajout);
    }
    ul.appendChild(li);
  }
  b.appendChild(ul); corps().appendChild(b);
}
function pageCatalogueRafraichir(params) { corps().replaceChildren(); pageCatalogue('', params); }

// ---------- Connecter un service ----------
function pageServices() {
  poserTitre(t('services.titre'));
  const z = creer('div', 'actions');
  const choix = (cle, route) => { const b = creer('button', 'action'); b.type = 'button'; b.dataset.action = cle; b.append(creer('strong', '', t(`services.${cle}`)), creer('span', '', t(`services.${cle}.aide`))); b.onclick = () => aller(route); z.appendChild(b); };
  choix('fichier', 'editeur/service');
  choix('calendrier', 'editeur/calendrier');
  corps().appendChild(z);
  const b = bloc('services.en_ligne'); b.appendChild(indisponible('services.en_ligne.indisponible')); corps().appendChild(b);
}

// ---------- Éditeurs pas à pas ----------
function pageEditeur(type, params) {
  if (!D.editeurs[type]) return pageReglages();
  ouvrirEditeur(corps(), type, params, poserTitre, (ty, id, b) => {
    avis(t('avis.enregistre'), () => { annuler(); });
    if (ty === 'service') { const s = cfg().services.find((x) => x.id === id); if (s) importerService(s); }
    if (ty === 'regle' && b.projet) planifierProjet(b.projet);
    if (ty === 'projet') { history.replaceState({ jarvis: true }, '', `#/projet/${id}`); rendrePage(); return; }
    if (ty === 'widget') { history.replaceState(null, '', location.pathname + location.search); rendrePage(); return; }
    if (b.projet && ty !== 'theme') { history.replaceState({ jarvis: true }, '', `#/projet/${b.projet}`); rendrePage(); return; }
    fermer();
  });
}

// ---------- Page d'un widget (générée automatiquement) ----------
function pageWidget(id) {
  const w = cfg().widgets.find((x) => x.id === id);
  if (!w) return pageReglages();
  const info = calculer(w); poserTitre(info.titre);
  const b = creer('div', 'bloc'); b.dataset.page = 'widget';
  const r = valeurWidget(w, { ...don(), plan: [] });
  if (info.vide) { const v = creer('p', 'vide', t(`widget.sans_valeur.${w.source || 'manuel'}`)); v.dataset.vide = '1'; b.appendChild(v); }
  else if (w.type === 'courbe') b.appendChild(courbe(r.serie, true));
  else if (w.type === 'jauge') { b.appendChild(creer('p', 'grand', nombreFr(r.valeur, 2))); b.appendChild(jauge(r.valeur, Math.max(100, w.seuil || 0), true)); }
  else if (w.type === 'radar') b.appendChild(radar(r.axes, true));
  else if (w.type === 'liste') { const ul = creer('ul', 'liste'); r.liste.forEach((x) => ul.appendChild(creer('li', '', x))); b.appendChild(ul); }
  else if (w.type === 'cocher') {
    const coches = (don().coches || {})[w.id] || [];
    const ul = creer('ul', 'liste');
    r.liste.forEach((x, i) => {
      const li = creer('li'), l = creer('label', 'interrupteur'), c = creer('input'); c.type = 'checkbox'; c.checked = coches.includes(i);
      c.onchange = () => donnees((d) => { const s = new Set(d.coches[w.id] || []); c.checked ? s.add(i) : s.delete(i); d.coches[w.id] = [...s]; }, true);
      l.append(c, creer('span', '', x)); li.appendChild(l); ul.appendChild(li);
    });
    b.appendChild(ul);
  } else b.appendChild(creer('p', 'grand', info.texte || (typeof info.valeur === 'number' ? nombreFr(info.valeur, 2) : String(info.valeur ?? '—'))));
  if (info.alerte) b.appendChild(creer('p', 'err', t('widget.alerte', { seuil: w.seuil })));
  b.appendChild(creer('p', 'aide', `${t(`choix.widget.source.${w.source}`)} · ${t(`choix.widget.type.${w.type}`)}`));
  corps().appendChild(b);
  corps().append(blocValeurs(w), blocReglagesWidget(w), blocActionsWidget(w));
}
const NUMERIQUES = ['nombre', 'jauge', 'compteur', 'courbe'];
/** Historique des valeurs saisies ici (données, jamais inventées) : courbe dès deux valeurs, puis la liste. */
function blocValeurs(w) {
  const b = bloc('widget.historique'); b.dataset.historique = w.id;
  const h = (don().valeurs || {})[w.id] || [];
  if (w.source === 'manuel' && NUMERIQUES.includes(w.type)) {
    const f = creer('form', 'rangee saisie'); f.autocomplete = 'off';
    const i = creer('input'); i.type = 'number'; i.step = 'any'; i.className = 'zone-texte'; i.id = 'valeur-' + w.id; i.required = true;
    const l = creer('label', 'invisible', t('widget.ajouter_valeur')); l.htmlFor = i.id;
    const ok = creer('button', 'bouton principal', t('widget.ajouter_valeur')); ok.type = 'submit';
    f.append(l, i, ok);
    f.onsubmit = (e) => { e.preventDefault(); const v = Number(i.value); if (i.value === '' || !Number.isFinite(v)) return; ajouterValeur(w.id, v); };
    b.appendChild(f);
  }
  if (!h.length) { b.appendChild(vide('widget.aucune_valeur')); return b; }
  if (h.length >= 2) b.appendChild(courbe(h.map((x) => x.v), true));
  const ul = creer('ul', 'liste');
  for (const x of h.slice(-10).reverse()) ul.appendChild(creer('li', '', `${x.date.replace('T', ' ')} · ${nombreFr(x.v, 2)}`));
  b.appendChild(ul);
  return b;
}
/** Ajoute une valeur : la carte la montre (dans la configuration, annulable) et l'historique la garde. */
function ajouterValeur(id, v) {
  const c = copie(cfg()), w = c.widgets.find((x) => x.id === id);
  if (!w) return;
  w.valeur = w.type === 'courbe' ? (String(w.valeur || '').trim() ? `${w.valeur}, ${v}` : String(v)) : String(v);
  donnees((d) => { d.valeurs = d.valeurs || {}; d.valeurs[id] = [...(d.valeurs[id] || []), { date: new Date().toISOString().slice(0, 16), v }].slice(-365); }, true);
  appliquer(c, { cle: 'histo.modifie', vars: { quoi: t('editeur.widget.nom'), nom: w.titre } });
  rendrePage();
}
/** Réglages du widget : taille et emplacement ici ; source, valeur et seuil dans l'éditeur. */
function blocReglagesWidget(w) {
  const b = bloc('widget.reglages'); b.dataset.reglagesWidget = w.id;
  const changer = (k, v) => { const c = copie(cfg()), x = c.widgets.find((y) => y.id === w.id); if (!x) return; x[k] = v; appliquer(c, { cle: 'histo.modifie', vars: { quoi: t('editeur.widget.nom'), nom: w.titre || t(`base.${w.base}.titre`) } }); rendrePage(); };
  const select = (cle, valeurs, actuel, libelle, k) => {
    const l = creer('label', 'lib', t(cle)), s = creer('select', 'zone-texte'); s.id = `w-${k}-${w.id}`; l.htmlFor = s.id;
    for (const [v, txt] of valeurs) { const o = creer('option', '', txt); o.value = v; o.selected = v === actuel; s.appendChild(o); }
    s.onchange = () => changer(k, k === 'projet' ? (s.value || null) : s.value);
    const z = creer('div', 'champ'); z.append(l, s); return z;
  };
  b.appendChild(select('widget.taille', ['S', 'M', 'L'].map((v) => [v, t(`widget.taille.${v}`)]), w.taille || 'M', '', 'taille'));
  b.appendChild(select('widget.emplacement', [['', t('widget.accueil')], ...cfg().projets.map((p) => [p.id, p.nom])], w.projet || '', '', 'projet'));
  if (!w.base) {
    if (w.seuil != null) b.appendChild(creer('p', 'aide', t('widget.seuil', { seuil: w.seuil })));
    b.appendChild(bouton('widget.modifier', () => aller(`editeur/widget?id=${w.id}`)));
  }
  return b;
}
/** Actions : exporter ce widget (et ses valeurs) ; « Demander à JARVIS d'expliquer » attend une IA. */
function blocActionsWidget(w) {
  const b = bloc('widget.actions');
  const r = creer('div', 'rangee');
  r.appendChild(bouton('widget.exporter', () => telecharger({ format: 'jarvis-widget', version: 1, widget: w, valeurs: (don().valeurs || {})[w.id] || [] }, `widget-${w.id}.json`)));
  const ex = bouton('widget.expliquer', () => { if (!b.querySelector('[data-indisponible]')) b.appendChild(indisponible('widget.expliquer_indisponible')); });
  ex.dataset.expliquer = '1'; r.appendChild(ex);
  b.appendChild(r);
  return b;
}

// ---------- Page d'un projet ----------
function liste(titreCle, elements, nomDe, routeEdition, routeCreer, extra) {
  const b = bloc(titreCle); b.dataset.liste = titreCle;
  if (!elements.length) b.appendChild(vide('app.rien'));
  else {
    const ul = creer('ul', 'liste');
    for (const e of elements) {
      const li = creer('li'); li.appendChild(creer('span', 'n', nomDe(e)));
      if (routeEdition) li.appendChild(bouton('app.modifier', () => aller(routeEdition(e)), 'bouton'));
      if (extra) extra(e, li);
      ul.appendChild(li);
    }
    b.appendChild(ul);
  }
  if (routeCreer) b.appendChild(bouton('app.creer', () => aller(routeCreer), 'bouton'));
  return b;
}
function pageProjet(id) {
  const c = cfg(), p = c.projets.find((x) => x.id === id);
  if (!p) return pageReglages();
  poserTitre(p.nom);
  const h = creer('div', 'rangee'); h.append(icone(p.icone, p.couleur));
  h.append(bouton('projet.modifier', () => aller(`editeur/projet?id=${p.id}`)),
    bouton(p.archive ? 'projet.desarchiver' : 'projet.archiver', () => { appliquer(archiverProjet(cfg(), p.id, !p.archive), { cle: 'histo.modifie', vars: { quoi: t('editeur.projet.nom'), nom: p.nom } }); rendrePage(); }),
    bouton('projet.supprimer', () => confirmerSuppression(p), 'bouton danger'));
  corps().appendChild(h);
  const q = `?projet=${p.id}`;
  const ws = c.widgets.filter((w) => w.projet === p.id);
  corps().appendChild(liste('projet.widgets', ws, (w) => calculer(w).titre, (w) => (w.base ? `widget/${w.id}` : `editeur/widget?id=${w.id}`), `catalogue${q}`));
  corps().appendChild(liste('projet.assistants', c.assistants.filter((a) => a.projet === p.id), (a) => a.nom, (a) => `editeur/assistant?id=${a.id}`, `editeur/assistant${q}`));
  corps().appendChild(liste('projet.modeles', c.modeles_sortie.filter((m) => m.projet === p.id), (m) => m.nom, (m) => `editeur/modele_sortie?id=${m.id}`, `editeur/modele_sortie${q}`));
  corps().appendChild(liste('projet.traitements', c.traitements.filter((x) => x.projet === p.id), (x) => `${x.nom} · ${t(`choix.traitement.declencheur.${x.declencheur}`)}`, (x) => `editeur/traitement?id=${x.id}`, `editeur/traitement${q}`));
  corps().appendChild(zoneDepot(p));
  corps().appendChild(blocFichiers(p));
  corps().appendChild(blocPlanning(p));
  corps().appendChild(liste('projet.sources', c.services.filter((s) => s.projet === p.id), (s) => `${s.nom} · ${t(`choix.service.type.${s.type}`)}`, (s) => `editeur/service?id=${s.id}`, `editeur/service${q}`));
  const notes = don().notes.filter((n) => n.projet === p.id);
  const bn = liste('projet.notes', notes.slice(-8).reverse(), (n) => n.titre, null, null, (n, li) => {
    const d = creer('details'); d.appendChild(creer('summary', 'lien', t('app.lire'))); const pre = creer('pre', 'md', n.contenu); pre.dataset.contenu = '1'; d.appendChild(pre); li.appendChild(d);
  });
  corps().appendChild(bn);
}
function confirmerSuppression(p) {
  const b = bloc('projet.confirmer_titre', { nom: p.nom }); b.appendChild(creer('p', '', t('projet.confirmer_texte')));
  b.append(bouton('projet.confirmer', () => {
    const [n, e] = supprimerProjet(cfg(), p.id, true);
    if (!e.length) { appliquer(n, { cle: 'histo.supprime', vars: { nom: p.nom } }); oublierProjet(p.id); fermer(); }
  }, 'bouton danger'), bouton('app.non', () => b.remove()));
  corps().prepend(b);
}
function zoneDepot(p) {
  const b = bloc('projet.depot'); b.dataset.depot = p.id;
  const z = creer('div', 'depot'); z.appendChild(creer('p', '', t('depot.glisser')));
  const lab = creer('label', 'bouton'); lab.style.display = 'inline-flex'; lab.style.alignItems = 'center'; lab.append(t('depot.choisir'));
  const fi = creer('input'); fi.type = 'file'; fi.multiple = true; fi.className = 'invisible'; fi.dataset.depot = p.id;
  const lire = async (files) => { for (const f of [...files]) await deposerFichier(p.id, f); rendrePage(); };
  fi.onchange = () => lire(fi.files); lab.appendChild(fi); z.appendChild(lab);
  z.addEventListener('dragover', (e) => { e.preventDefault(); z.classList.add('survol'); });
  z.addEventListener('dragleave', () => z.classList.remove('survol'));
  z.addEventListener('drop', (e) => { e.preventDefault(); z.classList.remove('survol'); lire(e.dataTransfer.files); });
  b.appendChild(z);
  const file = don().depot.filter((f) => f.projet === p.id);
  b.appendChild(creer('p', 'aide', t('depot.attente', { n: file.length })));
  const trs = cfg().traitements.filter((x) => x.projet === p.id);
  const bt = bouton('depot.traiter', () => {
    const r = traiterMaintenant(p.id); rendrePage();
    const res = creer('div', 'bloc'); res.dataset.resultat = '1';
    for (const x of r) res.appendChild(creer('p', '', t('depot.resultat', { nom: x.fichier, statut: t(`statut.${x.statut}`) }) + (x.raison === 'a_completer' ? ' ' + t('depot.a_completer') : '')));
    corps().querySelector(`[data-depot="${p.id}"]`).appendChild(res);
  }, 'bouton principal');
  bt.disabled = !file.length || !trs.length; b.appendChild(bt);
  if (!trs.length) b.appendChild(creer('p', 'aide', t('depot.sans_traitement')));
  const ac = don().a_classer.filter((x) => x.projet === p.id);
  if (ac.length) { const ul = creer('ul', 'liste'); ac.forEach((x) => ul.appendChild(creer('li', '', `${t('depot.a_classer')} : ${x.nom} (${t('raison.' + x.raison)})`))); b.appendChild(ul); }
  b.appendChild(creer('p', 'aide', t('depot.lisibles')));
  return b;
}
/** Fichiers rangés que la version web ne sait pas encore lire : gardés tels quels, téléchargeables. */
function blocFichiers(p) {
  const fs = don().fichiers.filter((x) => x.projet === p.id);
  const b = bloc('projet.fichiers'); b.dataset.fichiers = p.id;
  if (!fs.length) { b.appendChild(vide('projet.fichiers.vide')); return b; }
  const ul = creer('ul', 'liste');
  for (const f of fs) {
    const li = creer('li'); li.dataset.fichier = f.nom;
    li.append(creer('span', 'n', `${f.nom} · ${t('raison.lecture_indisponible')}`),
      bouton('projet.fichier.telecharger', async () => {
        const blob = await lireBlob(f.id); if (!blob) return;
        const a = creer('a'); a.href = URL.createObjectURL(blob); a.download = f.nom; document.body.appendChild(a); a.click(); a.remove();
      }),
      bouton('projet.fichier.retirer', async () => { await retirerFichier(f.id); rendrePage(); }));
    ul.appendChild(li);
  }
  b.appendChild(ul);
  return b;
}
function blocPlanning(p) {
  const c = cfg(), b = bloc('projet.planning'); b.dataset.planning = p.id;
  const regles = c.regles.filter((r) => r.projet === p.id);
  const ul = creer('ul', 'liste');
  regles.forEach((r) => { const li = creer('li'); li.append(creer('span', 'n', `${r.nom} · ${t('planning.regle', { duree: r.duree, n: r.frequence })}`), bouton('app.modifier', () => aller(`editeur/regle?id=${r.id}`))); ul.appendChild(li); });
  if (regles.length) b.appendChild(ul);
  const seances = (don().plans[p.id] || {}).seances || [];
  if (seances.length) {
    const ul2 = creer('ul', 'liste'); ul2.dataset.seances = '1';
    seances.forEach((s, i) => {
      const li = creer('li'); li.appendChild(creer('span', 'n', `${s.debut.replace('T', ' ')} → ${s.fin.slice(11)} · ${s.titre}${s.manuel ? ' · ' + t('planning.manuel') : ''}`));
      const inp = creer('input'); inp.type = 'datetime-local'; inp.value = s.debut; inp.setAttribute('aria-label', t('planning.deplacer'));
      inp.className = 'zone-texte'; inp.style.maxWidth = '240px'; inp.style.minHeight = '44px';
      inp.onchange = () => { deplacerSeance(p.id, i, inp.value.slice(0, 16)); rendrePage(); };
      li.appendChild(inp); ul2.appendChild(li);
    });
    b.appendChild(ul2);
  }
  const rg = creer('div', 'rangee');
  if (c.calendriers.length) rg.appendChild(bouton('planning.creer_regle', () => aller(`editeur/regle?projet=${p.id}`)));
  else rg.appendChild(bouton('planning.importer_calendrier', () => aller('editeur/calendrier')));
  if (regles.length) rg.appendChild(bouton('planning.reorganiser', () => {
    const diff = planifierProjet(p.id); rendrePage();
    if (diff && (diff.deplacees || diff.ajoutees || diff.retirees)) avis(t('planning.change', diff), () => { annulerPlan(p.id); rendrePage(); });
  }));
  b.appendChild(rg);
  return b;
}

// ---------- Pages des widgets de base ----------
function pageBase(nom) {
  poserTitre(t(`base.${nom}.titre`));
  const c = cfg(), d = don(), b = creer('div', 'bloc'); b.dataset.page = nom;
  if (nom === 'memoire' || nom === 'notes') {
    const champR = creer('input'); champR.type = 'search'; champR.className = 'zone-texte'; champR.setAttribute('aria-label', t('memoire.chercher')); champR.placeholder = t('memoire.chercher');
    const ul = creer('ul', 'liste');
    const remplir = () => {
      ul.replaceChildren(); const q = champR.value.toLowerCase();
      const ns = d.notes.filter((n) => !q || (n.titre + n.contenu).toLowerCase().includes(q));
      if (!ns.length) ul.appendChild(creer('li', 'vide', t('app.rien')));
      for (const n of ns.slice().reverse()) { const p = c.projets.find((x) => x.id === n.projet); ul.appendChild(creer('li', '', `${n.titre} · ${p ? p.nom : ''}`)); }
    };
    champR.oninput = remplir; remplir(); b.append(champR, creer('p', 'aide', t('base.memoire.ligne', { n: d.liens.length })), ul);
  } else if (nom === 'journal') {
    const ul = creer('ul', 'liste');
    if (!d.journal.length) ul.appendChild(creer('li', 'vide', t('app.rien')));
    d.journal.slice(0, 50).forEach((j) => ul.appendChild(creer('li', '', `${j.date.replace('T', ' ')} · ${t(j.cle, j.vars)}`)));
    b.appendChild(ul);
  } else if (nom === 'a_valider') { return pageAValider(); }
  else if (nom === 'nuit') {
    b.appendChild(creer('p', '', d.nuit ? t('nuit.bilan', { n: d.nuit.relues, l: d.nuit.liens }) : t('base.nuit.rien')));
    b.appendChild(creer('p', 'aide', t('nuit.reglage', { heure: c.modules.cerveau.reglages.reve_heure })));
    b.appendChild(bouton('nuit.lancer', () => { reverMaintenant(); rendrePage(); }));
  } else if (nom === 'idee') {
    const i = calculer({ base: 'idee' }); b.appendChild(creer('p', 'grand', i.texte)); b.appendChild(creer('p', 'aide', t('idee.explication')));
  } else if (nom === 'systeme') {
    // seulement ce que le navigateur sait vraiment : rien n'est inventé
    const ul = creer('ul', 'liste'); ul.dataset.systeme = '1';
    const ligne = (cle, v) => ul.appendChild(creer('li', '', `${t(cle)} : ${v}`));
    infosNavigateur().then((i) => {
      ligne('systeme.heure', new Date().toLocaleString(i.langue));
      ligne('systeme.langue', i.langue);
      ligne('systeme.en_ligne', t(i.enLigne ? 'app.oui' : 'app.non'));
      ligne('systeme.utilise', i.utilise == null ? t('systeme.inconnu') : t('systeme.ko', { n: nombreFr(i.utilise / 1024, 0) }));
      ligne('systeme.persistant', t(i.persistant == null ? 'systeme.inconnu' : i.persistant ? 'app.oui' : 'app.non'));
    });
    b.appendChild(ul);
  } else if (INDISPONIBLES.includes(nom)) b.appendChild(indisponible(`base.${nom}.indisponible`)); else if (nom === 'taches') {
    const toutes = Object.entries(d.plans).flatMap(([pid, p]) => (p.seances || []).map((s) => ({ ...s, pid })));
    const ul = creer('ul', 'liste');
    if (!toutes.length) ul.appendChild(creer('li', 'vide', t('base.taches.rien')));
    toutes.sort((a, x) => (a.debut < x.debut ? -1 : 1)).forEach((s) => ul.appendChild(creer('li', '', `${s.debut.replace('T', ' ')} · ${s.titre}`)));
    b.appendChild(ul);
  } else if (nom === 'sante') {
    const ind = (c.modules.sante.reglages.indicateurs || '').split('\n').filter((x) => x.trim());
    if (!ind.length) b.appendChild(vide('base.sante.rien'));
    for (const k of ind) {
      const l = creer('label', 'lib', k); const i = creer('input'); i.type = 'number'; i.className = 'zone-texte'; i.value = d.sante[k] ?? '';
      i.id = 'sante-' + k.replace(/\W+/g, '-'); l.htmlFor = i.id;
      i.onchange = () => donnees((x) => { x.sante[k] = i.value === '' ? null : Number(i.value); }, true);
      b.append(l, i);
    }
    b.appendChild(bouton('module.reglages', () => aller('module/sante')));
  } else if (nom === 'radar') {
    const axes = radarObjectifs(c.objectifs).map((a) => ({ nom: a.domaine, valeur: a.score }));
    if (axes.length > 2) b.appendChild(radar(axes, true));
    const ul = creer('ul', 'liste');
    for (const o of c.objectifs) {
      const m = c.modules.objectifs.reglages, s = scenario(o, m.jalon_court, m.jalon_moyen, m.jalon_long);
      const li = creer('li'); li.append(creer('span', 'n', `${o.nom} · ${o.domaine} · ${s.score} / 100 · ${t('objectif.fourchette', { a: s.fourchette_semaines[0], b: s.fourchette_semaines[1] })}`),
        bouton('app.modifier', () => aller(`editeur/objectif?id=${o.id}`)));
      ul.appendChild(li);
    }
    if (!c.objectifs.length) b.appendChild(vide('base.radar.rien'));
    b.append(ul, bouton('objectif.creer', () => window.__jarvis.conversation.demarrerObjectif()), bouton('objectif.creer_seul', () => aller('editeur/objectif')));
  }
  corps().appendChild(b);
  const w = cfg().widgets.find((x) => x.base === nom);
  if (w) corps().append(blocReglagesWidget(w), blocActionsWidget(w));
}

// ---------- À valider ----------
function pageAValider() {
  poserTitre(t('base.a_valider.titre'));
  const items = don().a_valider;
  if (!items.length) { corps().appendChild(vide('base.a_valider.rien')); return; }
  for (const it of items) {
    const b = creer('div', 'bloc'); b.dataset.item = it.id;
    if (it.type === 'configuration') {
      b.appendChild(creer('h3', '', it.resume || t('valider.proposition')));
      const p = it.proposition, ul = creer('ul', 'liste'); ul.dataset.contenu = '1';
      if (p.projet) ul.appendChild(creer('li', '', `${t('editeur.projet.nom')} : ${p.projet.nom}`));
      for (const k of ['widgets', 'assistants', 'traitements', 'regles']) for (const e of p[k] || []) ul.appendChild(creer('li', '', `${t(`valider.${k}`)} : ${e.nom || e.titre}`));
      if (p.reglages) ul.appendChild(creer('li', '', `${t('champ.apparence.nom_assistant.libelle')} : ${p.reglages.apparence.nom_assistant}`));
      b.appendChild(ul);
    } else {
      b.appendChild(creer('h3', '', it.note.titre));
      if ((it.note.douteux || []).length) {
        b.appendChild(creer('p', '', t('valider.douteux', { n: it.note.douteux.length })));
        const ul = creer('ul', 'liste'); ul.dataset.douteux = '1';
        it.note.douteux.forEach((x) => ul.appendChild(creer('li', '', x))); b.appendChild(ul);
      }
      const d = creer('details'); d.appendChild(creer('summary', 'lien', t('valider.voir_note'))); const pre = creer('pre', 'md', it.note.contenu); pre.dataset.contenu = '1'; d.appendChild(pre); b.appendChild(d);
    }
    const r = creer('div', 'rangee');
    r.append(bouton('valider.valider', () => { const e = valider(it.id); if (e.length) b.appendChild(blocErreurs(e)); else { avis(t('avis.valide')); rendrePage(); } }, 'bouton principal'),
      bouton('valider.refuser', () => { refuser(it.id); rendrePage(); }));
    b.appendChild(r); corps().appendChild(b);
  }
}

// ---------- Module : permissions AVANT activation, réglages ----------
function pageModule(mid) {
  const man = D.modules[mid]; if (!man) return pageReglages();
  poserTitre(t(`module.${mid}.nom`));
  const etat = cfg().modules[mid];
  const b = bloc(); b.appendChild(creer('p', '', t(`module.${mid}.description`)));
  if (!man.disponible_web) { b.appendChild(indisponible(`module.${mid}.indisponible`)); corps().appendChild(b); return; }
  const perm = creer('div'); perm.dataset.permissions = mid; perm.appendChild(creer('h3', '', t('module.permissions')));
  const ul = creer('ul', 'liste'); man.permissions.forEach((p) => ul.appendChild(creer('li', '', t(`permission.${p}`)))); perm.appendChild(ul);
  b.appendChild(perm);
  if (mid === 'controle_pc') { b.appendChild(creer('h3', '', t('verrous.titre'))); const v = creer('ul', 'liste'); VERROUS.forEach((x) => v.appendChild(creer('li', '', t(`verrous.${x}`)))); b.appendChild(v); }
  if (man.toujours_actif) b.appendChild(creer('p', 'aide', t('module.toujours')));
  else if (etat.actif) b.appendChild(bouton('module.desactiver', () => { registreDesactiver(mid); rendrePage(); }));
  else b.appendChild(bouton('module.accepter_activer', () => { registreActiver(mid); rendrePage(); }, 'bouton principal'));
  corps().appendChild(b);
  if (etat.actif) corps().appendChild(formulaireGroupe(`module_${mid}`, man.reglages, () => cfg().modules[mid].reglages, (n, v) => { n.modules[mid].reglages = v; }));
}

/** Un groupe de réglages (Simple, puis Avancé replié), chaque champ appliqué tout de suite (Annuler possible). */
export function formulaireGroupe(racine, champs, lire, ecrire, filtre = null) {
  const z = creer('div', 'groupe');
  const ks = Object.keys(champs).filter((k) => !filtre || filtre.includes(k));
  const simple = ks.filter((k) => champs[k].niveau === 'simple'), avance = ks.filter((k) => champs[k].niveau !== 'simple');
  const ajouterChamp = (k, parent) => {
    const el = champ({ cle: `${racine}.${k}`, def: champs[k], valeur: lire()[k], changer: (v) => {
      const n = copie(cfg()), g = { ...lire(), [k]: v }; ecrire(n, g);
      const errs = appliquer(n, { cle: 'histo.reglage', vars: { nom: t(`champ.${racine}.${k}.libelle`) } });
      el.montrerErreurs(errs);
      if (errs.some((e) => e.code === 'contraste')) { el.querySelector('.err').hidden = true; const be = blocErreurs(errs, (e) => { const n2 = copie(cfg()); ecrire(n2, { ...lire(), [e.chemin.split('.').pop()]: e.params.propose }); appliquer(n2, { cle: 'histo.reglage', vars: { nom: '' } }); rendrePage(); }); el.appendChild(be); }
      majAnnuler();
    } });
    parent.appendChild(el);
  };
  simple.forEach((k) => ajouterChamp(k, z));
  if (avance.length) { const d = creer('details', 'avance'); d.appendChild(creer('summary', '', t('app.avance'))); avance.forEach((k) => ajouterChamp(k, d)); z.appendChild(d); }
  const rs = bouton('app.reinitialiser_section', () => {
    const n = copie(cfg()), base = { ...lire() };
    for (const k of ks) base[k] = copie(champs[k].defaut);
    ecrire(n, base); appliquer(n, { cle: 'histo.reinitialise', vars: {} }); rendrePage();
  });
  z.appendChild(rs);
  return z;
}

// ---------- Réglages : sections repliées, une phrase d'explication chacune ----------
const SECTIONS = ['apparence', 'langue', 'assistant', 'modules', 'projets', 'widgets', 'assistants', 'modeles', 'traitements', 'services', 'notifications', 'autorisations', 'echange', 'expert'];
function pageReglages() {
  poserTitre(t('app.reglages'));
  const c = cfg(), app = D.schemas.reglages.apparence;
  for (const s of SECTIONS) {
    const d = creer('details', 'repli'); d.dataset.section = s;
    d.appendChild(creer('summary', '', t(`reglages.${s}`)));
    const z = creer('div', 'dedans'); z.appendChild(creer('p', 'phrase', t(`reglages.${s}.phrase`)));
    const g = (racine, champs, lire, ecrire, filtre) => z.appendChild(formulaireGroupe(racine, champs, lire, ecrire, filtre));
    const setApp = (n, v) => { n.reglages.apparence = v; };
    if (s === 'apparence') {
      g('apparence', app, () => cfg().reglages.apparence, setApp, Object.keys(app).filter((k) => !['nom_assistant', 'ton', 'consigne_ton'].includes(k)));
      z.appendChild(bouton('reglages.theme_pas', () => aller('editeur/theme')));
    } else if (s === 'assistant') g('apparence', app, () => cfg().reglages.apparence, setApp, ['nom_assistant', 'ton', 'consigne_ton']);
    else if (s === 'notifications') z.appendChild(indisponible('reglages.notifications.indisponible'));
    else if (s === 'langue' || s === 'autorisations') {
      g(s, D.schemas.reglages[s], () => cfg().reglages[s], (n, v) => { n.reglages[s] = v; });
      if (s === 'autorisations') { z.appendChild(creer('h3', '', t('verrous.titre'))); const v = creer('ul', 'liste'); VERROUS.forEach((x) => v.appendChild(creer('li', '', t(`verrous.${x}`)))); z.append(v, creer('p', 'aide', t('verrous.fixe'))); }
    } else if (s === 'modules') {
      const ul = creer('ul', 'liste');
      for (const mid of Object.keys(D.modules)) {
        const li = creer('li'); li.dataset.module = mid;
        const etatM = !D.modules[mid].disponible_web ? 'indisponible.court' : c.modules[mid].actif ? 'module.actif' : 'module.inactif';
        li.append(creer('span', 'n', `${t(`module.${mid}.nom`)} · ${t(etatM)}`), bouton('app.ouvrir', () => aller(`module/${mid}`)));
        ul.appendChild(li);
      }
      z.appendChild(ul);
    } else if (s === 'projets') {
      z.appendChild(liste('reglages.projets', c.projets, (p) => p.nom + (p.archive ? ` · ${t('projet.archive')}` : ''), (p) => `projet/${p.id}`, 'nouveau-projet'));
    } else if (s === 'widgets') {
      z.appendChild(liste('reglages.widgets', c.widgets, (w) => calculer(w).titre, (w) => (w.base ? `widget/${w.id}` : `editeur/widget?id=${w.id}`), 'catalogue'));
      z.appendChild(bouton('edition.entrer', () => { fermer(); setTimeout(() => basculerEdition(true), 60); }));
    } else if (s === 'assistants') z.appendChild(liste('reglages.assistants', c.assistants, (a) => `${a.nom} · ${(c.projets.find((p) => p.id === a.projet) || {}).nom || ''}`, (a) => `editeur/assistant?id=${a.id}`, 'editeur/assistant'));
    else if (s === 'modeles') {
      const ul = creer('ul', 'liste'); for (const m of modelesFournis(t)) ul.appendChild(creer('li', '', `${m.nom} · ${t('modele.fourni')}`)); z.appendChild(ul);
      z.appendChild(liste('reglages.modeles', c.modeles_sortie, (m) => m.nom, (m) => `editeur/modele_sortie?id=${m.id}`, 'editeur/modele_sortie'));
    } else if (s === 'traitements') z.appendChild(liste('reglages.traitements', c.traitements, (x) => x.nom, (x) => `editeur/traitement?id=${x.id}`, 'editeur/traitement'));
    else if (s === 'services') {
      z.appendChild(liste('reglages.services', c.services, (x) => `${x.nom} · ${t(`choix.service.type.${x.type}`)}`, (x) => `editeur/service?id=${x.id}`, 'services'));
      z.appendChild(liste('reglages.calendriers', c.calendriers, (x) => x.nom + (x.cible ? ` · ${t('calendrier.cible')}` : ''), (x) => `editeur/calendrier?id=${x.id}`, 'editeur/calendrier'));
    } else if (s === 'echange') sectionEchange(z);
    else if (s === 'expert') sectionExpert(z);
    d.appendChild(z); corps().appendChild(d);
    const { params } = routeActuelle(); if (params.ouvrir === s) d.open = true;
  }
  const r = creer('div', 'rangee'); r.appendChild(bouton('app.glossaire', () => aller('glossaire'))); corps().appendChild(r);
}
function sectionEchange(z) {
  const r = creer('div', 'rangee');
  r.appendChild(bouton('echange.exporter_tout', async () => {
    telecharger(await exporterTout(), `jarvis-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`);
    avis(t('avis.exporte'));
  }, 'bouton principal'));
  r.appendChild(bouton('echange.exporter', () => { telecharger(exporter(cfg()), 'jarvis-configuration.json'); journal('journal.exporte', {}); }));
  const lab = creer('label', 'bouton'); lab.append(t('echange.importer'));
  const fi = creer('input'); fi.type = 'file'; fi.accept = '.json,application/json'; fi.className = 'invisible'; fi.dataset.importer = '1';
  fi.onchange = async () => {
    let doc = null; try { doc = JSON.parse(await fi.files[0].text()); } catch { doc = null; }
    const e = await importerFichier(doc);
    if (e.length) { z.appendChild(blocErreurs(e)); return; }
    avis(t('avis.importe')); rendrePage();
  };
  lab.appendChild(fi); r.appendChild(lab); z.appendChild(r);
  z.appendChild(creer('p', 'aide', t('echange.tout_aide')));
  if (estFictif()) z.appendChild(creer('p', 'aide', t('fictif.aide')));
  const eff = bouton('echange.effacer', () => {
    if (z.querySelector('[data-confirmer-effacer]')) return;
    const b = creer('div', 'message-erreur'); b.dataset.confirmerEffacer = '1';
    b.append(creer('p', '', t('echange.effacer_confirmer')),
      bouton('echange.effacer_oui', () => { toutEffacer(); avis(t('avis.efface')); rendrePage(); }, 'bouton danger'),
      bouton('app.non', () => b.remove()));
    z.appendChild(b);
  }, 'bouton danger');
  z.appendChild(eff);
  z.appendChild(creer('h3', '', t('echange.historique')));
  const ul = creer('ul', 'liste'); const h = don().historique.slice().reverse();
  if (!h.length) ul.appendChild(creer('li', 'vide', t('app.rien')));
  h.forEach((x) => {
    const li = creer('li'); li.append(creer('span', 'n', `${x.date.replace('T', ' ')} · ${t(x.resume.cle, x.resume.vars || {})}`),
      bouton('echange.restaurer', () => { appliquer(x.sauvegarde, { cle: 'histo.restaure', vars: {} }); rendrePage(); }));
    ul.appendChild(li);
  });
  z.appendChild(ul);
}
function sectionExpert(z) {
  z.appendChild(creer('p', 'aide', t('expert.aide')));
  const a = creer('textarea', 'zone-texte'); a.value = JSON.stringify(cfg(), null, 2); a.rows = 14; a.setAttribute('aria-label', t('expert.fichier')); a.dataset.contenu = '1';
  z.appendChild(a);
  z.appendChild(bouton('expert.appliquer', () => {
    let n = null; try { n = JSON.parse(a.value); } catch { n = null; }
    const e = n ? appliquer(n, { cle: 'histo.expert' }) : [{ code: 'format', params: {} }];
    z.querySelectorAll('.message-erreur').forEach((x) => x.remove());
    if (e.length) z.appendChild(blocErreurs(e)); else avis(t('avis.enregistre'));
  }));
}

function pageGlossaire() {
  poserTitre(t('app.glossaire'));
  const ul = creer('ul', 'liste');
  for (const k of ['assistant', 'modele', 'traitement', 'service', 'a_valider', 'widget', 'module', 'projet', 'reve', 'garde']) {
    const li = creer('li'); li.append(creer('strong', '', t(`glossaire.${k}`)), creer('span', 'n', t(`glossaire.${k}.def`))); ul.appendChild(li);
  }
  corps().appendChild(ul);
}

export async function changerLangue(l) { await chargerLangue(l); traduire(); }
export { defauts, lisible, appliquerPalette, modifier, retirer, COLLECTION_DE };
