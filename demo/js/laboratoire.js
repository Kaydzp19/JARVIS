// Page LABORATOIRE : chaque carte change un réglage et compare avant (défaut) / après (ton choix).
// Les calculs sont dans labo_calculs.js (le vrai moteur, testé) ; ici, seulement l'affichage.

import * as LB from './labo_calculs.js';
import { jouerTout } from '../moteur/banc.js';
import { REGLAGES } from '../moteur/commun.js';
import { activerHorsLigne } from './hors_ligne.js';
import { LEVIERS as DP_LEVIERS, NOMS_LEVIERS as DP_NOMS } from '../moteur/depot.js';
import { habiller, phrase } from '../moteur/ton.js';

const NOMS_FIX = ['cours-photosynthese.pdf', 'cours-photosynthese-enregistrement.m4a', 'capture-schema-chloroplaste.png', 'photo-cahier-p1.jpg'];
let cacheFix = null;
async function fixturesDepot() {
  if (!cacheFix) {
    const lire = async (f) => (await fetch(`donnees/depot/${f}`)).json();
    cacheFix = { docs: await Promise.all(NOMS_FIX.map((n) => lire(`${n}.json`))), dico: await lire('dictionnaire_exemple.json'),
      questions: (await lire('questions.json')).questions };
  }
  return cacheFix;
}

const AV = '#8FA9C2', AP = '#FF8A3D', BL = '#4CC9FF', JA = '#FFD84A';
const $ = (id) => document.getElementById(id);
const fr = (x, d = 2) => Number(x).toFixed(d).replace('.', ',');
const CLE_AVIS = 'jarvis-labo-avis';
const CLE_REGLAGES = 'jarvis-labo-reglages';

function el(tag, classe, texte) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texte != null) e.textContent = texte;
  return e;
}
const lire = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const ecrire = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };

// ---- petits graphiques SVG (nombres seulement) ----
const NS = 'http://www.w3.org/2000/svg';
function svg(w, h) { const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', `0 0 ${w} ${h}`); s.setAttribute('role', 'img'); return s; }
function ajouter(s, tag, attrs, texte) {
  const e = document.createElementNS(NS, tag);
  Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v));
  if (texte != null) e.textContent = texte;
  s.appendChild(e); return e;
}
function lignes(series, { max, etiquette = '', bas = 'nuits', label = '' } = {}) {
  // Lisible (V3) : repère plus petit (300 de large) et texte à 16 → au moins 16 px à l'écran, même sur iPhone.
  const W = 300, H0 = 150, g = 44, T = 16, H = H0 + 22 * series.length, s = svg(W, H);
  s.setAttribute('aria-label', label);
  const n = Math.max(...series.map((x) => x.valeurs.length));
  const M = max ?? Math.max(1e-9, ...series.flatMap((x) => x.valeurs));
  for (let k = 0; k <= 2; k++) {
    const y = 14 + (H0 - 44) * k / 2;
    ajouter(s, 'line', { x1: g, x2: W - 6, y1: y, y2: y, stroke: 'rgba(143,169,194,.25)' });
    ajouter(s, 'text', { x: g - 6, y: y + 5, 'text-anchor': 'end', fill: '#C4DCEE', 'font-size': T, 'font-family': 'JetBrains Mono' }, fr(M * (1 - k / 2), M >= 10 ? 0 : 1));
  }
  series.forEach((x) => {
    const pts = x.valeurs.map((v, i) => `${g + (W - g - 6) * i / Math.max(1, n - 1)},${14 + (H0 - 44) * (1 - v / M)}`).join(' ');
    ajouter(s, 'polyline', { points: pts, fill: 'none', stroke: x.couleur, 'stroke-width': 3, 'stroke-dasharray': x.tirets ? '6 4' : '' });
  });
  ajouter(s, 'text', { x: W - 6, y: H0 - 10, 'text-anchor': 'end', fill: '#C4DCEE', 'font-size': T, 'font-family': 'JetBrains Mono' }, `${n} ${bas}`);
  series.forEach((x, i) => {                         // légende : une ligne par courbe
    const y = H0 + 8 + 22 * i;
    ajouter(s, 'rect', { x: g, y: y - 5, width: 16, height: 5, fill: x.couleur });
    ajouter(s, 'text', { x: g + 22, y, fill: '#F2FAFF', 'font-size': T, 'font-family': 'JetBrains Mono' }, x.nom + (etiquette ? ' ' + etiquette : ''));
  });
  return s;
}
function barres(groupes, { label = '', unite = '' } = {}) {
  const W = 300, H = 170, T = 16, s = svg(W, H);
  s.setAttribute('aria-label', label);
  const M = Math.max(1e-9, ...groupes.flatMap((gr) => gr.valeurs.map((v) => v.v)));
  const pas = (W - 20) / groupes.length;
  groupes.forEach((gr, i) => {
    const bw = (pas - 14) / gr.valeurs.length;
    gr.valeurs.forEach((v, j) => {
      const h = (H - 64) * v.v / M, x = 10 + i * pas + 7 + j * bw;
      ajouter(s, 'rect', { x, y: H - 30 - h, width: Math.max(2, bw - 3), height: Math.max(1, h), rx: 3, fill: v.c });
      ajouter(s, 'text', { x: x + bw / 2 - 1, y: H - 36 - h, 'text-anchor': 'middle', fill: '#F2FAFF', 'font-size': T, 'font-family': 'JetBrains Mono' }, fr(v.v, Number.isInteger(v.v) ? 0 : 1) + unite);
    });
    ajouter(s, 'text', { x: 10 + i * pas + pas / 2, y: H - 8, 'text-anchor': 'middle', fill: '#C4DCEE', 'font-size': T, 'font-family': 'JetBrains Mono' }, gr.nom);
  });
  return s;
}
const verdict = (html) => { const p = el('p', 'verdict'); html.forEach((x) => p.appendChild(typeof x === 'string' ? document.createTextNode(x) : x)); return p; };
const b = (t) => el('b', '', t);
function liste(titre, items, classe = '') {
  const d = el('div'); d.appendChild(el('h3', classe, titre));
  const o = el('ol'); items.forEach((t) => o.appendChild(el('li', '', t))); d.appendChild(o); return d;
}
function deux(a, c) { const d = el('div', 'deux'); d.appendChild(a); d.appendChild(c); return d; }

// ---- les cartes ----
const CARTES = [
  { id: 'ton', titre: 'Ton de JARVIS', explique: 'Vouvoiement façon majordome d’Iron Man (« Monsieur », pince-sans-rire, court) ou tutoiement sobre. Gardé dans ce navigateur.',
    ctrl: [{ cle: '__ton', type: 'select', nom: 'ton', valeurs: [['monsieur', 'Monsieur (vouvoiement)'], ['tutoiement', 'tutoiement sobre']] }],
    rendre(d, r) {
      const t = r.__ton || 'monsieur';
      try { localStorage.setItem('jarvis-ton', t); } catch (e) { /* sans stockage */ }
      const ex = ['Tu peux ouvrir la note toi-même.', 'J’ai retenu 3 notes dans « Atelier ».'];
      return [deux(liste('avant (Monsieur)', ex.map((x) => habiller(x, 'monsieur')).concat([phrase('bonjour', 'monsieur', 'a')])),
        liste('après (ton choix)', ex.map((x) => habiller(x, t)).concat([phrase('bonjour', t, 'a')]), 'ap'))];
    } },
  { id: 'epinglage', titre: 'Épinglage', explique: 'Les 5 synapses les plus fortes sont épinglées : elles ne s’oublient jamais. 90 nuits sans aucun usage.',
    ctrl: [{ cle: 'epinglage', type: 'bool', nom: 'épinglage actif' }],
    rendre(d, r) {
      const x = LB.epinglage(d, r);
      return [lignes([{ nom: 'avant', couleur: AV, valeurs: x.avant.actives }, { nom: 'après', couleur: AP, valeurs: x.apres.actives, tirets: true }], { label: 'synapses actives sur 90 nuits', etiquette: '(actives)' }),
        verdict(['Après 90 nuits, poids moyen des 5 épinglées : ', b(fr(x.apres.epinglees.reduce((s, v) => s + v, 0) / 5)), ' (sans épinglage : ', fr(x.avant.epinglees.reduce((s, v) => s + v, 0) / 5), ').'])];
    } },
  { id: 'sens', titre: 'Renforcement à sens unique ou double', explique: 'Deux notes servent ensemble tous les 3 jours pendant 30 jours. Le lien retour (b → a) est-il renforcé aussi ?',
    ctrl: [{ cle: 'deux_sens', type: 'bool', nom: 'renforcer dans les deux sens' }],
    rendre(d, r) {
      const x = LB.sens(d, r);
      return [lignes([{ nom: 'aller', couleur: BL, valeurs: x.apres.aller }, { nom: 'retour avant', couleur: AV, valeurs: x.avant.retour }, { nom: 'retour après', couleur: AP, valeurs: x.apres.retour, tirets: true }], { max: 1, bas: 'jours', label: 'poids des synapses aller et retour' }),
        verdict(['Poids du lien retour au jour 30 : ', b(fr(x.apres.retour[29])), ' (réglage actuel : ', fr(x.avant.retour[29]), ').'])];
    } },
  { id: 'oubli', titre: 'Oubli par nuit', explique: 'Sans usage pendant 90 nuits, combien de synapses restent actives ? (archivage sous 0,05)',
    ctrl: [{ cle: 'oubli', type: 'select', nom: 'oubli', valeurs: [[0.01, '1 %'], [0.02, '2 %'], [0.03, '3 %']] }],
    rendre(d, r) {
      const x = LB.oubli(d, r);
      return [lignes([{ nom: '2 %', couleur: AV, valeurs: x.avant }, { nom: `${fr(r.oubli * 100, 0)} %`, couleur: AP, valeurs: x.apres, tirets: true }], { label: 'synapses actives selon l’oubli' }),
        verdict(['Au jour 90 : ', b(String(x.apres[89])), ' synapses actives (', String(x.avant[89]), ' à 2 %).'])];
    } },
  { id: 'reve', titre: 'Le rêve : idées du matin', explique: 'Une idée par projet (3 le matin) ou une seule idée au total ; nombre de candidates par projet.',
    ctrl: [{ cle: 'une_idee_par_projet', type: 'bool', nom: 'une idée par projet' }, { cle: 'nb_candidates', type: 'select', nom: 'candidates', valeurs: [[3, '3'], [5, '5'], [10, '10']] }],
    rendre(d, r) {
      const x = LB.reve(d, r);
      return [barres([{ nom: 'candidates', valeurs: [{ v: x.avant.candidates, c: AV }, { v: x.apres.candidates, c: AP }] },
        { nom: 'idées gardées', valeurs: [{ v: x.avant.idees.length, c: AV }, { v: x.apres.idees.length, c: AP }] }], { label: 'candidates et idées' }),
        deux(liste('avant', x.avant.idees.map((i) => `${i.projet} · ${i.idee}`)), liste('après', x.apres.idees.map((i) => `${i.projet} · ${i.idee}`), 'ap'))];
    } },
  { id: 'amygdale', titre: 'Amygdale (importance)', explique: 'L’importance (0 à 1) pèse dans la recherche et ralentit l’oubli. Change ses facteurs et regarde la question « Quel prix pour une tasse ? ».',
    ctrl: [{ cle: 'amygdale', type: 'bool', nom: 'amygdale active' }, { cle: 'facteur_urgence', type: 'range', nom: 'urgence', min: 0, max: 3, pas: 0.5 },
      { cle: 'facteur_echeance', type: 'range', nom: 'échéance', min: 0, max: 3, pas: 0.5 }, { cle: 'facteur_enjeu', type: 'range', nom: 'enjeu', min: 0, max: 3, pas: 0.5 }],
    rendre(d, r) {
      const x = LB.amygdale(d, r);
      return [deux(liste('notes retenues · avant', x.avant.retenues), liste('notes retenues · après', x.apres.retenues, 'ap')),
        deux(liste('plus importantes · avant', x.avant.top.map((t) => `${t.titre} (${fr(t.score)})`)), liste('après', x.apres.top.map((t) => `${t.titre} (${fr(t.score)})`), 'ap'))];
    } },
  { id: 'thalamus', titre: 'Sévérité du thalamus', explique: '12 éléments fictifs arrivent (mails, articles, une conversation). Plus le thalamus est sévère, plus il ignore.',
    ctrl: [{ cle: 'severite_thalamus', type: 'range', nom: 'sévérité', min: 0, max: 1, pas: 0.25 }],
    rendre(d, r) {
      const x = LB.thalamus(d, r), V = ['ignorer', 'archiver', 'quarantaine', 'transmettre'], C = [AV, '#B08CFF', JA, BL];
      const t = el('table'); const h = el('tr'); ['élément', 'avant', 'après'].forEach((c) => h.appendChild(el('th', '', c))); t.appendChild(h);
      x.apres.details.forEach((e, i) => { const l = el('tr'); l.appendChild(el('td', '', e.titre)); l.appendChild(el('td', '', x.avant.details[i].verdict)); l.appendChild(el('td', '', e.verdict)); t.appendChild(l); });
      return [barres(V.map((v, i) => ({ nom: v, valeurs: [{ v: x.avant.compte[v], c: AV }, { v: x.apres.compte[v], c: C[i] }] })), { label: 'verdicts du thalamus' }), t];
    } },
  { id: 'memoire', titre: 'Mémoire de travail', explique: 'Une conversation qui jongle avec 2 à 7 sujets. Combien de rappels réussis selon la capacité (3 / 5 / 9) et le déclin ?',
    ctrl: [{ cle: 'memoire_capacite', type: 'select', nom: 'capacité', valeurs: [[3, '3'], [5, '5'], [9, '9']] }, { cle: 'memoire_declin', type: 'range', nom: 'déclin', min: 0.5, max: 0.95, pas: 0.05 }],
    rendre(d, r) {
      const x = LB.memoire(r);
      return [barres(x.capacites.map((c, i) => ({ nom: `capacité ${c.capacite}`, valeurs: [{ v: x.defaut[i].reussis, c: AV }, { v: c.reussis, c: c.capacite === r.memoire_capacite ? AP : '#B36A3A' }] })), { label: 'rappels réussis' }),
        verdict(['Avec ton réglage : ', b(`${x.resultat.reussis} / ${x.resultat.rappels}`), ' rappels réussis. À un déclin de 0,7, une capacité au-delà de 5 n’apporte presque rien.'])];
    } },
  { id: 'routeur', titre: 'Routeur : apprentissage et coût', explique: '30 jours de questions (comparaisons difficiles, grosses rédactions). Coût cumulé de l’API et nombre d’escalades.', lourd: true,
    ctrl: [{ cle: 'apprentissage_routeur', type: 'bool', nom: 'apprend de ses résultats' }, { cle: 'seuil_escalade', type: 'range', nom: 'seuil de confiance', min: 0.5, max: 0.9, pas: 0.1 }],
    rendre(d, r) {
      const x = LB.routeur(d, r);
      return [lignes([{ nom: 'coût avant', couleur: AV, valeurs: x.avant.cumul }, { nom: 'coût après', couleur: AP, valeurs: x.apres.cumul, tirets: true }], { bas: 'jours', label: 'coût cumulé en euros' }),
        lignes([{ nom: 'escalades avant', couleur: AV, valeurs: x.avant.escalades }, { nom: 'après', couleur: AP, valeurs: x.apres.escalades, tirets: true }], { bas: 'jours', label: 'escalades cumulées' }),
        verdict(['Sur 30 jours : ', b(fr(x.apres.total) + ' €'), ` et ${x.apres.escalades[29]} escalades (réglage actuel : ${fr(x.avant.total)} €, ${x.avant.escalades[29]} escalades).`])];
    } },
  { id: 'autonomie', titre: 'Les 4 niveaux d’autonomie', explique: 'Ce que la garde d’écriture décide pour chaque geste d’un agent. Une note de Kayd n’est JAMAIS modifiée par un agent.',
    ctrl: [{ cle: 'autonomie', type: 'select', nom: 'ton niveau', valeurs: [[1, '1'], [2, '2'], [3, '3'], [4, '4']] }],
    rendre(d, r) {
      const t = el('table'), h = el('tr');
      ['geste', '1', '2', '3', '4'].forEach((c) => h.appendChild(el('th', '', c === String(r.autonomie) ? `[[>]] ${c}` : c))); t.appendChild(h);
      LB.autonomie(r).forEach((l) => { const tr = el('tr'); tr.appendChild(el('td', '', l.nom)); l.niveaux.forEach((n) => tr.appendChild(el('td', n, n.replace('_', ' ')))); t.appendChild(tr); });
      return [t, verdict(['vert : écrit · bleu : écrit puis revu le matin · ', b('jaune : proposé à Kayd')])];
    } },
  { id: 'etancheite', titre: 'Preuve : projets scellés', explique: 'La vue croisée est en lecture seule, pour Kayd et l’orchestrateur seulement. Aucune synapse ne relie deux projets, même si on écrit un lien vers un autre projet.',
    ctrl: [],
    rendre(d) {
      const x = LB.etancheite(d);
      return [verdict(['Synapses entre projets : ', b(String(x.entre_projets)), ` sur ${x.total}.`]),
        verdict([`Piège : un lien [[${x.lien_piege.vers}]] écrit dans « ${x.lien_piege.de} » (Atelier → Coach) crée `, b(String(x.lien_piege.synapses_creees)), ' synapse.'])];
    } },
  { id: 'routines', titre: 'Cervelet : seuil de routine', explique: 'Une action réussie N fois de suite est proposée comme routine (toujours à valider).',
    ctrl: [{ cle: 'seuil_routine', type: 'select', nom: 'seuil', valeurs: [[2, '2'], [3, '3'], [4, '4'], [5, '5']] }],
    rendre(d, r) {
      const x = LB.routines(r), t = el('table'), h = el('tr');
      ['seuil', 'routines proposées'].forEach((c) => h.appendChild(el('th', '', c))); t.appendChild(h);
      x.forEach((l) => { const tr = el('tr'); tr.appendChild(el('td', l.seuil === r.seuil_routine ? 'proposer' : '', (l.seuil === r.seuil_routine ? '[[>]] ' : '') + l.seuil)); tr.appendChild(el('td', '', l.routines.join(', ') || '—')); t.appendChild(tr); });
      return [t];
    } },
  { id: 'jour30', titre: 'Jour 30', explique: 'Trente nuits d’affilée avec un usage quotidien simulé, avec tes réglages. Avant = aujourd’hui.', lourd: true,
    ctrl: [],
    rendre(d, r) {
      const x = LB.jour30(d, r);
      return [lignes([{ nom: 'actives', couleur: BL, valeurs: x.historique.map((h) => h.actives) }], { label: 'synapses actives sur 30 nuits' }),
        barres([{ nom: 'actives', valeurs: [{ v: x.avant.actives, c: AV }, { v: x.apres.actives, c: AP }] }, { nom: 'archivées', valeurs: [{ v: x.avant.archivees, c: AV }, { v: x.apres.archivees, c: AP }] },
          { nom: 'fortes ≥ 0,5', valeurs: [{ v: x.avant.fortes, c: AV }, { v: x.apres.fortes, c: AP }] }], { label: 'avant et après 30 nuits' })];
    } },
  { id: 'digestion', titre: 'Digestion du contexte (7 étapes)', lourd: true,
    explique: '200 conversations fictives, 15 questions à réponse connue. Bonnes réponses après chaque étape ; une étape sans gain est « inutile pour l’instant ».',
    ctrl: [['dig_porte', 'porte d’entrée'], ['dig_atomiser', 'atomisation'], ['dig_associer', 'association'], ['dig_consolider', 'consolidation'],
      ['dig_abstraire', 'abstraction'], ['dig_reconsolider', 'reconsolidation'], ['dig_reflexion', 'réflexion de jour']].map(([cle, nom]) => ({ cle, type: 'bool', nom })),
    async rendre(d, r) {
      const lot = await (await fetch('donnees/conversations.json')).json();
      const x = LB.digestion(d, lot, r);
      const t = el('table'), h = el('tr');
      ['étape', 'avant', 'après', 'notes après'].forEach((c) => h.appendChild(el('th', '', c))); t.appendChild(h);
      x.apres.forEach((e, i) => { const tr = el('tr'); tr.appendChild(el('td', e.inutile ? 'ko' : '', e.nom + (e.inutile ? ' · inutile pour l’instant' : '')));
        tr.appendChild(el('td', '', `${x.avant[i].justes}/15`)); tr.appendChild(el('td', 'proposer', `${e.justes}/15`)); tr.appendChild(el('td', '', String(e.stats.notes))); t.appendChild(tr); });
      return [barres(x.apres.map((e, i) => ({ nom: e.etape === 'brut' ? 'brut' : e.etape.replace('dig_', ''), valeurs: [{ v: x.avant[i].justes, c: AV }, { v: e.justes, c: AP }] })), { label: 'bonnes réponses par étape' }),
        t, verdict(['Réflexion de jour (après 15 min d’inactivité) : ', b(x.reflexion ? x.reflexion.idee : 'aucune idée au-dessus du seuil'),
          `. Reconsolidation : ${x.reconsolider} note(s) anciennes à revérifier si on les rappelle.`])];
    } },
  { id: 'oubli_courbe', titre: 'Oubli fixe ou en courbe', explique: '12 synapses réactivées tous les 3 jours pendant 30 jours, puis plus rien. En courbe, chaque réactivation espacée les rend plus stables : elles s’oublient moins vite.',
    ctrl: [{ cle: 'oubli_en_courbe', type: 'bool', nom: 'oubli en courbe' }, { cle: 'espacement_min', type: 'select', nom: 'espacement', valeurs: [[1, '1 nuit'], [2, '2 nuits'], [3, '3 nuits']] }],
    rendre(d, r) {
      const x = LB.oubliCourbe(d, r);
      return [lignes([{ nom: 'fixe', couleur: AV, valeurs: x.fixe }, { nom: 'en courbe', couleur: AP, valeurs: x.courbe, tirets: true }], { label: 'poids moyen des synapses', etiquette: '' }),
        verdict(['Poids moyen au jour 90 : ', b(fr(x.courbe[89])), ' en courbe, ', fr(x.fixe[89]), ' fixe. Réglage actuel : ', b(x.choisi ? 'en courbe' : 'fixe'), '.'])];
    } },
  { id: 'lecture', titre: 'Lecture du manuscrit : les 7 leviers', lourd: true,
    explique: '4 documents fictifs à vérité connue (dont une page manuscrite). Taux d’erreur, erreurs SILENCIEUSES (les pires) et passages [[!]], avec tous les leviers, sans chacun, sans aucun.',
    ctrl: DP_LEVIERS.map((k) => ({ cle: k, type: 'bool', nom: DP_NOMS[k] })).concat([{ cle: '__accord_biologie', type: 'bool', nom: 'accord « modèle plus fort » pour la Biologie' }]),
    async rendre(d, r) {
      const { docs, dico } = await fixturesDepot();
      const x = LB.lecture(docs, dico, r, !!r.__accord_biologie);
      const t = el('table'), h = el('tr');
      ['réglage', 'erreurs (page manuscrite)', 'silencieuses', '[[!]]', 'zones envoyées'].forEach((c) => h.appendChild(el('th', '', c))); t.appendChild(h);
      [{ nom: '[[>]] ton réglage', ...x.choisi }].concat(x.lignes).forEach((l) => {
        const tr = el('tr'), p = l.photo;
        tr.appendChild(el('td', l.nom.startsWith('[[>]]') ? 'proposer' : '', l.nom));
        tr.appendChild(el('td', '', `${p.erreurs}/${p.mots} (${fr(100 * p.taux_erreur, 0)} %)`));
        tr.appendChild(el('td', p.silencieuses ? 'ko' : 'ok', String(p.silencieuses)));
        tr.appendChild(el('td', '', `${p.incertains} (${fr(100 * p.taux_incertains, 0)} %)`));
        tr.appendChild(el('td', '', String(p.cloud)));
        t.appendChild(tr);
      });
      return [barres(x.lignes.slice(0, 2).concat([{ nom: 'ton réglage', ...x.choisi }]).map((l, i) => ({ nom: l.nom.replace('les 7 leviers', '7 leviers'),
        valeurs: [{ v: l.photo.erreurs, c: i === 2 ? AP : AV }, { v: l.photo.silencieuses, c: JA }] })), { label: 'erreurs et erreurs silencieuses' }),
        t, verdict(['Objectif : ', b('zéro erreur silencieuse'), '. Un passage [[!]] n’est pas une faute : tu le tranches en un clic dans la Relecture. Lecteurs FAUX, calibrés à la main : les vrais chiffres viendront du PC (JOUR1_REVISIONS.md).'])];
    } },
  { id: 'pipeline', titre: 'Dépôt de documents : les étapes', lourd: true,
    explique: 'Original, transcription, restructuration, contrôle de couverture, intégration au cerveau. 10 questions à réponse connue sur le cours fictif.',
    ctrl: [{ cle: 'dep_restructurer', type: 'bool', nom: 'restructurer' }, { cle: 'dep_couverture', type: 'bool', nom: 'contrôle de couverture' },
      { cle: 'dep_integrer', type: 'bool', nom: 'intégrer au cerveau' }, { cle: 'validation_auto', type: 'bool', nom: 'validation auto si zéro [[!]]' }],
    async rendre(d, r) {
      const { docs, dico, questions } = await fixturesDepot();
      const x = LB.pipeline(d, docs, dico, questions, r);
      const t = el('table'), h = el('tr');
      ['document', 'couverture', '[[!]]', 'restructuré', 'statut'].forEach((c) => h.appendChild(el('th', '', c))); t.appendChild(h);
      x.documents.forEach((l) => { const tr = el('tr');
        [l.nom, l.couverture == null ? 'non contrôlée' : `${fr(100 * l.couverture, 0)} %`, String(l.incertains), l.restructure ? 'oui' : 'non', l.statut]
          .forEach((v, i) => tr.appendChild(el('td', i === 1 && l.couverture === 1 ? 'ok' : '', v))); t.appendChild(tr); });
      return [barres([{ nom: 'questions justes', valeurs: [{ v: x.questions.avant, c: AV }, { v: x.questions.apres, c: AP }] }], { label: 'questions avant et après' }),
        t, verdict(['Questions sur le cours : ', b(`${x.questions.avant}/10 avant`), ' → ', b(`${x.questions.apres}/10 après`), '. La couverture doit rester à 100 % : rien ne se perd.'])];
    } },
  { id: 'revisions', titre: 'Révisions actives', explique: 'Cartes tirées des fiches restructurées et répétition espacée (stabilité × 2,5 à chaque réussite). Active-le : la question « Qu’est-ce que je révise aujourd’hui ? » marche alors dans la démo.',
    ctrl: [{ cle: 'revisions_actives', type: 'bool', nom: 'révisions actives' }], lourd: true,
    async rendre(d, r) {
      const { docs, dico } = await fixturesDepot();
      const x = LB.revisions(docs, dico);
      const o = el('ol'); x.cartes.slice(0, 6).forEach((c) => o.appendChild(el('li', '', `${c.question} → ${c.reponse}`)));
      return [verdict([b(r.revisions_actives ? 'Activées' : 'Désactivées (par défaut)'), ` · ${x.cartes.length} cartes · révisions aux jours ${x.calendrier.join(', ')} si tout est réussi.`]), o];
    } },
  { id: 'banc', titre: 'Banc d’essai : 30 scénarios', explique: 'Les 30 scénarios du banc (les mêmes qu’en Python), joués ici, dans ton navigateur.', lourd: true, ctrl: [],
    async rendre() {
      const banc = await (await fetch('banc/scenarios.json')).json();
      const res = jouerTout(banc), ok = Object.values(res).filter((e) => !e.length).length;
      const o = el('ol');
      banc.scenarios.forEach((s) => { const li = el('li', res[s.id].length ? 'ko' : 'ok', `${res[s.id].length ? '[[non]]' : '[[ok]]'} ${s.titre}`); o.appendChild(li); });
      return [verdict([b(`${ok} / ${banc.scenarios.length}`), ' scénarios réussis.']), o];
    } },
];

// ---- état des réglages et rendu ----
let reglages = { ...REGLAGES };
try { reglages = { ...REGLAGES, ...JSON.parse(lire(CLE_REGLAGES) || '{}') }; } catch (e) { /* défaut */ }

function controle(c, carte) {
  const l = el('label');
  l.appendChild(document.createTextNode(c.nom));
  let i;
  if (c.type === 'bool') { i = el('input'); i.type = 'checkbox'; i.checked = !!reglages[c.cle]; }
  else if (c.type === 'range') { i = el('input'); i.type = 'range'; i.min = c.min; i.max = c.max; i.step = c.pas; i.value = reglages[c.cle]; }
  else { i = el('select'); c.valeurs.forEach(([v, t]) => { const o = el('option', '', t); o.value = v; if (String(v) === String(reglages[c.cle] ?? '')) o.selected = true; i.appendChild(o); }); }
  i.id = `r-${carte.id}-${c.cle}`; i.setAttribute('aria-label', c.nom);
  const val = c.type === 'range' ? el('b', '', fr(reglages[c.cle], 2)) : null;
  i.addEventListener('change', () => {
    reglages[c.cle] = c.type === 'bool' ? i.checked : (isNaN(Number(i.value)) ? i.value : Number(i.value));
    if (val) val.textContent = fr(reglages[c.cle], 2);
    ecrire(CLE_REGLAGES, JSON.stringify(Object.fromEntries(Object.entries(LB.exporter(reglages).modifies).filter(([k]) => !k.startsWith('__')))));
    ecrire('jarvis-labo-consentement', JSON.stringify({ Biologie: !!reglages.__accord_biologie }));
    rendre(carte);
  });
  if (c.type === 'range') i.addEventListener('input', () => { val.textContent = fr(Number(i.value), 2); });
  l.appendChild(i); if (val) l.appendChild(val);
  return l;
}

let donnees = null;
const sorties = new Map();
async function rendre(carte) {
  const s = sorties.get(carte.id);
  s.textContent = '';
  s.appendChild(el('p', 'verdict', 'Calcul…'));
  await new Promise((r) => setTimeout(r, 20));
  try {
    const morceaux = await carte.rendre(donnees, { ...reglages });
    s.textContent = '';
    morceaux.forEach((m) => s.appendChild(m));
  } catch (e) { s.textContent = 'Erreur : ' + e.message; console.warn(e); }
}

async function demarrer() {
  donnees = await (await fetch('donnees/demo.json')).json();
  const labo = $('labo');
  labo.textContent = '';
  for (const c of CARTES) {
    const a = el('article', 'carte'); a.id = 'carte-' + c.id;
    const h = el('h2'); h.appendChild(b(c.titre)); a.appendChild(h);
    a.appendChild(el('p', 'explique', c.explique));
    if (c.ctrl.length) { const k = el('div', 'ctrl'); c.ctrl.forEach((x) => k.appendChild(controle(x, c))); a.appendChild(k); }
    const s = el('div', 'sortie'); sorties.set(c.id, s); a.appendChild(s);
    if (c.lourd) {
      const bt = el('button', 'lancer', 'Lancer le calcul'); bt.type = 'button';
      bt.addEventListener('click', () => rendre(c)); s.appendChild(bt);
    }
    labo.appendChild(a);
  }
  for (const c of CARTES) if (!c.lourd) await rendre(c);
  window.__LABO = { pret: true, reglages: () => ({ ...reglages }), rendre: (id) => rendre(CARTES.find((c) => c.id === id)) };
}

function telecharger(nom, type, texte) {
  const a = el('a'); a.href = URL.createObjectURL(new Blob([texte], { type })); a.download = nom;
  document.body.appendChild(a); a.click(); a.remove();
}
$('exporter').addEventListener('click', () => telecharger('jarvis-reglages.json', 'application/json', JSON.stringify(LB.exporter(reglages), null, 2)));
$('reinitialiser').addEventListener('click', () => { reglages = { ...REGLAGES }; ecrire(CLE_REGLAGES, '{}'); demarrer(); });
const avis = $('avis');
avis.value = lire(CLE_AVIS) || '';
avis.addEventListener('input', () => { $('avis-etat').textContent = ecrire(CLE_AVIS, avis.value) ? 'enregistré dans ce navigateur' : 'stockage indisponible'; });
$('avis-exporter').addEventListener('click', () => {
  const modifies = LB.exporter(reglages).modifies;
  const md = `# Avis sur le laboratoire JARVIS\n\n_Exporté le ${new Date().toLocaleDateString('fr-FR')}_\n\n## Ce qui me manque\n\n${avis.value || '(rien)'}\n\n## Réglages choisis\n\n`
    + (Object.keys(modifies).length ? Object.entries(modifies).map(([k, v]) => `- \`${k}\` : ${v} (défaut ${REGLAGES[k]})`).join('\n') : '- aucun changement') + '\n';
  telecharger('jarvis-avis.md', 'text/markdown', md);
});
activerHorsLigne();
demarrer().catch((e) => { $('labo').textContent = 'Démarrage impossible : ' + e.message; });
