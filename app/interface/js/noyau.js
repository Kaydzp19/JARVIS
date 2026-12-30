/* =====================================================================
   JARVIS · Le noyau
   ---------------------------------------------------------------------
   Ce fichier contient :
   1. les petits outils (dates, nombres, textes) ;
   2. les données de l'interface (rangées par l'application), et les notes (lues dans les fichiers .md) ;
   3. les actions (créer une note, une tâche, un minuteur…) ;
   4. le registre des widgets et la boîte à outils « api » ;
   5. l'état, les alertes, les données de la sphère ;
   6. la navigation (#a-forme/seances, #memoire, #reglages…).
   L'accueil est dans js/accueil.js, les mini-apps dans js/appli.js.
   ===================================================================== */
(function () {
  'use strict';

  var JARVIS = window.JARVIS = {};
  var VERSION = 1;
  JARVIS.pont = window.Pont;
  JARVIS.sources = {};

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
      widgets: [],          // gardé pour lire les données de la 0.1
      branches: [],         // { id, nom, parent } : les dossiers des notes (jamais sauvegardés ici, voir « La mémoire »)
      notes: [],            // { id, num, titre, texte (début), branche, modifie, sensible } : lues dans les fichiers .md
      regions: {},          // vue Silhouette : { nom de branche: région du corps }
      dossiersVides: [],    // dossiers créés à la main, encore sans note
      vueNotes: 'direct',   // les notes : 'lecture', 'direct' (aperçu en direct) ou 'source'
      taches: [],           // { id, titre, jour, heure, faite, cree, uidIcs }
      minuteurs: [],        // { id, type, texte, fin, duree }
      compteurs: [],        // widgets simples : { id, titre, aide, unite, valeurs: [{ t, v }] }
      conversation: [],     // { qui: 'toi' | 'jarvis', t, texte, ia, faits, commande, panne }
      ia: { modele: 'auto', effort: 'normal', projet: '' }, // qui répond, avec quel effort, sur quel projet (js/dialogue.js)
      discussion: null,     // la conversation ouverte { id, titre, projet, modele, t } ; ses messages sont dans « conversation »
      discussions: [],      // les conversations rangées { id, titre, projet, modele, t, messages }
      style: { capitales: true, densite: 'normale', balayage: true, qualite: 'auto', fps: false },
      initiatives: {},      // interrupteurs (Réglages) : { id: false } pour en couper une
      holos: [],            // hologrammes épinglés
      v5: null,             // l'accueil (places, tailles, fiches, corbeille), voir js/fiches.js
      projets: [],          // { id, nom, branche, moteur, taches: [{ id, titre, faite }] }
      suivis: {},           // { idBrique: { unite, valeurs: [{ id, t, v, texte }] } } : les nombres saisis à la main
      progres: [],          // { id, nom, unite, points: [{ jour, v }] } (Forme, Progrès)
      defaire: []           // ce que « annule » peut défaire dans l'interface (js/entretien.js)
    };
  }
  var memoire = { notes: [], branches: [], liens: [], coffre: null, attendues: 0, dans_icloud: [], conflits: [], sans_vecteur: 0, projets: [], entre_projets: 0, lue: false };
  function completer(o) {
    var v = vierge();
    if (!o || typeof o !== 'object') return v;
    Object.keys(v).forEach(function (k) { if (o[k] === undefined || o[k] === null) o[k] = v[k]; });
    if (!o.style || typeof o.style !== 'object') o.style = v.style;
    Object.keys(v.style).forEach(function (k) { if (o.style[k] === undefined) o.style[k] = v.style[k]; });
    if (typeof o.style.texte === 'string') o.style.texte = { grand: 1.12, 'tres-grand': 1.25 }[o.style.texte] || 1; // réglage de la 0.1
    o.version = VERSION;
    o.notes = memoire.notes; o.branches = memoire.branches;
    return o;
  }
  /* Les données viennent de l'application, posées avant le chargement de la page */
  var d = completer(window.Pont.donnees);
  var sauvegardeBloquee = false, minuterieSauver = 0, sauvegardeEnCours = false, aSauver = false;
  /* Ce qui part au moteur : jamais les notes (elles sont dans leurs fichiers) ni un aperçu pas encore accepté */
  function aRanger() {
    var o = Object.assign({}, d, { notes: [], branches: [] }), a = JARVIS.apercuEnCours && JARVIS.apercuEnCours();
    if (a) Object.keys(a).forEach(function (k) { o[k] = JSON.parse(a[k]); });
    return o;
  }
  /* Les changements rapprochés sont regroupés (150 ms) ; une seule écriture à la fois, toujours la plus récente */
  function sauver() { aSauver = true; if (!minuterieSauver) minuterieSauver = setTimeout(sauverTout, 150); }
  /* Langue et couleurs : gardées d'abord, puis la fenêtre se refait. */
  function rouvrir() {
    clearTimeout(minuterieSauver); minuterieSauver = 0; aSauver = false;
    window.Pont.appeler('enregistrer', { donnees: aRanger() }).then(function () { return window.Pont.appeler('page_rouvrir'); }).catch(function (e) { dire(String(e), 9000); });
  }
  function sauverTout() {
    clearTimeout(minuterieSauver); minuterieSauver = 0;
    if (!aSauver || sauvegardeEnCours) return;
    aSauver = false; sauvegardeEnCours = true;
    window.Pont.appeler('enregistrer', { donnees: aRanger() }).then(function () { sauvegardeBloquee = false; }, function (e) {
      if (!sauvegardeBloquee) { sauvegardeBloquee = true; dire('Sauvegarde impossible : ' + e, 15000); }
      aSauver = true; setTimeout(sauver, 5000); // on réessaie : rien n'est perdu tant que JARVIS est ouvert
    }).then(function () { sauvegardeEnCours = false; if (aSauver && !sauvegardeBloquee) sauverTout(); });
  }
  window.addEventListener('pagehide', sauverTout);
  /* Vérifie qu'un objet ressemble à une sauvegarde JARVIS */
  function estSauvegarde(o) {
    return !!o && typeof o === 'object' && o.version >= 1 && Array.isArray(o.notes) && Array.isArray(o.widgets) && Array.isArray(o.branches);
  }
  /* Importer : remplace toutes les données de l'interface */
  function remplacerDonnees(o) {
    // Un fichier abîmé ou d'ailleurs : une donnée d'une autre forme que la nôtre est laissée de côté
    var v = vierge(); Object.keys(v).forEach(function (k) { if (v[k] !== null && o[k] != null && (typeof o[k] !== typeof v[k] || Array.isArray(o[k]) !== Array.isArray(v[k]))) delete o[k]; else if (Array.isArray(o[k])) o[k] = o[k].filter(function (x) { return x != null; }); });
    if (o.v5 && (typeof o.v5 !== 'object' || Array.isArray(o.v5))) delete o.v5;
    d = completer(o); sauver(); appliquerStyle(); toutRafraichir(); }
  function toutEffacer() { d = completer(vierge()); sauver(); appliquerStyle(); toutRafraichir(); }

  /* =================================================================
     3. ACTIONS
     ================================================================= */
  /* Le vrai journal est tenu par l'application. On ne lui envoie que l'action : ni titre, ni nom, ni contenu. */
  function journal(mot, texte) {
    window.Pont.appeler('noter', { quoi: mot + ', ' + String(texte).split(/ : | dans | le \d| à \d/)[0] }).catch(function () {});
    annoncer(mot, texte);
  }
  /* Le journal annonce aussi l'action au bus d'activité (la sphère réagit) : un seul endroit */
  var ANNONCES = [
    ['tâche', /^Tâche faite/, 'tache-cochee'],
    ['validation', /^Validé/, 'valider'],
    ['carnet', /^Bilan/, 'bilan'],
    ['sport', /^Séance/, 'seance']
  ];
  function annoncer(mot, texte) {
    if (!JARVIS.activite) return;
    for (var i = 0; i < ANNONCES.length; i++) {
      if (ANNONCES[i][0] === mot && ANNONCES[i][1].test(texte)) { JARVIS.activite.emettre(ANNONCES[i][2], { texte: texte }); return; }
    }
  }
  function emettre(type, details) { if (JARVIS.activite) JARVIS.activite.emettre(type, details); }
  /* ---- La mémoire : les vraies notes .md, lues par l'application ----
     Une branche = un dossier : « b:Projets/Jardin » est dans « b:Projets ». */
  function dossierDe(chemin) { var i = chemin.lastIndexOf('/'); return i < 0 ? 'Libre' : chemin.slice(0, i); }
  function dossiers(noms) {
    var tous = {};
    noms.concat(d.dossiersVides).forEach(function (n) { var p = n.split('/'); while (p.length) { tous[p.join('/')] = true; p.pop(); } });
    return Object.keys(tous).sort(function (a, b) { return a.localeCompare(b); }).map(function (n) { var i = n.lastIndexOf('/'); return { id: 'b:' + n, nom: n.slice(i + 1), chemin: n, parent: i < 0 ? undefined : 'b:' + n.slice(0, i), region: d.regions[n.split('/')[0]] }; });
  }
  function majMemoire() {
    return window.Pont.appeler('memoire').then(function (v) {
      var parNum = {};
      memoire = { lue: true, coffre: v.coffre, attendues: v.attendues, dans_icloud: v.dans_icloud || [], conflits: v.conflits, sans_vecteur: v.sans_vecteur, projets: v.projets, entre_projets: v.entre_projets, branches: [], liens: [], notes: v.notes.map(function (f) {
        parNum[f.id] = f.chemin;
        return { id: f.chemin, num: f.id, titre: f.titre, texte: f.extrait, branche: 'b:' + dossierDe(f.chemin), cree: f.modifie, modifie: f.modifie, sensible: f.sensible };
      }) };
      memoire.branches = dossiers(memoire.notes.map(function (n) { return n.branche.slice(2); }));
      memoire.liens = v.liens.map(function (l) { return [parNum[l[0]], parNum[l[1]], l[3] ? 0.15 : 0.4 + 0.6 * l[2], l[2]]; });
      d.notes = memoire.notes; d.branches = memoire.branches;
      toutRafraichir();
      return memoire;
    }, function (e) { console.warn('mémoire : ' + e); });
  }
  JARVIS.majMemoire = majMemoire;
  JARVIS.memoire = function () { return memoire; };
  /* Un dossier sans note : gardé par l'interface, il devient réel avec sa première note */
  function creerDossier(chemin) {
    chemin = String(chemin).replace(/[\\:*?"<>|]/g, ' ').replace(/\s+/g, ' ').replace(/ ?\/ ?/g, '/').replace(/^[\/ .]+|[\/ .]+$/g, '');
    if (!chemin) return null;
    if (d.dossiersVides.indexOf(chemin) < 0) d.dossiersVides.push(chemin);
    memoire.branches = d.branches = dossiers(d.notes.map(function (n) { return n.branche.slice(2); }));
    return d.branches.find(function (b) { return b.chemin === chemin; });
  }
  function nomBranche(id) { return String(id || '').replace(/^b:/, '').split('/').pop() || 'Libre'; }
  /* Titre d'une note : le texte sans les [[ ]], coupé proprement */
  function titreDepuisTexte(texte) {
    var t = String(texte || '').replace(/\[\[|\]\]/g, '').split(/\n/)[0].replace(/^#+ /, '').replace(/\s+/g, ' ').trim();
    return couper(t, 60) || 'Sans titre';
  }
  /* Un chemin libre dans un sous-dossier (le moteur ne range seul que dans un dossier du premier niveau) */
  function cheminLibre(dossier, titre) {
    var base = String(titre).replace(/[\\/:*?"<>|#^\[\]]/g, ' ').replace(/\s+/g, ' ').replace(/^[ .]+|[ .]+$/g, '') || 'Sans titre', c = dossier + '/' + base + '.md';
    for (var i = 2; d.notes.some(function (n) { return n.id.toLowerCase() === c.toLowerCase(); }); i++) c = dossier + '/' + base + ' ' + i + '.md';
    return c;
  }
  /* Écrire une note : l'application range le fichier. Renvoie une promesse { chemin, etat, message }. */
  function enregistrerNote(o) {
    var titre = couper(o.titre || titreDepuisTexte(o.texte), 80), dossier = String(o.branche || 'Libre').replace(/^b:/, '');
    var chemin = o.id || (dossier.indexOf('/') > 0 ? cheminLibre(dossier, titre) : null);
    return window.Pont.appeler('note_enregistrer', { chemin: chemin, titre: titre, branche: dossier, texte: String(o.texte || ''), avant: o.avant || null }).then(function (r) {
      return majMemoire().then(function () {
        if (r.etat === 'fait') emettre(o.id ? 'note-modifiee' : 'note-creee', { id: r.chemin });
        if (JARVIS.mains) JARVIS.mains.rafraichir();
        return r;
      });
    });
  }
  function jeterNote(id) {
    emettre('note-supprimee', { id: id });
    return window.Pont.appeler('note_jeter', { chemin: id }).then(function (r) { dire(r.message); if (JARVIS.mains) JARVIS.mains.rafraichir(); return majMemoire(); }, dire);
  }
  /* Le projet auquel appartient un dossier (ou null) : les projets sont étanches */
  function projetDeBranche(id) {
    var c = String(id || '') + '/', p = d.projets.find(function (x) { return x.branche && c.indexOf(x.branche + '/') === 0; });
    return p ? p.id : null;
  }
  function liens() { return memoire.liens; }
  function voisins(id) {
    var res = [];
    memoire.liens.forEach(function (l) { if (l[0] === id) res.push(l[1]); else if (l[1] === id) res.push(l[0]); });
    return res;
  }
  /* Cherche dans le texte entier des notes. Renvoie une promesse de notes. */
  function chercherNotes(mot) {
    return window.Pont.appeler('memoire_trouver', { mots: String(mot || '') }).then(function (nums) {
      return nums.map(function (k) { return d.notes.find(function (n) { return n.num === k; }); }).filter(Boolean);
    }, function () { return []; });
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
  /* Anciens noms, gardés pour les modules : l'accueil est rangé par l'agent d'entretien (js/entretien.js) */
  function ajouterWidget() { if (JARVIS.poserFiches) JARVIS.poserFiches(); }
  function retirerWidget(id) { if (JARVIS.retirerFiche) JARVIS.retirerFiche(id); }

  /* =================================================================
     4. REGISTRE DES WIDGETS ET BOÎTE À OUTILS « api »
     ================================================================= */
  var registre = [];        // widgets écrits dans widgets/*.js
  var fabriqueSimple = null; // fabrique des widgets simples (widgets/compteur.js)
  /* JARVIS.widget({ id, titre, aide, info(api), carte(api), page(el, api) }) */
  JARVIS.widget = function (def) { registre.push(def); };
  /* Les widgets fabriqués et les hologrammes épinglés : leur fiche se déduit d'eux (js/fiches.js) */
  JARVIS.widgetsEnPlus = function () { return tousLesWidgets().filter(function (w) { return /^(fait|holo)-/.test(w.id); }); };
  JARVIS.oublierWidget = function (id) { registre = registre.filter(function (w) { return w.id !== id; }); };
  /* JARVIS.fabrique(fonction) : transforme un widget simple de l'utilisateur en widget */
  JARVIS.fabrique = function (fn) { fabriqueSimple = fn; };
  function tousLesWidgets() {
    var simples = fabriqueSimple ? d.compteurs.map(function (c) { return fabriqueSimple(c); }) : [];
    return registre.concat(simples, JARVIS.holosEnWidgets ? JARVIS.holosEnWidgets() : []);
  }
  function trouverWidget(id) { return tousLesWidgets().find(function (w) { return w.id === id; }); }
  /* Titre d'une adresse : « #a-forme/seances », « #memoire »… */
  JARVIS.infoCible = function (cible) {
    var id = adresse(decodeURIComponent(String(cible || '').replace(/^#/, '')));
    if (id === 'memoire') return { titre: 'La sphère', mini: null };
    if (id.slice(0, 2) === 'a-') { var f = JARVIS.fiche(id.slice(2).split('/')[0]); if (f) return { titre: f.nom, mini: null }; }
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
    // V5 : « Chiffres clés » et « Analyse » n'apprennent rien : le contenu se suffit
    var sans = !etiquette || etiquette === 'Chiffres clés' || etiquette === 'Analyse';
    var p = h('section', { class: 'panneau holo' + (projeter ? ' entre' : '') + (sans ? ' sans-titre' : '') },
      sans ? null : h('div', { class: 'p-tete' }, h('span', { class: 'etiquette', text: etiquette }), info ? h('span', { class: 'p-info', text: info }) : null));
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
    var series = o.series || [[valeurs || [], TEINTE.hex.bleu, null]];
    var tous = [].concat.apply([], series.map(function (s) { return s[0]; })).filter(function (x) { return typeof x === 'number'; });
    var min = o.min != null ? o.min : Math.min.apply(null, tous.length ? tous : [0]);
    var max = o.max != null ? o.max : Math.max.apply(null, tous.length ? tous : [1]);
    if (max === min) { max += 1; min -= 1; }
    var W = 300, H = 100, s = '';
    for (var g = 1; g < 4; g++) s += '<line x1="0" x2="' + W + '" y1="' + (g * 25) + '" y2="' + (g * 25) + '" stroke="rgba(' + TEINTE.bleu + ',.08)" vector-effect="non-scaling-stroke"/>';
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
    var c = couleur || TEINTE.hex.bleu, der = p[p.length - 1];
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true"><path d="' + dd + ' L' + W + ',' + H + ' L0,' + H + ' Z" fill="rgba(' + TEINTE.bleu + ',.08)"/><path d="' + dd + '" fill="none" stroke="' + c + '" stroke-width="1.6"/><circle cx="' + der[0].toFixed(1) + '" cy="' + der[1].toFixed(1) + '" r="3" fill="' + c + '"/></svg>';
  }
  /* Barres verticales : barres([3, 5, 2], ['lun', 'mar', 'mer']) */
  function barres(valeurs, etiquettes) {
    return JARVIS.graphe('barres', { points: valeurs.map(function (v, i) { return { nom: etiquettes && etiquettes[i], v: v }; }) }, 150);
  }
  /* Mini-radar (cartes) : radar([{ nom, pct }, …]) → texte SVG */
  function radar(items, taille) {
    taille = taille || 56;
    var n = items.length; if (n < 3) return '';
    var c = taille / 2, r = taille / 2 - 3, s = '';
    function pt(i, k) { var a = -Math.PI / 2 + i * 2 * Math.PI / n; return [c + Math.cos(a) * r * k, c + Math.sin(a) * r * k]; }
    [0.5, 1].forEach(function (k) { s += '<polygon points="' + items.map(function (x, i) { return pt(i, k).join(','); }).join(' ') + '" fill="none" stroke="rgba(' + TEINTE.bleu + ',.25)" stroke-width="1"/>'; });
    var poly = items.map(function (x, i) { return pt(i, Math.max(0.04, x.pct / 100)).map(function (v) { return v.toFixed(1); }).join(','); }).join(' ');
    s += '<polygon points="' + poly + '" fill="rgba(' + TEINTE.bleu + ',.25)" stroke="' + TEINTE.hex.bleu + '" stroke-width="1.2"/>';
    items.forEach(function (x, i) { var p = pt(i, Math.max(0.04, x.pct / 100)); s += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="2" fill="' + TEINTE.hex.orange + '"/>'; });
    return '<svg viewBox="0 0 ' + taille + ' ' + taille + '" width="' + taille + '" height="' + taille + '" aria-hidden="true">' + s + '</svg>';
  }
  /* Encart Analyse : point vert (ok), orange (attention) ou jaune (alerte) + une phrase */
  function analyse(texte, niveau) {
    return h('div', { class: 'analyse ' + (niveau || 'ok') }, h('span', { class: 'pt' }), h('span', { text: texte }));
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
    var choisie = -1; // étiquette choisie : son point s'allume
    var liste = (etiquettes || []).map(function (e, i) {
      var cote = e.cote === 'd' ? 'd' : 'g';
      var div = h('div', { class: 'scene-etiq ' + cote + (e.attention ? ' attention' : '') + (e.faible ? ' faible' : ''), onclick: function () { choisie = choisie === i ? -1 : i; placer(); } },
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
        var c = x.e.attention ? TEINTE.hex.orange : TEINTE.hex.bleu;
        s += '<polyline points="' + sx.toFixed(1) + ',' + y.toFixed(1) + ' ' + coude.toFixed(1) + ',' + y.toFixed(1) + ' ' + x.ax.toFixed(1) + ',' + x.ay.toFixed(1) + '" fill="none" stroke="' + c + '" stroke-opacity=".55" stroke-width="1"/>';
        s += '<circle cx="' + x.ax.toFixed(1) + '" cy="' + x.ay.toFixed(1) + '" r="3" fill="' + c + '"/>';
      });
      var cible = liste[choisie];
      if (cible) s += '<circle cx="' + cible.ax.toFixed(1) + '" cy="' + cible.ay.toFixed(1) + '" r="9" fill="' + (cible.e.attention ? TEINTE.hex.orange : TEINTE.hex.bleu) + '" fill-opacity=".35"/>';
      liste.forEach(function (x, i) { x.el.classList.toggle('choisie', i === choisie); });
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
    function ailleurs(e) { if (!b.contains(e.target)) calmer(); } // un clic ailleurs : on renonce
    function calmer() { clearTimeout(minuterie); document.removeEventListener('click', ailleurs, true); arme = false; b.textContent = texte; b.classList.remove('confirmer'); JARVIS.redessinerApres(); } // la page peut de nouveau se redessiner
    b.addEventListener('click', function () {
      if (!arme) {
        arme = true; b.textContent = texteConfirmer; b.classList.add('confirmer'); document.addEventListener('click', ailleurs, true);
        minuterie = setTimeout(calmer, 4000);
        return;
      }
      calmer(); action();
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
    chiffres: chiffres, jauges: jauges, courbe: courbe, onde: onde, barres: barres, radar: radar, scene: scene, analyse: analyse,
    auj: auj, versJour: versJour, jourDe: function (ts) { var x = new Date(ts); return x.getFullYear() + '-' + deuxChiffres(x.getMonth() + 1) + '-' + deuxChiffres(x.getDate()); }, heure: heure, jourCourt: jourCourt, jourMoyen: jourMoyen, dateLongue: dateLongue,
    nombre: nombre, uid: uid, pluriel: pluriel, normal: normal, couper: couper, majuscule: majuscule, dureeLisible: dureeLisible,
    ouvrir: function (id) { naviguer('#w-' + id); },
    accueil: function () { allerAccueil(); },
    memoire: function () { naviguer('#memoire'); },
    naviguer: function (cible) { naviguer(cible); },
    // Actions partagées
    enregistrerNote: enregistrerNote, jeterNote: jeterNote, creerDossier: creerDossier, nomBranche: nomBranche, titreDepuisTexte: titreDepuisTexte,
    liens: liens, voisins: voisins, chercherNotes: chercherNotes,
    creerTache: creerTache, creerMinuteur: creerMinuteur, ajouterWidget: ajouterWidget, retirerWidget: retirerWidget,
    trouverWidget: trouverWidget, projetDeBranche: projetDeBranche,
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
  var reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var PHRASE_VEILLE = 'En veille. Glisse pour tourner, clique pour explorer.';

  function appliquerStyle() {
    document.documentElement.style.setProperty('--etiquette-casse', d.style.capitales === false ? 'none' : 'uppercase');
    TEINTE.appliquer(d.style);
    document.documentElement.style.setProperty('--texte-k', String(d.style.texte || 1));
    if (JARVIS.accueil) JARVIS.accueil.placer();
    if (sphere && sphere.repeindre) sphere.repeindre();
    if (sphere) sphere.qualite(d.style.qualite || (d.style.densite === 'legere' ? 'legere' : 'auto'));
  }
  JARVIS.appliquerStyle = appliquerStyle;

  function rendreEntete() {
    $('e-nom').textContent = (d.assistant || 'JARVIS').toUpperCase();
    $('chat-champ').placeholder = 'Demande ou écris à ' + (d.assistant || 'JARVIS');
    document.title = d.assistant || 'JARVIS';
  }
  function horloge() {
    var x = new Date();
    $('e-heure').textContent = deuxChiffres(x.getHours()) + ':' + deuxChiffres(x.getMinutes());
    $('e-date').textContent = majuscule(new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(x));
  }

  /* --- La réponse au-dessus du champ et la conversation entière : js/espace.js --- */
  function rendreEchange() { if (JARVIS.espace) JARVIS.espace.rendre(); }

  /* --- Ligne d'état --- */
  var minuterieDire = 0, messageEtat = null; // messageEtat : le message affiché pour l'instant (null = phrase de repos)
  function dire(texte, duree) {
    clearTimeout(minuterieDire);
    messageEtat = texte !== PHRASE_VEILLE ? texte : null;
    var m = $('mem-etat'); if (m) m.textContent = messageEtat || texteMemoire();
    $('conv-etat').textContent = messageEtat || '';
    // Un avis court : visible partout où le résumé de l'accueil ne l'est pas
    var av = $('avis'); av.hidden = !messageEtat || (vue === 'accueil' && window.scrollY < 80) || vue === 'memoire' || vue === 'conversation'; av.textContent = av.hidden ? '' : messageEtat;
    if (JARVIS.dialogue) JARVIS.dialogue.etat();
    if (JARVIS.accueil) JARVIS.accueil.resume();
    if (messageEtat) minuterieDire = setTimeout(function () { messageEtat = null; $('avis').hidden = true; if (JARVIS.dialogue) JARVIS.dialogue.etat(); if (m) m.textContent = texteMemoire(); if (JARVIS.accueil) JARVIS.accueil.resume(); }, duree || 5000);
  }
  JARVIS.messageEtat = function () { return messageEtat; };
  /* Texte de la ligne d'état de la Mémoire : le message en cours, sinon les compteurs */
  JARVIS.texteEtatMemoire = function () { return messageEtat || texteMemoire(); };
  /* Ligne d'état sous la sphère de la Mémoire : les compteurs (jamais SUR la sphère) */
  function texteMemoire() { return pluriel(d.notes.length, 'note', 'notes') + ' · ' + pluriel(liens().length, 'lien', 'liens'); }
  JARVIS.texteMemoire = texteMemoire;

  /* --- État : pastille + sphère + onde --- */
  var NOMS_ETAT = { veille: 'Prêt', ecoute: 'Écoute', recherche: 'Recherche', reponse: 'Réponse', alerte: 'Alerte', action: 'Action' };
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
    $('pastille').className = 'pastille ' + nom;
    $('pastille-texte').textContent = NOMS_ETAT[nom];
    if (sphere) sphere.etat(nom);
    if (JARVIS.dialogue) JARVIS.dialogue.etat();
  }
  JARVIS.etatCourant = function () { return etatAffiche; };
  JARVIS.etat = etat;
  JARVIS.appliquerEtat = appliquerEtat;
  JARVIS.ecoute = function (oui) { champActif = oui; appliquerEtat(); };
  JARVIS.saisie = function () { saisieJusqua = Date.now() + 700; reveillerOnde(); };

  function reveillerOnde() {}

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
        if (document.hidden || !document.hasFocus()) window.Pont.appeler('avis_echeance', { rappel: m.type === 'rappel' }).catch(function () {});
        change = true;
      }
    });
    if (change && document.hidden) { sauver(); sale = true; } else if (change) { sauver(); rendreAlertes(); appliquerEtat(); if (JARVIS.accueil) JARVIS.accueil.rendre(); if (/^a-/.test(vue) && !JARVIS.saisieEnCours()) rendreVue(true); }
  }
  function rendreAlertes() {
    rendreAlertesDans($('alertes'), true);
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
  function racine(id) { return String(id).split('/')[0]; }
  function synchroSphere() {
    var l = liens();
    // V5 : la sphère montre les dossiers de premier niveau ; une note d'un sous-dossier se place avec eux
    var bs = d.branches.filter(function (b) { return !b.parent; }), ns = d.notes.map(function (n) { var r = racine(n.branche); return r === n.branche ? n : Object.assign({}, n, { branche: r }); });
    [sphere, reseau, galaxie, silhouette].forEach(function (v) { if (v) v.donnees(bs, ns, l); });
  }

  /* Après chaque action : sauvegarde + mise à jour de tout ce qui est visible */
  function rafraichir() {
    sauver();
    toutRafraichir();
  }
  /* Fenêtre réduite : rien n'est redessiné, tout l'est d'un coup au retour */
  var sale = false, demarre = false;
  function toutRafraichir() {
    if (!demarre) return;
    if (document.hidden) { sale = true; return; }
    sale = false;
    rendreEntete();
    if (JARVIS.accueil) JARVIS.accueil.rendre();
    rendreEchange();
    synchroSphere();
    if (vue && vue !== 'accueil' && vue !== 'conversation') rendreVue(true);
  }
  JARVIS.rafraichir = rafraichir;
  JARVIS.sauver = sauver;
  JARVIS.sauverTout = sauverTout;
  JARVIS.rouvrir = rouvrir;
  JARVIS.toutRafraichir = toutRafraichir;
  JARVIS.sauvegardeBloquee = function () { return sauvegardeBloquee; };
  JARVIS.remplacerDonnees = remplacerDonnees;
  JARVIS.estSauvegarde = estSauvegarde;
  JARVIS.toutEffacer = toutEffacer;
  JARVIS.tousLesWidgets = tousLesWidgets;
  JARVIS.donnees = function () { return d; };
  JARVIS.dire = dire;
  JARVIS.oublierMessage = function () { clearTimeout(minuterieDire); messageEtat = null; $('avis').hidden = true; if (JARVIS.dialogue) JARVIS.dialogue.etat(); if (JARVIS.accueil) JARVIS.accueil.resume(); };
  JARVIS.battre = function (niveau) { if (sphere) sphere.voix(niveau); }; // la voix fait vibrer l'onde
  window.Pont.ecouter('memoire', majMemoire);
  window.Pont.ecouter('memoire_panne', function (t) { dire(t, 12000); });

  /* =================================================================
     6. NAVIGATION
     ================================================================= */
  var vue = null;            // vue affichée : 'accueil', 'memoire', 'w-taches', 'reglages'…
  var quitterPage = [];      // fonctions à appeler en quittant une page
  JARVIS.vues = {};          // pages ajoutées par les autres fichiers (memoire, reglages, conversation, atelier)

  /* Chaque entrée de l'historique du navigateur garde sa « profondeur » depuis l'accueil :
     Échap et le bouton Retour du navigateur remontent pas à pas (scène → conversation → accueil),
     « ◂ Accueil » remonte d'un coup. */
  function profondeur() { var st = history.state; return st && st.jarvis && st.profondeur > 0 ? st.profondeur : 0; }
  function versAccueil(cible) { return !cible || cible === '#' || cible === '#accueil' || cible.charAt(0) !== '#'; }
  /* V5 : les anciens modules vivent dans les mini-apps ; leurs adresses (#w-sport) mènent au bon onglet */
  function adresse(id) { return JARVIS.adresseModule ? JARVIS.adresseModule(id) : id; }
  /* Écrit-on dans une page ? (alors on ne la redessine pas sous les doigts) */
  JARVIS.saisieEnCours = function () { var a = document.activeElement; return !!a && a.id !== 'chat-champ' && (/INPUT|TEXTAREA|SELECT/.test(a.tagName) || a.isContentEditable); };
  function naviguer(cible) {
    if (cible.charAt(0) === '#') cible = '#' + adresse(cible.slice(1));
    if (vue && vue !== 'accueil' && ('#' + vue) === cible) { rendreVue(true); return; }
    if (('#' + (vue || '')) === cible || (versAccueil(cible) && vue === 'accueil')) return;
    // Une réponse de JARVIS qui ouvre une page : un bouton « Rouvrir » dans la conversation
    var a = JARVIS.attenteVisuel;
    if (a && Date.now() < a.jusqua && !versAccueil(cible) && cible !== '#conversation') { a.message.visuel = { aller: cible }; JARVIS.attenteVisuel = null; }
    // Changer d'onglet dans la même mini-app ne compte pas comme un pas (Échap ferme toujours la mini-app)
    if (vue && /^a-/.test(vue) && cible.slice(1).split('/')[0] === vue.split('/')[0]) { history.replaceState(history.state, '', cible); route(); return; }
    history.pushState({ jarvis: true, profondeur: versAccueil(cible) ? 0 : profondeur() + 1 }, '', cible);
    route();
  }
  function retour() {
    if (vue === 'accueil') return;
    // La conversation atteinte en défilant : il n'y a pas de page d'avant, on remonte
    if (vue === 'conversation' && parDefilement) { versLeHaut(); return; }
    if (profondeur() > 0) history.back();
    else { history.replaceState(null, '', location.pathname + location.search); route(); }
  }
  /* Toujours : l'accueil, tout en haut (la petite sphère, de n'importe où) */
  function allerAccueil() {
    if (JARVIS.actionEnCours && JARVIS.finAction) JARVIS.finAction();
    yAccueil = 0;
    if (vue === 'accueil' || (vue === 'conversation' && parDefilement)) { versLeHaut(); return; }
    history.pushState({ jarvis: true, profondeur: 0 }, '', location.pathname + location.search);
    route();
  }
  function versLeHaut() {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    window.scrollTo({ top: 0, behavior: reduit || window.scrollY > ecran().H * 2.5 ? 'auto' : 'smooth' });
  }
  JARVIS.naviguer = naviguer;
  JARVIS.retour = retour;
  JARVIS.allerAccueil = allerAccueil;
  JARVIS.vue = function () { return vue; };

  /* Les états : 'accueil' (la page qui défile : sphère, widgets, conversation), 'page' (une mini-app), 'memoire' (exploration) */
  var modeCourant = null;
  function ecran() { var e = document.documentElement; return { W: e.clientWidth || window.innerWidth, H: e.clientHeight || window.innerHeight }; }
  JARVIS.ecran = ecran;
  function mode(nom) {
    var avant = modeCourant, b = document.body;
    if (avant !== nom) sauts++;
    modeCourant = nom;
    b.classList.remove('mode-accueil', 'mode-page', 'mode-memoire');
    b.classList.add('mode-' + nom);
    document.documentElement.classList.toggle('fige', nom !== 'accueil'); // la page garde sa place, dessous
    $('scene').hidden = nom !== 'memoire';
    $('appli').hidden = nom !== 'page';
    $('accueil').inert = nom !== 'accueil';
    if (sphere) sphere.mode(nom);
    if (nom === 'memoire') mesurerZone();
    if (avant !== nom) glisser();
    majPetite();
    // Qui veut savoir que le mode change (ex. : js/initiatives.js)
    (JARVIS.quandMode || []).forEach(function (fn) { try { fn(avant, nom); } catch (e) { console.error(e); } });
  }
  JARVIS.quandMode = [];
  JARVIS.modeActuel = function () { return modeCourant || 'accueil'; };

  /* =================================================================
     6 bis. LA PAGE QUI DÉFILE ET LA PLACE DE LA SPHÈRE (V5.5)
     -----------------------------------------------------------------
     En haut : la sphère, en grand. On descend : elle rétrécit pour laisser passer les widgets et se range,
     petite, au milieu de l'en-tête. Tout en bas : la conversation, où elle redevient grande dans sa zone.
     Elle suit le défilement tout de suite ; d'une page à l'autre, elle glisse (js/sphere.js, « clé »).
     ================================================================= */
  var zone = 'haut', sauts = 0, yAccueil = 0, parDefilement = false, minuterieGlisse = 0;
  /* Pendant qu'elle glisse, la sphère passe au-dessus de tout : jamais recouverte */
  function glisser() { document.body.classList.add('sphere-glisse'); clearTimeout(minuterieGlisse); minuterieGlisse = setTimeout(function () { document.body.classList.remove('sphere-glisse'); }, reduit ? 0 : 640); }
  function petite(m) { return { cx: m.W / 2, cy: m.tete / 2, R: m.tete * 0.37, compact: true, cle: 'p' + sauts }; }
  function cadreAccueil() {
    var m = JARVIS.mesures(), y = window.scrollY, r = m.tete * 0.37;
    if (zone === 'conv') {
      var z = m.zone, dec = m.conv - y, t = Math.max(m.tete, z.t + dec), b = Math.min(m.H - 6, z.t + z.h + dec), g = Math.max(2 * r, b - t);
      return { cx: z.l + z.w / 2, cy: t + g / 2, R: Math.max(r, Math.min(g / 2.16, z.w / 2.2)), compact: false, cle: 'c' + sauts };
    }
    // Entre l'en-tête et le résumé du jour ; plus on descend, moins il y a de place
    var lim = m.resume - y - 6, s = Math.max(0, Math.min(1, (lim - 1.5 * m.tete) / (1.6 * m.tete))), haut = m.tete * s + (m.tete / 2 - r * 1.08) * (1 - s), R = (lim - haut) / 2.16;
    if (R <= r) return petite(m);
    R = Math.min(R, m.W * 0.36);
    return { cx: m.W / 2, cy: haut + (lim - haut) / 2, R: R, compact: s < 1, cle: 'p' + sauts };
  }
  JARVIS.cadreAccueil = cadreAccueil; // lu par les tests : la sphère n'est jamais recouverte
  /* Petite sphère : elle passe devant l'en-tête, et un vrai bouton la recouvre (clic, clavier) */
  function majPetite() {
    var c = cadreSphere(), b = $('btn-sphere'), p = !!c.compact;
    document.body.classList.toggle('sphere-petite', p);
    b.hidden = !p;
    if (p) { var s = b.style; s.left = c.cx - c.R + 'px'; s.top = c.cy - c.R + 'px'; s.width = s.height = 2 * c.R + 'px'; }
    document.body.classList.toggle('defile', modeCourant !== 'accueil' || p || zone === 'conv');
  }
  /* Dans quelle partie de la page est-on ? (avec une marge, pour ne pas hésiter à la frontière) */
  function majZone(defilement) {
    if (modeCourant !== 'accueil') return;
    var m = JARVIS.mesures(), t = m.conv - window.scrollY, z = zone === 'conv' ? (t > m.H * 0.55 ? 'haut' : 'conv') : (t < m.H * 0.45 ? 'conv' : 'haut');
    if (z !== zone) {
      zone = z; sauts++; glisser();
      if (defilement && (vue === 'accueil' || vue === 'conversation')) {
        vue = z === 'conv' ? 'conversation' : 'accueil'; parDefilement = z === 'conv';
        history.replaceState(history.state, '', z === 'conv' ? '#conversation' : location.pathname + location.search);
      }
      document.body.classList.toggle('dans-conversation', z === 'conv');
      if (JARVIS.dialogue) JARVIS.dialogue.placer();
    }
    majPetite();
  }
  JARVIS.zone = function () { return zone; };
  function allerY(y) { window.scrollTo({ top: Math.max(0, y), behavior: 'instant' }); majZone(false); }
  /* La fenêtre change de taille : on garde l'endroit où l'on est */
  function redimensionner() {
    if (JARVIS.accueil) JARVIS.accueil.placer();
    if (modeCourant === 'memoire') mesurerZone();
    if (modeCourant === 'accueil' && vue === 'conversation') allerY(JARVIS.mesures().conv); else majZone(false);
    majPetite();
  }
  /* Mémoire : la zone de la sphère est mesurée une fois (ouverture, changement de taille), pas à chaque image */
  var zoneMemoire = null;
  function mesurerZone() {
    var z = $('sphere-zone').getBoundingClientRect();
    zoneMemoire = z.width && z.height ? { l: z.left, t: z.top, w: z.width, h: z.height } : null;
  }
  function cadreSphere() {
    var m = JARVIS.modeActuel(), p = petite(JARVIS.mesures());
    // Une mini-app, ou « JARVIS agit sur l'écran » : la sphère se fait petite, en haut
    if (JARVIS.actionEnCours || m === 'page') return p;
    if (m === 'accueil') return cadreAccueil();
    var z = zoneMemoire;
    if (!z) return p;
    return { cx: z.l + z.w / 2, cy: z.t + z.h / 2, R: Math.max(40, Math.min(z.h * 0.40, z.w * 0.46)), compact: false, cle: 'm' + sauts };
  }
  JARVIS.cadreSphere = cadreSphere;
  JARVIS.majPetite = majPetite;
  function fermerVue() {
    quitterPage.forEach(function (fn) { try { fn(); } catch (e) { console.error(e); } });
    quitterPage = [];
    if (JARVIS.vues.memoire && JARVIS.vues.memoire.fermer) JARVIS.vues.memoire.fermer();
  }

  /* Zone de la sphère (branche de la mémoire) liée à chaque module : elle s'allume à l'ouverture */
  var ZONES_MODULES = {};
  JARVIS.zonesModules = ZONES_MODULES;

  function route() {
    var cible = adresse(decodeURIComponent(location.hash.slice(1)) || 'accueil');
    if (cible === vue) return;
    if (vue === 'accueil') yAccueil = window.scrollY; // on y reviendra
    fermerVue();
    vue = cible; parDefilement = false;
    rendreVue(false);
    document.dispatchEvent(new CustomEvent('jarvis-vue', { detail: vue })); // V4 bis : changement de vue (visite de la démo)
  }

  function rendreVue(rafraichissement) {
    var p = $('page');
    if (vue === 'accueil') {
      mode('accueil');
      if (JARVIS.surveillerMinisDirects) JARVIS.surveillerMinisDirects();
      if (JARVIS.accueil) JARVIS.accueil.rendre();
      if (!rafraichissement) allerY(yAccueil);
      return;
    }
    if (vue === 'conversation') {
      mode('accueil');
      if (!rafraichissement) { JARVIS.accueil.rendre(); allerY(JARVIS.mesures().conv); }
      return;
    }
    if ((vue === 'memoire' || vue === 'hologramme') && JARVIS.briquesLues && JARVIS.briquesLues() && !JARVIS.brique(vue === 'memoire' ? vue : 'hologrammes')) vue = 'accueil'; // éteinte
    if (vue === 'memoire' && JARVIS.vues.memoire) {
      mode('memoire');
      if (!rafraichissement) emettre('module', { id: 'memoire', zone: null });
      if (rafraichissement) JARVIS.vues.memoire.rafraichir(); else JARVIS.vues.memoire.ouvrir();
      return;
    }
    var app = vue.slice(0, 2) === 'a-' && JARVIS.fiche(vue.slice(2).split('/')[0]) ? vue.slice(2).split('/') : null;
    if (app && !JARVIS.atteignable(app[0])) { var eteinte = JARVIS.fiche(app[0]); app = null; if (JARVIS.briquesLues()) dire('« ' + eteinte.nom + ' » est éteint. Allume-le dans Atelier, Catalogue.', 9000); else JARVIS.quandBriques(function () { naviguer('#a-' + eteinte.id); }); }
    var autre = JARVIS.vues[vue];
    if (!app && !autre) { vue = 'accueil'; history.replaceState(null, '', location.pathname + location.search); rendreVue(false); return; }
    mode('page');
    if (!rafraichissement) emettre('module', { id: app ? app[0] : vue, zone: app ? JARVIS.fiche(app[0]).zone || null : null });
    var haut = rafraichissement ? p.scrollTop : 0, remettre = rafraichissement ? JARVIS.retenirSaisies(p) : null;
    if (rafraichissement) { quitterPage.forEach(function (fn) { try { fn(true); } catch (e) { console.error(e); } }); quitterPage = []; }
    p.innerHTML = '';
    var corps = h('div', { class: 'page-corps' });
    p.appendChild(corps);
    projeter = !rafraichissement;
    try {
      if (app) JARVIS.appli.rendre(corps, app[0], app[1] || '', rafraichissement);
      else { JARVIS.appli.entete({ titre: autre.titre }); autre.rendre(corps, api); }
    } catch (e) { console.error(e); corps.appendChild(h('p', { class: 'phrase', text: 'Cette page a un problème.' })); }
    projeter = true;
    if (remettre) remettre();
    p.scrollTop = haut;
  }

  /* --- Parler à JARVIS : la conversation s'ouvre, le curseur dans le champ ---
     Depuis une mini-app ou un projet, il est déjà choisi. Échap revient où l'on était. */
  function parler(texte) {
    var f = JARVIS.appli.ici(), id = f && f.fiche.projet ? f.fiche.id : null;
    if (id && vue !== 'conversation') JARVIS.dialogue.choisirProjet(id, true);
    if (vue !== 'conversation') naviguer('#conversation'); else if (zone !== 'conv' || Math.abs(window.scrollY - JARVIS.mesures().conv) > 2) allerY(JARVIS.mesures().conv);
    var champ = $('chat-champ');
    champ.focus({ preventScroll: true });
    if (texte != null) { champ.value = texte; champ.setSelectionRange(texte.length, texte.length); champ.dispatchEvent(new Event('input', { bubbles: true })); }
  }
  JARVIS.parler = parler;

  /* --- Où la sphère peut poser ses étiquettes orange sans rien recouvrir (coordonnées du canvas) ---
     À gauche et à droite de la sphère, entre l'en-tête et le bas de l'écran, hors des cartes visibles. */
  function zonesLibres(pos, E) {
    var M = JARVIS.mesures(), W = M.W, H = M.H, haut = M.tete, bas = H - 12;
    var m = JARVIS.modeActuel(), g = 16, dG = pos.cx - E * 1.12 - 18, xD = pos.cx + E * 1.12 + 18, dD = W - 16;
    if (JARVIS.actionEnCours || m === 'page') return []; // petite sphère : pas d'étiquettes
    if (m === 'memoire') {
      // De chaque côté : sous le contenu des panneaux (la fiche, la liste des branches)
      haut = Math.max(haut, $('mem-haut').getBoundingClientRect().bottom + 8);
      if (W < 1200) return [{ x: xD, y: haut + 8, w: dD - xD, h: bas - haut - 8, cote: 'd' }]; // les deux panneaux sont à gauche
      var hautG = Math.max(haut, basContenu($('mem-gauche')) + 14), hautD = Math.max(haut, basContenu($('mem-droite')) + 14);
      return [{ x: g, y: hautG, w: dG - g, h: bas - hautG, cote: 'g' }, { x: xD, y: hautD, w: dD - xD, h: bas - hautD, cote: 'd' }];
    }
    if (zone === 'conv') { // dans la zone de la sphère seulement : jamais sur le texte
      var z = M.zone; if (z.w < E * 2.4 + 300) return [{ x: z.l + 8, y: pos.cy + E * 1.06, w: z.w - 16, h: Math.max(0, z.t + z.h - pos.cy - E * 1.06), cote: 'g', max: 3 }]; // peu de place : trois titres au plus
      return [{ x: z.l + 8, y: haut, w: dG - z.l - 8, h: z.t + z.h - haut, cote: 'g' }, { x: xD, y: haut, w: z.l + z.w - xD, h: z.t + z.h - haut, cote: 'd' }];
    }
    bas = Math.min(bas, M.resume - window.scrollY);
    return [{ x: g, y: haut, w: dG - g, h: bas - haut, cote: 'g' }, { x: xD, y: haut, w: dD - xD, h: bas - haut, cote: 'd' }];
  }
  /* L'onde de la voix : la bande libre autour de la grande sphère (rien quand elle est petite) */
  function bandeOnde() {
    if (JARVIS.modeActuel() !== 'accueil' || JARVIS.actionEnCours) return null;
    var M = JARVIS.mesures();
    if (zone === 'conv') return { g: M.zone.l + 4, d: M.zone.l + M.zone.w - 4 };
    return window.scrollY < 60 ? { g: 10, d: M.W - 10 } : null;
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
        case 'question': clearTimeout(minuterieOrange); sphere.activation({ neurones: [], liens: [], aucun: true, vide: false }); break;
        // Les notes trouvées s'allument dans l'ordre de la recherche ; à la fin, seules celles qui ont servi restent
        case 'sources': {
          var a = x.activation;
          sphere.activation(a);
          clearTimeout(minuterieOrange);
          if (a.neurones.length) minuterieOrange = setTimeout(function () { dire(pluriel(a.neurones.length, x.fini ? 'note utilisée' : 'note consultée', x.fini ? 'notes utilisées' : 'notes consultées'), 9000); }, 300);
          break;
        }
        case 'mot': sphere.effet('mot', { longueur: x.longueur }); break;
        case 'fin-reponse': sphere.finReponse(); break;
        case 'note-creee': sphere.effet('naissance', { id: x.id }); break;
        case 'note-supprimee': sphere.effet('dissolution', { id: x.id }); break;
        case 'note-modifiee': sphere.effet('halo', { id: x.id }); break;
        case 'tache-cochee': case 'valider': sphere.effet('eclair'); break;
        case 'bilan': case 'seance': sphere.effet('impulsion'); break;
        case 'module': sphere.effet('zone', { nom: x.zone }); break;
        case 'alerte': etat('alerte', 1400); break;
        case 'action': appliquerEtat(); break;
        case 'calme': etat('veille', 100); break;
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
      if (document.documentElement.lang === 'en') src = src.replace('js/', 'js/vues-en/'); // copies faites par app/build.rs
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
    sphere = window.Sphere.creer($('sphere'), { cadre: cadreSphere, onde: bandeOnde, zonesLibres: zonesLibres, echelle: function () { return JARVIS.accueil ? JARVIS.mesures().k : 1; } });
    brancherBus();
    JARVIS.sphereVue = sphere;
    // Les vues Réseau, Galaxie et Silhouette : après le chargement, quand le navigateur est libre
    var plusTard = function () { (window.requestIdleCallback || function (f) { setTimeout(f, 300); })(chargerVuesMemoire, { timeout: 2000 }); };
    if (document.readyState === 'complete') plusTard(); else window.addEventListener('load', plusTard);
    demarre = true;
    appliquerStyle();
    sphere.surClic(function (id) {
      if (vue === 'memoire') { if (JARVIS.vues.memoire) JARVIS.vues.memoire.choisir(id); }
      else if (cadreSphere().compact) allerAccueil(); // petite sphère : retour en haut de l'accueil
      else { JARVIS.choixAuDepart = id; naviguer('#memoire'); }
    });
    // Clic sur un titre orange : la fiche de la note s'ouvre (dans la Mémoire)
    sphere.surEtiquette(function (id) {
      if (vue === 'memoire') { if (JARVIS.vues.memoire) JARVIS.vues.memoire.choisir(id); }
      else { JARVIS.choixAuDepart = id; naviguer('#memoire'); }
    });

    rendreEntete(); horloge(); rendreEchange(); rendreAlertes(); synchroSphere();
    dire(PHRASE_VEILLE);
    appliquerEtat();

    // Boutons « data-aller » (premiers pas, Personnaliser)
    document.addEventListener('click', function (e) {
      var b = e.target.closest('[data-aller]');
      if (b) naviguer(b.getAttribute('data-aller'));
    });
    // Clavier : Échap = un pas en arrière ; « / » (hors d'un champ) = parler à JARVIS, de n'importe où
    document.addEventListener('keydown', function (e) {
      if (e.defaultPrevented) return;
      var dansChamp = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && !/^(checkbox|radio|button|submit|range)$/.test(e.target.type || '') || e.target.isContentEditable;
      if (e.key === 'Escape') {
        if (JARVIS.echapAvant && JARVIS.echapAvant()) { e.preventDefault(); return; }
        if (vue !== 'accueil') { e.preventDefault(); if (dansChamp) e.target.blur(); retour(); } else if (dansChamp) e.target.blur();
        return;
      }
      if (dansChamp || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      if (e.key === '/') { e.preventDefault(); parler(); return; }
      if (e.key.length === 1 && /[0-9A-Za-zÀ-ÿ]/.test(e.key)) {
        // Dans la conversation, taper écrit dans le champ ; ailleurs, seul le mot « fps » dit quelque chose
        if (vue === 'conversation') { e.preventDefault(); var c = $('chat-champ'); parler(c.value + e.key); }
        else if (JARVIS.fluidite) JARVIS.fluidite.lettre(e.key);
      }
    });
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; // la place est gardée ici
    window.addEventListener('scroll', function () { majZone(true); }, { passive: true });
    $('btn-sphere').addEventListener('click', allerAccueil);
    $('btn-parler').addEventListener('click', function () { parler(); });
    window.addEventListener('popstate', route);
    window.addEventListener('hashchange', route);
    window.addEventListener('resize', redimensionner);
    if (window.ResizeObserver) new ResizeObserver(function () { if (modeCourant === 'memoire') mesurerZone(); }).observe($('sphere-zone'));
    $('btn-accueil').addEventListener('click', allerAccueil);

    document.addEventListener('visibilitychange', function () { if (!document.hidden) { horloge(); if (alertes.length) rendreAlertes(); if (sale && !JARVIS.saisieEnCours()) toutRafraichir(); } });
    setInterval(function () { if (document.hidden) { verifierMinuteurs(); return; } horloge(); verifierMinuteurs(); if (JARVIS.accueil && modeCourant === 'accueil') JARVIS.accueil.direct(); appliquerEtat(); }, 1000);
    route();
    if (!vue) { vue = 'accueil'; rendreVue(false); }
    // En-tête et nom placés, polices chargées (1 s au plus) : on les montre (aucun décalage au chargement)
    var montrer = function () { document.body.classList.add('pret'); requestAnimationFrame(function () { requestAnimationFrame(function () { window.Pont.pret(); majMemoire(); }); }); };
    if (document.fonts && document.fonts.load) {
      var polices = ['400 16px Rajdhani', '500 16px Rajdhani', '600 16px Rajdhani', '400 16px "JetBrains Mono"', '600 16px "JetBrains Mono"'].map(function (f) { return document.fonts.load(f); });
      Promise.race([Promise.all(polices), new Promise(function (ok) { setTimeout(ok, 1000); })]).then(montrer, montrer);
    }
    else montrer();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { sphere.polices(); redimensionner(); });
  }
  document.addEventListener('DOMContentLoaded', demarrer);
})();
