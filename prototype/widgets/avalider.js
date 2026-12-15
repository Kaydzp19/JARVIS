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
    // V4 bis : une demande venue d'un scénario a une conséquence dans la démo (une note, un lien, une leçon)
    if (x.sc && JARVIS.chargerScenarios) JARVIS.chargerScenarios().then(function (S) { if (S) S.decision(x, ok); });
    api.rafraichir();
  }
  /* V4 bis : une demande en lot (publications, réponses) : un seul tap pour tout, ou ligne par ligne */
  function lignesLot(api, x) {
    var h = api.h;
    return h('ul', { class: 'lot', 'data-lot': x.id }, x.lot.map(function (l, i) {
      return h('li', { class: l.decision ? 'decidee' : '' }, h('span', { text: l.texte + (l.decision ? ' · ' + (l.decision === 'ok' ? 'validée' : 'refusée') : '') }),
        l.decision ? null : h('button', { class: 'btn petit', type: 'button', text: 'Valider la ligne', 'data-ligne': i, onclick: function () { decLigne(api, x, i, 'ok'); } }),
        l.decision ? null : h('button', { class: 'btn petit discret', type: 'button', text: 'Refuser', onclick: function () { decLigne(api, x, i, 'non'); } }));
    }));
  }
  function decLigne(api, x, i, v) {
    x.lot[i].decision = v;
    if (x.lot.every(function (l) { return l.decision; })) decider(api, x, x.lot.some(function (l) { return l.decision === 'ok'; }));
    else { api.journal('validation', 'Ligne ' + (v === 'ok' ? 'validée' : 'refusée') + ' : ' + x.agent); api.rafraichir(); }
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
          : h('button', { class: 'btn petit plein', type: 'button', text: x.lot ? 'Valider le lot' : 'Valider', onclick: function () { if (x.lot) x.lot.forEach(function (l) { if (!l.decision) l.decision = 'ok'; }); decider(api, x, true); } });
        if (x.irreversible) valider.classList.add('petit');
        return h('li', { 'data-demande': x.id },
          h('span', { class: 'lt' }, h('b', { text: x.quoi }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: x.agent + ' · ' + api.heure(x.t) + (x.irreversible ? ' · irréversible' : '') })),
          valider,
          h('button', { class: 'btn petit discret', type: 'button', text: 'Refuser', onclick: function () { decider(api, x, false); } }),
          x.lot ? lignesLot(api, x) : null);
      }));
      api.page(el, {
        scene: scene,
        cote: [api.panneau('Demandes', api.pluriel(l.length, 'demande', 'demandes'), l.length ? liste : h('p', { class: 'texte-aide', style: 'margin:0', text: 'Rien à valider.' })),
          api.analyse('Rien n’est exécuté dans cette version.', 'ok'), l.some(function (x) { return x.sc; }) ? h('p', { class: 'texte-aide', text: 'Les demandes des scénarios sont fictives : valider change seulement la démo.' }) : null].filter(Boolean)
      });
    }
  });
})();
