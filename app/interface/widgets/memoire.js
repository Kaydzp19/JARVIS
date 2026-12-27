/* =====================================================================
   MÉMOIRE · Le coffre : où sont les fichiers, et ce qui coince
   Les notes se lisent et s'écrivent dans widgets/cahier.js.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS;
  J.widget({ id: 'memoire', titre: 'Le coffre', aide: 'Où sont tes notes.', page: function (el, api) {
    var h = api.h, d = api.d, m = J.memoire();
    el.appendChild(h('div', { class: 'briques' }, h('section', { class: 'brique l2' }, h('h2', { text: 'Où sont tes notes' }),
      h('p', { class: 'dit', text: m.coffre || 'Dans le dossier de JARVIS.' }), api.chiffres([['Notes', d.notes.length], ['Dossiers', d.branches.length], ['Liens', api.liens().length]]),
      m.attendues ? h('p', { class: 'discret', text: api.pluriel(m.attendues, 'note attend', 'notes attendent') + ' iCloud.' }) : null,
      m.sans_vecteur ? h('p', { class: 'discret', text: api.pluriel(m.sans_vecteur, 'passage reste', 'passages restent') + ' à étudier pour la recherche par le sens.' }) : null,
      h('div', { class: 'choix', style: 'margin-top:12px' }, h('button', { class: 'btn', type: 'button', text: m.coffre ? 'Changer de coffre' : 'Relier mon coffre Obsidian', onclick: function () { J.naviguer('#a-connexions'); } }))),
      m.conflits && m.conflits.length ? h('section', { class: 'brique l1' }, h('h2', { text: 'Conflits iCloud' }), h('p', { class: 'message-attention', text: 'Deux versions de la même note. Garde la bonne dans Obsidian ; JARVIS ne les mélange jamais.' }),
        h('ul', { class: 'lignes serrees' }, m.conflits.map(function (c) { return h('li', {}, h('button', { class: 'ligne', type: 'button', onclick: function () { J.ouvrirNote(c[1]); } }, h('span', { class: 'l-texte' }, h('b', { text: c[1].replace(/\.md$/, '') })))); }))) : null));
  } });
})();
