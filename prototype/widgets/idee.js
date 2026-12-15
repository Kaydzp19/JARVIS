/* =====================================================================
   WIDGET « Idée du matin » : une idée par jour, à garder ou non
   « Garder » la range aussi dans la mémoire (branche Idées).
   Données : api.d.idees = [{ id, jour, texte, gardee }]
   ===================================================================== */
(function () {
  'use strict';

  function duJour(api) { var a = api.auj(); return api.d.idees.filter(function (x) { return x.jour === a; })[0] || null; }

  JARVIS.widget({
    id: 'idee',
    titre: 'Idée du matin',
    aide: 'Une idée par jour.',

    info: function (api) { return api.pluriel(api.d.idees.filter(function (x) { return x.gardee; }).length, 'gardée', 'gardées'); },

    carte: function (api) {
      var x = duJour(api);
      if (!x) return { vide: { texte: 'Pas d’idée ce matin.', action: 'Noter' } };
      return { valeur: x.gardee ? 'Gardée' : 'Du jour', ligne: x.texte, visuel: api.mini('lumiere', { orange: !!x.gardee }, { cle: 'carte-idee' }) };
    },

    page: function (el, api) {
      var h = api.h, d = api.d, x = duJour(api);
      var champ = h('input', { type: 'text', maxlength: '100', id: 'idee-texte', placeholder: 'Un widget pour les verres d’eau' });
      var form = h('form', { class: 'formulaire', onsubmit: function (e) {
        e.preventDefault();
        var t = champ.value.trim(); if (!t) { champ.focus(); return; }
        d.idees.push({ id: api.uid(), jour: api.auj(), texte: api.majuscule(api.couper(t, 100)), gardee: false });
        api.journal('idée', 'Idée notée'); api.rafraichir();
      } }, api.champ('Nouvelle idée', champ, 'large'), h('button', { class: 'btn plein', type: 'submit', text: 'Noter' }));
      function garder(i) { i.gardee = true; api.creerNote({ branche: 'Idées', texte: i.texte }); api.journal('idée', 'Idée gardée dans la mémoire'); api.rafraichir(); }
      var enAvant = x ? h('div', {}, h('p', { class: 'phrase grande', style: 'font-size:28px;margin:0 0 14px', text: x.texte }),
        x.gardee ? h('p', { class: 'texte-aide', text: 'Gardée dans la branche Idées.' }) : h('button', { class: 'btn plein', type: 'button', text: 'Garder', id: 'idee-garder', onclick: function () { garder(x); } }))
        : h('p', { class: 'texte-aide', text: 'Pas d’idée ce matin. Note la première.' });
      var liste = h('ul', { class: 'liste' }, d.idees.slice().reverse().map(function (i) {
        return h('li', {}, h('span', { class: 'lt' }, h('b', { text: i.texte }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: api.jourMoyen(i.jour) + (i.gardee ? ' · gardée' : '') })),
          i.gardee ? null : h('button', { class: 'btn petit', type: 'button', text: 'Garder', onclick: function () { garder(i); } }));
      }));
      api.page(el, {
        scene: api.holo('Idée du matin', enAvant, { vue: api.jourMoyen(api.auj()) }),
        cote: [api.panneau('Noter une idée', null, form), api.panneau('Toutes les idées', api.pluriel(d.idees.length, 'idée', 'idées'), d.idees.length ? liste : h('p', { class: 'texte-aide', style: 'margin:0', text: 'Aucune idée.' }))]
      });
    }
  });
})();
