/* =====================================================================
   WIDGET « Radar des objectifs » : tes domaines et leur avancement (0 à 100 %)
   Il faut au moins 3 domaines pour dessiner le radar.
   Les données sont dans api.d.objectifs : [{ id, nom, pct }]
   ===================================================================== */
(function () {
  'use strict';

  function moyenne(l) { return l.length ? l.reduce(function (a, b) { return a + b.pct; }, 0) / l.length : 0; }

  JARVIS.widget({
    id: 'objectifs',
    titre: 'Radar des objectifs',
    aide: 'Où tu en es, domaine par domaine.',

    info: function (api) { return api.pluriel(api.d.objectifs.length, 'domaine', 'domaines'); },

    carte: function (api) {
      var o = api.d.objectifs;
      if (o.length < 3) {
        var manque = 3 - o.length;
        return { vide: { texte: 'Encore ' + api.pluriel(manque, 'domaine', 'domaines') + ' pour le radar.', action: 'Créer' } };
      }
      var faible = o.slice().sort(function (a, b) { return a.pct - b.pct; })[0];
      return { valeur: Math.round(moyenne(o)), unite: '% en moyenne', ligne: 'À travailler : ' + faible.nom, visuel: api.radar(o) };
    },

    page: function (el, api) {
      var h = api.h, d = api.d, o = d.objectifs;

      /* --- Scène : le grand radar, chaque domaine relié à son point --- */
      var cx = 300, cy = 200, r = 150, n = o.length, s = '', etiquettes = [];
      function pt(i, k) { var a = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k]; }
      if (n >= 3) {
        [0.25, 0.5, 0.75, 1].forEach(function (k) {
          s += '<polygon points="' + o.map(function (x, i) { return pt(i, k).join(','); }).join(' ') + '" fill="none" stroke="#4CC9FF" stroke-opacity="' + (k === 1 ? .35 : .14) + '"/>';
        });
        o.forEach(function (x, i) { var p = pt(i, 1); s += '<line x1="' + cx + '" y1="' + cy + '" x2="' + p[0].toFixed(1) + '" y2="' + p[1].toFixed(1) + '" stroke="#4CC9FF" stroke-opacity=".14"/>'; });
        var poly = o.map(function (x, i) { return pt(i, Math.max(0.03, x.pct / 100)).map(function (v) { return v.toFixed(1); }).join(','); }).join(' ');
        s += '<polygon points="' + poly + '" fill="#4CC9FF" fill-opacity=".18" stroke="#4CC9FF" stroke-width="1.6"/>';
        o.forEach(function (x, i) {
          var p = pt(i, Math.max(0.03, x.pct / 100));
          s += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="4.5" fill="#FF8A3D"/>';
          etiquettes.push({ x: p[0], y: p[1], cote: p[0] < cx - 1 || (Math.abs(p[0] - cx) <= 1 && i % 2) ? 'g' : 'd', nom: x.nom, valeur: x.pct + ' %', attention: x.pct < 25 });
        });
      }
      var scene = api.scene(s, etiquettes, { vide: n >= 3 ? null : 'Encore ' + api.pluriel(3 - n, 'domaine', 'domaines') + ' pour le radar.' });

      /* --- Chiffres, jauges et analyse --- */
      var tri = o.slice().sort(function (a, b) { return b.pct - a.pct; });
      var chiffres = api.chiffres([
        ['Moyenne', n ? Math.round(moyenne(o)) : '–', false, n ? '%' : ''],
        ['Plus avancé', n ? tri[0].nom : '–'],
        ['À travailler', n ? tri[tri.length - 1].nom : '–', n > 0 && tri[tri.length - 1].pct < 25]
      ]);
      var jauges = n ? api.jauges(o.map(function (x) { return [x.nom, x.pct, x.pct + ' %', x.pct < 25]; })) : h('p', { class: 'texte-aide', style: 'margin:0', text: 'Aucun domaine pour le moment.' });
      var analyse;
      if (n < 3) analyse = api.analyse('Il faut 3 domaines pour comparer.', 'ok');
      else {
        var ecart = tri[0].pct - tri[tri.length - 1].pct;
        analyse = ecart >= 40 ? api.analyse('Écart de ' + ecart + ' points entre tes domaines.', 'attention') : api.analyse('Domaines plutôt équilibrés.', 'ok');
      }

      /* --- Ajouter et régler les domaines --- */
      var fNom = h('input', { type: 'text', maxlength: '24', placeholder: 'Par exemple : Santé', id: 'objectif-nom' });
      var ajout = h('form', { class: 'formulaire', onsubmit: function (e) {
        e.preventDefault();
        var nom = fNom.value.trim();
        if (!nom) { fNom.focus(); return; }
        if (o.some(function (x) { return api.normal(x.nom) === api.normal(nom); })) { fNom.value = ''; return; }
        o.push({ id: api.uid(), nom: api.majuscule(nom), pct: 0 });
        api.journal('objectif', 'Domaine ajouté');
        api.rafraichir();
        var c = document.getElementById('objectif-nom'); if (c) c.focus();
      } }, api.champ('Nouveau domaine', fNom), h('button', { class: 'btn plein', type: 'submit', text: 'Ajouter' }));
      var reglages = h('ul', { class: 'liste' }, o.map(function (x) {
        var val = h('span', { class: 'lh', text: x.pct + ' %' });
        var curseur = h('input', { type: 'range', min: '0', max: '100', step: '5', value: String(x.pct), 'aria-label': 'Avancement : ' + x.nom, style: 'flex:1 1 120px;accent-color:#4CC9FF;min-height:44px' });
        curseur.addEventListener('input', function () { val.textContent = curseur.value + ' %'; });
        curseur.addEventListener('change', function () { x.pct = +curseur.value; api.journal('objectif', 'Avancement mis à jour'); api.rafraichir(); });
        return h('li', {}, h('span', { class: 'lt', style: 'flex:0 1 9em', text: x.nom }), curseur, val,
          h('button', { class: 'btn petit discret', type: 'button', text: 'Supprimer', onclick: function () {
            d.objectifs = d.objectifs.filter(function (y) { return y.id !== x.id; }); api.journal('objectif', 'Domaine supprimé'); api.rafraichir();
          } }));
      }));

      api.page(el, {
        scene: api.panneau('Radar', api.pluriel(n, 'domaine', 'domaines'), scene),
        cote: [api.panneau('Chiffres clés', null, chiffres), api.panneau('Avancement', null, jauges), analyse],
        bas: [api.panneau('Tes domaines', null, ajout, o.length ? h('div', { style: 'margin-top:12px' }, reglages) : null)]
      });
    }
  });
})();
