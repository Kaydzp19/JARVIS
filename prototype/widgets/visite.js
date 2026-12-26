/* =====================================================================
   JARVIS · Visite de la démo (V4 bis, lot 6)
   ---------------------------------------------------------------------
   6 écrans, 15 secondes chacun (90 s en tout) : les scénarios A, B, D,
   G, E et H se jouent l'un après l'autre dans la salle de contrôle,
   avec une phrase par écran. Chaque scénario joue 11 s à vitesse ×1,
   puis passe à son bilan.
   Une seule minuterie, seulement pendant la visite. Quitter la salle de
   contrôle, ou « Arrêter la visite », arrête tout.
   Fichier chargé au premier clic sur « Visite de la démo ».
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS;
  var ECRANS = [
    ['youtube', 'Un lien de vidéo arrive : l’Archiviste le résume et le range dans la mémoire.'],
    ['orchestrateur', 'Tu donnes un ordre : l’Orchestrateur le découpe et le confie aux bons services.'],
    ['nuit', 'Pendant ton sommeil, la machine trie, rêve et garde les meilleures idées.'],
    ['developpeur', 'Tu demandes un widget : le Développeur le prépare, le vérifie, puis attend ton accord.'],
    ['garde', 'Une action risquée est bloquée : rien d’irréversible sans ton tap.'],
    ['regions', 'La mémoire vue comme un cerveau : chaque région a son rôle.']
  ];
  var DUREE = 15000, BILAN = 11000;
  var etat = null; // { i, minuteries: [], bandeau }

  function h() { return J.api.h.apply(null, arguments); }
  function effacer() { if (!etat) return; etat.minuteries.forEach(clearTimeout); etat.minuteries = []; }
  function plus(fn, ms) { etat.minuteries.push(setTimeout(fn, ms)); }

  function bandeau() {
    var b = document.getElementById('visite');
    if (!b) {
      b = h('div', { class: 'visite panneau holo', id: 'visite', role: 'status', 'aria-live': 'polite' });
      document.getElementById('appli').appendChild(b); // en bas de la mini-app, sous la page
    }
    return b;
  }
  function dessiner() {
    var b = bandeau(), e = ECRANS[etat.i], def = J.scenarios && J.scenarios.def(e[0]);
    b.textContent = '';
    var barre = h('div', { class: 'visite-barre' }, h('i'));
    b.appendChild(h('div', { class: 'visite-haut' },
      h('span', { class: 'etiquette', text: 'Visite de la démo · écran ' + (etat.i + 1) + ' sur ' + ECRANS.length }),
      h('span', { class: 'visite-titre', text: def ? def.lettre + ' · ' + def.titre : '' })));
    b.appendChild(h('p', { class: 'phrase', id: 'visite-phrase', text: e[1] }));
    b.appendChild(barre);
    b.appendChild(h('div', { class: 'visite-actions' },
      h('button', { class: 'btn petit', type: 'button', id: 'visite-suivant', text: etat.i < ECRANS.length - 1 ? 'Écran suivant' : 'Finir', onclick: function () { suivant(); } }),
      h('button', { class: 'btn petit discret', type: 'button', id: 'visite-arreter', text: 'Arrêter la visite', onclick: function () { arreter(); } })));
    // la barre se remplit en 15 s (transition CSS, aucune boucle)
    requestAnimationFrame(function () { var i = barre.querySelector('i'); i.style.transitionDuration = DUREE + 'ms'; i.style.width = '100%'; });
  }
  function jouer() {
    effacer();
    var e = ECRANS[etat.i];
    J.chargerScenarios().then(function (S) {
      if (!etat) return;
      S.lancer(e[0], { vitesse: 1 });
      dessiner();
      plus(function () { var r = S.etat(); if (r && !r.fini) S.finir(); }, BILAN);
      plus(suivant, DUREE);
    });
  }
  function suivant() {
    if (!etat) return;
    if (etat.i >= ECRANS.length - 1) { finir(); return; }
    etat.i++; jouer();
  }
  function finir() {
    effacer();
    var b = bandeau(); b.textContent = '';
    b.appendChild(h('p', { class: 'phrase', id: 'visite-phrase', text: 'Visite finie. Tape « lance : » pour rejouer un scénario.' }));
    b.appendChild(h('div', { class: 'visite-actions' }, h('button', { class: 'btn petit', type: 'button', id: 'visite-arreter', text: 'Fermer', onclick: function () { arreter(); } })));
    var fin = etat; plus(function () { if (etat === fin) arreter(); }, 4000);
  }
  function surNavigation(e) { if (e.detail !== 'w-entreprise') arreter(); }
  function arreter() {
    if (!etat) return;
    effacer();
    document.removeEventListener('jarvis-vue', surNavigation);
    var b = document.getElementById('visite'); if (b) b.remove();
    etat = null;
    if (J.scenarios) { var r = J.scenarios.etat(); if (r && !r.fini) J.scenarios.pause(); }
  }
  function lancer() {
    if (!J.api.enDemo()) return 'Arrivera avec l’application. La visite se joue avec les données d’exemple.';
    arreter();
    if (location.hash !== '#w-entreprise') J.naviguer('#w-entreprise');
    etat = { i: 0, minuteries: [] };
    document.addEventListener('jarvis-vue', surNavigation);
    jouer();
    J.api.journal('visite', 'Visite de la démo lancée');
    return 'Visite de la démo : 6 écrans, 90 secondes.';
  }

  J.visite = { lancer: lancer, arreter: arreter, suivant: suivant, enCours: function () { return !!etat; }, ECRANS: ECRANS, DUREE: DUREE };
})();
