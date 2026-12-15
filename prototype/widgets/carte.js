/* =====================================================================
   WIDGET « Carte » : une ville IMAGINAIRE en 3D, avec tes lieux
   ---------------------------------------------------------------------
   La ville est dessinée par le code : ce n'est pas une vraie carte.
   Deux vues : du dessus (qui tourne lentement) et piéton (on marche dans une rue).
   Données : api.d.lieux = [{ id, nom, type, x, y }] (x, y de 0 à 100)
   ===================================================================== */
(function () {
  'use strict';

  JARVIS.widget({
    id: 'carte',
    titre: 'Carte',
    aide: 'Une ville imaginaire et tes lieux.',

    info: function (api) { return api.pluriel(api.d.lieux.length, 'lieu', 'lieux'); },

    carte: function (api) {
      var l = api.d.lieux;
      if (!l.length) return { vide: { texte: 'Aucun lieu placé.', action: 'Placer' } };
      return { valeur: l.length, unite: l.length > 1 ? 'lieux' : 'lieu', ligne: l.slice(0, 3).map(function (x) { return x.nom; }).join(' · '), visuel: api.mini('ville', { graine: 11 }, { cle: 'carte-carte' }) };
    },

    page: function (el, api) {
      var h = api.h, d = api.d, l = d.lieux;
      var vue = api.vueDemandee('carte') === 'pieton' ? 'pieton' : 'dessus';
      var ville = api.carte3d({ lieux: l, vue: vue, hauteur: 420 });
      var scene = api.holo('Carte', ville, { vue: vue === 'pieton' ? 'Vue piéton' : 'Vue du dessus' });
      var choix = api.choixVue([['dessus', 'Vue du dessus'], ['pieton', 'Vue piéton']], vue, function (v) {
        ville.vue(v); scene.vue(v === 'pieton' ? 'Vue piéton' : 'Vue du dessus');
      }, 'Vue de la carte');

      var liste = h('ul', { class: 'liste' }, l.map(function (x, i) {
        return h('li', {}, h('span', { class: 'lt', text: x.nom }), h('span', { class: 'lh', text: i === 0 ? 'repère' : x.type }),
          h('button', { class: 'btn petit discret', type: 'button', text: 'Retirer', onclick: function () { d.lieux = d.lieux.filter(function (y) { return y.id !== x.id; }); api.journal('carte', 'Lieu retiré'); api.rafraichir(); } }));
      }));
      var fNom = h('input', { type: 'text', maxlength: '20', placeholder: 'Salle de sport', id: 'lieu-nom' });
      var form = h('form', { class: 'formulaire', onsubmit: function (e) {
        e.preventDefault();
        var nom = fNom.value.trim(); if (!nom) { fNom.focus(); return; }
        // Position tirée du nom : toujours la même pour un même nom, dans un îlot de la ville
        var r = api.tirage(window.Sphere ? window.Sphere.hachage(nom) : nom.length * 97);
        l.push({ id: api.uid(), nom: api.majuscule(api.couper(nom, 20)), type: 'lieu', x: Math.round(8 + r() * 84), y: Math.round(8 + r() * 84) });
        api.journal('carte', 'Lieu placé'); api.rafraichir();
      } }, api.champ('Nouveau lieu', fNom), h('button', { class: 'btn plein', type: 'submit', text: 'Placer' }));

      api.page(el, {
        scene: h('div', { class: 'page-cote' }, choix, scene),
        cote: [api.panneau('Tes lieux', api.pluriel(l.length, 'lieu', 'lieux'), l.length ? liste : h('p', { class: 'texte-aide', style: 'margin:0', text: 'Aucun lieu placé.' })),
          api.panneau('Placer un lieu', null, form),
          api.analyse('Ville imaginaire. Aucune vraie carte.', 'ok')]
      });
    }
  });
})();
