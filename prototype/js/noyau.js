/* =====================================================================
   JARVIS · Le noyau
   ---------------------------------------------------------------------
   Ce fichier contient :
   1. les petits outils (dates, nombres, textes) ;
   2. les données (sauvegardées dans le navigateur : clé « jarvis.v1 » pour les vraies,
      clé « jarvis.demo.v1 » pour les données d'exemple) ;
   3. les actions (créer une note, une tâche, un minuteur…) ;
   4. le registre des widgets et la boîte à outils « api » ;
   5. l'accueil (cartes, chat, onde, alertes) ;
   6. la navigation entre les pages (#memoire, #w-taches, #reglages…).
   Rien n'est envoyé sur internet.
   ===================================================================== */
(function () {
  'use strict';

  var JARVIS = window.JARVIS = {};
  var CLE_REELLE = 'jarvis.v1';        // tes vraies données
  var CLE_DEMO = 'jarvis.demo.v1';      // les données d'exemple (inventées)
  var CLE_MODE = 'jarvis.mode';         // « demo » ou « reel »
  var VERSION = 1;
  /* Au premier lancement, les données d'exemple sont actives */
  function lireMode() { try { return localStorage.getItem(CLE_MODE) === 'reel' ? 'reel' : 'demo'; } catch (e) { return 'demo'; } }
  var enDemo = lireMode() === 'demo';
  var CLE = enDemo ? CLE_DEMO : CLE_REELLE;

  /* =================================================================
     1. OUTILS
     ================================================================= */
  function deuxChiffres(n) { return (n < 10 ? '0' : '') + n; }
  /* Date du jour au format AAAA-MM-JJ (heure locale) */
  function auj(decalageJours) {
    var x = new Date();
    if (decalageJours) x.setDate(x.getDate() + decalageJours);
    return x.getFullYear() + '-' + deuxChiffres(x.getMonth() + 1) + '-' + deuxChiffres(x.getDate());
  }
  function versJour(ymd) { var p = String(ymd).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function heure(ts) { var x = new Date(ts); return deuxChiffres(x.getHours()) + ':' + deuxChiffres(x.getMinutes()); }
  function majuscule(t) { t = String(t || ''); return t.charAt(0).toUpperCase() + t.slice(1); }
  function dateLongue(x) {
    return majuscule(new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(x || new Date()));
  }
  function jourCourt(ymd) { return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(versJour(ymd)); }
  function jourMoyen(ymd) {
    if (ymd === auj()) return "Aujourd'hui";
    if (ymd === auj(-1)) return 'Hier';
    if (ymd === auj(1)) return 'Demain';
    return majuscule(new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(versJour(ymd)));
  }
  function nombre(x, decimales) {
    if (typeof x !== 'number' || !isFinite(x)) return '0';
    return x.toLocaleString('fr-FR', { maximumFractionDigits: decimales == null ? 1 : decimales });
  }
  var compteurUid = 0;
  function uid() { return Date.now().toString(36) + (compteurUid++).toString(36) + Math.random().toString(36).slice(2, 6); }
  /* pluriel(3, 'note', 'notes') → « 3 notes » ; pluriel(1, 'note', 'notes') → « 1 note » */
  function pluriel(n, un, plusieurs) { return nombre(n, 1) + ' ' + (Math.abs(n) >= 2 ? plusieurs : un); }
  /* Texte sans accents ni majuscules, pour comparer */
  function normal(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim(); }
  /* Coupe proprement un texte trop long, à la fin d'un mot, SANS « … » */
  function couper(t, max) { t = String(t || '').trim(); if (t.length <= max) return t; var c = t.slice(0, max); var i = c.lastIndexOf(' '); return (i > max * 0.5 ? c.slice(0, i) : c).replace(/[\s,;:.\-–]+$/, ''); }
  function dureeLisible(ms) {
    var s = Math.max(0, Math.round(ms / 1000)), hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
    return (hh ? hh + ':' + deuxChiffres(mm) : mm) + ':' + deuxChiffres(ss);
  }

  /* =================================================================
     2. DONNÉES
     ================================================================= */
  function vierge() {
    return {
      version: VERSION,
      assistant: 'JARVIS',
      prenom: '',
      widgets: [],          // widgets actifs à l'accueil (dans l'ordre)
      branches: [],         // { id, nom, cree }
      notes: [],            // { id, titre, texte, branche, cree, modifie }
      taches: [],           // { id, titre, jour, heure, faite, cree, uidIcs }
      forme: {},            // { 'AAAA-MM-JJ': { sommeil, energie, humeur } }
      objectifs: [],        // { id, nom, pct }
      minuteurs: [],        // { id, type, texte, fin, duree }
      journal: [],          // { t, mot, texte }
      compteurs: [],        // widgets simples : { id, titre, aide, unite, valeurs: [{ t, v }] }
      conversation: [],     // { qui: 'toi' | 'jarvis', t, texte }
      ia: { modele: 'claude', effort: 'moyen' }, // choix mémorisé, SANS effet tant qu'aucune IA n'est branchée
      style: { capitales: true, densite: 'normale', balayage: true, qualite: 'auto' },
      sport: [],            // { id, jour, type, minutes, effort (1 à 10), ressenti }
      carnet: [],           // { id, jour, moment: 'matin' | 'soir', … , prive (jamais copié au journal) }
      revisions: [],        // géré par widgets/revisions.js (tout ce qui est scolaire vit là-bas)
      appris: [],           // { id, jour, texte }
      idees: [],            // { id, jour, texte, gardee }
      trading: { capital: 10000, trades: [] }, // trading PAPIER : aucun ordre réel
      x: { posts: [], signets: [] },           // posts : { id, jour, theme, texte, vues, likes, reponses }
      depense: [],          // { jour, euros } : coût de l'IA (vide tant qu'aucune IA n'est branchée)
      aValider: [],         // { id, t, agent, quoi, irreversible }
      equipe: { services: {}, agents: {}, usage: {} }, // réglages de l'équipe d'agents
      ecrans: [],           // { id, nom, largeur, hauteur, role }
      meteo: null,          // { lieu, jours: [...], heures: [...] }
      energie: [],          // { jour, heures: [24 valeurs en kWh] }
      lieux: [],            // carte : { id, nom, type, x, y }
      images: [],           // atelier d'images : { id, t, invite, graine }
      mails: [],            // { id, t, de, adresse, sujet, texte, lu, important, prive } (en démo seulement)
      atelier: [],          // demandes à l'atelier : { id, t, titre, etape (0 Demande, 1 Préparation, 2 Vérification, 3 Validation) }
      initiatives: {},      // interrupteurs des initiatives (Personnaliser) : { id: false } pour en couper une
      dossiers: []          // V4 bis : dossiers de l'accueil, repliés par défaut : { id, nom, widgets: [ids] }
    };
  }
  function completer(o) {
    var v = vierge();
    if (!o || typeof o !== 'object') return v;
    Object.keys(v).forEach(function (k) { if (o[k] === undefined || o[k] === null) o[k] = v[k]; });
    if (!o.style || typeof o.style !== 'object') o.style = v.style;
    Object.keys(v.style).forEach(function (k) { if (o.style[k] === undefined) o.style[k] = v.style[k]; });
    // Ancien format des objectifs ({ nom, pct }) : devient un domaine à une compétence
    if (Array.isArray(o.objectifs)) o.objectifs.forEach(function (x) {
      if (!Array.isArray(x.competences)) { x.competences = typeof x.pct === 'number' ? [{ nom: x.nom, depart: 0, actuel: x.pct, cible: 100 }] : []; delete x.pct; }
      if (!Array.isArray(x.projets)) x.projets = [];
    });
    o.version = VERSION;
    return o;
  }
  /* Données d'exemple toutes neuves (js/demo.js), datées d'aujourd'hui */
  function exemples() {
    return window.JarvisDemo ? window.JarvisDemo.generer(vierge(), { auj: auj, uid: uid }) : vierge();
  }
  function charger() {
    var o = null;
    try { var t = localStorage.getItem(CLE); o = t ? JSON.parse(t) : null; } catch (e) { o = null; }
    // Mode démo : les exemples sont refaits chaque jour (dates relatives toujours justes)
    if (enDemo && (!o || !o.demo || o.demo.jour !== auj() || (window.JarvisDemo && o.demo.version !== window.JarvisDemo.version))) return exemples();
    return o ? completer(o) : vierge();
  }
  var d = charger();
  var sauvegardeBloquee = false;
  function sauver() {
    try { localStorage.setItem(CLE, JSON.stringify(d)); sauvegardeBloquee = false; }
    catch (e) { sauvegardeBloquee = true; }
  }
  if (enDemo) sauver(); // les exemples du jour sont rangés tout de suite (clé jarvis.demo.v1)
  /* Vérifie qu'un objet ressemble à une sauvegarde JARVIS */
  function estSauvegarde(o) {
    return !!o && typeof o === 'object' && o.version >= 1 && Array.isArray(o.notes) && Array.isArray(o.widgets) && Array.isArray(o.branches);
  }
  /* Importer : remplace les données du mode actif seulement */
  function remplacerDonnees(o) {
    d = completer(o);
    if (enDemo) d.demo = { jour: auj(), version: window.JarvisDemo && window.JarvisDemo.version }; else delete d.demo;
    sauver(); appliquerStyle(); toutRafraichir();
  }
  /* Tout effacer : seulement le mode actif. En démo, les exemples sont remis à neuf. */
  function toutEffacer() {
    try { localStorage.removeItem(CLE); } catch (e) { /* rien */ }
    d = enDemo ? exemples() : vierge();
    if (enDemo) sauver();
    appliquerStyle(); toutRafraichir();
  }
  /* Données d'exemple oui / non. Les vraies données (jarvis.v1) ne sont jamais modifiées
     par les exemples : chaque mode a sa propre clé. */
  function changerMode(demo) {
    if (demo === enDemo) return;
    // Pas de sauvegarde ici : chaque action a déjà été sauvegardée.
    // Ainsi, basculer ne réécrit jamais les vraies données.
    enDemo = !!demo;
    CLE = enDemo ? CLE_DEMO : CLE_REELLE;
    try { localStorage.setItem(CLE_MODE, enDemo ? 'demo' : 'reel'); } catch (e) { /* rien */ }
    if (enDemo) { d = exemples(); sauver(); } else d = charger();
    appliquerStyle(); toutRafraichir();
  }

  /* =================================================================
     3. ACTIONS
     ================================================================= */
  function journal(mot, texte) {
    d.journal.push({ t: Date.now(), mot: mot, texte: texte });
    if (d.journal.length > 600) d.journal.splice(0, d.journal.length - 600);
    annoncer(mot, texte);
  }
  /* Le journal annonce aussi l'action au bus d'activité (la sphère réagit) : un seul endroit */
  var ANNONCES = [
    ['tâche', /^Tâche faite/, 'tache-cochee'],
    ['validation', /^Validé/, 'valider'],
    ['carnet', /^Bilan/, 'bilan'],
    ['forme', /enregistrée/, 'bilan'],
    ['sport', /^Séance/, 'seance'],
    ['trading', /^Trade papier (signé|proposé)/, 'trade'],
    ['action', /^Démonstration/, 'action']
  ];
  function annoncer(mot, texte) {
    if (!JARVIS.activite) return;
    for (var i = 0; i < ANNONCES.length; i++) {
      if (ANNONCES[i][0] === mot && ANNONCES[i][1].test(texte)) { JARVIS.activite.emettre(ANNONCES[i][2], { texte: texte }); return; }
    }
  }
  function emettre(type, details) { if (JARVIS.activite) JARVIS.activite.emettre(type, details); }
  function trouverBranche(nom) { var n = normal(nom); return d.branches.find(function (b) { return normal(b.nom) === n; }); }
  function brancheParNom(nom) {
    nom = String(nom || '').replace(/\s+/g, ' ').trim() || 'Libre';
    var b = trouverBranche(nom);
    if (!b) {
      b = { id: uid(), nom: majuscule(couper(nom, 30)), cree: Date.now() };
      d.branches.push(b);
      journal('mémoire', 'Branche créée : ' + b.nom);
    }
    return b;
  }
  function nomBranche(id) { var b = d.branches.find(function (x) { return x.id === id; }); return b ? b.nom : 'Libre'; }
  /* Titre d'une note : le texte sans les [[ ]], coupé proprement */
  function titreDepuisTexte(texte) {
    var t = String(texte || '').replace(/\[\[|\]\]/g, '').split(/\n/)[0].replace(/\s+/g, ' ').trim();
    return couper(t, 60) || 'Sans titre';
  }
  function creerNote(o) {
    var b = brancheParNom(o.branche);
    var n = { id: uid(), titre: couper(String(o.titre || '').replace(/\[\[|\]\]/g, '').trim(), 80) || titreDepuisTexte(o.texte), texte: String(o.texte || ''), branche: b.id, cree: Date.now(), modifie: Date.now() };
    d.notes.push(n);
    journal('note', 'Note créée dans ' + b.nom);
    emettre('note-creee', { id: n.id, branche: b.nom });
    ajouterWidget('memoire', true);
    return n;
  }
  function modifierNote(id, o) {
    var n = d.notes.find(function (x) { return x.id === id; });
    if (!n) return null;
    var b = brancheParNom(o.branche);
    n.titre = couper(String(o.titre || '').replace(/\[\[|\]\]/g, '').trim(), 80) || titreDepuisTexte(o.texte);
    n.texte = String(o.texte || ''); n.branche = b.id; n.modifie = Date.now();
    nettoyerBranches();
    journal('note', 'Note modifiée dans ' + b.nom);
    emettre('note-modifiee', { id: n.id, branche: b.nom });
    return n;
  }
  function supprimerNote(id) {
    var n = d.notes.find(function (x) { return x.id === id; });
    if (!n) return;
    var nom = nomBranche(n.branche);
    emettre('note-supprimee', { id: id, branche: nom });
    d.notes = d.notes.filter(function (x) { return x.id !== id; });
    nettoyerBranches();
    journal('note', 'Note supprimée dans ' + nom);
  }
  /* Une branche sans note disparaît */
  function nettoyerBranches() {
    d.branches = d.branches.filter(function (b) { return d.notes.some(function (n) { return n.branche === b.id; }); });
  }
  /* Liens entre notes : [[Titre]] dans le texte d'une note */
  var cacheLiens = { cle: '', res: [] };
  function liens() {
    // Gardés en mémoire tant que les notes ne changent pas (la sphère et le bus les demandent souvent)
    var cle = d.notes.length + ':' + d.notes.map(function (n) { return n.id + (n.modifie || 0); }).join(',');
    if (cle === cacheLiens.cle) return cacheLiens.res.map(function (l) { return l.slice(); });
    var res = calculerLiens();
    cacheLiens = { cle: cle, res: res.map(function (l) { return l.slice(); }) };
    return res;
  }
  function calculerLiens() {
    var parTitre = {};
    // Une note se retrouve par son titre, ou par la première ligne de son texte (titre complet, non coupé)
    d.notes.forEach(function (n) {
      var premiere = normal(String(n.texte || '').replace(/\[\[|\]\]/g, '').split(/\n/)[0]);
      if (premiere && !parTitre[premiere]) parTitre[premiere] = n.id;
    });
    d.notes.forEach(function (n) { parTitre[normal(n.titre)] = n.id; });
    // Poids du lien : 1 si les deux notes se citent, 0,8 sinon (sert aux connexions orange)
    var vus = {}, sens = {}, res = [];
    d.notes.forEach(function (n) {
      var re = /\[\[([^\]]+)\]\]/g, m;
      while ((m = re.exec(n.texte))) {
        var cible = parTitre[normal(m[1])];
        if (!cible || cible === n.id) continue;
        sens[n.id + '>' + cible] = true;
        var cle = n.id < cible ? n.id + '|' + cible : cible + '|' + n.id;
        if (!vus[cle]) { vus[cle] = res.length + 1; res.push([n.id, cible, 0.8]); }
      }
    });
    res.forEach(function (l) { if (sens[l[0] + '>' + l[1]] && sens[l[1] + '>' + l[0]]) l[2] = 1; });
    return res;
  }
  function voisins(id) {
    var res = [];
    liens().forEach(function (l) { if (l[0] === id) res.push(l[1]); else if (l[1] === id) res.push(l[0]); });
    return res;
  }
  function chercherNotes(mot) {
    var m = normal(mot);
    if (!m) return [];
    return d.notes.filter(function (n) { return normal(n.titre).indexOf(m) >= 0 || normal(n.texte).indexOf(m) >= 0 || normal(nomBranche(n.branche)) === m; });
  }
  function creerTache(o) {
    var t = { id: uid(), titre: couper(o.titre, 120) || 'Sans titre', jour: o.jour || auj(), heure: o.heure || '', faite: false, cree: Date.now() };
    if (o.uidIcs) t.uidIcs = o.uidIcs;
    d.taches.push(t);
    if (!o.silencieux) journal('tâche', 'Tâche ajoutée' + (t.jour === auj() ? " pour aujourd'hui" : ' le ' + jourCourt(t.jour)));
    ajouterWidget('taches', true);
    return t;
  }
  function creerMinuteur(o) {
    var m = { id: uid(), type: o.type || 'minuteur', texte: couper(o.texte || '', 120), fin: o.fin, duree: o.duree || 0 };
    d.minuteurs.push(m);
    journal(m.type === 'rappel' ? 'rappel' : 'minuteur', m.type === 'rappel' ? 'Rappel prévu à ' + heure(m.fin) : 'Minuteur lancé : ' + dureeLisible(m.duree));
    ajouterWidget('minuteurs', true);
    return m;
  }
  function ajouterWidget(id, auto) {
    if (d.widgets.indexOf(id) >= 0 || !trouverWidget(id)) return;
    d.widgets.push(id);
    journal('widget', 'Widget ajouté : ' + trouverWidget(id).titre);
  }
  function retirerWidget(id) {
    var i = d.widgets.indexOf(id);
    if (i < 0) return;
    d.widgets.splice(i, 1);
    var w = trouverWidget(id);
    journal('widget', 'Widget retiré : ' + (w ? w.titre : 'widget'));
  }

  /* =================================================================
     4. REGISTRE DES WIDGETS ET BOÎTE À OUTILS « api »
     ================================================================= */
  var registre = [];        // widgets écrits dans widgets/*.js
  var fabriqueSimple = null; // fabrique des widgets simples (widgets/compteur.js)
  /* JARVIS.widget({ id, titre, aide, info(api), carte(api), page(el, api) }) */
  JARVIS.widget = function (def) { registre.push(def); };
  /* JARVIS.fabrique(fonction) : transforme un widget simple de l'utilisateur en widget */
  JARVIS.fabrique = function (fn) { fabriqueSimple = fn; };
  function tousLesWidgets() {
    var simples = fabriqueSimple ? d.compteurs.map(function (c) { return fabriqueSimple(c); }) : [];
    return registre.concat(simples);
  }
  function trouverWidget(id) { return tousLesWidgets().find(function (w) { return w.id === id; }); }
  /* Titre (et miniature, si la carte de l'accueil en a une) d'une adresse : « #w-trading », « #memoire »… */
  JARVIS.infoCible = function (cible) {
    var id = decodeURIComponent(String(cible || '').replace(/^#/, ''));
    if (id === 'memoire') return { titre: 'Mémoire', mini: null };
    if (id.slice(0, 2) === 'w-') {
      var w = trouverWidget(id.slice(2));
      if (w) { var v = cartes[w.id] && cartes[w.id].querySelector('.visuel svg'); return { titre: w.titre, mini: v ? v.cloneNode(true) : null }; }
    }
    var autre = JARVIS.vues[id];
    return { titre: autre ? autre.titre : id, mini: null };
  };

  /* --- Créer un élément HTML : h('div', { class: 'x', onclick: fn }, 'texte', autreElement) --- */
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'value' || k === 'checked') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) ajouterEnfant(el, arguments[i]);
    return el;
  }
  function ajouterEnfant(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { ajouterEnfant(el, x); }); return; }
    if (typeof c === 'string' || typeof c === 'number') { el.appendChild(document.createTextNode(String(c))); return; }
    el.appendChild(c);
  }
  /* Transforme un texte SVG en élément */
  function svg(texte) { var t = document.createElement('template'); t.innerHTML = String(texte).trim(); return t.content.firstChild; }
  function echapper(t) { return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* Les panneaux d'une page qui s'ouvre apparaissent « en projection » (une seule fois).
     Quand la page est seulement rafraîchie, ils ne rejouent pas l'animation. */
  var projeter = true;
  /* Panneau standard (hologramme) : étiquette à gauche, petite info grise à droite, contenu dessous */
  function panneau(etiquette, info) {
    var p = h('section', { class: 'panneau holo' + (projeter ? ' entre' : '') },
      h('div', { class: 'p-tete' }, h('span', { class: 'etiquette', text: etiquette }), info ? h('span', { class: 'p-info', text: info }) : null));
    for (var i = 2; i < arguments.length; i++) ajouterEnfant(p, arguments[i]);
    return p;
  }
  /* Panneau qui se replie (pour les réglages d'un widget) */
  function replie(etiquette) {
    var p = h('details', { class: 'panneau holo' + (projeter ? ' entre' : '') }, h('summary', {}, h('span', { class: 'etiquette', text: etiquette })));
    for (var i = 1; i < arguments.length; i++) ajouterEnfant(p, arguments[i]);
    return p;
  }
  /* Mise en page d'une page de widget : scène à gauche (60 %), colonne de panneaux à droite, puis le bas */
  function page(el, o) {
    o = o || {};
    var grille = h('div', { class: 'page-grille' + (o.scene ? '' : ' seule') });
    if (o.scene) grille.appendChild(h('div', { class: 'page-scene' }, o.scene));
    if (o.cote && o.cote.length) grille.appendChild(h('div', { class: 'page-cote' }, o.cote));
    el.appendChild(grille);
    if (o.bas && o.bas.length) el.appendChild(h('div', { class: 'page-bas' }, o.bas));
    return el;
  }
  function estTexte(v) { return /[a-zA-ZÀ-ÿ]{2,}/.test(String(v)) && !/^\d/.test(String(v)); }
  /* Grille de chiffres clés : [[nom, valeur, attention?, unité?], …] */
  function chiffres(liste) {
    var trois = liste.length === 3 || liste.length >= 5;
    return h('div', { class: 'chiffres' + (trois ? ' trois' : '') }, liste.map(function (c) {
      var v = typeof c[1] === 'number' ? nombre(c[1]) : String(c[1]);
      return h('div', { class: 'chiffre' },
        h('div', { class: 'etiquette', text: c[0] }),
        h('div', { class: 'cv' + (c[2] ? ' attention' : '') + (estTexte(v) ? ' texte' : '') }, v, c[3] ? h('span', { class: 'cu', text: c[3] }) : null));
    }));
  }
  /* Jauges horizontales fines : [[nom, pourcentage, texte, attention?], …] */
  function jauges(liste) {
    return h('div', { class: 'jauges' }, liste.map(function (j) {
      var pct = Math.max(0, Math.min(100, +j[1] || 0));
      var b = h('div', { class: 'jb' }); var i = h('i'); i.style.width = pct + '%'; b.appendChild(i);
      return h('div', { class: 'jauge' + (j[3] ? ' attention' : '') }, h('span', { class: 'jn', text: j[0] }), b, h('span', { class: 'jt', text: j[2] == null ? Math.round(pct) + ' %' : String(j[2]) }));
    }));
  }
  /* Graphique en courbe(s) : courbe(valeurs) ou courbe(null, { series: [[valeurs, couleur, nom], …] }) */
  function courbe(valeurs, o) {
    o = o || {};
    var series = o.series || [[valeurs || [], '#4CC9FF', null]];
    var tous = [].concat.apply([], series.map(function (s) { return s[0]; })).filter(function (x) { return typeof x === 'number'; });
    var min = o.min != null ? o.min : Math.min.apply(null, tous.length ? tous : [0]);
    var max = o.max != null ? o.max : Math.max.apply(null, tous.length ? tous : [1]);
    if (max === min) { max += 1; min -= 1; }
    var W = 300, H = 100, s = '';
    for (var g = 1; g < 4; g++) s += '<line x1="0" x2="' + W + '" y1="' + (g * 25) + '" y2="' + (g * 25) + '" stroke="rgba(76,201,255,.08)" vector-effect="non-scaling-stroke"/>';
    series.forEach(function (se) {
      var v = se[0]; if (!v.length) return;
      var pts = v.map(function (x, i) { return (v.length === 1 ? W / 2 : i * W / (v.length - 1)).toFixed(1) + ',' + (H - 4 - (x - min) / (max - min) * (H - 8)).toFixed(1); });
      s += '<polyline points="' + pts.join(' ') + '" fill="none" stroke="' + se[1] + '" stroke-width="1.6" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>';
    });
    var boite = h('div', {});
    boite.appendChild(svg('<svg class="graphe" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true">' + s + '</svg>'));
    var leg = series.filter(function (se) { return se[2]; });
    if (leg.length) boite.appendChild(h('div', { class: 'legende' }, leg.map(function (se) { var i = h('i'); i.style.background = se[1]; return h('span', {}, i, se[2]); })));
    return boite;
  }
  /* Petite courbe en onde (pour les cartes) : renvoie un texte SVG */
  function onde(valeurs, couleur) {
    var v = (valeurs || []).filter(function (x) { return typeof x === 'number'; });
    if (v.length < 2) return '';
    var min = Math.min.apply(null, v), max = Math.max.apply(null, v); if (max === min) { max += 1; min -= 1; }
    var W = 112, H = 56, p = v.map(function (x, i) { return [i * W / (v.length - 1), H - 6 - (x - min) / (max - min) * (H - 12)]; });
    var dd = 'M' + p[0][0].toFixed(1) + ',' + p[0][1].toFixed(1);
    for (var i = 1; i < p.length; i++) {
      var a = p[i - 1], b = p[i], mx = (a[0] + b[0]) / 2;
      dd += ' C' + mx.toFixed(1) + ',' + a[1].toFixed(1) + ' ' + mx.toFixed(1) + ',' + b[1].toFixed(1) + ' ' + b[0].toFixed(1) + ',' + b[1].toFixed(1);
    }
    var c = couleur || '#4CC9FF', der = p[p.length - 1];
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true"><path d="' + dd + ' L' + W + ',' + H + ' L0,' + H + ' Z" fill="rgba(76,201,255,.08)"/><path d="' + dd + '" fill="none" stroke="' + c + '" stroke-width="1.6"/><circle cx="' + der[0].toFixed(1) + '" cy="' + der[1].toFixed(1) + '" r="3" fill="' + c + '"/></svg>';
  }
  /* Barres verticales : barres([3, 5, 2], ['lun', 'mar', 'mer']) */
  function barres(valeurs, etiquettes, o) {
    o = o || {};
    var max = Math.max.apply(null, valeurs.concat([o.max || 0, 1]));
    var W = 300, H = 120, n = valeurs.length || 1, l = W / n, s = '';
    valeurs.forEach(function (v, i) {
      var hh = (v / max) * (H - 22), x = i * l + l * 0.2;
      var c = o.attention && o.attention.indexOf(i) >= 0 ? '#FF8A3D' : '#4CC9FF';
      s += '<rect x="' + x.toFixed(1) + '" y="' + (H - 18 - hh).toFixed(1) + '" width="' + (l * 0.6).toFixed(1) + '" height="' + Math.max(1, hh).toFixed(1) + '" fill="' + c + '" opacity=".8"/>';
      if (etiquettes && etiquettes[i]) s += '<text x="' + (i * l + l / 2).toFixed(1) + '" y="' + (H - 4) + '" text-anchor="middle" font-size="10" fill="#8FA9C2" font-family="JetBrains Mono, monospace">' + echapper(etiquettes[i]) + '</text>';
    });
    return svg('<svg class="graphe" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">' + s + '</svg>');
  }
  /* Mini-radar (cartes) : radar([{ nom, pct }, …]) → texte SVG */
  function radar(items, taille) {
    taille = taille || 56;
    var n = items.length; if (n < 3) return '';
    var c = taille / 2, r = taille / 2 - 3, s = '';
    function pt(i, k) { var a = -Math.PI / 2 + i * 2 * Math.PI / n; return [c + Math.cos(a) * r * k, c + Math.sin(a) * r * k]; }
    [0.5, 1].forEach(function (k) { s += '<polygon points="' + items.map(function (x, i) { return pt(i, k).join(','); }).join(' ') + '" fill="none" stroke="rgba(76,201,255,.25)" stroke-width="1"/>'; });
    var poly = items.map(function (x, i) { return pt(i, Math.max(0.04, x.pct / 100)).map(function (v) { return v.toFixed(1); }).join(','); }).join(' ');
    s += '<polygon points="' + poly + '" fill="rgba(76,201,255,.25)" stroke="#4CC9FF" stroke-width="1.2"/>';
    items.forEach(function (x, i) { var p = pt(i, Math.max(0.04, x.pct / 100)); s += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="2" fill="#FF8A3D"/>'; });
    return '<svg viewBox="0 0 ' + taille + ' ' + taille + '" width="' + taille + '" height="' + taille + '" aria-hidden="true">' + s + '</svg>';
  }
  /* Viseur hologramme : réticule fin centré sur (x, y), en texte SVG.
     Quatre équerres, petite croix, trois graduations, un court texte en capitales,
     une ligne courte avec deux points de chaque côté. Il « se verrouille » en 0,25 s.
     Sert seulement à viser : un neurone, un point de scène, un point de radar ou de courbe. */
  function viseur(x, y, o) {
    o = o || {};
    var c = o.couleur || '#4CC9FF', t = o.texte == null ? 'CIBLE' : o.texte;
    var g = '<g class="viseur" transform="translate(' + (+x).toFixed(1) + ' ' + (+y).toFixed(1) + ')"><g class="viseur-dedans" fill="none" stroke="' + c + '" stroke-width="1">';
    g += '<path d="M-15,-9 V-15 H-9 M9,-15 H15 V-9 M15,9 V15 H9 M-9,15 H-15 V9" stroke-opacity=".95"/>';
    g += '<path d="M-4,0 H4 M0,-4 V4" stroke-opacity=".9"/>';
    g += '<path d="M-6,-22 V-19 M0,-24 V-19 M6,-22 V-19 M0,19 V23" stroke-opacity=".55"/>';
    g += '<path d="M19,0 H31 M-19,0 H-31" stroke-opacity=".7"/>';
    g += '</g><g class="viseur-dedans" fill="' + c + '">';
    g += '<circle cx="35" cy="0" r="1.4"/><circle cx="40" cy="0" r="1.4" fill-opacity=".6"/><circle cx="-35" cy="0" r="1.4"/><circle cx="-40" cy="0" r="1.4" fill-opacity=".6"/>';
    if (t) g += '<text x="19" y="-19" font-size="9" letter-spacing="2" font-family="Rajdhani, sans-serif" font-weight="600" fill-opacity=".85">' + echapper(String(t).toUpperCase()) + '</text>';
    return g + '</g></g>';
  }
  /* Encart Analyse : point vert (ok), orange (attention) ou jaune (alerte) + une phrase */
  function analyse(texte, niveau) {
    return panneau('Analyse', null, h('div', { class: 'analyse ' + (niveau || 'ok') }, h('span', { class: 'pt' }), h('span', { text: texte })));
  }
  /* Scène holographique : grand visuel SVG + étiquettes reliées par des traits fins.
     etiquettes : [{ x, y, nom, valeur, cote: 'g' | 'd', attention, texte, faible }]
     (x, y) = point visé dans le visuel (repère 600 × 400 par défaut). */
  function scene(svgInterieur, etiquettes, o) {
    o = o || {};
    var vb = o.vb || [600, 400];
    var el = h('div', { class: 'scene' });
    el.innerHTML = '<svg class="scene-visuel" viewBox="0 0 ' + vb[0] + ' ' + vb[1] + '" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' + (svgInterieur || '') + '</svg><svg class="scene-traits" aria-hidden="true"></svg>';
    var traits = el.lastChild;
    if (o.vide) el.appendChild(h('div', { class: 'scene-vide', text: o.vide }));
    var vise = o.vise == null ? 0 : o.vise; // index de l'étiquette visée (-1 = aucune)
    var liste = (etiquettes || []).map(function (e, i) {
      var cote = e.cote === 'd' ? 'd' : 'g';
      var div = h('div', { class: 'scene-etiq ' + cote + (e.attention ? ' attention' : '') + (e.faible ? ' faible' : ''), title: 'Viser ce point', onclick: function () { vise = i; placer(); } },
        h('span', { class: 'etiquette', text: e.nom }),
        h('span', { class: 'sv' + (e.texte || estTexte(e.valeur) ? ' texte' : ''), text: String(e.valeur) }));
      el.appendChild(div);
      return { e: e, el: div, cote: cote };
    });
    var maxCote = Math.max(liste.filter(function (x) { return x.cote === 'g'; }).length, liste.filter(function (x) { return x.cote === 'd'; }).length);
    el.style.aspectRatio = vb[0] + ' / ' + vb[1];
    el.style.minHeight = Math.max(o.minH || 260, maxCote * 62 + 10) + 'px';
    function placer() {
      var W = el.clientWidth, H = el.clientHeight;
      if (!W || !H) return;
      var k = Math.min(W / vb[0], H / vb[1]), ox = (W - vb[0] * k) / 2, oy = (H - vb[1] * k) / 2;
      el.style.setProperty('--k', k.toFixed(3));
      ['g', 'd'].forEach(function (cote) {
        var l = liste.filter(function (x) { return x.cote === cote; }).map(function (x) {
          x.ax = ox + x.e.x * k; x.ay = oy + x.e.y * k; x.h = x.el.offsetHeight; x.haut = x.ay - x.h; return x;
        }).sort(function (a, b) { return a.ay - b.ay; });
        var bas = 0;
        l.forEach(function (x) { x.haut = Math.max(x.haut, bas); bas = x.haut + x.h + 8; });
        var limite = H;
        for (var i = l.length - 1; i >= 0; i--) { if (l[i].haut + l[i].h > limite) l[i].haut = limite - l[i].h; limite = l[i].haut - 8; }
        l.forEach(function (x) { x.haut = Math.max(0, x.haut); x.el.style.top = x.haut + 'px'; });
      });
      var s = '';
      liste.forEach(function (x) {
        var y = x.haut + x.h - 0.5;
        var sx = x.cote === 'd' ? x.el.offsetLeft : x.el.offsetLeft + x.el.offsetWidth;
        var coude = x.cote === 'd' ? sx - 14 : sx + 14;
        var c = x.e.attention ? '#FF8A3D' : '#4CC9FF';
        s += '<polyline points="' + sx.toFixed(1) + ',' + y.toFixed(1) + ' ' + coude.toFixed(1) + ',' + y.toFixed(1) + ' ' + x.ax.toFixed(1) + ',' + x.ay.toFixed(1) + '" fill="none" stroke="' + c + '" stroke-opacity=".55" stroke-width="1"/>';
        s += '<circle cx="' + x.ax.toFixed(1) + '" cy="' + x.ay.toFixed(1) + '" r="3" fill="' + c + '"/>';
      });
      var cible = liste[vise];
      if (cible) s += viseur(cible.ax, cible.ay, { couleur: cible.e.attention ? '#FF8A3D' : '#4CC9FF', texte: o.texteViseur || 'Visé' });
      // On ne redessine que si quelque chose a changé (sinon le viseur rejouerait son verrouillage)
      if (traits._s !== s) { traits._s = s; traits.innerHTML = s; }
    }
    if (window.ResizeObserver) new ResizeObserver(placer).observe(el);
    requestAnimationFrame(placer);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(placer);
    return el;
  }
  /* Bouton à confirmer en deux temps (pour effacer ou supprimer) */
  function boutonConfirme(texte, texteConfirmer, action) {
    var arme = false, minuterie = 0;
    var b = h('button', { class: 'btn danger', type: 'button', text: texte });
    b.addEventListener('click', function () {
      if (!arme) {
        arme = true; b.textContent = texteConfirmer; b.classList.add('confirmer');
        minuterie = setTimeout(function () { arme = false; b.textContent = texte; b.classList.remove('confirmer'); }, 4000);
        return;
      }
      clearTimeout(minuterie); action();
    });
    return b;
  }
  /* Champ de formulaire avec son étiquette */
  function champ(etiquette, element, classe) {
    return h('label', { class: 'champ' + (classe ? ' ' + classe : '') }, h('span', { text: etiquette }), element);
  }

  var api = {
    get d() { return d; },
    rafraichir: rafraichir,
    journal: function (mot, texte) { journal(mot, texte); },
    h: h, svg: svg, echapper: echapper,
    panneau: panneau, replie: replie, page: page, champ: champ, boutonConfirme: boutonConfirme,
    chiffres: chiffres, jauges: jauges, courbe: courbe, onde: onde, barres: barres, radar: radar, scene: scene, analyse: analyse, viseur: viseur,
    enDemo: function () { return enDemo; },
    auj: auj, versJour: versJour, jourDe: function (ts) { var x = new Date(ts); return x.getFullYear() + '-' + deuxChiffres(x.getMonth() + 1) + '-' + deuxChiffres(x.getDate()); }, heure: heure, jourCourt: jourCourt, jourMoyen: jourMoyen, dateLongue: dateLongue,
    nombre: nombre, uid: uid, pluriel: pluriel, normal: normal, couper: couper, majuscule: majuscule, dureeLisible: dureeLisible,
    ouvrir: function (id) { naviguer('#w-' + id); },
    accueil: function () { allerAccueil(); },
    memoire: function () { naviguer('#memoire'); },
    naviguer: function (cible) { naviguer(cible); },
    // Actions partagées
    creerNote: creerNote, modifierNote: modifierNote, supprimerNote: supprimerNote, nomBranche: nomBranche,
    brancheParNom: brancheParNom, liens: liens, voisins: voisins, chercherNotes: chercherNotes,
    creerTache: creerTache, creerMinuteur: creerMinuteur, ajouterWidget: ajouterWidget, retirerWidget: retirerWidget,
    trouverWidget: trouverWidget,
    sphere: function () { return sphere; },
    /* Fonction appelée quand on quitte la page (pour arrêter une minuterie) */
    surQuitter: function (fn) { quitterPage.push(fn); },
    dire: function (t, duree) { dire(t, duree); },
    /* Vue demandée pour une page (par « hologramme : carte graphique ») : lue une seule fois */
    vueDemandee: function (id) { var v = JARVIS.vueDemandee; if (v && v.id === id) { JARVIS.vueDemandee = null; return v.vue; } return null; }
  };
  JARVIS.api = api;

  /* =================================================================
     5. ACCUEIL
     ================================================================= */
  var $ = function (id) { return document.getElementById(id); };
  var sphere = null, reseau = null, galaxie = null, silhouette = null;
  var pc = window.matchMedia('(min-width: 1100px)');
  var reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var cartes = {}; // id → élément de la carte
  var PHRASE_VEILLE = 'En veille. Glisse pour tourner, clique pour explorer.';

  function appliquerStyle() {
    document.documentElement.style.setProperty('--etiquette-casse', d.style.capitales === false ? 'none' : 'uppercase');
    document.body.classList.toggle('sans-balayage', d.style.balayage === false);
    if (sphere) sphere.qualite(d.style.qualite || (d.style.densite === 'legere' ? 'legere' : 'auto'));
  }
  JARVIS.appliquerStyle = appliquerStyle;

  function rendreEntete() {
    $('e-nom').textContent = (d.assistant || 'JARVIS').toUpperCase();
    var sous = $('e-sous'); sous.textContent = 'Assistant personnel';
    if (d.prenom) { sous.appendChild(document.createTextNode(' · ')); sous.appendChild(h('b', { text: d.prenom })); }
    $('nom-assistant').textContent = (d.assistant || 'JARVIS').toUpperCase();
    $('chat-champ').placeholder = 'Écrire à ' + (d.assistant || 'JARVIS');
    $('astuce-nom').textContent = d.assistant || 'JARVIS';
    document.title = d.assistant || 'JARVIS';
  }
  function horloge() {
    var x = new Date();
    $('e-heure').textContent = deuxChiffres(x.getHours()) + ':' + deuxChiffres(x.getMinutes()) + ':' + deuxChiffres(x.getSeconds());
    $('e-date').textContent = dateLongue(x);
  }

  /* --- Carte d'un widget --- */
  function remplirCarte(el, w) {
    var c, info = '';
    try { c = w.carte(api) || {}; } catch (e) { console.error(e); c = { vide: { texte: 'Indisponible.', action: 'Ouvrir' } }; }
    try { info = w.info ? w.info(api) : ''; } catch (e) { console.error(e); }
    var cle = JSON.stringify([w.titre, info, c.valeur, c.unite, c.ligne, c.lignes, c.attention, c.vide, c.trio, typeof c.visuel === 'string' ? c.visuel : '']);
    if (el._cle === cle) return; // rien n'a changé
    el._cle = cle;
    el.innerHTML = '';
    el.appendChild(h('div', { class: 'p-tete' }, h('span', { class: 'etiquette', text: w.titre }), info ? h('span', { class: 'p-info', text: info }) : null));
    if (c.vide) {
      el.appendChild(h('div', { class: 'vide' }, c.vide.texte + ' ', c.vide.action ? h('b', { text: c.vide.action }) : null));
    } else if (c.trio) {
      el.appendChild(h('div', { class: 'trio' }, c.trio.map(function (x) { return h('div', {}, h('div', { class: 'v', text: x[1] }), h('div', { class: 'n', text: x[0] })); })));
      if (c.ligne) el.appendChild(h('div', { class: 'ligne', text: c.ligne }));
    } else {
      var v = typeof c.valeur === 'number' ? nombre(c.valeur) : String(c.valeur == null ? '' : c.valeur);
      var texte = h('div', { class: 'carte-texte' },
        h('div', { class: 'valeur' + (c.attention ? ' attention' : '') + (estTexte(v) ? ' texte' : '') }, v, c.unite ? h('span', { class: 'unite', text: c.unite }) : null),
        c.ligne ? h('div', { class: 'ligne', text: c.ligne }) : null);
      var corps = h('div', { class: 'carte-corps' }, texte);
      if (c.visuel) {
        var vis = h('div', { class: 'visuel' });
        if (typeof c.visuel === 'string') vis.innerHTML = c.visuel; else vis.appendChild(c.visuel);
        corps.appendChild(vis);
      }
      el.appendChild(corps);
      // Jusqu'à 3 lignes courtes, sur toute la largeur de la carte (ex. : les derniers mails)
      if (c.lignes && c.lignes.length) el.appendChild(h('div', { class: 'lignes' }, c.lignes.slice(0, 3).map(function (x) { return h('div', { class: 'ligne-courte' + (x.fort ? ' fort' : ''), text: x.texte || x }); })));
    }
    el.setAttribute('aria-label', w.titre + (w.aide ? '. ' + w.aide : ''));
    el.title = w.aide || '';
  }
  function creerCarte(w) {
    var el = h('article', { class: 'panneau holo carte', tabindex: '0', role: 'button', 'data-widget': w.id });
    if (observateurCartes) observateurCartes.observe(el); else el.classList.add('entre');
    el.addEventListener('mousedown', function (e) { e.preventDefault(); }); // pas de défilement au clic
    el.addEventListener('click', function () { naviguer('#w-' + w.id); });
    el.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); naviguer('#w-' + w.id); } });
    return el;
  }
  /* Une carte joue l'apparition en projection une seule fois, quand elle entre dans l'écran */
  var observateurCartes = window.IntersectionObserver ? new IntersectionObserver(function (entrees) {
    entrees.forEach(function (e) {
      if (!e.isIntersecting) return;
      // Une carte déjà en train de s'effacer (défilement rapide) n'est pas projetée
      if (!e.target.style.opacity) e.target.classList.add('entre');
      observateurCartes.unobserve(e.target);
    });
  }) : null;
  /* V4 bis : dossiers de l'accueil. Repliés par défaut (état gardé en mémoire seulement) ;
     ouvert, un dossier montre ses cartes juste sous lui, dans la même colonne. */
  var dossiersOuverts = {}, elDossiers = {};
  function carteDossier(dos, ws) {
    var el = elDossiers[dos.id];
    if (!el) {
      el = elDossiers[dos.id] = h('article', { class: 'panneau holo carte dossier', tabindex: '0', role: 'button', 'data-dossier': dos.id });
      if (observateurCartes) observateurCartes.observe(el); else el.classList.add('entre');
      el.addEventListener('mousedown', function (e) { e.preventDefault(); });
      var basculer = function () { dossiersOuverts[dos.id] = !dossiersOuverts[dos.id]; rendreCartes(); };
      el.addEventListener('click', basculer);
      el.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); basculer(); } });
    }
    var ouvert = !!dossiersOuverts[dos.id], cle = JSON.stringify([dos.nom, ouvert, ws.map(function (w) { return w.titre; })]);
    el.setAttribute('aria-expanded', String(ouvert));
    el.setAttribute('aria-label', 'Dossier ' + dos.nom + ', ' + pluriel(ws.length, 'widget', 'widgets') + (ouvert ? ', ouvert' : ', replié'));
    if (el._cle === cle) return el;
    el._cle = cle; el.innerHTML = '';
    var carres = '';
    ws.slice(0, 8).forEach(function (w, i) { carres += '<rect x="' + (8 + (i % 4) * 26) + '" y="' + (8 + Math.floor(i / 4) * 22) + '" width="18" height="14" fill="rgba(76,201,255,' + (ouvert ? '.35' : '.16') + ')" stroke="#4CC9FF" stroke-opacity=".7"/>'; });
    el.appendChild(h('div', { class: 'p-tete' }, h('span', { class: 'etiquette', text: dos.nom }), h('span', { class: 'p-info', text: ouvert ? 'dossier ouvert' : 'dossier' })));
    el.appendChild(h('div', { class: 'carte-corps' },
      h('div', { class: 'carte-texte' }, h('div', { class: 'valeur' }, nombre(ws.length), h('span', { class: 'unite', text: ws.length > 1 ? 'widgets' : 'widget' })),
        h('div', { class: 'ligne', text: (ouvert ? 'Toucher pour replier. ' : '') + ws.map(function (w) { return w.titre; }).join(', ') })),
      h('div', { class: 'visuel', html: '<svg viewBox="0 0 112 56" aria-hidden="true">' + carres + '</svg>' })));
    return el;
  }
  function rendreCartes() {
    var actifs = d.widgets.map(trouverWidget).filter(Boolean);
    var g = $('col-gauche'), dr = $('col-droite');
    var listeG = [], listeD = [];
    actifs.forEach(function (w, i) { (pc.matches && i % 2 === 1 ? listeD : listeG).push(w); });
    // Les dossiers suivent les cartes, en continuant l'alternance gauche / droite
    (d.dossiers || []).forEach(function (dos, k) {
      var ws = (dos.widgets || []).map(trouverWidget).filter(function (w) { return w && d.widgets.indexOf(w.id) < 0; });
      if (!ws.length) return;
      var liste = pc.matches && (actifs.length + k) % 2 === 1 ? listeD : listeG;
      liste.push({ dossier: dos, ws: ws });
      if (dossiersOuverts[dos.id]) ws.forEach(function (w) { liste.push({ w: w, dans: true }); });
    });
    var gardes = {};
    function placer(colonne, liste) {
      liste.forEach(function (x, i) {
        var el;
        if (x.dossier) el = carteDossier(x.dossier, x.ws);
        else {
          var w = x.w || x;
          el = cartes[w.id] || (cartes[w.id] = creerCarte(w));
          gardes[w.id] = true;
          remplirCarte(el, w);
          el.classList.toggle('dans-dossier', !!x.dans);
        }
        if (colonne.children[i] !== el) colonne.insertBefore(el, colonne.children[i] || null);
      });
      while (colonne.children.length > liste.length) colonne.removeChild(colonne.lastChild);
    }
    placer(g, listeG); placer(dr, listeD);
    Object.keys(cartes).forEach(function (id) { if (!gardes[id]) { if (cartes[id].parentNode) cartes[id].parentNode.removeChild(cartes[id]); delete cartes[id]; } });
    $('premiers-pas').hidden = !(d.widgets.length === 0 && d.notes.length === 0);
    if (JARVIS.defilement) JARVIS.defilement.recalculer();
  }
  JARVIS.dossierOuvert = function (id, oui) { if (oui != null) { dossiersOuverts[id] = !!oui; rendreCartes(); } return !!dossiersOuverts[id]; };
  /* Met à jour les cartes « en direct » (minuteurs, système) chaque seconde */
  function cartesEnDirect() {
    if (vue !== 'accueil') return; // l'accueil est caché : rien à rafraîchir (il l'est en y revenant)
    d.widgets.forEach(function (id) { var w = trouverWidget(id); if (w && w.direct && cartes[id]) remplirCarte(cartes[id], w); });
  }

  /* --- Les 3 derniers échanges (Toi / JARVIS), dans l'espace de conversation --- */
  function rendreEchange() {
    var e = $('echange'), nom = d.assistant || 'JARVIS';
    var derniers = d.conversation.slice(-6);
    e.innerHTML = '';
    if (!derniers.length) { e.appendChild(h('div', { class: 'vide-conv', text: 'Aucun échange. Tape « aide » pour commencer.' })); return; }
    derniers.forEach(function (m) {
      var j = m.qui === 'jarvis', enCours = m === JARVIS.messageEnEcriture; // réponse en train de s'écrire mot par mot
      var txt = h('span', { class: 'txt' + (enCours ? ' msg-ecriture' : ''), text: enCours ? '' : m.texte });
      if (enCours) JARVIS.remplirEcriture(txt);
      e.appendChild(h('div', { class: 'msg' + (j ? ' j' : '') }, h('span', { class: 'qui', text: j ? nom : 'Toi' }), txt));
    });
    e.scrollTop = e.scrollHeight;
    // Le même échange dans le fil (sphère en haut) et sous la grande sphère de la Mémoire
    if (JARVIS.espace) JARVIS.espace.rendreFil();
  }

  /* --- Ligne d'état --- */
  var minuterieDire = 0, messageEtat = null; // messageEtat : le message affiché pour l'instant (null = phrase de repos)
  function dire(texte, duree) {
    var l = $('ligne-etat'), c = $('conv-etat'), m = $('mem-etat'), k = $('etat-compact');
    l.textContent = texte; c.textContent = texte; if (m) m.textContent = texte;
    clearTimeout(minuterieDire);
    messageEtat = texte !== PHRASE_VEILLE ? texte : null;
    k.textContent = messageEtat || ''; // sphère en haut : seulement les messages (pas la phrase de repos)
    if (messageEtat) minuterieDire = setTimeout(function () { messageEtat = null; l.textContent = PHRASE_VEILLE; c.textContent = PHRASE_VEILLE; k.textContent = ''; if (m) m.textContent = texteMemoire(); }, duree || 5000);
  }
  /* Texte de la ligne d'état de la Mémoire : le message en cours, sinon les compteurs */
  JARVIS.texteEtatMemoire = function () { return messageEtat || texteMemoire(); };
  /* Ligne d'état sous la sphère de la Mémoire : les compteurs (jamais SUR la sphère) */
  function texteMemoire() { return pluriel(d.notes.length, 'note', 'notes') + ' · ' + pluriel(liens().length, 'lien', 'liens'); }
  JARVIS.texteMemoire = texteMemoire;

  /* --- État : pastille + sphère + onde --- */
  var NOMS_ETAT = { veille: 'Veille', ecoute: 'Écoute', recherche: 'Recherche', reponse: 'Réponse', alerte: 'Alerte', action: 'Action' };
  var etatTemp = null, etatTempFin = 0, champActif = false, saisieJusqua = 0, etatAffiche = '';
  function etat(nom, duree) {
    etatTemp = nom; etatTempFin = Date.now() + (duree || 2500);
    appliquerEtat();
    setTimeout(appliquerEtat, (duree || 2500) + 30);
  }
  function appliquerEtat() {
    var nom;
    if (alertes.length) nom = 'alerte';
    else if (JARVIS.actionEnCours) nom = 'action';
    else if (etatTemp && Date.now() < etatTempFin) nom = etatTemp;
    else nom = champActif ? 'ecoute' : 'veille';
    if (nom === etatAffiche) return;
    etatAffiche = nom;
    reveillerOnde();
    var p = $('pastille'), pc = $('pastille-compacte');
    p.className = 'pastille ' + nom; pc.className = 'pastille ' + nom;
    $('pastille-texte').textContent = NOMS_ETAT[nom]; pc.lastChild.textContent = NOMS_ETAT[nom];
    if (sphere) sphere.etat(nom);
  }
  JARVIS.etat = etat;
  JARVIS.appliquerEtat = appliquerEtat;
  JARVIS.ecoute = function (oui) { champActif = oui; appliquerEtat(); };
  JARVIS.saisie = function () { saisieJusqua = Date.now() + 700; reveillerOnde(); };

  /* --- Onde en segments sous le chat --- */
  var segments = [], reveillerOnde = function () {};
  function creerOnde() {
    var o = $('onde');
    // 48 petits rectangles en deux moitiés, avec un espace au centre
    for (var i = 0; i < 48; i++) {
      if (i === 24) o.appendChild(document.createElement('b'));
      var s = document.createElement('i'); o.appendChild(s); segments.push(s);
    }
    var niveau = 0, t = 0, dernier = 0, enCours = false, barre = $('barre'), visible = false;
    // L'onde ne tourne que si elle bouge : au repos, la boucle s'arrête (réveillée par l'état ou la saisie)
    function cible() { return reduit ? 0 : etatAffiche === 'reponse' ? 1 : (etatAffiche === 'ecoute' && Date.now() < saisieJusqua ? 0.45 : 0); }
    function anime(ts) {
      if (ts - dernier < 33) { requestAnimationFrame(anime); return; } // environ 30 images par seconde suffisent
      var dt = dernier ? Math.min(0.1, (ts - dernier) / 1000) : 0.033; dernier = ts; t += dt;
      var c = cible();
      niveau += (c - niveau) * Math.min(1, dt * 6);
      // Sous le champ : l'onde remplace les puces pendant l'écoute et la réponse
      var montrer = c > 0 || niveau > 0.05;
      if (montrer !== visible) { visible = montrer; barre.classList.toggle('onde-active', montrer); }
      if (c === 0 && niveau < 0.003) { niveau = 0; enCours = false; dernier = 0; return; } // repos : on arrête
      for (var i = 0; i < segments.length; i++) {
        var centre = 1 - Math.abs(i - 23.5) / 24;
        var repos = 2 + 1.5 * Math.abs(Math.sin(i * 1.7));
        var mouv = Math.abs(Math.sin(t * (3 + (i % 5) * 0.7) + i * 0.9)) * (0.4 + 0.6 * centre);
        var hh = repos + niveau * 13 * mouv;
        segments[i].style.transform = 'scaleY(' + (hh / 16).toFixed(3) + ')'; // échelle, pas de hauteur : aucun recalcul de mise en page
        segments[i].style.opacity = (0.45 + 0.55 * Math.min(1, niveau * mouv * 1.5)).toFixed(2);
      }
      requestAnimationFrame(anime);
    }
    reveillerOnde = function () { if (!enCours) { enCours = true; dernier = 0; requestAnimationFrame(anime); } };
    reveillerOnde();
  }

  /* --- Alertes (minuteurs et rappels arrivés à échéance) --- */
  var alertes = [];
  function verifierMinuteurs() {
    var now = Date.now(), change = false;
    d.minuteurs.slice().forEach(function (m) {
      if (m.fin <= now) {
        d.minuteurs = d.minuteurs.filter(function (x) { return x.id !== m.id; });
        alertes.push({ id: m.id, texte: m.type === 'rappel' ? 'Rappel : ' + (m.texte || 'c\'est l\'heure.') : 'Minuteur terminé · ' + dureeLisible(m.duree) });
        emettre('alerte', { id: m.id });
        journal(m.type === 'rappel' ? 'rappel' : 'minuteur', m.type === 'rappel' ? 'Rappel arrivé à échéance' : 'Minuteur terminé');
        change = true;
      }
    });
    if (change) { sauver(); rendreAlertes(); appliquerEtat(); rendreCartes(); if (vue === 'w-minuteurs' || vue === 'w-journal') rendreVue(true); }
  }
  function rendreAlertes() {
    // Sous la sphère (en haut de l'accueil) et dans l'espace de conversation (en bas)
    ['alertes', 'alertes-conv', 'alertes-fil'].forEach(function (idBoite) { rendreAlertesDans($(idBoite), idBoite === 'alertes'); });
  }
  function rendreAlertesDans(boite, annonce) {
    boite.innerHTML = '';
    alertes.forEach(function (a) {
      boite.appendChild(h('div', { class: 'panneau holo alerte-boite', role: annonce ? 'alert' : null },
        h('span', { class: 'txt', text: a.texte }),
        h('button', { class: 'btn petit', type: 'button', text: 'OK', onclick: function () {
          alertes = alertes.filter(function (x) { return x !== a; });
          rendreAlertes(); appliquerEtat();
        } })));
    });
  }

  /* --- Données de la sphère --- */
  function synchroSphere() {
    var l = liens();
    if (sphere) sphere.donnees(d.branches, d.notes, l);
    if (reseau) reseau.donnees(d.branches, d.notes, l);
    if (galaxie) galaxie.donnees(d.branches, d.notes, l);
    if (silhouette) silhouette.donnees(d.branches, d.notes, l);
  }

  /* Après chaque action : sauvegarde + mise à jour de tout ce qui est visible */
  function rafraichir() {
    sauver();
    toutRafraichir();
  }
  function toutRafraichir() {
    rendreEntete();
    rendreCartes();
    rendreEchange();
    synchroSphere();
    if (vue && vue !== 'accueil') rendreVue(true);
  }
  JARVIS.rafraichir = rafraichir;
  JARVIS.sauver = sauver;
  JARVIS.vierge = vierge; // V4 bis : test de génération des données d'exemple (graine fixe)
  JARVIS.sauvegardeBloquee = function () { return sauvegardeBloquee; };
  JARVIS.remplacerDonnees = remplacerDonnees;
  JARVIS.estSauvegarde = estSauvegarde;
  JARVIS.toutEffacer = toutEffacer;
  JARVIS.changerMode = changerMode;
  JARVIS.enDemo = function () { return enDemo; };
  JARVIS.cle = function () { return CLE; };
  JARVIS.tousLesWidgets = tousLesWidgets;
  JARVIS.donnees = function () { return d; };
  JARVIS.dire = dire;

  /* =================================================================
     6. NAVIGATION
     ================================================================= */
  var vue = null;            // vue affichée : 'accueil', 'memoire', 'w-taches', 'reglages'…
  var quitterPage = [];      // fonctions à appeler en quittant une page
  var defilementSauve = 0;
  JARVIS.vues = {};          // pages ajoutées par les autres fichiers (memoire, reglages, conversation, atelier)

  /* Chaque entrée de l'historique du navigateur garde sa « profondeur » depuis l'accueil :
     Échap et le bouton Retour du navigateur remontent pas à pas (scène → conversation → accueil),
     « ◂ Accueil » remonte d'un coup. */
  function profondeur() { var st = history.state; return st && st.jarvis && st.profondeur > 0 ? st.profondeur : 0; }
  function versAccueil(cible) { return !cible || cible === '#' || cible === '#accueil' || cible.charAt(0) !== '#'; }
  function naviguer(cible) {
    if (('#' + (vue || '')) === cible || (versAccueil(cible) && vue === 'accueil')) return;
    if (vue === 'accueil') sauverDefilement();
    // Une réponse de JARVIS qui ouvre un visuel : petite carte dans le fil (« Rouvrir »)
    var a = JARVIS.attenteVisuel;
    if (a && Date.now() < a.jusqua && !versAccueil(cible) && cible !== '#conversation') { a.message.visuel = { aller: cible }; JARVIS.attenteVisuel = null; }
    history.pushState({ jarvis: true, profondeur: versAccueil(cible) ? 0 : profondeur() + 1 }, '', cible);
    route();
  }
  function retour() {
    if (vue === 'accueil') return;
    if (profondeur() > 0) history.back();
    else { history.replaceState(null, '', location.pathname + location.search); route(); }
  }
  function allerAccueil() {
    if (vue === 'accueil') return;
    var n = profondeur();
    if (n > 0) history.go(-n);
    else { history.replaceState(null, '', location.pathname + location.search); route(); }
  }
  JARVIS.naviguer = naviguer;
  JARVIS.retour = retour;
  JARVIS.allerAccueil = allerAccueil;
  JARVIS.vue = function () { return vue; };

  function sauverDefilement() { defilementSauve = window.scrollY; }
  /* Les états : 'accueil' (grande sphère), 'conversation' et 'page' (sphère en haut, « compacte »), 'memoire' */
  var modeCourant = null;
  function estCompact(nom) { return nom === 'conversation' || nom === 'page'; }
  function mode(nom) {
    var avant = modeCourant, b = document.body;
    if (JARVIS.espace) JARVIS.espace.avantChangement(avant, nom);
    modeCourant = nom;
    b.classList.remove('mode-accueil', 'mode-conversation', 'mode-page', 'mode-memoire');
    b.classList.add('mode-' + nom);
    b.classList.toggle('compact', estCompact(nom));
    $('scene').hidden = nom !== 'memoire';
    $('page').hidden = nom !== 'page';
    $('pastille').setAttribute('aria-hidden', String(estCompact(nom)));
    $('e-etat').setAttribute('aria-hidden', String(!estCompact(nom)));
    if (sphere) { sphere.mode(nom); sphere.compact(estCompact(nom)); }
    if (nom === 'memoire') mesurerZone();
    if (JARVIS.espace) JARVIS.espace.changer(avant, nom);
    // Qui veut savoir que le mode change (ex. : js/initiatives.js)
    (JARVIS.quandMode || []).forEach(function (fn) { try { fn(avant, nom); } catch (e) { console.error(e); } });
  }
  JARVIS.quandMode = [];
  JARVIS.modeActuel = function () { return modeCourant || 'accueil'; };
  JARVIS.estCompact = function () { return estCompact(modeCourant); };

  /* --- Où dessiner la sphère, selon le mode (coordonnées de l'écran) ---
     Accueil PC : centre à 40 % de la hauteur, rayon 27 % de la hauteur.
     Accueil téléphone : rayon min(46 % de la largeur, 20 % de la hauteur), centre à 31 %.
     Page : petite, en haut. Mémoire : rayon 40 % de la hauteur disponible. */
  function cadreAccueil() {
    var W = window.innerWidth, H = window.innerHeight;
    if (W >= 1100) {
      var col = Math.max(320, Math.min(400, W * 0.22));
      return { cx: W / 2, cy: H * 0.40, R: Math.max(60, Math.min(H * 0.27, (W - 2 * col - 2 * 44 - 2 * 56) / 2)) };
    }
    return { cx: W / 2, cy: H * 0.31, R: Math.min(W * 0.46, H * 0.20) };
  }
  /* Sphère compacte (conversation, scène) : centre à 11 % de la hauteur, rayon 8 % (jamais moins de 140 px de diamètre) */
  function cadreCompact() {
    var W = window.innerWidth, H = window.innerHeight;
    return { cx: W / 2, cy: H * 0.11, R: Math.max(70, H * 0.08) };
  }
  /* Mémoire : la zone de la sphère est mesurée une fois (ouverture, changement de taille), pas à chaque image */
  var zoneMemoire = null;
  function mesurerZone() {
    var z = $('sphere-zone').getBoundingClientRect();
    zoneMemoire = z.width && z.height ? { l: z.left, t: z.top, w: z.width, h: z.height } : null;
  }
  function cadreSphere() {
    var m = JARVIS.modeActuel();
    // « JARVIS agit sur l'écran » : la sphère se fait petite, en haut
    if (JARVIS.actionEnCours) return { cx: window.innerWidth / 2, cy: Math.min(134, window.innerHeight * 0.16), R: Math.min(46, window.innerHeight * 0.06) };
    if (m === 'accueil') return cadreAccueil();
    if (estCompact(m)) return cadreCompact();
    var z = zoneMemoire;
    if (!z) return cadreAccueil();
    return { cx: z.l + z.w / 2, cy: z.t + z.h / 2, R: Math.max(40, Math.min(z.h * 0.40, z.w * 0.46)) };
  }
  JARVIS.cadreAccueil = cadreAccueil;
  JARVIS.cadreCompact = cadreCompact;
  /* Variables CSS : le nom et la conversation se placent sous la sphère de l'accueil */
  function placerSousSphere() {
    var c = cadreAccueil(), r = document.documentElement.style;
    r.setProperty('--s-cy', c.cy.toFixed(1) + 'px'); r.setProperty('--s-r', c.R.toFixed(1) + 'px');
    if (JARVIS.defilement) JARVIS.defilement.recalculer();
  }
  function fermerVue() {
    quitterPage.forEach(function (fn) { try { fn(); } catch (e) { console.error(e); } });
    quitterPage = [];
    if (JARVIS.vues.memoire && JARVIS.vues.memoire.fermer) JARVIS.vues.memoire.fermer();
  }

  /* Zone de la sphère (branche de la mémoire) liée à chaque module : elle s'allume à l'ouverture */
  var ZONES_MODULES = { sport: 'Sport', revisions: 'Études', appris: 'Études', forme: 'Santé', energie: 'Santé', carnet: 'Réflexion',
    trading: 'Argent', depense: 'Argent', x: 'X', idee: 'Idées', objectifs: 'Projets', taches: 'Projets', developpeur: 'Projets', memoire: 'Lecture' };
  JARVIS.zonesModules = ZONES_MODULES;

  function route() {
    var cible = decodeURIComponent(location.hash.slice(1)) || 'accueil';
    if (cible === vue) return;
    if (vue === 'accueil') sauverDefilement();
    if (cible !== 'w-memoire') JARVIS.noteAEditer = null;
    fermerVue();
    vue = cible;
    rendreVue(false);
    document.dispatchEvent(new CustomEvent('jarvis-vue', { detail: vue })); // V4 bis : changement de vue (visite de la démo)
  }

  function rendreVue(rafraichissement) {
    var p = $('page');
    if (vue === 'accueil') {
      mode('accueil');
      if (JARVIS.surveillerMinisDirects) JARVIS.surveillerMinisDirects(); // V4 bis : les minis « en direct » repartent
      rendreCartes();
      // Retour exact à la position de défilement d'avant (déjà gardée si l'accueil était seulement effacé)
      if (Math.abs(window.scrollY - defilementSauve) > 1) window.scrollTo(0, defilementSauve);
      requestAnimationFrame(function () { if (Math.abs(window.scrollY - defilementSauve) > 1) window.scrollTo(0, defilementSauve); if (JARVIS.defilement) JARVIS.defilement.recalculer(); });
      return;
    }
    // Conversation : la sphère monte, le fil occupe l'espace dessous
    if (vue === 'conversation') {
      mode('conversation');
      return;
    }
    if (vue === 'memoire' && JARVIS.vues.memoire) {
      mode('memoire');
      if (!rafraichissement) emettre('module', { id: 'memoire', zone: null });
      if (rafraichissement) JARVIS.vues.memoire.rafraichir(); else JARVIS.vues.memoire.ouvrir();
      return;
    }
    var w = vue.slice(0, 2) === 'w-' ? trouverWidget(vue.slice(2)) : null;
    var autre = JARVIS.vues[vue];
    if (!w && !autre) { vue = 'accueil'; history.replaceState(null, '', location.pathname + location.search); rendreVue(false); return; }
    mode('page');
    if (!rafraichissement) emettre('module', { id: w ? w.id : vue, zone: ZONES_MODULES[w ? w.id : vue] || null });
    var haut = rafraichissement ? p.scrollTop : 0;
    if (rafraichissement) { quitterPage.forEach(function (fn) { try { fn(); } catch (e) { console.error(e); } }); quitterPage = []; }
    p.innerHTML = '';
    var titre = w ? w.titre : autre.titre;
    var dedans = h('div', { class: 'page-dedans' });
    var corps = h('div', { class: 'page-corps' });
    // En-tête du panneau de la scène : titre, heure de mise à jour, Épingler (met ce module sur l'accueil), Agrandir, Fermer
    var epingle = w ? d.widgets.indexOf(w.id) >= 0 : true;
    if (JARVIS.espace) JARVIS.espace.entete({ titre: titre, widget: !!w, epingle: epingle, surEpingler: function () {
      ajouterWidget(w.id); rafraichir(); dire('Épinglé à l’accueil.');
    } });
    dedans.appendChild(corps);
    p.appendChild(dedans);
    projeter = !rafraichissement;
    try {
      if (w) w.page(corps, api); else autre.rendre(corps, api);
    } catch (e) { console.error(e); corps.appendChild(h('p', { class: 'phrase', text: 'Cette page a un problème.' })); }
    projeter = true;
    if (rafraichissement) p.scrollTop = haut;
    else { p.scrollTop = 0; if (JARVIS.espace) JARVIS.espace.nouvelleScene(); }
  }

  /* --- Aller au champ « Écrire à JARVIS » (avec la lettre tapée) ---
     Accueil : descend en douceur tout en bas ; ailleurs : le champ est déjà là (le fil revient si besoin). */
  function versLeChamp(lettre) {
    if (JARVIS.assistance) JARVIS.assistance.astuceVue(); // l'astuce du premier lancement a servi
    if (vue === 'accueil') { JARVIS.allerAuChat(lettre); return; }
    if (JARVIS.espace) JARVIS.espace.montrerFil();
    var champ = $('chat-champ');
    champ.focus({ preventScroll: true });
    if (lettre) { champ.value += lettre; champ.dispatchEvent(new Event('input', { bubbles: true })); }
  }
  JARVIS.versLeChamp = versLeChamp;

  /* --- Où la sphère peut poser ses étiquettes orange sans rien recouvrir (coordonnées du canvas) ---
     À gauche et à droite de la sphère, entre l'en-tête et le bas de l'écran, hors des cartes visibles. */
  function zonesLibres(pos, E) {
    var W = window.innerWidth, H = window.innerHeight, haut = 84, bas = H - 12;
    var m = JARVIS.modeActuel(), g = 16, dG = pos.cx - E * 1.12 - 18, xD = pos.cx + E * 1.12 + 18, dD = W - 16;
    if (m === 'memoire') {
      // De chaque côté : sous le contenu des panneaux (la fiche, la liste des branches)
      haut = Math.max(haut, $('mem-haut').getBoundingClientRect().bottom + 8);
      var hautG = Math.max(haut, basContenu($('mem-gauche')) + 14), hautD = Math.max(haut, basContenu($('mem-droite')) + 14);
      return [{ x: g, y: hautG, w: dG - g, h: bas - hautG, cote: 'g' }, { x: xD, y: hautD, w: dD - xD, h: bas - hautD, cote: 'd' }];
    } else if (estCompact(m)) {
      // Sphère en haut : à gauche et à droite d'elle, sous l'en-tête, au-dessus du fil et de la scène
      haut = $('entete').offsetHeight; bas = Math.round(H * 0.21) - 4;
    } else if (m === 'accueil') {
      // Entre les colonnes de cartes
      var cg = $('col-gauche').getBoundingClientRect(), cd = $('col-droite').getBoundingClientRect();
      if (cg.width) g = Math.max(g, cg.right + 10);
      if (cd.width) dD = Math.min(dD, cd.left - 10);
    } else {
      bas = Math.min(bas, pos.cy + E * 1.6);
    }
    return [{ x: g, y: haut, w: dG - g, h: bas - haut, cote: 'g' }, { x: xD, y: haut, w: dD - xD, h: bas - haut, cote: 'd' }];
  }

  function basContenu(el) {
    var bas = 0;
    for (var c = el.firstElementChild; c; c = c.nextElementSibling) bas = Math.max(bas, c.getBoundingClientRect().bottom);
    return bas;
  }

  /* --- La sphère écoute le bus d'activité --- */
  var minuterieOrange = 0;
  function brancherBus() {
    if (!JARVIS.activite) return;
    JARVIS.activite.sur(function (type, x) {
      switch (type) {
        case 'saisie': sphere.effet('ecoute'); break;
        case 'question': {
          var a = x.activation;
          sphere.activation(a);
          clearTimeout(minuterieOrange);
          // Compteur dans la ligne d'état (jamais sur la sphère)
          if (a.vide) { if (!x.commande) dire('Aucune note à relier.', 6000); }
          else if (a.aucun || !a.neurones.length) { if (!x.commande) dire('Aucune note ne correspond.', 6000); }
          else minuterieOrange = setTimeout(function () { dire(pluriel(a.neurones.length, 'neurone', 'neurones') + ' · ' + pluriel(a.liens.length, 'connexion', 'connexions'), 9000); }, 300);
          break;
        }
        case 'mot': sphere.effet('mot', { longueur: x.longueur }); break;
        case 'fin-reponse': sphere.finReponse(); break;
        case 'note-creee': sphere.effet('naissance', { id: x.id }); break;
        case 'note-supprimee': sphere.effet('dissolution', { id: x.id }); break;
        case 'note-modifiee': sphere.effet('halo', { id: x.id }); break;
        case 'tache-cochee': case 'valider': sphere.effet('eclair'); break;
        case 'bilan': case 'seance': case 'trade': sphere.effet('impulsion'); break;
        case 'module': sphere.effet('zone', { nom: x.zone }); break;
        case 'alerte': etat('alerte', 1400); break;
        case 'action': appliquerEtat(); break;
        case 'calme': etat('veille', 100); break;
        // V4 bis : une étape de scénario montre le chemin orange de ses notes ; la fin éteint l'orange 9 s plus tard
        case 'scenario':
          if (x.fin) { sphere.finReponse(); break; }
          if (x.activation && !x.activation.aucun && x.activation.neurones.length) { sphere.activation(x.activation); dire(pluriel(x.activation.neurones.length, 'neurone', 'neurones') + ' · ' + pluriel(x.activation.liens.length, 'connexion', 'connexions'), 6000); }
          break;
      }
    });
  }

  /* =================================================================
     7. DÉMARRAGE
     ================================================================= */
  /* Les 3 autres vues de la Mémoire (Réseau, Galaxie, Silhouette) ne sont pas chargées au démarrage :
     elles arrivent quand le navigateur est libre, ou tout de suite si on ouvre la Mémoire. */
  var promesseVues = null;
  function chargerVuesMemoire() {
    if (promesseVues) return promesseVues;
    promesseVues = Promise.all(['js/reseau.js', 'js/galaxie.js', 'js/silhouette.js'].map(function (src) {
      return new Promise(function (ok) {
        var s = document.createElement('script');
        s.src = src; s.async = false; s.onload = ok; s.onerror = function () { console.error('Fichier introuvable : ' + src); ok(); };
        document.head.appendChild(s);
      });
    })).then(brancherVuesMemoire);
    return promesseVues;
  }
  function brancherVuesMemoire() {
    if (window.Reseau && !reseau) reseau = window.Reseau.creer($('reseau'));
    if (window.Galaxie && !galaxie) galaxie = window.Galaxie.creer($('galaxie'));
    if (window.Silhouette && !silhouette) silhouette = window.Silhouette.creer($('silhouette'));
    JARVIS.reseauVue = reseau; JARVIS.galaxieVue = galaxie; JARVIS.silhouetteVue = silhouette;
    [reseau, galaxie, silhouette].forEach(function (v) {
      if (!v || v._branchee) return;
      v._branchee = true;
      v.surClic(function (id) { if (vue === 'memoire' && JARVIS.vues.memoire) JARVIS.vues.memoire.choisir(id); });
    });
    synchroSphere();
  }
  JARVIS.chargerVuesMemoire = chargerVuesMemoire;

  function demarrer() {
    placerSousSphere();
    sphere = window.Sphere.creer($('sphere'), { cadre: cadreSphere, onde: true, zonesLibres: zonesLibres });
    brancherBus();
    JARVIS.sphereVue = sphere;
    // Les vues Réseau, Galaxie et Silhouette : après le chargement, quand le navigateur est libre
    var plusTard = function () { (window.requestIdleCallback || function (f) { setTimeout(f, 300); })(chargerVuesMemoire, { timeout: 2000 }); };
    if (document.readyState === 'complete') plusTard(); else window.addEventListener('load', plusTard);
    appliquerStyle();
    sphere.surClic(function (id) {
      if (vue === 'memoire') { if (JARVIS.vues.memoire) JARVIS.vues.memoire.choisir(id); }
      else if (estCompact(modeCourant) && !id) allerAccueil(); // sphère en haut : un clic dans le vide ramène à l'accueil
      else { JARVIS.choixAuDepart = id; naviguer('#memoire'); }
    });
    // Clic sur un titre orange : la fiche de la note s'ouvre (dans la Mémoire)
    sphere.surEtiquette(function (id) {
      if (vue === 'memoire') { if (JARVIS.vues.memoire) JARVIS.vues.memoire.choisir(id); }
      else { JARVIS.choixAuDepart = id; naviguer('#memoire'); }
    });

    rendreEntete(); horloge(); creerOnde(); rendreEchange(); rendreAlertes(); synchroSphere();
    dire(PHRASE_VEILLE);
    appliquerEtat();

    // Boutons « data-aller » (premiers pas, Personnaliser)
    document.addEventListener('click', function (e) {
      var b = e.target.closest('[data-aller]');
      if (b) naviguer(b.getAttribute('data-aller'));
    });
    // Clavier : Échap = un pas en arrière (scène agrandie → scène → conversation → accueil) ;
    // « / » ou n'importe quelle lettre (hors d'un champ, sans Ctrl ni Alt) = écrire à JARVIS
    document.addEventListener('keydown', function (e) {
      if (e.defaultPrevented) return;
      var dansChamp = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable;
      if (e.key === 'Escape') {
        if (JARVIS.espace && JARVIS.espace.echap()) { e.preventDefault(); return; }
        if (vue !== 'accueil') { e.preventDefault(); retour(); } else if (dansChamp) e.target.blur();
        return;
      }
      if (dansChamp || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      var lettre = e.key.length === 1 && /[0-9A-Za-zÀ-ÿ]/.test(e.key);
      if (e.key === '/' || lettre) { e.preventDefault(); versLeChamp(lettre ? e.key : ''); }
    });
    window.addEventListener('popstate', route);
    window.addEventListener('hashchange', route);
    pc.addEventListener('change', function () { rendreCartes(); });
    window.addEventListener('resize', function () { placerSousSphere(); if (modeCourant === 'memoire') mesurerZone(); });
    if (window.ResizeObserver) new ResizeObserver(function () { if (modeCourant === 'memoire') mesurerZone(); }).observe($('sphere-zone'));
    $('btn-accueil').addEventListener('click', allerAccueil);

    setInterval(function () { horloge(); verifierMinuteurs(); cartesEnDirect(); appliquerEtat(); }, 1000);
    route();
    if (!vue) { vue = 'accueil'; rendreVue(false); }
    // En-tête et nom placés, polices chargées (1 s au plus) : on les montre (aucun décalage au chargement)
    var montrer = function () { document.body.classList.add('pret'); };
    if (document.fonts && document.fonts.load) {
      var polices = ['400 16px Rajdhani', '500 16px Rajdhani', '600 16px Rajdhani', '400 16px "JetBrains Mono"', '600 16px "JetBrains Mono"'].map(function (f) { return document.fonts.load(f); });
      Promise.race([Promise.all(polices), new Promise(function (ok) { setTimeout(ok, 1000); })]).then(montrer, montrer);
    }
    else montrer();
  }
  document.addEventListener('DOMContentLoaded', demarrer);
})();
