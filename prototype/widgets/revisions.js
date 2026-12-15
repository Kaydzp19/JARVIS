/* =====================================================================
   WIDGET « Révisions » : ce qu'il faut réviser, et quand
   Données : api.d.revisions = [{ id, matiere, sujet, jour, faite, minutes }]
   ===================================================================== */
(function () {
  'use strict';

  function aVenir(api) { var a = api.auj(); return api.d.revisions.filter(function (r) { return !r.faite; }).sort(function (x, y) { return x.jour < y.jour ? -1 : x.jour > y.jour ? 1 : 0; }).filter(function (r) { return r.jour >= api.auj(-30) || r.jour >= a; }); }
  function dans(api, jour) {
    var n = Math.round((api.versJour(jour) - api.versJour(api.auj())) / 86400000);
    return n < 0 ? 'en retard' : n === 0 ? "aujourd'hui" : n === 1 ? 'demain' : 'dans ' + n + ' jours';
  }

  JARVIS.widget({
    id: 'revisions',
    titre: 'Révisions',
    aide: 'Ce qu’il faut réviser, et quand.',

    info: function (api) { return api.pluriel(aVenir(api).length, 'à faire', 'à faire'); },

    carte: function (api) {
      var l = aVenir(api);
      if (!l.length) return { vide: { texte: 'Rien à réviser.', action: 'Ajouter' } };
      return { valeur: l.length, unite: 'à réviser', attention: l[0].jour < api.auj(), ligne: 'Prochaine : ' + l[0].matiere + ', ' + dans(api, l[0].jour),
        visuel: api.mini('frise', (function () { var t = api.d.revisions.slice().sort(function (a, b) { return a.jour < b.jour ? -1 : 1; }).slice(-7), a = api.auj(), m = -0.5;
          t.forEach(function (r, i) { if (r.jour <= a) m = i; });
          return { maintenant: Math.max(0, m + 0.5), etapes: t.map(function (r) { return { nom: r.matiere, etat: r.faite ? 'fait' : (r.jour < a ? 'encours' : 'afaire') }; }) }; })(), { cle: 'carte-revisions' }) };
    },

    page: function (el, api) {
      var h = api.h, d = api.d, l = aVenir(api), faites = d.revisions.filter(function (r) { return r.faite; });
      /* --- Scène : frise verticale des 14 prochains jours (haut = aujourd'hui) --- */
      var s = '<line x1="300" y1="40" x2="300" y2="360" stroke="#4CC9FF" stroke-opacity=".35"/>', etiquettes = [];
      for (var k = 0; k <= 14; k++) s += '<line x1="294" y1="' + (40 + k * 320 / 14).toFixed(1) + '" x2="306" y2="' + (40 + k * 320 / 14).toFixed(1) + '" stroke="#4CC9FF" stroke-opacity=".3"/>';
      s += '<text x="314" y="44" fill="#86A3BF" font-family="JetBrains Mono, monospace">auj.</text><text x="314" y="364" fill="#86A3BF" font-family="JetBrains Mono, monospace">+14 j</text>';
      l.slice(0, 6).forEach(function (r, i) {
        var n = Math.max(0, Math.min(14, Math.round((api.versJour(r.jour) - api.versJour(api.auj())) / 86400000)));
        var y = 40 + n * 320 / 14;
        s += '<rect x="295" y="' + (y - 5).toFixed(1) + '" width="10" height="10" fill="' + (r.jour < api.auj() ? '#FF8A3D' : '#4CC9FF') + '"/>';
        etiquettes.push({ x: 300, y: y, cote: i % 2 ? 'd' : 'g', nom: r.matiere + ' · ' + dans(api, r.jour), valeur: r.sujet, texte: true, attention: r.jour < api.auj() });
      });
      var scene = api.holo('Révisions', api.scene(s, etiquettes, { vide: l.length ? null : 'Rien à réviser.' }), { vue: 'Quatorze jours' });

      var liste = h('ul', { class: 'liste' }, l.map(function (r) {
        return h('li', {}, h('span', { class: 'lt' }, h('b', { text: r.matiere }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: r.sujet + ' · ' + dans(api, r.jour) })),
          h('button', { class: 'btn petit', type: 'button', text: 'Fait', onclick: function () { r.faite = true; api.journal('révision', 'Révision faite : ' + r.matiere); api.rafraichir(); } }));
      }));
      var fMat = h('input', { type: 'text', maxlength: '24', placeholder: 'Mathématiques', id: 'revision-matiere' });
      var fSujet = h('input', { type: 'text', maxlength: '60', placeholder: 'Chapitre 3' });
      var fJour = h('input', { type: 'date', value: api.auj(3) });
      var form = h('form', { class: 'formulaire', onsubmit: function (e) {
        e.preventDefault();
        if (!fMat.value.trim()) { fMat.focus(); return; }
        d.revisions.push({ id: api.uid(), matiere: api.majuscule(api.couper(fMat.value.trim(), 24)), sujet: api.couper(fSujet.value.trim(), 60) || 'À préciser', jour: fJour.value || api.auj(), faite: false, minutes: 0 });
        api.journal('révision', 'Révision ajoutée'); api.rafraichir();
      } }, api.champ('Matière', fMat), api.champ('Sujet', fSujet), api.champ('Date', fJour, 'court'), h('button', { class: 'btn plein', type: 'submit', text: 'Ajouter' }));
      api.page(el, {
        scene: scene,
        cote: [api.panneau('À réviser', api.pluriel(l.length, 'sujet', 'sujets'), l.length ? liste : h('p', { class: 'texte-aide', style: 'margin:0', text: 'Rien à réviser.' })),
          api.panneau('Chiffres clés', null, api.chiffres([['À faire', l.length], ['Faites', faites.length]]))],
        bas: [api.panneau('Ajouter une révision', null, form, h('p', { class: 'texte-aide', text: 'Pronote : la synchro arrive avec le PC.' }))]
      });
    }
  });
})();
