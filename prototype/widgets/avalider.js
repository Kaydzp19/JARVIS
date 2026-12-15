/* =====================================================================
   WIDGET « À valider » : ce que les agents proposent, en attente de ton accord
   ---------------------------------------------------------------------
   Rien n'est exécuté dans cette version : valider retire la demande
   et l'écrit dans le journal. Une action irréversible demande deux clics.
   Données : api.d.aValider = [{ id, t, agent, quoi, irreversible }]
   ===================================================================== */
(function () {
  'use strict';

  function decider(api, x, ok) {
    api.d.aValider = api.d.aValider.filter(function (y) { return y.id !== x.id; });
    api.journal('validation', (ok ? 'Validé' : 'Refusé') + ' : demande de ' + x.agent);
    api.rafraichir();
  }

  JARVIS.widget({
    id: 'avalider',
    titre: 'À valider',
    aide: 'Les demandes des agents.',

    info: function (api) { var n = api.d.aValider.filter(function (x) { return x.irreversible; }).length; return n ? api.pluriel(n, 'irréversible', 'irréversibles') : 'tout est simple'; },

    carte: function (api) {
      var l = api.d.aValider;
      if (!l.length) return { vide: { texte: 'Rien à valider.' } };
      var x = l[0];
      return { valeur: l.length, unite: 'en attente', attention: l.some(function (y) { return y.irreversible; }), ligne: x.agent + ' : ' + x.quoi,
        visuel: api.mini('points', { points: l.slice(0, 3).map(function (y) { return { couleur: y.irreversible ? 'orange' : 'bleu' }; }) }, { cle: 'carte-avalider' }) };
    },

    page: function (el, api) {
      var h = api.h, l = api.d.aValider;
      /* --- Scène : une file verticale, les irréversibles en orange --- */
      var s = '', etiquettes = [];
      s += '<line x1="300" y1="40" x2="300" y2="360" stroke="#4CC9FF" stroke-opacity=".25"/>';
      l.slice(0, 6).forEach(function (x, i) {
        var y = 70 + i * (280 / Math.max(1, Math.min(6, l.length) - 1 || 1));
        s += '<rect x="294" y="' + (y - 6) + '" width="12" height="12" fill="' + (x.irreversible ? '#FF8A3D' : '#4CC9FF') + '" fill-opacity=".8"/>';
        etiquettes.push({ x: 300, y: y, cote: i % 2 ? 'd' : 'g', nom: x.agent + (x.irreversible ? ' · irréversible' : ''), valeur: x.quoi, texte: true, attention: x.irreversible });
      });
      var scene = api.holo('À valider', api.scene(s, etiquettes, { vide: l.length ? null : 'Rien à valider.' }), { vue: api.pluriel(l.length, 'demande', 'demandes') });

      var liste = h('ul', { class: 'liste' }, l.map(function (x) {
        var valider = x.irreversible
          ? api.boutonConfirme('Valider', 'Confirmer', function () { decider(api, x, true); })
          : h('button', { class: 'btn petit plein', type: 'button', text: 'Valider', onclick: function () { decider(api, x, true); } });
        if (x.irreversible) valider.classList.add('petit');
        return h('li', { 'data-demande': x.id },
          h('span', { class: 'lt' }, h('b', { text: x.quoi }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: x.agent + ' · ' + api.heure(x.t) + (x.irreversible ? ' · irréversible' : '') })),
          valider,
          h('button', { class: 'btn petit discret', type: 'button', text: 'Refuser', onclick: function () { decider(api, x, false); } }));
      }));
      api.page(el, {
        scene: scene,
        cote: [api.panneau('Demandes', api.pluriel(l.length, 'demande', 'demandes'), l.length ? liste : h('p', { class: 'texte-aide', style: 'margin:0', text: 'Rien à valider.' })),
          api.analyse('Rien n’est exécuté dans cette version.', 'ok')]
      });
    }
  });
})();
