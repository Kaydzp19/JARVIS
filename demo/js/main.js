// Point d'entrée de l'interface « sphère » : relie la source de données, la sphère,
// la conversation, le tableau de bord, l'éditeur et les hologrammes.
// L'interface ne décide rien : elle envoie la question, montre la trace et affiche
// ce que JARVIS a écrit (événements d'affichage). Les décisions restent à Kayd.

import { $, el, heureMinute } from './outils.js';
import { habiller } from '../moteur/ton.js';
const tonChoisi = () => { try { return localStorage.getItem('jarvis-ton') || 'monsieur'; } catch (e) { return 'monsieur'; } };
import { choisirSource, routerReel } from './donnees.js';
import { projetDemande, router as routerDemo } from './donnees_demo.js';
import { projetDemande as projetMoteur, router as routerMoteur } from './source_moteur.js';
import { SCENARIOS } from './scenarios.js';
import { installerRegions } from './regions_vue.js';
import { activerHorsLigne } from './hors_ligne.js';
import { creerSphere } from './sphere.js';
import { creerConversation } from './conversation.js';
import { creerParole } from './parole.js';
import { creerFormulaireTache } from './formulaire_tache.js';
import { creerTableau } from './tableau.js';
import { creerEditeur } from './editeur.js';
import { creerHologrammes } from './widgets/hologramme.js';

const SUGGESTIONS_DEMO = ['Que sais-tu du projet A ?', 'Où en sont mes projets ?', 'Mes tâches de demain', 'État de mon Mac',
  'Météo à Paris', 'Résumé de la nuit', 'Graphique de mes dépenses', 'Simule une nuit', 'Ouvre ma note sensible'];
const SUGGESTIONS_MOTEUR = ['Quel prix pour une tasse ?', 'Où en sont tous mes projets ?', 'État du système', 'Dépense IA',
  'Progression des projets', 'Carte des régions', 'Mémoire de travail', 'Simule une nuit', 'Ouvre ma note sensible'];
const SUGGESTIONS_REELLES = ['Que sais-tu de ce projet ?', 'Où en sont mes projets ?', 'Planification', 'Mes tâches de demain',
  'État de ma machine', 'Météo', 'Résumé de la nuit', 'Graphique de mes dépenses'];
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

function horloge() {
  const d = new Date();
  $('horloge').textContent = d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }).replace('.', '') + ' · ' + heureMinute(d);
}

/** L'onde en bas de la sphère : elle suit l'intensité de parole (immobile au repos). */
function onde(parole) {
  const svg = $('onde'), barres = [];
  for (let i = 0; i < 34; i++) {
    const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    r.setAttribute('x', i * 6); r.setAttribute('width', 3); r.setAttribute('rx', 1.5); r.setAttribute('y', 8); r.setAttribute('height', 2);
    svg.appendChild(r); barres.push(r);
  }
  let graine = 1;
  const dessiner = (v) => {
    barres.forEach((r, i) => {
      const h = v > 0.004 ? 2 + 14 * v * (0.35 + 0.65 * Math.abs(Math.sin(graine * 1.7 + i * 0.9))) : 2;
      r.setAttribute('height', h); r.setAttribute('y', 9 - h / 2);
    });
  };
  parole.abonner((e) => {
    if (e.type === 'impulsion') graine++;
    dessiner(parole.valeur);
  });
}

/** Sans WebGL : message clair et liste des notes (titres seulement). */
function sansWebGL(donnees) {
  const b = $('sansgl');
  b.hidden = false;
  b.appendChild(el('h3', '', 'WebGL n’est pas disponible dans ce navigateur : la sphère 3D ne peut pas s’afficher.'));
  b.appendChild(el('p', '', 'Utilise un Chrome ou un Safari récent. En attendant, voici tes notes (titres seulement) :'));
  donnees.projets.forEach((p) => {
    b.appendChild(el('h4', '', `${p.nom} · ${p.neurones.length} notes`));
    const u = el('ul');
    p.neurones.slice(0, 200).forEach((n) => u.appendChild(el('li', '', n.titre + (n.sensible ? ' (sensible)' : ''))));
    b.appendChild(u);
  });
  $('legende').hidden = true;
}

async function demarrer() {
  const page = document.body.dataset.page || 'interface';
  // data-mode="demo-en-ligne" : site statique (Vercel), sans serveur : démo dans le navigateur.
  // Hors de ton Mac (Vercel, fichier ouvert hors ligne…) : pas de serveur, démo dans le navigateur.
  const enLigne = document.body.dataset.mode === 'demo-en-ligne'
    || !['127.0.0.1', 'localhost'].includes(location.hostname);
  const source = await choisirSource({ forcerDemo: page === 'catalogue' || enLigne, ancienne: page === 'catalogue' });
  if (enLigne) source.repli = source.moteur
    ? 'Démo en ligne : trois projets FICTIFS (Atelier, Veille, Coach), le vrai moteur de JARVIS calculé dans ton navigateur. Rien n’est enregistré. '
      + 'Pose une question, ou lance un scénario (panneau « Scénarios »).'
    : 'Démo en ligne : données fictives, calculées dans ton navigateur. Rien n’est enregistré. Pose une question, ou essaie « Simule une nuit ».';
  let donnees = await source.sphere();
  const demo = source.mode === 'demo' || !!donnees.demo;
  activerHorsLigne(source.mode === 'demo');
  $('badge-demo').hidden = !demo;
  if (source.mode === 'reel') source.peutSimulerNuit = donnees.projets.some((p) => p.demo);
  horloge(); setInterval(horloge, 20000);

  // Source UNIQUE d'intensité de parole (0 à 1) : sphère, onde et état la lisent.
  const parole = creerParole();
  onde(parole);
  const annoncer = (t) => { $('annonce').textContent = t; };
  const compteur = (c) => { $('compteur').textContent = `${c.neurones} neurones · ${c.synapses} synapses · ${c.archivees} archivées`; };

  const sphere = creerSphere($('scene'), { auChangement: compteur, annoncer });
  if (sphere) {
    sphere.S.ecrirePhase = (t) => { $('phase').textContent = t; };
    sphere.charger(donnees);
  } else sansWebGL(donnees);
  if (!donnees.projets.length) {
    $('vide').hidden = false;
    $('vide').innerHTML = 'Aucun projet pour l’instant.<br>Crée les projets de démonstration avec <code>python3 jarvis.py demo</code>, '
      + 'ou ouvre la démo fictive : <a href="?demo=1" style="color:#4CC9FF">?demo=1</a>.';
  }
  if (sphere) sphere.brancherParole(parole);
  const voix = { ecouter(o) { if (sphere) sphere.ecouter(o); } };

  // Choix du projet interrogé (un projet à la fois ; « tous » = lecture seule).
  const choix = $('projet');
  donnees.projets.forEach((p) => { const o = el('option', '', p.nom + (p.sensible ? ' (sensible)' : '')); o.value = p.nom; choix.appendChild(o); });
  const tous = el('option', '', 'Tous les projets · lecture seule'); tous.value = '*'; choix.appendChild(tous);

  let conv, holo = null, editeur;
  const message = (t) => conv && conv.dire(t);

  async function synchroniserAlertes() {
    const liste = await tableau.aValider();
    if (!sphere) return;
    let props = liste;
    if (source.mode === 'reel') {
      try {
        const d = await source.sphere();
        const notes = new Map();
        d.projets.forEach((p) => p.propositions.forEach((x) => notes.set(p.nom + ':' + x.id, x.notes)));
        props = liste.map((x) => ({ ...x, notes: notes.get(x.projet + ':' + x.id) || [] }));
      } catch (e) { /* on garde la liste sans notes */ }
    }
    // Sphère propre au repos : seules les propositions nées pendant la session sont en jaune.
    sphere.synchroniserAlertes(props.filter((p) => p.jaune !== false));
  }
  const tableau = creerTableau({
    source,
    async surDecision(p, oui) {
      try {
        await source.decider(p.projet, p.id, oui);
        conv.outil(`garde_écriture · ${oui ? 'validée' : 'refusée'} : ${p.titre}`, 'décision de Kayd, journalisée');
      } catch (e) { conv.outil('garde_écriture · erreur', e.message); }
      await synchroniserAlertes();
      tableau.journal();
    },
    surPlanif: (t) => ouvrirPlanification(t.projet),
    surRappel: (t) => {
      conv.outil(`rappel · ${t.titre}`, `${t.heure} · ${t.projet}${t.note_titre ? ' · note : ' + t.note_titre : ''}`);
      annoncer(`Rappel : ${t.titre} à ${t.heure}.`);
      if (t.note_id && sphere) sphere.allumer(t.projet, t.note_id);
    },
  });

  editeur = creerEditeur({ source, surMessage: message });

  // ---- Planification : la fiche de tâche (actions humaines), l'hologramme ----
  const notesParProjet = Object.fromEntries(donnees.projets.map((p) => [p.nom, p.neurones.map((n) => ({ id: n.id, titre: n.titre }))]));
  async function rafraichirPlanification() {
    const ev = holo && holo.courant;
    if (ev && ev.scene === 'planification') {
      try { const r = await source.action(ev.id, 'rafraichir', {}); if (r.type === 'mise_a_jour') holo.appliquer(r.affichage); } catch (e) { /* rien */ }
    }
    tableau.planif(); tableau.journal();
  }
  const formulaire = creerFormulaireTache({
    source, projets: donnees.projets.map((p) => p.nom), notesDe: (p) => notesParProjet[p] || [], annoncer,
    async apres({ action, projet, resultat }) {
      const quoi = { creer: 'créée', modifier: 'modifiée', supprimer: 'supprimée', terminer: resultat && resultat.statut }[action];
      conv.outil(`taches.${action}(projet="${projet}")`, `action de Kayd : tâche ${quoi}${resultat && resultat.prochaine ? ', prochaine le ' + resultat.prochaine : ''} · journalisée`);
      await rafraichirPlanification();
    },
  });
  async function ouvrirPlanification(projet) {
    if (!holo) return;
    const telephone = window.matchMedia && window.matchMedia('(max-width: 560px)').matches;
    try { afficher(await source.ouvrirPlanification(projet || choix.value || '*', undefined, telephone ? 'liste' : 'semaine')); } catch (e) { conv.outil('planification · erreur', e.message); }
    // Sur téléphone, la sphère (et l'hologramme) est en haut de la page : on y remonte.
    if (window.matchMedia && window.matchMedia('(max-width: 900px)').matches) {
      $('centre').scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  }
  $('planif-ouvrir').addEventListener('click', () => ouvrirPlanification(choix.value));
  $('planif-ajouter').addEventListener('click', () => {
    const projet = choix.value === '*' ? (donnees.projets[0] || {}).nom : choix.value;
    if (projet) formulaire.ouvrir({ projet });
  });

  if (sphere) {
    holo = creerHologrammes({
      sphere, centre: $('centre'), annoncer, vivant: () => tableau.machine,
      async surAction(ev, action, params) {
        try {
          const r = await source.action(ev.id, action, params);
          if (r.type === 'mise_a_jour') holo.appliquer(r.affichage);
          else if (r.type === 'a_valider') {
            conv.outil(`affichage.action(widget=${ev.id}, action="${action}")`, 'écriture : rien n’est exécuté, proposition à valider créée');
            await synchroniserAlertes();
          }
          tableau.journal();
        } catch (e) { conv.outil(`affichage.action(widget=${ev.id}, action="${action}")`, { texte: 'refusée : ' + e.message, prive: true }); }
      },
      surNote(n) { sphere.allumer(n.projet, n.id); },
      surTache(ev, t) {
        if (t.note_id) sphere.allumer(t.projet, t.note_id);         // la note liée s'allume
        if (ev.donnees.lecture_seule) {
          conv.outil(`planification · ${t.titre}`, `vue « tous les projets » en lecture seule : choisis « ${t.projet} » pour la modifier`);
          return;
        }
        formulaire.ouvrir({ projet: t.projet, tache: t });
      },
      async surDeposer(ev, z, { date, heure }) {
        try {
          await source.taches('modifier', z.tache.projet, { id: z.tache.id, champs: { date, heure } });
          conv.outil(`taches.modifier(projet="${z.tache.projet}")`, `action de Kayd : « ${z.tache.titre} » déplacée au ${date} à ${heure} · journalisée`);
        } catch (e) { conv.outil('planification · déplacement refusé', { texte: e.message, prive: true }); }
        await rafraichirPlanification();
      },
      surBouton(ev, id) {
        if (id === 'ajouter') formulaire.ouvrir({ projet: ev.donnees.projet, date: ev.donnees.vue === 'jour' ? ev.donnees.debut : ev.donnees.aujourd_hui });
      },
      surOuvrirNote(n) {
        if (n.parKayd) { editeur.ouvrir(n.projet, n.id); return; }
        if (n.sensible) { conv.outil('ouvrir_note · refusé', { texte: 'note sensible : elle reste fermée ici', prive: true }); return; }
        editeur.ouvrir(n.projet, n.id, { depuisWidget: true });
      },
    });
  }

  function afficher(ev) {
    if (!ev) return;
    if (!holo) { conv.outil(`affichage.creer(scene="${ev.scene}")`, 'hologramme non affichable sans WebGL'); return; }
    const r = holo.appliquer(ev);
    if (r.geste === 'refuser') conv.outil(`affichage refusé (scène « ${ev.scene} »)`, { texte: r.erreurs.join(' ; '), prive: true });
    return r;
  }

  async function demander(texte, { projet: projetImpose, options } = {}) {
    if (conv.occupe) return;
    conv.verrouiller(true);
    conv.ajouter('u', 'TOI', texte);
    conv.etat('ANALYSE');
    if (holo) holo.fermer();
    const projet = projetImpose || (() => {
      const p = source.moteur ? projetMoteur(texte, choix.value, donnees.projets.map((x) => x.nom)) : projetDemande(texte, choix.value);
      return p === '*' || donnees.projets.some((x) => x.nom === p) ? p : choix.value;
    })();
    const route = source.moteur ? routerMoteur(texte) : source.mode === 'demo' ? routerDemo(texte) : routerReel(texte);
    try {
      if (route === 'nuit') {
        if (!source.peutSimulerNuit || !sphere) { await conv.dire('La nuit simulée est réservée aux projets de démonstration. Les vraies nuits passent par « python3 jarvis.py dormir ».'); return; }
        conv.outil('sommeil.simuler()', 'quatre phases accélérées · rien n’est écrit sans validation');
        const projetsDemo = donnees.projets.filter((p) => p.demo).map((p) => p.nom);
        const bilan = await source.simulerNuit(projetsDemo);
        const info = await sphere.nuit(bilan);
        await synchroniserAlertes();
        tableau.journal(); tableau.depenses();
        if (source.moteur) afficher((await source.demander('Résumé de la dernière nuit', projet === '*' ? donnees.projets[0].nom : projet)).affichage);
        await conv.dire(`Nuit simulée : ${info.renforcees} synapses renforcées, ${info.archivees} archivées, ${info.idees} idée${info.idees > 1 ? 's' : ''} en attente de ta validation.`);
        return;
      }
      if (route === 'se_souvenir' && sphere) {
        const poignee = sphere.rechercher(projet);
        const reponse = await source.demander(texte, projet, options);
        if (!reponse.recherche) { poignee && poignee.annuler(); }
        const ligne = conv.outil(reponse.outil || '—', reponse.routeur + (reponse.recherche ? ' · notation par code' : ''));
        if (reponse.recherche && poignee) {
          poignee.fournir(reponse.recherche.traces);
          const sel = await poignee.reponse;
          if (sel) ligne.completer(`${sel.notees} notes examinées · ${sel.retenues.length} notes retenues · ${sel.liens} liens utilisés`);
        }
        afficher(reponse.affichage);
        await conv.dire(habiller(reponse.reponse, tonChoisi()), { origine: projet });
        tableau.journal();
        if (source.moteur) { tableau.depenses(); await synchroniserAlertes(); }
        return;
      }
      // Hologramme qui n'est pas une recherche : la même vague, seule (3 s), le précède.
      const [reponse] = await Promise.all([source.demander(texte, projet, options), sphere ? sphere.balayer() : pause(600)]);
      conv.outil(reponse.outil || '—', reponse.routeur);
      afficher(reponse.affichage);
      if (reponse.ouvrir_note) editeur.ouvrir(reponse.ouvrir_note.projet, reponse.ouvrir_note.id);
      await conv.dire(habiller(reponse.reponse || '…', tonChoisi()), { origine: projet });
      tableau.journal();
    } catch (e) {
      await conv.dire(`Je n’ai pas pu répondre : ${e.message}`);
    } finally {
      conv.verrouiller(false);
    }
  }

  conv = creerConversation({ sphere: voix, parole, surQuestion: demander });
  conv.proposer(source.moteur ? SUGGESTIONS_MOTEUR : source.mode === 'demo' ? SUGGESTIONS_DEMO
    : SUGGESTIONS_REELLES.concat(source.peutSimulerNuit ? ['Simule une nuit'] : []));
  const nb = donnees.projets.length;
  conv.ajouter('j', 'JARVIS', source.repli ? source.repli
    : nb ? `Bonjour Kayd. ${nb} projet${nb > 1 ? 's' : ''} en mémoire. Touche un neurone, ou pose une question. Quand tu as besoin d’un visuel, je crée un hologramme, puis il disparaît.`
      : 'Bonjour Kayd. Aucun projet pour l’instant.');
  tableau.demarrer();
  synchroniserAlertes();

  if (page === 'catalogue') installerCatalogue({ demander, holo, conv });
  if (source.moteur) installerScenarios({ source, demander, conv, sphere, tableau, synchroniserAlertes, recharger: async () => { donnees = await source.sphere(); if (sphere) sphere.charger(donnees); synchroniserAlertes(); } });
  installerModes(source);
  if (sphere && source.moteur) installerRegions({ source, sphere, afficher, centre: $('centre') });
  if (source.mode === 'reel' && source.flux) suivreFlux(source, { tableau, synchroniserAlertes, conv });
  window.__JARVIS = { pret: true, source, sphere, holo, demander, parole, mode: source.mode,
    get occupe() { return conv.occupe; } };
}

/** Le panneau « Scénarios » : chaque bouton rejoue une règle de JARVIS sur les données fictives. */
function installerScenarios({ source, demander, conv, tableau, synchroniserAlertes, recharger }) {
  const liste = $('scenarios-liste');
  if (!liste) return;
  $('scenarios').hidden = false;
  SCENARIOS.forEach((sc) => {
    const b = el('button'); b.type = 'button'; b.dataset.scenario = sc.id;
    b.appendChild(document.createTextNode(sc.titre)); b.appendChild(el('small', '', sc.regle));
    b.addEventListener('click', async () => {
      if (conv.occupe) return;
      conv.outil(`scénario · ${sc.titre}`, sc.regle);
      source.preparer(sc.avant);
      if (sc.avant) tableau.depenses();
      for (const p of sc.pas || []) await demander(p.texte, { projet: p.projet, options: { ...(p.options || {}), ...(p.note ? { note: p.note } : {}) } });
      if (sc.recevoir) {
        for (const e of sc.recevoir) {
          const v = await source.recevoir(e);
          conv.outil(`thalamus.verdict(source="${e.source}", titre="${e.titre}")`, `${v.verdict.toUpperCase()} · ${v.raison}`);
        }
        await recharger(); tableau.journal();
        await conv.dire('Le thalamus a trié : la conversation importée est en quarantaine (cherchable, sans effet sur les synapses), la publicité est ignorée.');
      }
      if (sc.nuit) await demander('Simule une nuit');
      if (sc.depot) {
        conv.verrouiller(true); conv.etat('ANALYSE');
        try {
          const res = await source.deposer();
          res.cree.forEach((d) => conv.outil(`réviseur · ${d.doc.nom}`, `original → Sources/ · transcription ${d.segs.length} segments · restructuré · couverture ${Math.round((d.couverture ? d.couverture.taux : 0) * 100)} % · ${d.mesure.incertains} ⚠`));
          await recharger(); tableau.journal();
          if (window.__JARVIS.holo) window.__JARVIS.holo.appliquer(res.affichage);
          conv.verrouiller(false);
          const inc = res.cree.reduce((s, d) => s + d.mesure.incertains, 0);
          await conv.dire(`${res.cree.length} documents déposés : chacun a son original archivé, sa transcription complète et sa note restructurée, couverture 100 %. ${inc} passage(s) incertain(s) à relire (bouton « Relecture des ⚠ »). Questions sur le cours : ${res.mesure.avant} sur 10 avant, ${res.mesure.apres} après.`);
        } finally { conv.verrouiller(false); }
      }
      if (sc.correction) {
        conv.verrouiller(true);
        try {
          const res = await source.modifierTranscription('photo-cahier-p1.jpg', 'p1-l3', 'dans les chloroplastes des feuilles');
          conv.outil('obsidian · tu modifies la transcription', `^p1-l3 → « dans les chloroplastes des feuilles » · version précédente gardée`);
          await recharger(); tableau.journal();
          if (window.__JARVIS.holo) window.__JARVIS.holo.appliquer(res.affichage);
          conv.verrouiller(false);
          await conv.dire(`Ta correction prime : la transcription est « validée » et marquée modifiée par toi ; l’ancienne version est gardée. ${res.apprises.length} mot(s) appris pour ton dictionnaire. ${res.proposition ? 'La mise à jour du Restructuré t’attend en jaune, à valider.' : ''}`);
        } finally { conv.verrouiller(false); }
      }
      if (sc.digestion) {
        conv.verrouiller(true);
        conv.etat('ANALYSE');
        try {
          const res = await source.digerer();
          res.etapes.forEach((e) => conv.outil(`digestion · ${e.nom}`, `${e.justes} / 15 bonnes réponses · ${e.stats.notes} notes${e.inutile ? ' · inutile pour l’instant' : ''}`));
          await recharger(); tableau.journal();
          if (window.__JARVIS.holo) window.__JARVIS.holo.appliquer(res.affichage);
          const s = res.stats, fin = res.etapes[res.etapes.length - 1], debut = res.etapes[0];
          conv.verrouiller(false);
          await conv.dire(`200 conversations digérées : ${s.doublons} doublons écartés, ${s.contradictions} contradictions, ${s.concepts} concepts, ${s.notes} notes en quarantaine. Bonnes réponses : ${debut.justes} sur 15 avant, ${fin.justes} après.`);
        } finally { conv.verrouiller(false); }
      }
      synchroniserAlertes();
    });
    liste.appendChild(b);
  });
}

/** Mode RÉEL : lit le flux d'événements du noyau et rafraîchit ce qui a changé (toutes les 5 s). */
function suivreFlux(source, { tableau, synchroniserAlertes }) {
  let dernier = 0;
  const lire = async () => {
    if (document.hidden) return;
    try {
      const { evenements } = await source.flux(dernier);
      if (!evenements.length) return;
      dernier = evenements[evenements.length - 1].seq;
      const types = new Set(evenements.map((e) => e.type));
      if (types.has('depense')) tableau.depenses();
      if (types.has('proposition') || types.has('nuit')) synchroniserAlertes();
      tableau.journal();
    } catch (e) { /* serveur occupé : on réessaiera */ }
  };
  source.flux(0).then((r) => { const l = r.evenements; dernier = l.length ? l[l.length - 1].seq : 0; }).catch(() => {});
  setInterval(lire, 5000);
}

/** Bascule DÉMO / RÉEL : le mode réel n'existe que sur ton PC (serveur local 127.0.0.1). */
function installerModes(source) {
  const b = $('mode');
  if (!b) return;
  const local = ['127.0.0.1', 'localhost'].includes(location.hostname);
  b.textContent = source.mode === 'demo' ? 'MODE · DÉMO' : 'MODE · RÉEL';
  b.setAttribute('aria-pressed', source.mode === 'reel' ? 'true' : 'false');
  b.title = local ? 'Basculer entre la démo (données fictives) et tes vraies données'
    : 'En ligne, seule la démo existe : le mode réel tourne sur ton PC (python3 jarvis.py cockpit)';
  b.addEventListener('click', () => {
    if (!local) { $('annonce').textContent = b.title; b.classList.add('refus'); setTimeout(() => b.classList.remove('refus'), 1200); return; }
    const u = new URL(location.href);
    if (source.mode === 'demo') u.searchParams.delete('demo'); else u.searchParams.set('demo', '1');
    location.href = u.toString();
  });
}

/** Page catalogue : chaque scène avec de fausses données, et les cas limites. */
function installerCatalogue({ demander, holo }) {
  const liste = $('catalogue-liste'), sortie = $('catalogue-sortie');
  const cas = [
    ['Notes retenues', 'vague complète en 4 temps, projet A', () => demander('Que sais-tu du projet A ?')],
    ['Tous les projets', 'lecture seule, 4 notes par projet', () => demander('Où en sont mes projets ?')],
    ['Planification', 'semaine en frise, tâches à glisser, agenda en violet', () => demander('Planification de la semaine')],
    ['Graphique 3D', 'dépenses IA sur 6 mois, plafond 10 €, période modifiable', () => demander('Graphique de mes dépenses')],
    ['Machine', 'jauges, processus, courbe 2 min, puce 3D', () => demander('État de mon Mac')],
    ['Météo', 'soleil et nuage 3D, 24 h, 7 jours', () => demander('Météo à Paris')],
    ['Résumé de la nuit', 'barres 3D : renforcées, archivées, en attente, dépense', () => demander('Résumé de la nuit')],
    ['Note sensible refusée', 'cadenas 3D, contenu privé', () => demander('Ouvre ma note sensible')],
    ['Scène inconnue', 'repli : widget générique (tableau)', () => demander('Montre la carte des projets')],
    ['Événement invalide', 'refusé par le schéma (texte de note)', () => {
      const r = holo && holo.appliquer({ scene: 'notes_retenues', titre: 'Essai', donnees: { notes: [{ titre: 'x', contenu: 'secret' }] } });
      sortie.textContent = r ? `Refusé : ${r.erreurs.join(' ; ')}` : 'WebGL absent.';
    }],
    ['Nuit simulée', 'tri, analyse, rêve, réveil (proposition jaune)', () => demander('Simule une nuit')],
  ];
  cas.forEach(([titre, detail, faire]) => {
    const b = el('button'); b.type = 'button';
    b.appendChild(document.createTextNode(titre)); b.appendChild(el('small', '', detail));
    b.addEventListener('click', faire);
    liste.appendChild(b);
  });
}

demarrer().catch((e) => {
  const v = $('vide');
  v.hidden = false;
  v.textContent = 'Démarrage impossible : ' + e.message;
  console.warn(e);
});

// Depuis l'accueil « Parler à JARVIS » : le champ de question reçoit le curseur.
if (location.hash === '#parler') addEventListener('load', () => setTimeout(() => document.getElementById('question')?.focus(), 400));
