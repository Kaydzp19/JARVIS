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

      /* --- Les écrans côte à côte, à l'échelle, chacun avec son nom dedans --- */
      var T = JARVIS.trace, dessin = T.toile(function (W, H) {
        var total = e.reduce(function (a, x) { return a + x.largeur; }, 0), haut = Math.max.apply(null, e.map(function (x) { return x.hauteur; }).concat([1])), ecart = 18;
        var k = Math.min((W - ecart * (e.length - 1)) / Math.max(1, total), (H - 40) / haut), x0 = (W - total * k - ecart * (e.length - 1)) / 2, s = '';
        e.forEach(function (x, i) {
          var w = x.largeur * k, hh = x.hauteur * k, y = (H - 40 - hh) / 2, cx = x0 + w / 2;
          s += '<rect x="' + T.n1(x0) + '" y="' + T.n1(y) + '" width="' + T.n1(w) + '" height="' + T.n1(hh) + '" rx="8" fill="#0A1C2B" stroke="' + (i ? '#25587A' : '#4CC9FF') + '" stroke-width="1.5"/><path d="M' + T.n1(cx) + ' ' + T.n1(y + hh) + 'v16m-22 0h44" stroke="#25587A" stroke-width="2"/>' +
            T.txt(cx, y + hh / 2 - 4, x.role, { a: 'middle', c: '#EAF5FF', t: 20, g: 600 }) + T.txt(cx, y + hh / 2 + 20, x.largeur + ' × ' + x.hauteur, { a: 'middle' });
          x0 += w + ecart;
        });
        return s;
      }, 260);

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

      el.appendChild(h('div', { class: 'briques' }, h('section', { class: 'brique l2' }, e.length ? dessin : h('p', { class: 'vide', text: 'Aucun écran noté.' })), api.panneau('Mes écrans', null, e.length ? liste : h('p', { class: 'vide', text: 'Aucun écran noté.' }), ici),
        h('section', { class: 'brique l3' }, h('h2', { text: 'Ajouter un écran' }), form)));
    }
  });
})();
