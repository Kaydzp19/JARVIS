/* =====================================================================
   WIDGET « Écrans » : tes écrans et leur rôle, dessinés à l'échelle
   Données : api.d.ecrans = [{ id, nom, largeur, hauteur, role }]
   Le navigateur connaît seulement l'écran actuel (affiché à part).
   ===================================================================== */
(function () {
  'use strict';

  JARVIS.widget({
    id: 'ecrans',
    titre: 'Écrans',
    aide: 'Tes écrans et leur rôle.',

    info: function (api) { return api.pluriel(api.d.ecrans.length, 'écran', 'écrans'); },

    carte: function (api) {
      var e = api.d.ecrans;
      if (!e.length) return { vide: { texte: 'Aucun écran noté.', action: 'Ajouter' } };
      var px = e.reduce(function (a, x) { return a + x.largeur * x.hauteur; }, 0);
      return { valeur: e.length, unite: e.length > 1 ? 'écrans' : 'écran', ligne: e.map(function (x) { return x.role; }).join(' · ') + ' · ' + api.nombre(px / 1e6) + ' Mpx',
        visuel: api.mini('ecrans', { ecrans: e.map(function (x) { return { largeur: x.largeur, hauteur: x.hauteur }; }) }, { cle: 'carte-ecrans' }) };
    },

    page: function (el, api) {
      var h = api.h, d = api.d, e = d.ecrans;

      /* --- Scène : les écrans côte à côte, à l'échelle --- */
      var total = e.reduce(function (a, x) { return a + x.largeur; }, 0) + Math.max(0, e.length - 1) * 200;
      var k = total ? Math.min(520 / total, 260 / Math.max.apply(null, e.map(function (x) { return x.hauteur; }))) : 1;
      var x0 = 300 - total * k / 2, s = '', etiquettes = [];
      e.forEach(function (x, i) {
        var w = x.largeur * k, hh = x.hauteur * k, y = 200 - hh / 2;
        s += '<rect x="' + x0.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + hh.toFixed(1) + '" fill="rgba(76,201,255,.06)" stroke="#4CC9FF" stroke-opacity="' + (i === 0 ? .9 : .5) + '"/>';
        s += '<line x1="' + (x0 + w / 2).toFixed(1) + '" y1="' + (y + hh).toFixed(1) + '" x2="' + (x0 + w / 2).toFixed(1) + '" y2="' + (y + hh + 24).toFixed(1) + '" stroke="#4CC9FF" stroke-opacity=".4"/>';
        s += '<line x1="' + (x0 + w / 2 - 30).toFixed(1) + '" y1="' + (y + hh + 24).toFixed(1) + '" x2="' + (x0 + w / 2 + 30).toFixed(1) + '" y2="' + (y + hh + 24).toFixed(1) + '" stroke="#4CC9FF" stroke-opacity=".4"/>';
        for (var l = 1; l < 5; l++) s += '<line x1="' + (x0 + 8).toFixed(1) + '" y1="' + (y + l * hh / 5).toFixed(1) + '" x2="' + (x0 + w * (0.3 + 0.12 * ((i + l) % 4))).toFixed(1) + '" y2="' + (y + l * hh / 5).toFixed(1) + '" stroke="#4CC9FF" stroke-opacity=".18"/>';
        etiquettes.push({ x: x0 + w / 2, y: y + 6, cote: x0 + w / 2 < 300 ? 'g' : 'd', nom: x.nom, valeur: x.role + ' · ' + x.largeur + '×' + x.hauteur, texte: true });
        x0 += w + 200 * k;
      });
      var scene = api.holo('Écrans', api.scene(s, etiquettes, { vide: e.length ? null : 'Aucun écran noté.' }), { vue: 'À l’échelle' });

      /* --- Cet écran (ce que le navigateur sait) --- */
      var ici = api.chiffres([['Cet écran', screen.width + '×' + screen.height], ['Netteté', 'x' + api.nombre(window.devicePixelRatio || 1)]]);

      /* --- Ajouter un écran --- */
      var fNom = h('input', { type: 'text', maxlength: '24', placeholder: 'Écran gauche', id: 'ecran-nom' });
      var fL = h('input', { type: 'number', min: '320', max: '8000', value: String(screen.width), inputmode: 'numeric', 'aria-label': 'Largeur en pixels' });
      var fH = h('input', { type: 'number', min: '240', max: '5000', value: String(screen.height), inputmode: 'numeric', 'aria-label': 'Hauteur en pixels' });
      var fRole = h('input', { type: 'text', maxlength: '16', placeholder: 'Travail' });
      var form = h('form', { class: 'formulaire', onsubmit: function (ev) {
        ev.preventDefault();
        var nom = fNom.value.trim(); if (!nom) { fNom.focus(); return; }
        e.push({ id: api.uid(), nom: api.couper(nom, 24), largeur: Math.round(+fL.value) || 1920, hauteur: Math.round(+fH.value) || 1080, role: api.couper(fRole.value.trim(), 16) || 'Libre' });
        api.journal('écran', 'Écran ajouté'); api.rafraichir();
      } }, api.champ('Nom', fNom), api.champ('Largeur', fL, 'court'), api.champ('Hauteur', fH, 'court'), api.champ('Rôle', fRole, 'court'), h('button', { class: 'btn plein', type: 'submit', text: 'Ajouter' }));
      var liste = h('ul', { class: 'liste' }, e.map(function (x) {
        return h('li', {}, h('span', { class: 'lt', text: x.nom }), h('span', { class: 'lh', text: x.role }),
          h('button', { class: 'btn petit discret', type: 'button', text: 'Retirer', onclick: function () { d.ecrans = d.ecrans.filter(function (y) { return y.id !== x.id; }); api.journal('écran', 'Écran retiré'); api.rafraichir(); } }));
      }));

      api.page(el, {
        scene: scene,
        cote: [api.panneau('Ce navigateur', null, ici), api.panneau('Tes écrans', api.pluriel(e.length, 'écran', 'écrans'), e.length ? liste : h('p', { class: 'texte-aide', style: 'margin:0', text: 'Aucun écran noté.' }))],
        bas: [api.panneau('Ajouter un écran', null, form), h('p', { class: 'texte-aide', text: 'Le placement des fenêtres arrive avec le PC.' })]
      });
    }
  });
})();
