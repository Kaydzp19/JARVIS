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
        h('button', { class: 'btn petit' + (on ? ' actif' : ''), type: 'button', role: 'switch', 'aria-checked': String(on), text: on ? 'Activé' : 'Désactivé', onclick: function () {
          e[m[0]] = !on;
          if (m[0] === 'regions') { if (!on) d.vueRegions = d.vueRegions || 'labo'; else if (d.vueRegions === 'labo') delete d.vueRegions; }
          api.journal('laboratoire', m[1] + (on ? ' désactivé' : ' activé')); api.rafraichir();
        } }));
    }));
    // Graphique avant / après : deux barres sur 15
    var s = '';
    [['Sans mécanisme', BASE, '#86A3BF'], ['Avec tes réglages', apres, '#4CC9FF']].forEach(function (x, i) {
      var y = 20 + i * 60, w = x[1] / 15 * 340;
      s += '<text x="0" y="' + (y + 22) + '" fill="#EAF5FF" font-size="16">' + x[0] + '</text><rect x="190" y="' + y + '" width="340" height="32" fill="none" stroke="#4CC9FF" stroke-opacity=".3"/>' +
        '<rect x="190" y="' + y + '" width="' + w.toFixed(1) + '" height="32" fill="' + x[2] + '" fill-opacity=".8"/><text x="540" y="' + (y + 22) + '" fill="#EAF5FF" font-size="16">' + x[1] + ' / 15</text>';
    });
    api.page(el, {
      cote: [api.panneau('Laboratoire', 'mode Expert', h('p', { class: 'texte-aide', text: 'Chaque mécanisme est désactivé par défaut. Active-le pour voir son effet (chiffres d’exemple).' }), liste),
        api.panneau('Avant / après', '15 questions fictives', h('div', { class: 'sc-graphe', id: 'labo-graphe', html: '<svg viewBox="0 0 600 140" role="img" aria-label="Score avant et après">' + s + '</svg>' }),
          h('p', { class: 'phrase', id: 'labo-phrase', text: gain ? 'Avec tes réglages : ' + apres + ' bonnes réponses sur 15, contre ' + BASE + ' sans mécanisme.' : 'Aucun mécanisme actif : ' + BASE + ' bonnes réponses sur 15.' }))]
    });
  };
})();
