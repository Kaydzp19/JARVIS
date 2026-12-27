/* =====================================================================
   CONTRÔLE · Changements : tout ce qui peut s'annuler, et la corbeille
   Deux listes réunies : ce que l'interface a changé (d.defaire) et ce que le moteur a fait (annulables).
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h;
  J.widget({ id: 'changements', titre: 'Changements', aide: 'Revenir en arrière.', page: function (el) {
    var c = J.entretien.changements(), l = J.v5().corbeille.slice().reverse();
    el.appendChild(h('div', { class: 'briques' },
      h('section', { class: 'brique l2' }, h('h2', { text: 'Du plus récent au plus ancien' }), c.length ? h('ul', { class: 'lignes', id: 'changements' }, c.slice(0, 40).map(function (x, i) {
        return h('li', {}, h('div', { class: 'ligne' }, h('span', { class: 'l-texte' }, h('b', { text: api.majuscule(x.titre) }), h('span', { text: api.jourMoyen(api.jourDe(x.t)) + ', ' + api.heure(x.t) })), x.numero != null || i === c.findIndex(function (y) { return y.numero == null; }) ? h('button', { class: 'btn petit', type: 'button', text: 'Annuler', onclick: function () { J.entretien.defaire(x); } }) : null));
      })) : h('p', { class: 'vide', text: 'Rien à annuler.' }), h('p', { class: 'discret', text: 'Les changements de l’écran s’annulent dans l’ordre, le plus récent d’abord. Tu peux aussi écrire « annule ».' })),
      h('section', { class: 'brique' }, h('h2', { text: 'Corbeille' }), l.length ? h('ul', { class: 'lignes' }, l.map(function (x) { return h('li', {}, h('div', { class: 'ligne' }, h('span', { class: 'l-texte' }, h('b', { text: x.nom }), h('span', { text: x.type === 'projet' ? 'Projet' : 'Widget' })), h('button', { class: 'btn petit', type: 'button', text: 'Remettre', onclick: function () { J.entretien.remettre(x); } }), x.projet ? api.boutonConfirme('Oublier', 'Oui, pour toujours', function () { J.entretien.oublier(x); }) : null)); })) : h('p', { class: 'vide', text: 'La corbeille est vide.' }),
        h('p', { class: 'discret', text: 'Une note jetée va dans la corbeille de tes notes : elle est dans la liste d’à côté.' }))));
  } });
})();
