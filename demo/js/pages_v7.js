// PAGES OUVERTES PAR LES WIDGETS (V7) : une couche plein écran par-dessus la page centrale, route « #/nom »
// (History API : bouton retour du navigateur, balayage retour de l'iPhone et Échap ferment la page). La page centrale
// garde sa position ; la sphère passe à 25 % et se met en pause (sauf recherche ou parole en cours).
// Les chiffres viennent des MÊMES données que les widgets (tableau.etat, mêmes fichiers, mêmes calculs).
// Rien n'est décidé ici : Valider / Refuser passent par la décision de Kayd (surDecision), les tâches par leur fiche.
import * as J from './journee_calculs.js';
import { el, euros, fr, pluriel } from './outils.js';
import { PAGES } from './pages_generales.js';
import { dessinerRadar } from './radar.js';
import { ideeDuMatin } from './accueil.js';
import { libelleQuand } from './tableau.js';

const $ = (id) => document.getElementById(id);
const NOMS_GROUPES = { jambes: 'Jambes', pectoraux: 'Pectoraux', dos: 'Dos', epaules: 'Épaules', bras: 'Bras', abdos: 'Abdos' };
const carte = (titre, ...enfants) => { const c = el('section', 'carte'); if (titre) c.appendChild(el('h2', '', titre)); enfants.flat().filter(Boolean).forEach((x) => c.appendChild(x)); return c; };
const actions = (...b) => { const d = el('div', 'actions'); d.append(...b); return d; };
const bouton = (texte, f, classe = '') => { const b = el('button', classe, texte); b.type = 'button'; b.addEventListener('click', f); return b; };
function chiffres(liste) {
  const d = el('div', 'gros-chiffres');
  liste.forEach(([v, mot]) => { const x = el('div'); x.append(el('b', '', String(v)), el('span', '', mot)); d.appendChild(x); });
  return d;
}
function barre(nom, pourcent, texte) {
  const r = el('div', 'barre'), p = el('div', 'pis'), b = el('b');
  b.style.width = (pourcent == null ? 0 : Math.max(0, Math.min(100, pourcent))) + '%';
  p.appendChild(b); r.append(el('span', '', nom), p, el('span', '', texte));
  p.setAttribute('role', 'meter'); p.setAttribute('aria-label', nom); p.setAttribute('aria-valuenow', String(Math.round(pourcent || 0)));
  return r;
}
function courbe(points, cle, couleur) {
  const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 300 100'); s.setAttribute('preserveAspectRatio', 'none'); s.setAttribute('class', 'courbe');
  s.setAttribute('role', 'img'); s.setAttribute('aria-label', `Courbe ${cle.toUpperCase()} des dernières mesures`);
  const v = points.map((p) => p[cle]).filter((x) => x != null);
  if (v.length) {
    const pl = document.createElementNS(NS, 'polyline'), n = Math.max(1, v.length - 1);
    pl.setAttribute('points', v.map((x, i) => `${(i / n) * 300},${100 - Math.max(0, Math.min(100, x))}`).join(' '));
    Object.entries({ fill: 'none', stroke: couleur, 'stroke-width': 1.5, 'vector-effect': 'non-scaling-stroke' }).forEach(([k, x]) => pl.setAttribute(k, x));
    s.appendChild(pl);
  }
  return s;
}

export function installerPages(ctx) {
  const { source, tableau, donnees, sphere, formulaire, ouvrirPlanification, demander, projets, demo, paquets } = ctx;
  const couche = $('couche'), corps = $('couche-corps'), titre = $('couche-titre');
  let courante = null, retourFocus = null, sante = null, radar = null;
  const lireJson = async (f) => (await fetch(new URL('../donnees/' + f, import.meta.url))).json();

  // ---------------------------------------------------------------- les pages
  const R = {
    systeme: { titre: 'Système', rendre(z) {
      const m = tableau.etat.machine;
      if (!m) { z.appendChild(el('p', 'vide', 'Mesure en cours.')); return; }
      const tp = m.temperatures || {};
      z.appendChild(chiffres([[m.cpu == null ? '—' : fr(m.cpu, 0) + ' %', 'CPU'], ...(m.gpu ? [[fr(m.gpu.charge, 0) + ' %', 'GPU']] : []),
        [m.ram ? fr(m.ram.pourcent, 0) + ' %' : '—', 'RAM']]));
      const j = el('div', 'jauges');
      j.appendChild(barre('CPU', m.cpu, m.cpu == null ? '—' : fr(m.cpu, 0) + ' %'));
      if (m.gpu) {
        j.appendChild(barre('GPU', m.gpu.charge, fr(m.gpu.charge, 0) + ' %'));
        j.appendChild(barre('VRAM', 100 * m.gpu.vram_utilisee_go / m.gpu.vram_totale_go, `${fr(m.gpu.vram_utilisee_go, 1)} / ${fr(m.gpu.vram_totale_go, 0)} Go`));
      }
      if (m.ram) j.appendChild(barre('RAM', m.ram.pourcent, `${fr(m.ram.utilisee_go, 1)} / ${fr(m.ram.totale_go, 0)} Go`));
      if (m.disque) j.appendChild(barre('Disque', m.disque.pourcent, `${fr(m.disque.utilise_go, 0)} / ${fr(m.disque.total_go, 0)} Go`));
      z.appendChild(carte(m.machine || m.systeme || 'Machine', j));
      const t = el('p', '', [tp.cpu != null ? `CPU ${tp.cpu} °C` : '', tp.gpu != null ? `GPU ${tp.gpu} °C` : ''].filter(Boolean).join(' · ') || 'Températures non mesurées.');
      z.appendChild(carte('Températures', t, ...(m.alertes || []).map((a) => el('p', 'alerte-texte', a))));
      z.appendChild(carte('Dernières mesures', courbe(tableau.etat.historique, 'cpu', '#4CC9FF'), el('p', 'meta', 'CPU, une mesure toutes les 5 secondes.')));
      if ((m.processus || []).length) {
        const u = el('ul', 'liste');
        m.processus.slice(0, 6).forEach((p) => { const li = el('li'); li.append(el('span', '', p.nom), el('span', 'valeur', `${fr(p.cpu, 1)} %`)); u.appendChild(li); });
        z.appendChild(carte('Processus', u));
      }
    } },
    depense: { titre: 'Dépense IA', rendre(z) {
      const d = tableau.etat.depenses;
      if (!d) { z.appendChild(el('p', 'vide', 'Chargement.')); return; }
      z.appendChild(chiffres([[euros(d.session), 'cette session'], [euros(d.aujourd_hui), 'aujourd’hui'], [euros(d.mois), 'ce mois']]));
      const part = d.plafond ? Math.min(100, 100 * d.mois / d.plafond) : 0;
      const j = el('div', 'jauge-w' + (part >= 80 ? ' haut' : '')), b = el('b'); b.style.width = part + '%'; j.appendChild(b);
      [50, 80].forEach((x) => { const i = el('i'); i.style.left = x + '%'; j.appendChild(i); });
      j.setAttribute('role', 'meter'); j.setAttribute('aria-label', 'Part du plafond'); j.setAttribute('aria-valuenow', String(Math.round(part)));
      const paliers = el('p', 'meta', 'Alerte à 50 %, puis 80 %. Bloqué à 100 %.');
      z.appendChild(carte(`Plafond : ${fr(d.plafond, 0)} € par mois`, el('p', '', `${fr(part, 0)} % utilisé`), j, paliers));
      z.appendChild(carte('Comment', el('p', '', d.mode_ia === 'simule' ? 'IA simulée : aucun appel payant.' : 'Local d’abord, en ligne si besoin.'),
        actions(bouton('Graphique sur la sphère', () => { fermer(); demander('Graphique de mes dépenses'); }))));
    } },
    sante: { titre: 'Santé', async rendre(z) {
      sante = sante || await lireJson('sante.json');
      const s = J.santeDuJour(sante), dernier = s.jours[s.jours.length - 1] || {};
      z.appendChild(chiffres([[`${s.forme.score} / 100`, 'forme du jour'], [`${fr(dernier.sommeil_h || 0, 1)} h`, 'sommeil'], [`${dernier.fc_repos || '—'}`, 'pouls au repos']]));
      z.appendChild(carte('Forme du jour', el('p', '', s.forme.texte)));
      const j = el('div', 'jauges');
      Object.entries(s.recuperation).forEach(([g, v]) => j.appendChild(barre(NOMS_GROUPES[g] || g, v, `${v} %`)));
      z.appendChild(carte('Récupération estimée', j));
      z.appendChild(carte('Séance proposée', el('p', '', s.seance.texte)));
      z.appendChild(el('p', 'meta', 'Pas un avis médical.'));
    } },
    'a-valider': { titre: 'À valider', rendre(z) {
      const liste = tableau.etat.attente;
      if (!liste.length) { z.appendChild(el('p', 'vide', 'Rien à valider.')); return; }
      z.appendChild(el('p', 'apercu', 'Toi seul décides. Rien ne change sans toi.'));
      const u = el('ul', 'liste-page');
      liste.forEach((p) => {
        const li = el('li');
        li.append(el('span', 't', p.titre));
        const ok = bouton('Valider', () => tableau.decider(p, true), 'ok'), non = bouton('Refuser', () => tableau.decider(p, false));
        ok.setAttribute('aria-label', 'Valider : ' + p.titre); non.setAttribute('aria-label', 'Refuser : ' + p.titre);
        li.append(ok, non, el('span', 's', `${p.projet} · ${p.raison || 'proposition'}`));
        u.appendChild(li);
      });
      z.appendChild(u);
    } },
    planification: { titre: 'Planification', async rendre(z) {
      let liste = [];
      try { liste = await source.prochaines(20); } catch { liste = []; }
      const projetDefaut = (donnees.projets[0] || {}).nom;
      z.appendChild(actions(bouton('Nouvelle tâche', () => formulaire.ouvrir({ projet: projetDefaut }), 'principal'),
        bouton('Semaine sur la sphère', () => { fermer(); ouvrirPlanification(); })));
      if (!liste.length) { z.appendChild(el('p', 'vide', 'Aucune tâche à venir.')); return; }
      const u = el('ul', 'liste-page');
      liste.forEach((t) => {
        const li = el('li'), b = bouton(t.titre, () => formulaire.ouvrir({ projet: t.projet, tache: t }), 'lien');
        b.setAttribute('aria-label', `Modifier : ${t.titre}`);
        li.append(b, el('span', 's', `${libelleQuand(t)} · ${t.projet}`));
        u.appendChild(li);
      });
      z.appendChild(u);
    } },
    idee: { titre: 'Idée du matin', rendre(z) {
      const i = ideeDuMatin(donnees);
      if (!i) { z.appendChild(el('p', 'vide', 'Pas d’idée gardée cette nuit.')); return; }
      z.appendChild(carte('', el('p', 'phrase-grande', i.titre)));
      z.appendChild(carte('Source', el('p', '', `${i.projet} · ${pluriel((i.notes || []).length, 'note')}`)));
      z.appendChild(carte('Pourquoi', el('p', '', i.raison || 'Rapprochement trouvé pendant la nuit.')));
      z.appendChild(actions(bouton('Voir sur la sphère', () => { fermer(); if ((i.notes || []).length) sphere && sphere.allumer(i.projet, i.notes[0]); }),
        bouton('Valider ou refuser', () => ouvrir('a-valider', { remplacer: true }))));
    } },
    radar: { titre: 'Radar Maxxing', async rendre(z) {
      radar = radar || await lireJson('radar.json');
      const b = el('div', 'carte'); z.appendChild(b);
      dessinerRadar(b, radar, { surPoint: (id) => ouvrir('radar/' + id) });
      const u = el('ul', 'liste-page');
      radar.axes.forEach((a) => { const li = el('li'); li.append(bouton(`${a.nom} · ${a.score} %`, () => ouvrir('radar/' + a.id), 'lien')); if (a.maj) li.append(el('span', 'meta', 'mis à jour')); u.appendChild(li); });
      z.appendChild(u);
      z.appendChild(el('p', 'meta', 'Score : le chemin déjà parcouru. Données fictives.'));
    } },
    memoire: { titre: 'Mémoire', rendre: (z) => PAGES.memoire(demo, paquets, z, projets, window.__COMPTEURS) },
    notes: { titre: 'Notes récentes', rendre: (z) => PAGES.notes(demo, paquets, z) },
    nuit: { titre: 'Dernière nuit', rendre: (z) => PAGES.reve(demo, paquets, z) },
    journal: { titre: 'Journal', rendre: (z) => PAGES.journal(demo, paquets, z) },
    reglages: { titre: 'Réglages', large: true, rendre(z) { z.appendChild(cadre('reglages.html?dans=1', 'Réglages')); } },
    scenarios: { titre: 'Scénarios', rendre(z) {
      const s = $('scenarios');
      if (!s || !s.querySelector('[data-scenario]')) { z.appendChild(el('p', 'vide', 'Les scénarios tournent avec le moteur de démo.')); return; }
      s.hidden = false; z.appendChild(s);
    } },
  };
  const cadre = (src, nom) => { const f = el('iframe'); f.src = src; f.title = nom; f.loading = 'lazy'; return f; };
  const radarAxe = async (id, z) => {
    radar = radar || await lireJson('radar.json');
    const a = radar.axes.find((x) => x.id === id);
    if (!a) { z.appendChild(el('p', 'vide', 'Domaine inconnu.')); return; }
    titre.textContent = a.nom;
    z.appendChild(chiffres([[`${a.score} %`, 'chemin parcouru']]));
    z.appendChild(carte('Court terme', el('p', '', a.court)));
    z.appendChild(carte('Moyen terme', el('p', '', a.moyen)));
    z.appendChild(carte('Long terme', el('p', '', a.long)));
  };
  const pageProjet = async (id, z) => {
    const p = projets.find((x) => x.id === id);
    if (!p) { z.appendChild(el('p', 'vide', 'Projet inconnu.')); return; }
    titre.textContent = p.nom;
    if (p.paquet && p.pages) { z.classList.add('large'); z.appendChild(cadre(p.pages + '?dans=1', 'Pages du projet ' + p.nom)); return; }
    const d = donnees.projets.find((x) => x.nom === p.nom) || { neurones: [], propositions: [] };
    z.appendChild(chiffres([[d.neurones.length, 'notes'], [d.neurones.filter((n) => n.validee).length, 'validées'], [(d.propositions || []).length, 'à valider']]));
    let taches = [];
    try { taches = (await source.prochaines(40)).filter((t) => t.projet === p.nom).slice(0, 5); } catch { /* rien */ }
    const u = el('ul', 'liste');
    taches.forEach((t) => { const li = el('li'); li.append(el('span', '', t.titre), el('span', 'valeur', t.heure || t.date.slice(8, 10) + '/' + t.date.slice(5, 7))); u.appendChild(li); });
    z.appendChild(carte('Prochaines tâches', taches.length ? u : el('p', 'vide', 'Rien de prévu.')));
    const n = el('ul', 'liste');
    [...d.neurones].filter((x) => !x.sensible).sort((a, b) => (b.importance || 0) - (a.importance || 0)).slice(0, 6).forEach((x) => n.appendChild(el('li', '', x.titre)));
    z.appendChild(carte('Notes importantes', n));
    z.appendChild(actions(bouton('Voir sur la sphère', () => {
      fermer();
      const sel = $('projet');
      if (sel && [...sel.options].some((o) => o.value === p.nom)) { sel.value = p.nom; sel.dispatchEvent(new Event('change')); }
    })));
  };

  // ---------------------------------------------------------------- ouvrir, fermer, suivre l'adresse
  const routeDuHash = () => (location.hash.startsWith('#/') ? decodeURIComponent(location.hash.slice(2)) : null);
  async function afficher(route) {
    const [base, arg] = route.split(/\/(.+)/);
    const def = R[route] || (base === 'radar' && arg ? { titre: 'Radar', rendre: (z) => radarAxe(arg, z) } : base === 'projet' && arg ? { titre: 'Projet', rendre: (z) => pageProjet(arg, z) } : null);
    if (!def) { cacher(); return; }
    if (!courante) retourFocus = document.activeElement;
    courante = route;
    corps.textContent = ''; corps.classList.toggle('large', !!def.large);
    titre.textContent = def.titre;
    document.title = 'JARVIS · ' + def.titre;
    couche.hidden = false; couche.scrollTop = 0;
    document.body.classList.add('couche-ouverte');
    if (sphere && sphere.pause) sphere.pause(true);
    requestAnimationFrame(() => requestAnimationFrame(() => couche.classList.add('ouverte')));
    try { await def.rendre(corps); } catch (e) { corps.appendChild(el('p', 'message ko', 'Page indisponible : ' + e.message)); console.warn(e); }
    titre.focus({ preventScroll: true });
    window.__V7.page = route;
  }
  function cacher() {
    if (!courante) return;
    const s = $('scenarios'); if (s && corps.contains(s)) { s.hidden = true; $('modeles').appendChild(s); }
    courante = null; window.__V7.page = null;
    couche.classList.remove('ouverte'); couche.hidden = true; corps.textContent = '';
    document.title = 'JARVIS';
    document.body.classList.remove('couche-ouverte');
    if (sphere && sphere.pause) sphere.pause(false);
    if (retourFocus && retourFocus.focus && document.contains(retourFocus)) retourFocus.focus({ preventScroll: true });
  }
  function ouvrir(route, { remplacer = false } = {}) {
    if (route === courante) return;
    const url = '#/' + route.split('/').map(encodeURIComponent).join('/');
    if (remplacer && history.state && history.state.v7) history.replaceState({ v7: 1 }, '', url); else history.pushState({ v7: 1 }, '', url);
    afficher(route);
  }
  function fermer() {
    if (!courante) return;
    if (history.state && history.state.v7) history.back();
    else { history.replaceState(null, '', location.pathname + location.search); cacher(); }
  }
  addEventListener('popstate', () => { const r = routeDuHash(); if (r) afficher(r); else cacher(); });
  addEventListener('hashchange', () => { const r = routeDuHash(); if (r && r !== courante) afficher(r); else if (!r) cacher(); });
  $('couche-retour').addEventListener('click', fermer);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && courante && !document.querySelector('dialog[open]')) { e.preventDefault(); fermer(); } });

  // une carte (ou une flèche de projet) ouvre sa page ; Entrée ou Espace au clavier
  const cible = (e) => e.target.closest && e.target.closest('#defile [data-route]');
  document.addEventListener('click', (e) => {
    if (e.target.closest('.point-radar')) { e.preventDefault(); ouvrir('radar/' + e.target.closest('.point-radar').dataset.axe); return; }
    const c = cible(e); if (c) { e.preventDefault(); ouvrir(c.dataset.route); }
  });
  document.addEventListener('keydown', (e) => {
    const c = cible(e);
    if (c && c.getAttribute('role') === 'button' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); ouvrir(c.dataset.route); }
  });
  // scénario lancé depuis sa page : on revient d'abord à la sphère (l'hologramme s'y ouvre)
  const sc = $('scenarios-liste');
  if (sc) sc.addEventListener('click', (e) => { if (e.target.closest('[data-scenario]') && courante) fermer(); }, true);
  // les pages ouvertes suivent les mêmes données que les widgets
  tableau.ecouter((quoi) => {
    const vivantes = { systeme: 'systeme', depenses: 'depense', attente: 'a-valider', taches: 'planification' };
    if (courante && vivantes[quoi] === courante && !corps.contains(document.activeElement)) { corps.textContent = ''; R[courante].rendre(corps); }
  });
  window.__V7 = Object.assign(window.__V7 || {}, { ouvrir, fermer, routes: Object.keys(R), page: null });
  const r = routeDuHash();
  if (r) afficher(r);
  return { ouvrir, fermer };
}
