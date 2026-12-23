/* =====================================================================
   WIDGET « J'ai appris » : une leçon par jour, en une phrase
   Données : api.d.appris = [{ id, jour, texte }]
   ===================================================================== */
(function () {
  'use strict';

  JARVIS.widget({
    id: 'appris',
    titre: 'J’ai appris',
    aide: 'Une leçon par jour.',

    info: function (api) { var lim = api.auj(-6); return api.pluriel(api.d.appris.filter(function (x) { return x.jour >= lim; }).length, 'leçon', 'leçons') + ' / 7 j'; },

    carte: function (api) {
      var l = api.d.appris;
      if (!l.length) return { vide: { texte: 'Aucune leçon notée.', action: 'Noter' } };
      var der = l.slice().sort(function (a, b) { return a.jour < b.jour ? 1 : -1; })[0];
      return { valeur: l.length, unite: l.length > 1 ? 'leçons' : 'leçon', ligne: der.texte, visuel: api.mini('lumiere', {}, { cle: 'carte-appris' }) };
    },

    page: function (el, api) {
      var h = api.h, d = api.d, l = d.appris.slice().sort(function (a, b) { return a.jour < b.jour ? 1 : -1; });
      var champ = h('input', { type: 'text', maxlength: '100', id: 'appris-texte', placeholder: 'Les pauses aident la mémoire' });
      var form = h('form', { class: 'formulaire', onsubmit: function (e) {
        e.preventDefault();
        var t = champ.value.trim(); if (!t) { champ.focus(); return; }
        d.appris.push({ id: api.uid(), jour: api.auj(), texte: api.majuscule(api.couper(t, 100)) });
        api.journal('appris', 'Leçon notée'); api.rafraichir();
      } }, api.champ('Aujourd’hui, j’ai appris', champ, 'large'), h('button', { class: 'btn plein', type: 'submit', text: 'Noter' }));
      var liste = h('ul', { class: 'liste' }, l.map(function (x) {
        return h('li', {}, h('span', { class: 'lt' }, h('b', { text: x.texte }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: api.jourMoyen(x.jour) + (x.etat === 'quarantaine' ? ' · en quarantaine (' + (x.cas || 1) + ' cas sur 3)' : x.etat === 'active' && x.cas ? ' · règle active' : '') })),
          h('button', { class: 'btn petit discret', type: 'button', text: 'Retirer', onclick: function () { d.appris = d.appris.filter(function (y) { return y.id !== x.id; }); api.journal('appris', 'Leçon retirée'); api.rafraichir(); } }));
      }));
      api.page(el, {
        scene: api.holo('J’ai appris', form, { vue: api.jourMoyen(api.auj()) }),
        cote: [api.panneau('Tes leçons', api.pluriel(l.length, 'leçon', 'leçons'), l.length ? liste : h('p', { class: 'texte-aide', style: 'margin:0', text: 'Aucune leçon notée.' }))]
      });
    }
  });
})();
