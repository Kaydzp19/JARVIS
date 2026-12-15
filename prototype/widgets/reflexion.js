/* =====================================================================
   WIDGET « Réflexion » : une pensée devient une note de la branche Réflexion
   Les notes sont dans la mémoire (api.d.notes), branche « Réflexion ».
   ===================================================================== */
(function () {
  'use strict';

  function notes(api) {
    var b = api.d.branches.find(function (x) { return api.normal(x.nom) === 'reflexion'; });
    return b ? api.d.notes.filter(function (n) { return n.branche === b.id; }).sort(function (a, c) { return c.modifie - a.modifie; }) : [];
  }

  JARVIS.widget({
    id: 'reflexion',
    titre: 'Réflexion',
    aide: 'Une pensée devient une note.',

    info: function (api) { return api.pluriel(notes(api).length, 'note', 'notes'); },

    carte: function (api) {
      var l = notes(api);
      if (!l.length) return { vide: { texte: 'Aucune pensée notée.', action: 'Écrire' } };
      return { valeur: l.length, unite: l.length > 1 ? 'pensées' : 'pensée', ligne: 'Dernière : ' + l[0].titre, visuel: api.mini('lumiere', {}, { cle: 'carte-reflexion' }) };
    },

    page: function (el, api) {
      var h = api.h, l = notes(api);
      var champ = h('textarea', { rows: '4', maxlength: '600', id: 'reflexion-texte', placeholder: 'Ce qui compte vraiment aujourd’hui' });
      var form = h('form', { class: 'formulaire', onsubmit: function (e) {
        e.preventDefault();
        var t = champ.value.trim(); if (!t) { champ.focus(); return; }
        api.creerNote({ branche: 'Réflexion', texte: t });
        api.rafraichir();
      } }, api.champ('Une pensée', champ, 'large'), h('button', { class: 'btn plein', type: 'submit', text: 'Noter' }));
      var liste = h('ul', { class: 'liste' }, l.slice(0, 12).map(function (n) {
        return h('li', {}, h('span', { class: 'lt' }, h('b', { text: n.titre }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: api.jourMoyen(api.jourDe(n.modifie)) })),
          h('button', { class: 'btn petit discret', type: 'button', text: 'Voir', onclick: function () { if (window.JARVIS.ouvrirNote) window.JARVIS.ouvrirNote(n.id); else api.memoire(); } }));
      }));
      api.page(el, {
        scene: api.holo('Réflexion', h('div', {}, form, h('p', { class: 'texte-aide', text: 'Elle rejoint la branche Réflexion de la mémoire.' })), { vue: 'Écrire' }),
        cote: [api.panneau('Tes pensées', api.pluriel(l.length, 'note', 'notes'), l.length ? liste : h('p', { class: 'texte-aide', style: 'margin:0', text: 'Aucune pensée notée.' }))]
      });
    }
  });
})();
