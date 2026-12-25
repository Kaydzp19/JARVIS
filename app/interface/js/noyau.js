/* =====================================================================
   JARVIS · Le noyau
   ---------------------------------------------------------------------
   Ce fichier contient :
   1. les petits outils (dates, nombres, textes) ;
   2. les données (rangées par l'application dans %APPDATA%\JARVIS, voir js/pont.js) ;
   3. les actions (créer une note, une tâche, un minuteur…) ;
   4. le registre des widgets et la boîte à outils « api » ;
   5. l'accueil (cartes, chat, onde, alertes) ;
   6. la navigation entre les pages (#memoire, #w-taches, #reglages…).
   Rien n'est envoyé sur internet.
   ===================================================================== */
(function () {
  'use strict';

  var JARVIS = window.JARVIS = {};
  var VERSION = 1;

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
      widgets: ['memoire', 'taches', 'systeme', 'avalider', 'journal', 'minuteurs'], // widgets de l'accueil, dans l'ordre
      branches: [],         // { id, nom, region } : les dossiers des notes (jamais sauvegardés ici, voir « La mémoire »)
      notes: [],            // { id, num, titre, texte (début), branche, modifie, sensible } : lues dans les fichiers .md
      regions: {},          // vue Silhouette : { nom de branche: région du corps }
      taches: [],           // { id, titre, jour, heure, faite, cree, uidIcs }
      minuteurs: [],        // { id, type, texte, fin, duree }
      compteurs: [],        // widgets simples : { id, titre, aide, unite, valeurs: [{ t, v }] }
      conversation: [],     // { qui: 'toi' | 'jarvis', t, texte, ia, actions, commande, panne }
      style: { capitales: true, densite: 'normale', balayage: true, qualite: 'auto' },
      initiatives: {},      // interrupteurs (Personnaliser) : { id: false } pour en couper une
      holos: [],            // hologrammes épinglés
      dossiers: [           // dossiers de l'accueil : { id, nom, widgets: [ids] }
        { id: 'entreprise', nom: 'Entreprise', widgets: ['entreprise', 'projets', 'developpeur', 'trading'] },
        { id: 'vie', nom: 'Cerveau et vie', widgets: ['documents', 'nuit', 'appris', 'carnet', 'sport', 'maxxing', 'reflexion', 'dossier'] }
      ],
      premier: false        // l'assistant de premier lancement a-t-il été terminé ?
    };
  }
  var memoire = { notes: [], branches: [], liens: [], coffre: null, attendues: 0, conflits: [], sans_vecteur: 0, projets: [], entre_projets: 0 };
  function completer(o) {
    var v = vierge();
    if (!o || typeof o !== 'object') return v;
    Object.keys(v).forEach(function (k) { if (o[k] === undefined || o[k] === null) o[k] = v[k]; });
    if (!o.style || typeof o.style !== 'object') o.style = v.style;
    Object.keys(v.style).forEach(function (k) { if (o.style[k] === undefined) o.style[k] = v.style[k]; });
    o.version = VERSION;
    o.notes = memoire.notes; o.branches = memoire.branches;
    return o;
  }
  /* Les données viennent de l'application (%APPDATA%\\JARVIS\\donnees.json), posées avant le chargement de la page */
  var d = completer(window.Pont.donnees);
  var sauvegardeBloquee = false, minuterieSauver = 0, sauvegardeEnCours = false, aSauver = false;
  /* Les changements rapprochés sont regroupés (150 ms) ; une seule écriture à la fois, toujours la plus récente */
  function sauver() { aSauver = true; if (!minuterieSauver) minuterieSauver = setTimeout(sauverTout, 150); }
  /* Langue et couleurs : gardées d'abord, puis la fenêtre se refait. */
  function rouvrir() {
    clearTimeout(minuterieSauver); minuterieSauver = 0; aSauver = false;
    window.Pont.appeler('enregistrer', { donnees: Object.assign({}, d, { notes: [], branches: [] }) }).then(function () { return window.Pont.appeler('page_rouvrir'); }).catch(function (e) { dire(String(e), 9000); });
  }
  function sauverTout() {
    clearTimeout(minuterieSauver); minuterieSauver = 0;
    if (!aSauver || sauvegardeEnCours) return;
    aSauver = false; sauvegardeEnCours = true;
    window.Pont.appeler('enregistrer', { donnees: Object.assign({}, d, { notes: [], branches: [] }) }).then(function () { sauvegardeBloquee = false; }, function (e) {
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
  function remplacerDonnees(o) { d = completer(o); sauver(); appliquerStyle(); toutRafraichir(); }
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
    ['validation', /^Validé/, 'valider']
  ];
  function annoncer(mot, texte) {
    if (!JARVIS.activite) return;
    for (var i = 0; i < ANNONCES.length; i++) {
      if (ANNONCES[i][0] === mot && ANNONCES[i][1].test(texte)) { JARVIS.activite.emettre(ANNONCES[i][2], { texte: texte }); return; }
    }
  }
  function emettre(type, details) { if (JARVIS.activite) JARVIS.activite.emettre(type, details); }
  /* ---- La mémoire : les vraies notes .md, lues par l'application ---- */
  function majMemoire() {
    return window.Pont.appeler('memoire').then(function (v) {
      var noms = {}, parNum = {};
      memoire = { coffre: v.coffre, attendues: v.attendues, conflits: v.conflits, sans_vecteur: v.sans_vecteur, projets: v.projets, entre_projets: v.entre_projets, branches: [], liens: [], notes: v.notes.map(function (f) {
        noms[f.branche] = true; parNum[f.id] = f.chemin;
        return { id: f.chemin, num: f.id, titre: f.titre, texte: f.extrait, branche: 'b:' + f.branche, cree: f.modifie, modifie: f.modifie, sensible: f.sensible };
      }) };
      memoire.branches = Object.keys(noms).sort().map(function (n) { return { id: 'b:' + n, nom: n, region: d.regions[n] }; });
      memoire.liens = v.liens.map(function (l) { return [parNum[l[0]], parNum[l[1]], l[3] ? 0.15 : 0.4 + 0.6 * l[2], l[2]]; });
      d.notes = memoire.notes; d.branches = memoire.branches;
      toutRafraichir();
      return memoire;
    }, function (e) { console.warn('mémoire : ' + e); });
  }
  JARVIS.majMemoire = majMemoire;
  JARVIS.memoire = function () { return memoire; };
  function nomBranche(id) { return String(id || '').replace(/^b:/, '') || 'Libre'; }
  function titreDepuisTexte(texte) {
    var t = String(texte || '').replace(/\[\[|\]\]/g, '').split(/\n/)[0].replace(/\s+/g, ' ').trim();
    return couper(t, 60).replace(/…$/, '') || 'Sans titre';
  }
  /* Écrire une note : l'application range le fichier. Renvoie une promesse { chemin, etat, message }. */
  function enregistrerNote(o) {
    return window.Pont.appeler('note_enregistrer', { chemin: o.id || null, titre: o.titre || titreDepuisTexte(o.texte), branche: o.branche || 'Libre', texte: String(o.texte || ''), avant: o.avant || null }).then(function (r) {
      return majMemoire().then(function () {
        if (r.etat === 'fait') { emettre(o.id ? 'note-modifiee' : 'note-creee', { id: r.chemin }); ajouterWidget('memoire', true); }
        if (JARVIS.mains) JARVIS.mains.rafraichir();
        return r;
      });
    });
  }
  function jeterNote(id) {
    emettre('note-supprimee', { id: id });
    return window.Pont.appeler('note_jeter', { chemin: id }).then(function (r) { dire(r.message); if (JARVIS.mains) JARVIS.mains.rafraichir(); return majMemoire(); }, dire);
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
  /* Un widget fabriqué que l'on retire : il quitte aussi l'accueil */
  JARVIS.oublierWidget = function (id) { retirerWidget(id); registre = registre.filter(function (w) { return w.id !== id; }); };
  /* JARVIS.fabrique(fonction) : transforme un widget simple de l'utilisateur en widget */
  JARVIS.fabrique = function (fn) { fabriqueSimple = fn; };
  function tousLesWidgets() {
    var simples = fabriqueSimple ? d.compteurs.map(function (c) { return fabriqueSimple(c); }) : [];
    return registre.concat(simples, JARVIS.holosEnWidgets ? JARVIS.holosEnWidgets() : []);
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
  function barres(valeurs, etiquettes, o) {
    o = o || {};
    var max = Math.max.apply(null, valeurs.concat([o.max || 0, 1]));
    var W = 300, H = 120, n = valeurs.length || 1, l = W / n, s = '';
    valeurs.forEach(function (v, i) {
      var hh = (v / max) * (H - 22), x = i * l + l * 0.2;
      var c = o.attention && o.attention.indexOf(i) >= 0 ? TEINTE.hex.orange : TEINTE.hex.bleu;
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
    [0.5, 1].forEach(function (k) { s += '<polygon points="' + items.map(function (x, i) { return pt(i, k).join(','); }).join(' ') + '" fill="none" stroke="rgba(' + TEINTE.bleu + ',.25)" stroke-width="1"/>'; });
    var poly = items.map(function (x, i) { return pt(i, Math.max(0.04, x.pct / 100)).map(function (v) { return v.toFixed(1); }).join(','); }).join(' ');
    s += '<polygon points="' + poly + '" fill="rgba(' + TEINTE.bleu + ',.25)" stroke="' + TEINTE.hex.bleu + '" stroke-width="1.2"/>';
    items.forEach(function (x, i) { var p = pt(i, Math.max(0.04, x.pct / 100)); s += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="2" fill="' + TEINTE.hex.orange + '"/>'; });
    return '<svg viewBox="0 0 ' + taille + ' ' + taille + '" width="' + taille + '" height="' + taille + '" aria-hidden="true">' + s + '</svg>';
  }
  /* Viseur hologramme : réticule fin centré sur (x, y), en texte SVG.
     Quatre équerres, petite croix, trois graduations, un court texte en capitales,
     une ligne courte avec deux points de chaque côté. Il « se verrouille » en 0,25 s.
     Sert seulement à viser : un neurone, un point de scène, un point de radar ou de courbe. */
  function viseur(x, y, o) {
    o = o || {};
    var c = o.couleur || TEINTE.hex.bleu, t = o.texte == null ? 'CIBLE' : o.texte;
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
        var c = x.e.attention ? TEINTE.hex.orange : TEINTE.hex.bleu;
        s += '<polyline points="' + sx.toFixed(1) + ',' + y.toFixed(1) + ' ' + coude.toFixed(1) + ',' + y.toFixed(1) + ' ' + x.ax.toFixed(1) + ',' + x.ay.toFixed(1) + '" fill="none" stroke="' + c + '" stroke-opacity=".55" stroke-width="1"/>';
        s += '<circle cx="' + x.ax.toFixed(1) + '" cy="' + x.ay.toFixed(1) + '" r="3" fill="' + c + '"/>';
      });
      var cible = liste[vise];
      if (cible) s += viseur(cible.ax, cible.ay, { couleur: cible.e.attention ? TEINTE.hex.orange : TEINTE.hex.bleu, texte: o.texteViseur || 'Visé' });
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
    auj: auj, versJour: versJour, jourDe: function (ts) { var x = new Date(ts); return x.getFullYear() + '-' + deuxChiffres(x.getMonth() + 1) + '-' + deuxChiffres(x.getDate()); }, heure: heure, jourCourt: jourCourt, jourMoyen: jourMoyen, dateLongue: dateLongue,
    nombre: nombre, uid: uid, pluriel: pluriel, normal: normal, couper: couper, majuscule: majuscule, dureeLisible: dureeLisible,
    ouvrir: function (id) { naviguer('#w-' + id); },
    accueil: function () { allerAccueil(); },
    memoire: function () { naviguer('#memoire'); },
    naviguer: function (cible) { naviguer(cible); },
    // Actions partagées
    enregistrerNote: enregistrerNote, jeterNote: jeterNote, nomBranche: nomBranche,
    liens: liens, voisins: voisins, chercherNotes: chercherNotes,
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
    TEINTE.appliquer(d.style);
    if (sphere && sphere.repeindre) sphere.repeindre();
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
    el.addEventListener('mousedown', function (e) { if (!e.target.closest('.outils-carte')) e.preventDefault(); }); // pas de défilement au clic
    glisser(el, w.id);
    el.addEventListener('click', function () { if (!rangement) naviguer('#w-' + w.id); });
    el.addEventListener('keydown', function (e) { if (!rangement && e.target === el) if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); naviguer('#w-' + w.id); } });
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
      el.addEventListener('mousedown', function (e) { if (!e.target.closest('.outils-carte')) e.preventDefault(); });
      var basculer = function () { if (rangement) return; dossiersOuverts[dos.id] = !dossiersOuverts[dos.id]; rendreCartes(); };
      el.addEventListener('click', basculer);
      el.addEventListener('keydown', function (e) { if (e.target === el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); basculer(); } });
    }
    var ouvert = rangement || !!dossiersOuverts[dos.id], cle = JSON.stringify([dos.nom, ouvert, ws.map(function (w) { return w.titre; })]);
    el.setAttribute('aria-expanded', String(ouvert));
    el.setAttribute('aria-label', 'Dossier ' + dos.nom + ', ' + pluriel(ws.length, 'widget', 'widgets') + (ouvert ? ', ouvert' : ', replié'));
    if (el._cle === cle) return el;
    el._cle = cle; el.innerHTML = '';
    var carres = '';
    ws.slice(0, 8).forEach(function (w, i) { carres += '<rect x="' + (8 + (i % 4) * 26) + '" y="' + (8 + Math.floor(i / 4) * 22) + '" width="18" height="14" fill="rgba(' + TEINTE.bleu + ',' + (ouvert ? '.35' : '.16') + ')" stroke="' + TEINTE.hex.bleu + '" stroke-opacity=".7"/>'; });
    el.appendChild(h('div', { class: 'p-tete' }, h('span', { class: 'etiquette', text: dos.nom }), h('span', { class: 'p-info', text: ouvert ? 'dossier ouvert' : 'dossier' })));
    el.appendChild(h('div', { class: 'carte-corps' },
      h('div', { class: 'carte-texte' }, h('div', { class: 'valeur' }, nombre(ws.length), h('span', { class: 'unite', text: ws.length > 1 ? 'widgets' : 'widget' })),
        h('div', { class: 'ligne', text: (ouvert && !rangement ? 'Toucher pour replier. ' : '') + ws.map(function (w) { return w.titre; }).join(', ') })),
      h('div', { class: 'visuel', html: '<svg viewBox="0 0 112 56" aria-hidden="true">' + carres + '</svg>' })));
    return el;
  }
  /* --- Ranger l'accueil : ajouter, retirer, déplacer, dossiers --- */
  var rangement = false, elAjout = null;
  function changerAccueil(texte) { journal('widget', texte); sauver(); rendreCartes(); }
  function sortirDesDossiers(id) { d.dossiers.forEach(function (x) { x.widgets = x.widgets.filter(function (w) { return w !== id; }); }); }
  function deplacer(id, avant) {
    if (id === avant) return;
    var l = d.widgets.filter(function (x) { return x !== id; }), i = l.indexOf(avant);
    l.splice(i < 0 ? l.length : i, 0, id); d.widgets = l;
    changerAccueil('Ordre des widgets changé');
  }
  function versDossier(id, dos) {
    d.widgets = d.widgets.filter(function (x) { return x !== id; });
    sortirDesDossiers(id); dos.widgets.push(id);
    changerAccueil('Widget rangé dans un dossier');
  }
  /* Déplacer à la souris. Le glisser-déposer du navigateur est pris par les fichiers : on suit le pointeur. */
  function glisser(el, id) {
    el.addEventListener('pointerdown', function (e) {
      if (!rangement || e.button || e.target.closest('.outils-carte')) return;
      var x0 = e.clientX, y0 = e.clientY, cible = null, parti = false;
      var bouger = function (m) {
        if (!parti && Math.abs(m.clientX - x0) + Math.abs(m.clientY - y0) < 8) return;
        parti = true;
        var sous = document.elementFromPoint(m.clientX, m.clientY), c = sous && sous.closest('.carte[data-widget], .carte[data-dossier]');
        if (c === el) c = null;
        if (c !== cible) { if (cible) cible.classList.remove('cible'); if (c) c.classList.add('cible'); cible = c; }
      };
      var finir = function (m) {
        document.removeEventListener('pointermove', bouger); document.removeEventListener('pointerup', finir); document.removeEventListener('pointercancel', finir);
        if (!cible) return;
        cible.classList.remove('cible');
        if (m.type !== 'pointerup') return;
        var dos = d.dossiers.find(function (x) { return x.id === cible.dataset.dossier || x.widgets.indexOf(cible.dataset.widget) >= 0 && d.widgets.indexOf(cible.dataset.widget) < 0; });
        if (dos) { if (dos.widgets.indexOf(id) < 0 || d.widgets.indexOf(id) >= 0) versDossier(id, dos); }
        else deplacer(id, cible.dataset.widget);
      };
      document.addEventListener('pointermove', bouger); document.addEventListener('pointerup', finir); document.addEventListener('pointercancel', finir);
    });
  }
  function outil(texte, faire, eteint) { return h('button', { class: 'btn discret petit', type: 'button', text: texte, disabled: !!eteint, onclick: function (e) { e.stopPropagation(); faire(); } }); }
  function outilsCarte(el, w, dos) {
    var vieux = el.querySelector('.outils-carte'); if (vieux) vieux.remove();
    if (!rangement) return;
    var b = h('div', { class: 'outils-carte' });
    if (!w) {
      var nom = h('input', { type: 'text', value: dos.nom, maxlength: '40', 'aria-label': 'Nom du dossier' });
      nom.addEventListener('change', function () { var t = nom.value.trim(); if (t) { dos.nom = t; changerAccueil('Dossier renommé'); } });
      b.appendChild(nom);
      b.appendChild(outil('Supprimer le dossier', function () { d.dossiers = d.dossiers.filter(function (x) { return x !== dos; }); delete elDossiers[dos.id]; changerAccueil('Dossier supprimé'); }));
    } else if (dos) {
      b.appendChild(outil("Sur l'accueil", function () { sortirDesDossiers(w.id); d.widgets.push(w.id); changerAccueil('Widget ajouté : ' + w.titre); }));
      b.appendChild(outil('Retirer', function () { sortirDesDossiers(w.id); changerAccueil('Widget retiré : ' + w.titre); }));
    } else {
      var l = d.widgets.filter(trouverWidget), i = l.indexOf(w.id);
      b.appendChild(outil('Avant', function () { deplacer(w.id, l[i - 1]); }, i < 1));
      b.appendChild(outil('Après', function () { deplacer(w.id, l[i + 2]); }, i > l.length - 2));
      b.appendChild(outil('Retirer', function () { sortirDesDossiers(w.id); retirerWidget(w.id); sauver(); rendreCartes(); }));
      if (d.dossiers.length) {
        var s = h('select', { 'aria-label': 'Ranger dans un dossier' }, h('option', { value: '', text: 'Dans un dossier' }), d.dossiers.map(function (x) { return h('option', { value: x.id, text: x.nom }); }));
        s.addEventListener('change', function () { var x = d.dossiers.find(function (y) { return y.id === s.value; }); if (x) versDossier(w.id, x); });
        b.appendChild(s);
      }
    }
    el.appendChild(b);
  }
  function carteAjout() {
    var pris = d.dossiers.reduce(function (l, x) { return l.concat(x.widgets); }, d.widgets);
    var libres = tousLesWidgets().filter(function (w) { return pris.indexOf(w.id) < 0; });
    elAjout = elAjout || h('article', { class: 'panneau holo entre', id: 'carte-ajout' });
    elAjout.innerHTML = '';
    elAjout.appendChild(h('div', { class: 'p-tete' }, h('span', { class: 'etiquette', text: 'Ajouter un widget' })));
    elAjout.appendChild(libres.length ? h('div', { class: 'choix' }, libres.map(function (w) { return outil(w.titre, function () { ajouterWidget(w.id); sauver(); rendreCartes(); }); })) : h('p', { class: 'texte-aide', text: 'Tous les widgets sont déjà rangés.' }));
    elAjout.appendChild(h('div', { class: 'outils-carte' }, outil('Nouveau dossier', function () { d.dossiers.push({ id: uid(), nom: 'Dossier ' + (d.dossiers.length + 1), widgets: [] }); changerAccueil('Dossier créé'); })));
    return elAjout;
  }
  JARVIS.ranger = function (oui) {
    rangement = oui == null ? !rangement : !!oui;
    document.body.classList.toggle('rangement', rangement);
    var b = $('btn-ranger'); b.textContent = rangement ? 'Terminer' : 'Ranger'; b.setAttribute('aria-pressed', String(rangement));
    rendreCartes();
    if (rangement) dire('Glisse les cartes, ou utilise leurs boutons.');
  };
  function rendreCartes() {
    var actifs = d.widgets.map(trouverWidget).filter(Boolean);
    var g = $('col-gauche'), dr = $('col-droite');
    var listeG = [], listeD = [];
    actifs.forEach(function (w, i) { (pc.matches && i % 2 === 1 ? listeD : listeG).push(w); });
    // Les dossiers suivent les cartes, en continuant l'alternance gauche / droite
    (d.dossiers || []).forEach(function (dos, k) {
      var ws = (dos.widgets || []).map(trouverWidget).filter(function (w) { return w && d.widgets.indexOf(w.id) < 0; });
      if (!ws.length && !rangement) return;
      var liste = pc.matches && (actifs.length + k) % 2 === 1 ? listeD : listeG;
      liste.push({ dossier: dos, ws: ws });
      if (rangement || dossiersOuverts[dos.id]) ws.forEach(function (w) { liste.push({ w: w, dans: dos }); });
    });
    if (rangement) listeG.unshift({ ajout: true });
    var gardes = {};
    function placer(colonne, liste) {
      liste.forEach(function (x, i) {
        var el;
        if (x.ajout) el = carteAjout();
        else if (x.dossier) { el = carteDossier(x.dossier, x.ws); outilsCarte(el, null, x.dossier); }
        else {
          var w = x.w || x;
          el = cartes[w.id] || (cartes[w.id] = creerCarte(w));
          gardes[w.id] = true;
          remplirCarte(el, w);
          el.classList.toggle('dans-dossier', !!x.dans);
          outilsCarte(el, w, x.dans);
        }
        if (colonne.children[i] !== el) colonne.insertBefore(el, colonne.children[i] || null);
      });
      while (colonne.children.length > liste.length) colonne.removeChild(colonne.lastChild);
    }
    placer(g, listeG); placer(dr, listeD);
    Object.keys(cartes).forEach(function (id) { if (!gardes[id]) { if (cartes[id].parentNode) cartes[id].parentNode.removeChild(cartes[id]); delete cartes[id]; } });
    $('premiers-pas').hidden = !(d.premier && d.notes.length === 0 && d.taches.length === 0);
    if (JARVIS.defilement) JARVIS.defilement.recalculer();
  }
  JARVIS.dossierOuvert = function (id, oui) { if (oui != null) { dossiersOuverts[id] = !!oui; rendreCartes(); } return !!dossiersOuverts[id]; };
  /* Met à jour les cartes « en direct » (minuteurs, système) chaque seconde */
  function cartesEnDirect() {
    if (vue !== 'accueil' || rangement) return; // l'accueil est caché : rien à rafraîchir (il l'est en y revenant)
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
      e.appendChild(h('div', { class: 'msg' + (j ? ' j' : '') }, h('span', { class: 'qui', text: j ? nom : 'Toi' }), h('div', {}, txt, enCours || !JARVIS.piedMessage ? null : JARVIS.piedMessage(m))));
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
  /* Un nouveau message de Kayd : l'ancienne annonce n'a plus lieu d'être */
  JARVIS.oublierMessage = function () { if (messageEtat) dire(PHRASE_VEILLE); };
  /* Texte de la ligne d'état de la Mémoire : le message en cours, sinon les compteurs */
  JARVIS.texteEtatMemoire = function () { return messageEtat || texteMemoire(); };
  /* Ligne d'état sous la sphère de la Mémoire : les compteurs (jamais SUR la sphère) */
  function texteMemoire() { return pluriel(d.notes.length, 'note', 'notes') + ' · ' + pluriel(liens().length, 'lien', 'liens'); }
  JARVIS.texteMemoire = texteMemoire;

  /* --- État : pastille + sphère + onde --- */
  var NOMS_ETAT = { veille: 'Veille', ecoute: 'Écoute', recherche: 'Recherche', reponse: 'Réponse', alerte: 'Alerte', action: 'Action', arret: 'Arrêté' };
  var etatTemp = null, etatTempFin = 0, champActif = false, saisieJusqua = 0, etatAffiche = '';
  function etat(nom, duree) {
    etatTemp = nom; etatTempFin = Date.now() + (duree || 2500);
    appliquerEtat();
    setTimeout(appliquerEtat, (duree || 2500) + 30);
  }
  function appliquerEtat() {
    var nom;
    if (alertes.length) nom = 'alerte';
    else if (JARVIS.stoppe) nom = 'arret';
    else if (JARVIS.actionEnCours) nom = 'action';
    else if (etatTemp && Date.now() < etatTempFin) nom = etatTemp;
    else nom = champActif ? 'ecoute' : 'veille';
    if (nom === etatAffiche) return;
    etatAffiche = nom;
    reveillerOnde();
    var p = $('pastille'), pc = $('pastille-compacte');
    p.className = 'pastille ' + nom; pc.className = 'pastille ' + nom;
    $('pastille-texte').textContent = NOMS_ETAT[nom]; pc.lastChild.textContent = NOMS_ETAT[nom];
    if (sphere) sphere.etat(nom === 'arret' ? 'veille' : nom);
  }
  JARVIS.etat = etat;
  JARVIS.battre = function (n) { if (sphere) sphere.voix(n); };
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
        if (document.hidden || !document.hasFocus()) window.Pont.appeler('avis_echeance', { rappel: m.type === 'rappel' }).catch(function () {});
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
  window.Pont.ecouter('memoire', majMemoire);
  window.Pont.ecouter('memoire_panne', function (t) { dire(t, 12000); });
  JARVIS.rafraichir = rafraichir;
  JARVIS.sauver = sauver;
  JARVIS.sauvegardeBloquee = function () { return sauvegardeBloquee; };
  JARVIS.remplacerDonnees = remplacerDonnees;
  JARVIS.rouvrir = rouvrir;
  JARVIS.estSauvegarde = estSauvegarde;
  JARVIS.toutEffacer = toutEffacer;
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
  var ZONES_MODULES = { taches: 'Projets', memoire: 'Lecture' };
  JARVIS.zonesModules = ZONES_MODULES;

  function route() {
    var cible = decodeURIComponent(location.hash.slice(1)) || 'accueil';
    if (cible === vue) return;
    if (vue === 'accueil') sauverDefilement();
    fermerVue();
    vue = cible;
    rendreVue(false);
    document.dispatchEvent(new CustomEvent('jarvis-vue', { detail: vue }));
  }

  function rendreVue(rafraichissement) {
    var p = $('page');
    if (vue === 'accueil') {
      mode('accueil');
      if (JARVIS.surveillerMinisDirects) JARVIS.surveillerMinisDirects(); // les minis « en direct » repartent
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
    // Une page vivante (widget fabriqué) n'est pas reconstruite à chaque nouvelle
    if (rafraichissement && (w || autre).fixe && p.firstChild) return;
    var haut = rafraichissement ? p.scrollTop : 0;
    // Ce que Kayd est en train d'écrire garde le curseur
    var tenu = rafraichissement && p.contains(document.activeElement) && document.activeElement.id && 'value' in document.activeElement ? { id: document.activeElement.id, v: document.activeElement.value, a: document.activeElement.selectionStart, z: document.activeElement.selectionEnd } : null;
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
    if (tenu && $(tenu.id) && $(tenu.id).tagName !== 'SELECT') { var t = $(tenu.id); if (t.value === tenu.v) { t.focus({ preventScroll: true }); if (tenu.a != null) try { t.setSelectionRange(tenu.a, tenu.z); } catch (e) { console.error(e); } } }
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
      if (document.documentElement.lang === 'en') src = src.replace('js/', 'js/vues-en/');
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
        if (vue !== 'accueil') { e.preventDefault(); retour(); } else if (dansChamp) e.target.blur(); else if (rangement) JARVIS.ranger(false);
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

    setInterval(function () { verifierMinuteurs(); if (document.hidden) return; horloge(); cartesEnDirect(); appliquerEtat(); }, 1000);
    route();
    if (!vue) { vue = 'accueil'; rendreVue(false); }
    // En-tête et nom placés, polices chargées (1 s au plus) : on les montre (aucun décalage au chargement)
    var montrer = function () { document.body.classList.add('pret'); requestAnimationFrame(function () { requestAnimationFrame(function () { window.Pont.pret(); majMemoire(); }); }); };
    if (document.fonts && document.fonts.load) {
      var polices = ['400 16px Rajdhani', '500 16px Rajdhani', '600 16px Rajdhani', '400 16px "JetBrains Mono"', '600 16px "JetBrains Mono"'].map(function (f) { return document.fonts.load(f); });
      Promise.race([Promise.all(polices), new Promise(function (ok) { setTimeout(ok, 1000); })]).then(montrer, montrer);
    }
    else montrer();
  }
  document.addEventListener('DOMContentLoaded', demarrer);
})();
