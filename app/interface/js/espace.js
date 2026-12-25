/* =====================================================================
   JARVIS · L'espace sous la sphère compacte (V4)
   ---------------------------------------------------------------------
   Trois états (classes posées sur <body> par js/noyau.js) :
     ACCUEIL       grande sphère, widgets, conversation en bas ;
     CONVERSATION  la sphère monte et rétrécit (en haut, au centre), le fil prend la place ;
     SCÈNE         même sphère en haut ; le fil à gauche, la scène (un widget, une page) à droite.
   Ce fichier s'occupe :
     - du fil de conversation (messages groupés, petite carte « Rouvrir » pour un visuel) ;
     - du panneau de la scène (titre, heure, Épingler, Agrandir, Fermer) et de l'onglet « Conversation » ;
     - des apparitions « en projection » et du champ qui glisse sans sauter.
   Les animations ne touchent que transform et opacity (Web Animations), jamais la mise en page.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h;
  var $ = function (id) { return document.getElementById(id); };
  var reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var DELAI_PROJECTION = 350; // le fil (ou la scène) apparaît 0,35 s après le départ
  var parle = false;         // a-t-on parlé à JARVIS depuis l'ouverture ? (sinon le fil est vide : scène en pleine largeur)
  var agrandi = false;       // scène agrandie : le fil devient un onglet
  var filDemande = false;    // l'onglet « Conversation » a été ouvert
  var entreeMemoire = 0;     // heure d'entrée dans la Mémoire (la réponse s'affiche sous la sphère)
  var rectBarre = null;      // position du champ juste avant un changement d'état

  function compact(nom) { return nom === 'conversation' || nom === 'page'; }

  /* --- Disposition : fil + scène, ou scène en pleine largeur avec l'onglet --- */
  function pleine() { return J.modeActuel() === 'page' && (agrandi || (!parle && !filDemande)); }
  function disposer() {
    var b = document.body, page = J.modeActuel() === 'page';
    b.classList.toggle('scene-pleine', pleine());
    b.classList.toggle('agrandi', page && agrandi);
    var ag = $('btn-agrandir');
    ag.textContent = agrandi ? 'Réduire' : 'Agrandir';
    ag.setAttribute('aria-pressed', String(agrandi));
    // Le champ est caché quand la scène prend toute la largeur : il ne doit pas recevoir le focus
    if (J.estCompact()) $('barre').inert = pleine();
  }

  /* --- Apparition « en projection » : une bande de lumière qui s'ouvre en hauteur --- */
  function projeter(el, delai, base) {
    if (!el.animate) return;
    if (reduit) { el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: delai, fill: 'backwards' }); return; }
    base = base || 'none';
    var b = base === 'none' ? '' : base + ' ';
    el.animate([
      { opacity: 0, transform: b + 'scaleY(0.04)' },
      { opacity: 1, transform: b + 'scaleY(0.7)', offset: 0.55 },
      { opacity: 1, transform: b + 'scaleY(1)' }
    ], { duration: 450, delay: delai, easing: 'cubic-bezier(.2, .7, .3, 1)', fill: 'backwards' });
  }
  /* Transformation de base de chaque élément (celle de la feuille de style) */
  function baseFil() { return J.modeActuel() === 'page' ? 'none' : 'translateX(-50%)'; }
  function baseBarre() { return J.modeActuel() === 'page' ? 'none' : 'translateX(-50%)'; }

  /* --- Juste avant un changement d'état : où est le champ ? (une seule mesure) --- */
  function avantChangement(avant, nom) {
    rectBarre = null;
    if (avant && avant !== nom) rectBarre = $('barre').getBoundingClientRect();
  }

  /* --- Après un changement d'état (appelé par js/noyau.js) --- */
  function changer(avant, nom) {
    if (nom !== 'page') { agrandi = false; filDemande = false; }
    if (nom === 'memoire' && avant !== 'memoire') entreeMemoire = Date.now();
    var barre = $('barre');
    if (compact(nom) || nom === 'memoire') { barre.classList.add('visible'); barre.inert = false; barre.style.opacity = ''; }
    disposer();
    if (avant === nom || !avant) { rendreFil(); return; }
    // Mouvement réduit : la sphère change de place d'un coup, on la fait seulement apparaître en fondu
    if (reduit) { document.body.classList.add('fondu'); setTimeout(function () { document.body.classList.remove('fondu'); }, 400); }
    var delai = compact(avant) ? 0 : DELAI_PROJECTION;
    if (compact(nom)) {
      rendreFil();
      if (!compact(avant) || (avant === 'conversation') !== (nom === 'conversation')) {
        if (!pleine()) projeter($('fil'), delai, baseFil());
      }
      if (nom === 'page') projeter(pleine() ? $('onglet-conv') : $('panneau-scene'), delai);
      if (nom === 'page' && pleine()) projeter($('panneau-scene'), delai);
    }
    glisserBarre();
    if (nom === 'accueil' && J.defilement) J.defilement.recalculer();
  }

  /* Le champ ne saute jamais : s'il change de place, il y glisse (transform seulement) */
  function glisserBarre() {
    var barre = $('barre'), avant = rectBarre;
    rectBarre = null;
    if (!avant || !barre.animate || reduit) return;
    var apres = barre.getBoundingClientRect();
    var dx = avant.left - apres.left, dy = avant.bottom - apres.bottom;
    if (Math.abs(dx) < 2 && Math.abs(dy) < 2) return;
    var base = baseBarre(), b = base === 'none' ? '' : ' ' + base;
    barre.animate([{ transform: 'translate(' + dx.toFixed(1) + 'px, ' + dy.toFixed(1) + 'px)' + b }, { transform: base }],
      { duration: 500, easing: 'cubic-bezier(.4, 0, .2, 1)' });
  }

  /* Une nouvelle scène s'ouvre alors qu'une autre était déjà là : son contenu apparaît en fondu */
  function nouvelleScene() {
    var p = $('page');
    if (p.animate && J.modeActuel() === 'page') p.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
  }

  /* --- En-tête du panneau de la scène --- */
  function deuxChiffres(n) { return (n < 10 ? '0' : '') + n; }
  function entete(o) {
    $('scene-titre').textContent = o.titre;
    var x = new Date();
    $('scene-maj').textContent = 'Mis à jour ' + deuxChiffres(x.getHours()) + ':' + deuxChiffres(x.getMinutes());
    var b = $('btn-epingler');
    b.hidden = !o.widget;
    b.textContent = o.epingle ? 'Sur l’accueil' : 'Épingler';
    b.disabled = !!o.epingle;
    b.classList.toggle('actif', !!o.epingle);
    b.onclick = o.widget && !o.epingle ? o.surEpingler : null;
  }

  /* --- Le fil de conversation --- */
  var MINI_HOLO = '<svg viewBox="0 0 72 40" aria-hidden="true"><g fill="none" stroke="' + TEINTE.hex.bleu + '" stroke-width="1.2">' +
    '<path d="M36 4 L54 13 L54 29 L36 36 L18 29 L18 13 Z" opacity=".9"/><path d="M18 13 L36 21 L54 13 M36 21 L36 36" opacity=".55"/></g></svg>';
  function carteVisuel(v) {
    var info = J.infoCible(v.aller);
    var mini = h('div', { class: 'mini' });
    if (info.mini) mini.appendChild(info.mini); else mini.innerHTML = MINI_HOLO;
    return h('div', { class: 'fil-visuel' }, mini,
      h('span', { class: 'fv-titre', text: info.titre }),
      h('button', { class: 'btn petit', type: 'button', text: 'Rouvrir', onclick: function () { J.naviguer(v.aller); } }));
  }
  /* Sous une réponse : ce qui a été fait (avec « Annuler »), le modèle utilisé, « Refaire avec Claude » */
  function pied(m) {
    var c = [];
    (m.actions || []).forEach(function (a) {
      c.push(h('div', { class: 'fil-action ' + a.etat }, h('span', { text: api.majuscule(a.nom) + ' : ' + a.message }),
        a.annulable && !a.annulee ? h('button', { class: 'btn petit discret', type: 'button', text: 'Annuler', onclick: function () { J.annulerAction(a); } }) : null));
    });
    if (m.sources && m.sources.length) c.push(h('div', { class: 'fil-sources' }, h('span', { text: 'D’après' }), m.sources.map(function (s) {
      return h('button', { class: 'btn petit', type: 'button', text: '[' + s.numero + '] ' + api.couper(s.titre, 40), onclick: function () { J.voirNote(s.chemin); } });
    })));
    if (m.ia) c.push(h('div', { class: 'fil-ia' }, h('span', { text: m.ia }),
      m.refaire ? h('button', { class: 'btn petit discret', type: 'button', text: 'Refaire avec Claude', onclick: function () { J.refaireAvecClaude(m); } }) : null,
      m.texte && !m.panne && J.formCorriger && !/^Sans IA/.test(m.ia) && !m.corrigee ? h('button', { class: 'btn petit discret', type: 'button', text: 'Corriger', onclick: function () { m.corrige = !m.corrige; api.rafraichir(); } }) : null));
    if (m.corrige) {
      var fil = api.d.conversation, i = fil.indexOf(m);
      while (i > 0 && fil[i].qui !== 'toi') i--;
      c.push(J.formCorriger(m, fil[i] && fil[i].qui === 'toi' ? fil[i].texte : ''));
    }
    return c;
  }
  J.piedMessage = pied;
  function rendreFil() {
    rendreMemoire();
    if (!J.estCompact()) return; // le fil n'est dessiné que s'il est visible
    var d = api.d, nom = d.assistant || 'JARVIS', liste = $('fil-liste');
    var msgs = d.conversation.slice(-40);
    liste.textContent = '';
    if (!msgs.length) { liste.appendChild(h('p', { class: 'fil-vide', text: 'Aucun message. Écris en bas.' })); return; }
    var groupe = null, prec = null;
    msgs.forEach(function (m) {
      var j = m.qui === 'jarvis';
      // Messages groupés : même auteur, à moins de 3 minutes d'écart
      if (!groupe || prec.qui !== m.qui || m.t - prec.t > 180000) {
        groupe = h('div', { class: 'fil-groupe' + (j ? ' j' : '') }, h('div', { class: 'fil-qui', text: (j ? nom : 'Toi') + ' · ' + api.heure(m.t) }));
        liste.appendChild(groupe);
      }
      var enCours = m === J.messageEnEcriture; // réponse en train de s'écrire mot par mot
      var txt = h('div', { class: 'fil-txt' + (enCours ? ' msg-ecriture' : ''), text: enCours ? '' : m.texte });
      if (enCours) J.remplirEcriture(txt);
      groupe.appendChild(txt);
      if (m.visuel) groupe.appendChild(carteVisuel(m.visuel));
      if (!enCours) pied(m).forEach(function (x) { groupe.appendChild(x); });
      prec = m;
    });
    liste.scrollTop = liste.scrollHeight;
  }
  /* Mémoire : la dernière réponse s'écrit sous la grande sphère, au-dessus du champ */
  function rendreMemoire() {
    var el = $('mem-reponse');
    if (J.modeActuel() !== 'memoire') { el.textContent = ''; return; }
    var c = api.d.conversation, m = c[c.length - 1];
    if (!m || m.qui !== 'jarvis' || m.t < entreeMemoire) { el.textContent = ''; el.className = 'mem-reponse'; return; }
    var enCours = m === J.messageEnEcriture;
    el.className = 'mem-reponse' + (enCours ? ' msg-ecriture' : '');
    if (enCours) J.remplirEcriture(el); else el.textContent = m.texte;
  }

  /* --- Gestes --- */
  function montrerFil() {
    if (J.modeActuel() !== 'page' || !pleine()) return;
    agrandi = false; filDemande = true;
    disposer();
    rendreFil();
    projeter($('fil'), 0, baseFil());
  }
  function basculerAgrandi() {
    agrandi = !agrandi;
    if (!agrandi) filDemande = true;
    disposer();
    if (!agrandi) projeter($('fil'), 0, baseFil());
  }
  /* Échap : d'abord fermer l'agrandissement (renvoie vrai si Échap a servi ici) */
  function echap() {
    if (J.modeActuel() === 'page' && agrandi) { basculerAgrandi(); return true; }
    return false;
  }

  J.espace = {
    avantChangement: avantChangement,
    changer: changer,
    entete: entete,
    nouvelleScene: nouvelleScene,
    rendreFil: rendreFil,
    montrerFil: montrerFil,
    echap: echap,
    parler: function () { var avant = pleine(); parle = true; if (avant && !agrandi) { disposer(); rendreFil(); projeter($('fil'), 0, baseFil()); } },
    etat: function () { return { pleine: pleine(), agrandi: agrandi, parle: parle }; }
  };

  document.addEventListener('DOMContentLoaded', function () {
    $('btn-agrandir').addEventListener('click', basculerAgrandi);
    $('btn-fermer').addEventListener('click', function () { J.retour(); });
    $('onglet-conv').addEventListener('click', function () { montrerFil(); $('chat-champ').focus({ preventScroll: true }); });
  });
})();
