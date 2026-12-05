// La conversation, tout en bas de la page, sous la sphère (de nouveau grande) : le dernier échange et le champ ;
// l'historique complet s'ouvre dans sa propre page (#/historique). La sphère écoute quand le champ est actif et pulse
// au rythme du texte de la réponse qui s'écrit. Personnalisation par la parole : JARVIS explique un réglage, ou PROPOSE
// un changement dans « À valider » (rien n'est appliqué sans toi). Assistant intégré, SANS IA : correspondance d'intentions déterministe.
// Création d'un projet par ENTRETIEN (une question à la fois) et d'un objectif (un seul scénario réaliste).
import { t } from './i18n.js';
import { cfg } from './etat.js';
import { D } from './noyau/donnees.js';
import { reconnaitre } from './noyau/intentions.js';
import { construire, QUESTIONS } from './noyau/entretien.js';
import { scenario } from './noyau/objectifs.js';
import { copie } from './noyau/outils.js';
import { creer } from './formulaire.js';
import { proposer } from './actions.js';
import { versLeBas } from './plateau.js';
import { demandeVisuel } from './holo.js';

const S = { entretien: null, objectif: null, historique: [] };
const reduit = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('sans-animation');
const sph = () => window.__jarvis.sphere;
/** La réponse s'écrit mot à mot ; la sphère pulse à chaque mot. Le lecteur d'écran reçoit le texte entier d'un coup. */
function ecrire(p, texte) {
  const vu = creer('span', ''); vu.setAttribute('aria-hidden', 'true');
  const lu = creer('span', 'invisible', texte);
  p.append(vu, lu);
  if (reduit()) { vu.textContent = texte; return; }
  const mots = texte.split(/(\s+)/); let i = 0;
  const pas = Math.max(18, Math.min(60, 900 / Math.max(1, mots.length)));
  sph()?.mettreEtat('reponse');
  const suite = () => {
    if (i >= mots.length) { sph()?.mettreEtat(document.activeElement === $('champ') ? 'ecoute' : 'veille'); return; }
    vu.textContent += mots[i]; if (mots[i].trim()) sph()?.pulser(0.35); i++;
    setTimeout(suite, pas);
  };
  suite();
}
const $ = (id) => document.getElementById(id);
const aller = (r) => { location.hash = '#/' + r; };
const QUESTIONS_OBJECTIF = ['nom', 'domaine', 'depart', 'actuel', 'cible', 'rythme'];

function bulle(texte, moi, boutons, ecrit) {
  const m = creer('div', 'm' + (moi ? ' moi' : ''));
  const p = creer('p', ''); if (ecrit && !moi) ecrire(p, texte); else p.textContent = texte;
  m.appendChild(p);
  if (boutons.length) {
    const r = creer('div', 'rangee');
    for (const [cle, f] of boutons) { const b = creer('button', 'bouton', t(cle)); b.type = 'button'; b.onclick = f; r.appendChild(b); }
    m.appendChild(r);
  }
  return m;
}
function message(texte, moi = false, boutons = []) {
  S.historique.push({ texte, moi, boutons });
  const m = bulle(texte, moi, boutons, true);
  $('messages').appendChild(m);
  while ($('messages').childElementCount > 2) $('messages').firstElementChild.remove(); // seulement le dernier échange
  $('historique').hidden = S.historique.length < 3;
  return m;
}
/** Page « Historique » : toute la conversation de cette visite (rien n'est enregistré). */
export function pageHistorique() {
  document.getElementById('couche-titre').textContent = t('conv.historique');
  const z = document.getElementById('couche-corps'), l = creer('div', 'messages historique');
  if (!S.historique.length) l.appendChild(creer('p', 'vide', t('conv.historique_vide')));
  for (const h of S.historique) l.appendChild(bulle(h.texte, h.moi, h.boutons, false));
  z.appendChild(l);
}
const repondre = (cle, vars = {}, boutons = []) => message(t(cle, { nom: cfg().reglages.apparence.nom_assistant, ...vars }), false, boutons);
const versValider = [['conv.ouvrir_valider', () => aller('a_valider')]];

/** Libellés des réglages dans la langue choisie (pour « que fait ce réglage ? »). */
function libelles() {
  const out = {};
  for (const [s, ch] of Object.entries(D.schemas.reglages)) for (const k of Object.keys(ch)) out[`${s}.${k}`] = t(`champ.${s}.${k}.libelle`);
  for (const [mid, m] of Object.entries(D.modules)) for (const k of Object.keys(m.reglages)) out[`module_${mid}.${k}`] = t(`champ.module_${mid}.${k}.libelle`);
  return out;
}
function sectionDe(cle) {
  const [g, k] = cle.split('.');
  if (g === 'apparence') return ['nom_assistant', 'ton', 'consigne_ton'].includes(k) ? 'reglages?ouvrir=assistant' : 'reglages?ouvrir=apparence';
  if (g.startsWith('module_')) return `module/${g.slice(7)}`;
  return `reglages?ouvrir=${g}`;
}

export function demarrerEntretien() {
  S.entretien = { i: 0, reponses: {} }; S.objectif = null;
  entrerDiscussion();
  repondre('entretien.intro');
  repondre(`entretien.q.${QUESTIONS[0]}`);
}
export function demarrerObjectif() {
  S.objectif = { i: 0, reponses: {} }; S.entretien = null;
  location.hash = ''; entrerDiscussion();
  repondre('objectif.intro'); repondre(`objectif.q.${QUESTIONS_OBJECTIF[0]}`);
}
function suiteEntretien(texte) {
  const E = S.entretien; E.reponses[QUESTIONS[E.i]] = texte; E.i++;
  if (E.i < QUESTIONS.length) { repondre(`entretien.q.${QUESTIONS[E.i]}`); return; }
  S.entretien = null;
  const cible = (cfg().calendriers.find((c) => c.cible) || {}).id || null;
  const prop = construire(E.reponses, t, cible);
  proposer(prop, t('entretien.resume', { nom: prop.projet.nom }));
  repondre('entretien.fin', { projet: prop.projet.nom, w: prop.widgets.length, a: prop.assistants.length }, versValider);
}
function suiteObjectif(texte) {
  const O = S.objectif, k = QUESTIONS_OBJECTIF[O.i];
  if (['depart', 'actuel', 'cible', 'rythme'].includes(k)) {
    const n = Number(String(texte).replace(',', '.').replace(/[^\d.-]/g, ''));
    if (!Number.isFinite(n) || (k === 'rythme' && n <= 0)) { repondre('objectif.nombre'); return; }
    O.reponses[k] = n;
  } else O.reponses[k] = String(texte).slice(0, k === 'nom' ? 40 : 30);
  O.i++;
  if (O.i < QUESTIONS_OBJECTIF.length) { repondre(`objectif.q.${QUESTIONS_OBJECTIF[O.i]}`); return; }
  S.objectif = null;
  const o = { ...O.reponses, unite: '' }, m = cfg().modules.objectifs.reglages, s = scenario(o, m.jalon_court, m.jalon_moyen, m.jalon_long);
  proposer({ objectifs: [o] }, t('objectif.resume', { nom: o.nom }));
  const j = s.jalons.map((x) => t(`objectif.jalon.${x.horizon}`, { v: x.valeur, s: x.semaines })).join(' · ');
  repondre(`objectif.fin.${m.ton}`, { a: s.fourchette_semaines[0], b: s.fourchette_semaines[1], jalons: j }, versValider);
}

function traiter(texte) {
  if (S.entretien) return suiteEntretien(texte);
  if (S.objectif) return suiteObjectif(texte);
  const c = cfg(), it = reconnaitre(texte, libelles());
  const peutProposer = c.reglages.autorisations.ia_propose;
  if (it.id === 'creer_projet') return demarrerEntretien();
  if ((it.id === 'ajouter_widget' || it.id === 'renommer_assistant') && !peutProposer) return repondre('conv.propositions_coupees', {}, [['conv.ouvrir_autorisations', () => aller('reglages?ouvrir=autorisations')]]);
  if (it.id === 'ajouter_widget') {
    if (!it.widget.titre) return repondre('conv.widget_quoi');
    proposer({ widgets: [{ ...it.widget }] }, t('conv.widget_resume', { titre: it.widget.titre }));
    return repondre('conv.widget_propose', { titre: it.widget.titre, type: t(`choix.widget.type.${it.widget.type}`) }, versValider);
  }
  if (it.id === 'renommer_assistant') {
    if (!it.argument) return repondre('conv.nom_quoi');
    const app = copie(c.reglages.apparence); app.nom_assistant = it.argument;
    proposer({ reglages: { apparence: app } }, t('conv.nom_resume', { nouveau: it.argument }));
    return repondre('conv.nom_propose', { nouveau: it.argument }, versValider);
  }
  if (it.id === 'expliquer_reglage') {
    if (!it.cle) return repondre('conv.reglage_inconnu');
    return repondre('conv.reglage_explique', { libelle: t(`champ.${it.cle}.libelle`), aide: t(`champ.${it.cle}.aide`) }, [['conv.ouvrir_reglage', () => aller(sectionDe(it.cle))]]);
  }
  if (it.id === 'aide') return repondre('conv.aide');
  const visuel = demandeVisuel(texte);
  if (visuel) return repondre(visuel.cle, visuel.vars || {}, visuel.boutons || []);
  return repondre('conv.inconnu');
}

function entrerDiscussion() {
  if (location.hash.length > 2) history.replaceState(null, '', location.pathname + location.search), dispatchEvent(new HashChangeEvent('hashchange'));
  versLeBas(false);
}
export function dessinerSuggestions() {
  const z = $('suggestions'); z.replaceChildren();
  for (const k of [1, 2, 3]) {
    const b = creer('button', 'bouton', t(`conv.suggestion.${k}`)); b.type = 'button';
    b.onclick = () => envoyer(t(`conv.suggestion.${k}`)); z.appendChild(b);
  }
}
export function envoyer(texte) {
  texte = String(texte || '').trim(); if (!texte) return;
  entrerDiscussion(); message(texte, true); traiter(texte);
}
export function installerConversation() {
  $('formulaire').addEventListener('submit', (e) => { e.preventDefault(); const v = $('champ').value; $('champ').value = ''; envoyer(v); });
  $('historique').onclick = () => { location.hash = '#/historique'; };
  $('vers-bas').onclick = () => versLeBas(true);
  addEventListener('keydown', (e) => {
    if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName) && $('couche').hidden && document.body.dataset.mode === 'accueil') { e.preventDefault(); versLeBas(true); }
  });
  // la sphère écoute quand le champ est actif
  $('champ').addEventListener('focus', () => sph()?.mettreEtat('ecoute'));
  $('champ').addEventListener('blur', () => sph()?.mettreEtat('veille'));
  // clavier de l'iPhone : le champ reste visible, la sphère n'est jamais recouverte (la zone de défilement suit
  // la hauteur visible ; le plateau est recalé par plateau.js)
  if (window.visualViewport) visualViewport.addEventListener('resize', () => { if (document.activeElement === $('champ')) $('champ').scrollIntoView({ block: 'nearest' }); });
  dessinerSuggestions();
}
