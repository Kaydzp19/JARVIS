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
      var champ = h('textarea', { rows: '8', maxlength: '600', id: 'reflexion-texte', placeholder: 'Ce qui compte vraiment aujourd’hui' });
      var form = h('form', { class: 'formulaire', onsubmit: function (e) {
        e.preventDefault();
        var t = champ.value.trim(); if (!t) { champ.focus(); return; }
        api.creerNote({ branche: 'Réflexion', texte: t });
        api.rafraichir();
      } }, api.champ('Une pensée', champ, 'large'), h('button', { class: 'btn plein', type: 'submit', text: 'Noter' }));
      var liste = h('ul', { class: 'lignes' }, l.slice(0, 9).map(function (n) {
        return h('li', {}, h('button', { class: 'ligne', type: 'button', onclick: function () { JARVIS.ouvrirNote(n.id); } }, h('span', { class: 'l-texte' }, h('b', { text: n.titre })), h('span', { class: 'l-valeur', text: api.jourMoyen(api.jourDe(n.modifie)) })));
      }));
      api.page(el, {
        scene: api.panneau('Écrire', 'rangé dans la Mémoire', form),
        cote: [api.panneau('Tes pensées', api.pluriel(l.length, 'note', 'notes'), l.length ? liste : h('p', { class: 'texte-aide', style: 'margin:0', text: 'Aucune pensée notée.' }))]
      });
    }
  });
})();
