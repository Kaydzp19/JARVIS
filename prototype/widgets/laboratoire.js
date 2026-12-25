/* =====================================================================
   Laboratoire (V4 bis, mode Expert) : la page, chargée à l'ouverture
   ---------------------------------------------------------------------
   Un interrupteur par mécanisme du cerveau, chacun DÉSACTIVÉ par défaut,
   avec une phrase d'explication. Un graphique avant / après montre l'effet
   sur 15 questions fictives (les effets sont des chiffres d'exemple).
   « Vue Régions » affiche vraiment la 5e vue de la Mémoire.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS;
  var EXPLICATIONS = {
    surprise: ['Une note inattendue est retenue plus fort.', 1],
    oubli: ['Une note jamais relue perd 2 % par nuit, puis s’archive.', 1],
    concepts: ['Des idées répétées deviennent un concept.', 2],
    reflexion: ['Dans la journée, JARVIS repose ses 15 questions.', 1],
    routines: ['Une action réussie 3 fois devient une routine proposée.', 0],
    regions: ['Ajoute la vue « Régions » à la Mémoire.', 0]
  };
  var BASE = 9;

  J.pagesModules.laboratoire = function (el, api) {
    var h = api.h, d = api.d, e = J.etatModule(api, 'laboratoire', {});
    var gain = J.MECANISMES.reduce(function (s, m) { return s + (e[m[0]] ? EXPLICATIONS[m[0]][1] : 0); }, 0), apres = Math.min(15, BASE + gain);
    var liste = h('ul', { class: 'liste', id: 'labo-liste' }, J.MECANISMES.map(function (m) {
      var on = !!e[m[0]];
      return h('li', { 'data-mecanisme': m[0] }, h('span', { class: 'lt' }, h('b', { text: m[1] }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: EXPLICATIONS[m[0]][0] })),
        h('button', { class: 'bascule' + (on ? ' oui' : ''), type: 'button', role: 'switch', 'aria-checked': String(on), 'aria-label': m[1], onclick: function () {
          e[m[0]] = !on;
          if (m[0] === 'regions') { if (!on) d.vueRegions = d.vueRegions || 'labo'; else if (d.vueRegions === 'labo') delete d.vueRegions; }
          api.journal('laboratoire', m[1] + (on ? ' désactivé' : ' activé')); api.rafraichir();
        } }, h('i')));
    }));
    el.appendChild(h('div', { class: 'briques' }, h('section', { class: 'brique l2' }, h('h2', { text: 'Mécanismes de la mémoire' }), liste), h('section', { class: 'brique', id: 'labo-graphe' }, h('h2', { text: 'Bonnes réponses, sur 15' }),
      J.graphe('barres', { points: [{ nom: 'Sans', v: BASE }, { nom: 'Avec tes choix', v: apres }], max: 15 }, 200), h('p', { class: 'dit', id: 'labo-phrase', text: gain ? 'Tes choix font gagner ' + api.pluriel(apres - BASE, 'réponse', 'réponses') + '.' : 'Tout est coupé au départ. Active un mécanisme pour voir.' }), h('p', { class: 'discret', text: 'Chiffres d’exemple.' }))));
  };
})();
