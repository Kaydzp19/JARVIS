/* =====================================================================
   WIDGET « Forme du jour » : sommeil, énergie et humeur, une saisie par jour
   Les données sont dans api.d.forme : { 'AAAA-MM-JJ': { sommeil, energie, humeur } }
   ===================================================================== */
(function () {
  'use strict';

  function jours(api) { return Object.keys(api.d.forme).sort(); }
  function moyenne(l) { return l.length ? l.reduce(function (a, b) { return a + b; }, 0) / l.length : 0; }
  /* Valeurs d'un champ sur les n derniers jours (jours sans saisie ignorés) */
  function derniers(api, champ, n, decalage) {
    var res = [];
    for (var i = (decalage || 0); i < n + (decalage || 0); i++) {
      var e = api.d.forme[api.auj(-i)];
      if (e && typeof e[champ] === 'number') res.push(e[champ]);
    }
    return res;
  }

  JARVIS.widget({
    id: 'forme',
    titre: 'Forme du jour',
    aide: 'Sommeil, énergie et humeur.',

    info: function (api) { return api.pluriel(jours(api).length, 'jour', 'jours'); },

    carte: function (api) {
      var j = jours(api);
      if (!j.length) return { vide: { texte: 'Aucune saisie.', action: 'Saisir' } };
      var cle = j[j.length - 1], e = api.d.forme[cle];
      return {
        valeur: typeof e.sommeil === 'number' ? api.nombre(e.sommeil) : '–', unite: 'h',
        attention: typeof e.sommeil === 'number' && e.sommeil < 6,
        ligne: (cle === api.auj() ? '' : api.jourCourt(cle) + ' · ') + 'Sommeil · Énergie ' + (e.energie || '–') + '/5 · Humeur ' + (e.humeur || '–') + '/5',
        visuel: api.mini('anneau', { jauges: [['Sommeil', Math.min(100, (e.sommeil || 0) / 9 * 100)], ['Énergie', (e.energie || 0) * 20], ['Humeur', (e.humeur || 0) * 20]],
          serie: j.slice(-21).map(function (k) { return api.d.forme[k].sommeil; }).filter(function (x) { return typeof x === 'number'; }) }, { cle: 'carte-forme' })
      };
    },

    page: function (el, api) {
      var h = api.h, d = api.d;
      var aujourdhui = d.forme[api.auj()] || {};

      /* --- Scène : barres des 14 derniers jours --- */
      var s = '', vals = [], max = 10;
      for (var i = 13; i >= 0; i--) { var e = d.forme[api.auj(-i)]; vals.push(e && typeof e.sommeil === 'number' ? e.sommeil : null); }
      vals.forEach(function (v) { if (v != null) max = Math.max(max, Math.ceil(v)); });
      var x0 = 175, larg = 250, pas = larg / 14, base = 340, haut = 280;
      function yDe(v) { return base - v / max * haut; }
      [0, 4, 8].forEach(function (g) { if (g <= max) s += '<line x1="' + x0 + '" x2="' + (x0 + larg) + '" y1="' + yDe(g) + '" y2="' + yDe(g) + '" stroke="#4CC9FF" stroke-opacity=".12"/><text x="' + (x0 - 8) + '" y="' + (yDe(g) + 4) + '" text-anchor="end" font-size="12" fill="#8FA9C2" font-family="JetBrains Mono, monospace">' + g + ' h</text>'; });
      var meilleur = -1, iMeilleur = -1, connus = [];
      vals.forEach(function (v, k) {
        var x = x0 + k * pas + pas * 0.18, w = pas * 0.64;
        if (v == null) { s += '<rect x="' + x.toFixed(1) + '" y="' + (base - 2) + '" width="' + w.toFixed(1) + '" height="2" fill="#16314a"/>'; return; }
        connus.push(v);
        if (v > meilleur) { meilleur = v; iMeilleur = k; }
        s += '<rect x="' + x.toFixed(1) + '" y="' + yDe(v).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + (base - yDe(v)).toFixed(1) + '" fill="#4CC9FF" fill-opacity="' + (k === 13 ? .95 : .55) + '"/>';
      });
      s += '<line x1="' + x0 + '" x2="' + (x0 + larg) + '" y1="' + base + '" y2="' + base + '" stroke="#4CC9FF" stroke-opacity=".4"/>';
      s += '<text x="' + x0 + '" y="' + (base + 22) + '" font-size="12" fill="#8FA9C2" font-family="JetBrains Mono, monospace">' + api.jourCourt(api.auj(-13)) + '</text><text x="' + (x0 + larg) + '" y="' + (base + 22) + '" text-anchor="end" font-size="12" fill="#8FA9C2" font-family="JetBrains Mono, monospace">' + "auj." + '</text>';
      var etiquettes = [];
      if (connus.length) {
        var moy = moyenne(connus);
        s += '<line x1="' + x0 + '" x2="' + (x0 + larg) + '" y1="' + yDe(moy).toFixed(1) + '" y2="' + yDe(moy).toFixed(1) + '" stroke="#FF8A3D" stroke-dasharray="4 4" stroke-opacity=".8"/>';
        etiquettes.push({ x: x0, y: yDe(moy), cote: 'g', nom: 'Moyenne', valeur: api.nombre(moy) + ' h', attention: moy < 6 });
        etiquettes.push({ x: x0 + iMeilleur * pas + pas / 2, y: yDe(meilleur), cote: 'd', nom: 'Meilleure nuit', valeur: api.nombre(meilleur) + ' h' });
      }
      var scene = api.scene(s, etiquettes, { vide: connus.length ? null : 'Aucune saisie sur 14 jours.' });

      /* --- Chiffres (7 derniers jours) --- */
      var s7 = derniers(api, 'sommeil', 7), e7 = derniers(api, 'energie', 7), h7 = derniers(api, 'humeur', 7);
      var chiffres = api.chiffres([
        ['Sommeil moyen', s7.length ? api.nombre(moyenne(s7)) : '–', s7.length && moyenne(s7) < 6, 'h'],
        ['Énergie moyenne', e7.length ? api.nombre(moyenne(e7)) : '–', false, '/5'],
        ['Humeur moyenne', h7.length ? api.nombre(moyenne(h7)) : '–', false, '/5']
      ]);

      /* --- Analyse factuelle : 7 derniers jours comparés aux 7 d'avant --- */
      var avant = derniers(api, 'sommeil', 7, 7), analyse;
      if (s7.length >= 2 && avant.length >= 2) {
        var ecart = moyenne(s7) - moyenne(avant);
        if (Math.abs(ecart) < 0.1) analyse = api.analyse('Sommeil stable sur 7 jours.', 'ok');
        else analyse = api.analyse('Sommeil en ' + (ecart > 0 ? 'hausse' : 'baisse') + ' de ' + api.nombre(Math.abs(ecart)) + ' h sur 7 jours.', ecart > 0 ? 'ok' : 'attention');
      } else analyse = api.analyse('Pas encore assez de jours pour comparer.', 'ok');

      /* --- Formulaire du jour --- */
      var choix = { energie: aujourdhui.energie || 0, humeur: aujourdhui.humeur || 0 };
      var fSommeil = h('input', { type: 'number', min: '0', max: '24', step: '0.5', inputmode: 'decimal', id: 'forme-sommeil', value: aujourdhui.sommeil != null ? String(aujourdhui.sommeil) : '' });
      function boutons(nom) {
        var boite = h('div', { class: 'choix', role: 'group', 'aria-label': nom });
        for (var v = 1; v <= 5; v++) (function (v) {
          var b = h('button', { class: 'btn' + (choix[nom] === v ? ' actif' : ''), type: 'button', text: String(v), 'aria-pressed': String(choix[nom] === v), 'data-champ': nom });
          b.addEventListener('click', function () {
            choix[nom] = v;
            Array.prototype.forEach.call(boite.children, function (x, k) { x.classList.toggle('actif', k + 1 === v); x.setAttribute('aria-pressed', String(k + 1 === v)); });
          });
          boite.appendChild(b);
        })(v);
        return boite;
      }
      var form = h('form', { class: 'formulaire', onsubmit: function (e) {
        e.preventDefault();
        var som = parseFloat(String(fSommeil.value).replace(',', '.'));
        var entree = {};
        if (!isNaN(som) && som >= 0 && som <= 24) entree.sommeil = Math.round(som * 10) / 10;
        if (choix.energie) entree.energie = choix.energie;
        if (choix.humeur) entree.humeur = choix.humeur;
        if (!Object.keys(entree).length) { fSommeil.focus(); return; }
        d.forme[api.auj()] = entree;
        api.journal('forme', 'Forme du jour enregistrée');
        api.rafraichir();
      } },
        api.champ('Sommeil (heures)', fSommeil, 'court'),
        h('div', { class: 'champ' }, h('span', { text: 'Énergie' }), boutons('energie')),
        h('div', { class: 'champ' }, h('span', { text: 'Humeur' }), boutons('humeur')),
        h('button', { class: 'btn plein', type: 'submit', text: 'Enregistrer' }));

      api.page(el, {
        scene: api.holo('Forme', scene, { vue: 'Sommeil · 14 jours' }),
        cote: [api.panneau('Chiffres clés', '7 jours', chiffres), analyse,
          h('p', { class: 'texte-aide', text: "Ceci n'est pas un avis médical." })],
        bas: [api.panneau("Aujourd'hui", api.jourCourt(api.auj()), form)]
      });
    }
  });
})();
