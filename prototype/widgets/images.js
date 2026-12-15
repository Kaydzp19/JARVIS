/* =====================================================================
   WIDGET « Atelier d'images » : des images faites par le code
   ---------------------------------------------------------------------
   Pas d'IA : chaque mot donne une « graine », et le code dessine un motif
   de 300 carrés (20 × 15) qui apparaissent en 5 secondes. « Rejouer » relance.
   Données : api.d.images = [{ id, t, invite, graine }]
   ===================================================================== */
(function () {
  'use strict';
  var choisie = null; // id de l'image affichée

  JARVIS.widget({
    id: 'images',
    titre: 'Atelier d’images',
    aide: 'Des motifs faits par le code.',

    info: function (api) { return api.pluriel(api.d.images.length, 'image', 'images'); },

    carte: function (api) {
      var im = api.d.images;
      if (!im.length) return { vide: { texte: 'Aucune image.', action: 'Créer' } };
      var der = im[im.length - 1];
      return { valeur: im.length, unite: im.length > 1 ? 'images' : 'image', ligne: 'Dernière : ' + der.invite, visuel: api.mini('flux', { n: im.length }, { cle: 'carte-images' }) };
    },

    page: function (el, api) {
      var h = api.h, d = api.d, im = d.images;
      var actuelle = im.find(function (x) { return x.id === choisie; }) || im[im.length - 1] || null;
      var boite = h('div', {});
      var scene = api.holo('Atelier d’images', boite, { vue: actuelle ? actuelle.invite : 'Aucune image' });
      var flux = null;
      if (actuelle) {
        flux = api.fluxCarres({ graine: actuelle.graine, hauteur: 360 });
        boite.appendChild(flux);
        scene.querySelector('.p-tete').appendChild(flux.compteur);
      } else boite.appendChild(api.scene('', [], { vide: 'Aucune image. Écris quelques mots.' }));
      var rejouer = h('button', { class: 'btn', type: 'button', text: 'Rejouer', id: 'images-rejouer', disabled: !actuelle, onclick: function () { if (flux) flux.rejouer(); } });

      var fInvite = h('input', { type: 'text', maxlength: '40', placeholder: 'Ville de nuit', id: 'images-invite' });
      var form = h('form', { class: 'formulaire', onsubmit: function (e) {
        e.preventDefault();
        var t = fInvite.value.trim(); if (!t) { fInvite.focus(); return; }
        var x = { id: api.uid(), t: Date.now(), invite: api.majuscule(api.couper(t, 40)), graine: (window.Sphere ? window.Sphere.hachage(api.normal(t)) : t.length * 131) % 100000 + 1 };
        im.push(x); choisie = x.id;
        api.journal('image', 'Image créée'); api.rafraichir();
      } }, api.champ('Quelques mots', fInvite), h('button', { class: 'btn plein', type: 'submit', text: 'Créer' }));

      var vignettes = h('div', { class: 'vignettes' }, im.slice().reverse().map(function (x) {
        var b = h('button', { class: x === actuelle ? 'actif' : '', type: 'button', 'aria-label': 'Voir : ' + x.invite, onclick: function () { choisie = x.id; api.rafraichir(); } });
        b.innerHTML = api.vignette(x.graine, 96);
        b.appendChild(h('span', { text: x.invite }));
        return b;
      }));

      api.page(el, {
        scene: h('div', { class: 'page-cote' }, scene, h('div', { class: 'formulaire' }, rejouer)),
        cote: [api.panneau('Créer une image', null, form, h('p', { class: 'texte-aide', text: 'Formes faites par le code, sans IA.' })),
          api.panneau('Galerie', api.pluriel(im.length, 'image', 'images'), im.length ? vignettes : h('p', { class: 'texte-aide', style: 'margin:0', text: 'Aucune image.' }))]
      });
    }
  });
})();
