/* =====================================================================
   JARVIS · Hologrammes à la demande et « JARVIS agit sur l'écran »
   ---------------------------------------------------------------------
   1. JARVIS.hologramme('carte graphique') : ouvre la scène hologramme
      du sujet (étiquette « JARVIS · SUJET », heure, vue, viseur).
      Sur la page, « Épingler » la met sur l'accueil.
      Autre sujet : l'assembleur choisit un modèle (js/assembleur.js).
   2. JARVIS.demoAction() : environ 8 secondes de démonstration.
      La sphère se fait petite en haut, « JARVIS EN ACTION » s'affiche,
      4 étapes s'allument l'une après l'autre avec le viseur, la pastille
      passe sur « Action ». Rien n'est exécuté. Puis tout revient.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h;
  var reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------- 1. Hologrammes ---------------- */
  // Sujet (sans accents) → { widget, vue } ou { memoire, vue }
  var SUJETS = [
    ['memoire', { memoire: true }], ['forme', { widget: 'forme' }], ['trading', { widget: 'trading' }],
    ['systeme', { widget: 'systeme' }], ['carte graphique', { widget: 'machine', vue: 'carte-graphique' }], ['machine', { widget: 'machine', vue: 'machine' }],
    ['objectifs', { widget: 'objectifs' }], ['sport', { widget: 'sport' }], ['equipe', { widget: 'equipe' }],
    ['meteo', { widget: 'meteo' }], ['carte', { widget: 'carte' }], ['energie', { widget: 'energie' }], ['atelier', { widget: 'images' }],
    ['mon dossier', { widget: 'dossier' }], ['dossier', { widget: 'dossier' }]
  ];
  var VUES_MEMOIRE = { sphere: 'sphere', reseau: 'reseau', galaxie: 'galaxie', silhouette: 'silhouette' };
  /* Les sujets, écrits pour la saisie assistée (js/commandes.js) */
  J.sujetsHologramme = function () {
    var ACCENTS = { memoire: 'mémoire', systeme: 'système', equipe: 'équipe', meteo: 'météo', energie: 'énergie' };
    return SUJETS.filter(function (s) { return s[0] !== 'dossier'; }).map(function (s) { return ACCENTS[s[0]] || s[0]; });
  };

  /* Renvoie la réponse de JARVIS (texte court) */
  function hologramme(texte) {
    var t = api.normal(texte).replace(/^l[ae]s? |^l'/, '');
    var trouve = null;
    SUJETS.forEach(function (s) { if (!trouve && (t === s[0] || t.indexOf(s[0] + ' ') === 0)) trouve = s; });
    // Sujet libre : l'assembleur choisit un modèle (js/assembleur.js)
    if (!trouve) return J.assembleur ? J.assembleur.ouvrir(String(texte).trim().replace(/^(l[ae]s?|l')\s*/i, '')) : 'Pas encore. Exemples : mémoire, forme, trading.';
    var cible = trouve[1], reste = t.slice(trouve[0].length).trim();
    if (cible.memoire) {
      var vue = VUES_MEMOIRE[reste] || null;
      if (vue && J.vues.memoire) J.vues.memoire.vue(vue);
      if (J.vue() === 'memoire') { if (vue) J.vues.memoire.vue(vue); } else J.naviguer('#memoire');
      return 'Hologramme : mémoire' + (vue ? ', vue ' + reste : '') + '.';
    }
    var w = api.trouverWidget(cible.widget);
    if (!w) return 'Pas encore. Exemples : mémoire, forme, trading.';
    var v = cible.vue || (cible.widget === 'carte' && /pieton/.test(reste) ? 'pieton' : null);
    if (v) J.vueDemandee = { id: cible.widget, vue: v };
    if (J.vue() === 'w-' + cible.widget) J.rafraichir(); else J.naviguer('#w-' + cible.widget);
    return 'Hologramme : ' + trouve[0].replace('meteo', 'météo').replace('energie', 'énergie').replace('equipe', 'équipe').replace('systeme', 'système') + '.';
  }

  /* ---------------- 2. « JARVIS agit sur l'écran » ---------------- */
  var ETAPES = ['Ouvrir le dossier Documents', 'Trier trois brouillons', 'Préparer un résumé', 'Attendre ta validation'];
  var DUREE_ETAPE = 1800, minuteries = [];

  function finAction() {
    minuteries.forEach(clearTimeout); minuteries = [];
    var o = document.getElementById('action');
    if (o) o.remove();
    document.body.classList.remove('en-action');
    J.actionEnCours = false;
    J.appliquerEtat();
  }

  function demoAction() {
    if (J.actionEnCours) return 'Démonstration déjà en cours.';
    if (J.vue() === 'memoire') J.naviguer(location.pathname + location.search); // retour à l'accueil (la sphère en haut reste en haut)
    J.actionEnCours = true;
    document.body.classList.add('en-action');
    J.appliquerEtat();
    api.journal('action', 'Démonstration visuelle lancée');
    J.sauver();

    var etapes = ETAPES.map(function (t, i) {
      return h('li', { class: 'action-etape', 'data-etape': String(i + 1) },
        h('span', { class: 'action-num', text: String(i + 1) }), h('span', { class: 'action-texte', text: t }),
        h('span', { class: 'action-viseur', 'aria-hidden': 'true', html: '<svg viewBox="-44 -44 88 88" width="88" height="88">' + api.viseur(0, 0, { texte: 'Visé' }) + '</svg>' }));
    });
    var etat = h('p', { class: 'action-etat', 'aria-live': 'polite', id: 'action-etat', text: 'Préparation.' });
    var boite = h('div', { id: 'action', role: 'dialog', 'aria-label': 'JARVIS en action' },
      h('div', { class: 'panneau holo action-panneau' + (reduit ? '' : ' entre') },
        h('div', { class: 'action-titre', text: 'JARVIS EN ACTION' }),
        h('ol', { class: 'action-liste' }, etapes),
        etat,
        h('p', { class: 'texte-aide action-note', text: "Démonstration visuelle. Rien n'est exécuté." }),
        h('button', { class: 'btn discret', type: 'button', text: 'Arrêter', onclick: function () { finAction(); J.dire('Démonstration arrêtée.'); } })));
    document.body.appendChild(boite);

    // Les 4 étapes s'allument l'une après l'autre (environ 8 secondes en tout)
    etapes.forEach(function (el, i) {
      minuteries.push(setTimeout(function () {
        etapes.forEach(function (x, k) { x.classList.toggle('active', k === i); x.classList.toggle('faite', k < i); });
        etat.textContent = 'Étape ' + (i + 1) + ' sur 4.';
      }, 600 + i * DUREE_ETAPE));
    });
    minuteries.push(setTimeout(function () { etapes.forEach(function (x) { x.classList.remove('active'); x.classList.add('faite'); }); etat.textContent = 'Terminé.'; }, 600 + 4 * DUREE_ETAPE));
    minuteries.push(setTimeout(function () { finAction(); J.dire('Démonstration terminée. Rien n’a été exécuté.'); }, 600 + 4 * DUREE_ETAPE + 700));
    return 'Démonstration visuelle. Rien n’est exécuté.';
  }

  J.hologramme = hologramme;
  J.demoAction = demoAction;
  J.finAction = finAction;
})();
