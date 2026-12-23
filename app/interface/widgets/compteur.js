/* =====================================================================
   WIDGETS SIMPLES créés par l'utilisateur (dans Personnaliser)
   Chacun suit un nombre : il garde la liste des valeurs saisies.
   La « fabrique » transforme un widget simple ({ id, titre, aide, unite, valeurs })
   en vrai widget. Ses données sont dans api.d.compteurs.
   ===================================================================== */
(function () {
  'use strict';

  JARVIS.fabrique(function (c) {
    function valeurs() { return c.valeurs.map(function (x) { return x.v; }); }
    var unite = c.unite || '';

    return {
      id: 'c-' + c.id,
      titre: c.titre,
      aide: c.aide,
      simple: true,

      info: function (api) { return api.pluriel(c.valeurs.length, 'valeur', 'valeurs'); },

      carte: function (api) {
        var v = valeurs();
        if (!v.length) return { vide: { texte: 'Aucune valeur.', action: 'Ajouter' } };
        var der = v[v.length - 1];
        var ligne = v.length < 2 ? 'Première valeur.' : (function () {
          var ecart = der - v[v.length - 2];
          return (ecart > 0 ? '+' : ecart < 0 ? '−' : '') + api.nombre(Math.abs(ecart), 2) + (unite ? ' ' + unite : '') + ' depuis la précédente';
        })();
        return { valeur: api.nombre(der, 2), unite: unite, ligne: ligne, visuel: api.mini('barres', { serie: v.slice(-14) }, { cle: 'carte-compteur-' + c.id }) };
      },

      page: function (el, api) {
        var h = api.h, d = api.d, v = valeurs();

        /* --- Scène : la courbe avec « dernière », « plus haute », « plus basse » --- */
        var s = '', etiquettes = [];
        var x0 = 180, x1 = 420, y0 = 60, y1 = 330;
        s += '<line x1="' + x0 + '" y1="' + y1 + '" x2="' + x1 + '" y2="' + y1 + '" stroke="' + TEINTE.hex.bleu + '" stroke-opacity=".35"/>';
        [0.25, 0.5, 0.75].forEach(function (k) { var y = y0 + (y1 - y0) * k; s += '<line x1="' + x0 + '" y1="' + y + '" x2="' + x1 + '" y2="' + y + '" stroke="' + TEINTE.hex.bleu + '" stroke-opacity=".1"/>'; });
        var serie = c.valeurs.slice(-30);
        if (serie.length) {
          var vs = serie.map(function (x) { return x.v; });
          var min = Math.min.apply(null, vs), max = Math.max.apply(null, vs);
          if (min === max) { min -= 1; max += 1; }
          var pts = vs.map(function (val, i) { return [serie.length === 1 ? (x0 + x1) / 2 : x0 + i * (x1 - x0) / (serie.length - 1), y1 - 10 - (val - min) / (max - min) * (y1 - y0 - 20)]; });
          s += '<polyline points="' + pts.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ') + '" fill="none" stroke="' + TEINTE.hex.bleu + '" stroke-width="2"/>';
          pts.forEach(function (p) { s += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="2.5" fill="#F1F8FF" fill-opacity=".8"/>'; });
          var iMax = vs.indexOf(Math.max.apply(null, vs)), iMin = vs.indexOf(Math.min.apply(null, vs)), iDer = vs.length - 1;
          var u = unite ? ' ' + unite : '';
          etiquettes.push({ x: pts[iDer][0], y: pts[iDer][1], cote: 'd', nom: 'Dernière', valeur: api.nombre(vs[iDer], 2) + u });
          if (vs.length > 1) {
            etiquettes.push({ x: pts[iMax][0], y: pts[iMax][1], cote: 'g', nom: 'Plus haute', valeur: api.nombre(vs[iMax], 2) + u });
            etiquettes.push({ x: pts[iMin][0], y: pts[iMin][1], cote: 'g', nom: 'Plus basse', valeur: api.nombre(vs[iMin], 2) + u });
          }
        }
        var scene = api.scene(s, etiquettes, { vide: serie.length ? null : 'Aucune valeur.' });

        /* --- Chiffres --- */
        var moy = v.length ? v.reduce(function (a, b) { return a + b; }, 0) / v.length : 0;
        var chiffres = api.chiffres([
          ['Dernière', v.length ? api.nombre(v[v.length - 1], 2) : '–', false, unite],
          ['Moyenne', v.length ? api.nombre(moy, 2) : '–', false, unite],
          ['Valeurs', v.length]
        ]);

        /* --- Ajout d'une valeur --- */
        var fVal = h('input', { type: 'number', step: 'any', inputmode: 'decimal', id: 'compteur-valeur', required: true });
        var form = h('form', { class: 'formulaire', onsubmit: function (e) {
          e.preventDefault();
          var x = parseFloat(String(fVal.value).replace(',', '.'));
          if (isNaN(x)) { fVal.focus(); return; }
          c.valeurs.push({ t: Date.now(), v: x });
          api.journal('widget', 'Valeur ajoutée : ' + c.titre);
          api.rafraichir();
          var f = document.getElementById('compteur-valeur'); if (f) f.focus();
        } }, api.champ('Nouvelle valeur' + (unite ? ' (' + unite + ')' : ''), fVal), h('button', { class: 'btn plein', type: 'submit', text: 'Ajouter' }));

        /* --- Liste des valeurs --- */
        var liste = h('ul', { class: 'liste' }, c.valeurs.slice().reverse().slice(0, 50).map(function (x) {
          return h('li', {},
            h('span', { class: 'lh', text: api.jourCourt(api.jourDe(x.t)) + ' ' + api.heure(x.t) }),
            h('span', { class: 'lt mono', text: api.nombre(x.v, 2) + (unite ? ' ' + unite : '') }),
            h('button', { class: 'btn petit discret', type: 'button', text: 'Supprimer', onclick: function () {
              c.valeurs = c.valeurs.filter(function (y) { return y !== x; }); api.rafraichir();
            } }));
        }));
        if (!c.valeurs.length) liste.appendChild(h('li', {}, h('span', { class: 'lt texte-aide', text: 'Aucune valeur pour le moment.' })));

        var analyse = v.length < 2 ? api.analyse('Ajoute deux valeurs pour comparer.', 'ok') : (function () {
          var e = v[v.length - 1] - v[v.length - 2];
          return api.analyse(e === 0 ? 'Valeur stable.' : 'Valeur en ' + (e > 0 ? 'hausse' : 'baisse') + ' de ' + api.nombre(Math.abs(e), 2) + (unite ? ' ' + unite : '') + '.', 'ok');
        })();

        api.page(el, {
          scene: api.holo(c.titre, scene, { vue: 'Évolution · ' + api.pluriel(serie.length, 'valeur', 'valeurs') }),
          cote: [api.panneau('Chiffres clés', null, chiffres), api.panneau('Ajouter', null, form), analyse],
          bas: [api.panneau('Valeurs', null, liste),
            h('div', {}, api.boutonConfirme('Supprimer ce widget', 'Confirmer la suppression', function () {
              d.compteurs = d.compteurs.filter(function (x) { return x.id !== c.id; });
              d.widgets = d.widgets.filter(function (id) { return id !== 'c-' + c.id; });
              api.journal('widget', 'Widget simple supprimé');
              api.rafraichir();
              api.accueil();
            }))]
        });
      }
    };
  });
})();
