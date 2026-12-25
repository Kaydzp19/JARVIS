/* =====================================================================
   WIDGET « Atelier du Développeur » : comment naît un nouveau widget
   ---------------------------------------------------------------------
   Quatre étapes : Décrire → Préparer → Vérifier → Valider.
   Aujourd'hui, tu décris ton idée et tu copies le prompt (#atelier).
   Plus tard, l'agent Développeur fera le reste sur ton PC.
   Ses propositions arrivent dans « À valider ».
   ===================================================================== */
(function () {
  'use strict';
  var ETAPES = [['Décrire', 'Ton idée en une phrase.'], ['Préparer', 'Le prompt pour Claude Code.'], ['Vérifier', 'Captures et tests.'], ['Valider', 'Tu acceptes d’un tap.']];

  function propositions(api) { return api.d.aValider.filter(function (x) { return x.agent === 'Développeur'; }); }

  /* Les demandes à l'atelier, rangées par étape (aussi montrées sur la page #atelier).
     Rien n'est actif : la page montre seulement à quoi ressemblera l'atelier. */
  var ETAPES_DEMANDES = ['Demande', 'Préparation', 'Vérification', 'Validation'];
  JARVIS.panneauDemandesAtelier = function (api) {
    var h = api.h, l = (api.d.atelier || []).slice().sort(function (a, b) { return b.t - a.t; });
    var groupes = ETAPES_DEMANDES.map(function (nom, i) {
      var ici = l.filter(function (x) { return (x.etape || 0) === i; });
      return h('div', { class: 'atelier-etape', 'data-etape': String(i) },
        h('div', { class: 'etiquette', text: nom + ' · ' + ici.length }),
        ici.length ? h('ul', { class: 'liste' }, ici.map(function (x) {
          return h('li', { 'data-demande': x.id }, h('span', { class: 'lt', text: String(x.titre).replace(/ :/g, '\u00a0:') }), h('span', { class: 'lh', text: api.jourCourt(api.jourDe(x.t)) }));
        })) : h('p', { class: 'texte-aide', style: 'margin:4px 0 0', text: 'Rien à cette étape.' }));
    });
    return api.panneau('Demandes à l’atelier', api.pluriel(l.length, 'demande', 'demandes'),
      h('p', { class: 'phrase atelier-inactif', style: 'margin:0 0 12px', text: 'Cette page montre à quoi ressemblera l’atelier. Rien n’est actif.' }),
      h('div', { class: 'atelier-etapes' }, groupes));
  };

  JARVIS.widget({
    id: 'developpeur',
    titre: 'Atelier du Développeur',
    aide: 'Comment naît un nouveau widget.',

    info: function (api) { return api.pluriel(propositions(api).length, 'proposition', 'propositions'); },

    carte: function (api) {
      var p = propositions(api);
      var dem = (api.d.atelier || []).length;
      var frise = api.mini('frise', { maintenant: p.length ? 3 : 0, etapes: ETAPES.map(function (e, i) { var k = p.length ? 3 : 0; return { nom: e[0], etat: i < k ? 'fait' : i === k ? 'encours' : 'afaire' }; }) }, { cle: 'carte-developpeur' });
      if (!p.length) return { valeur: dem || 'Prêt', unite: dem ? (dem > 1 ? 'demandes' : 'demande') : null, ligne: dem ? 'Dernière : ' + api.d.atelier[0].titre : 'Décris un widget pour commencer.', visuel: frise };
      return { valeur: p.length, unite: 'à valider', ligne: p[0].quoi, visuel: frise };
    },

    page: function (el, api) {
      var h = api.h, p = propositions(api), etape = p.length ? 3 : 0;
      /* --- Les 4 étapes, l'étape en cours en orange --- */
      var etapes = h('ol', { class: 'etapes' }, ETAPES.map(function (e, i) { return h('li', { class: i < etape ? 'faite' : i === etape ? 'encours' : '' }, h('b', { text: String(i + 1) }), h('span', { text: e[0] })); }));

      var liste = h('ul', { class: 'liste' }, p.map(function (x) {
        return h('li', {}, h('span', { class: 'lt' }, h('b', { text: x.quoi }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: 'Proposé à ' + api.heure(x.t) })),
          h('button', { class: 'btn petit', type: 'button', text: 'Voir', onclick: function () { api.ouvrir('avalider'); } }));
      }));
      el.appendChild(h('div', { class: 'pile' }, h('section', { class: 'brique' }, etapes),
        h('div', { class: 'briques deux' }, api.panneau('Une idée ?', null, h('p', { class: 'dit', text: 'Une phrase dans la barre suffit presque toujours. S’il manque une brique, décris-la ici : Claude Code l’écrira.' }), h('button', { class: 'btn plein', type: 'button', style: 'margin-top:14px', text: 'Demander un widget', onclick: function () { api.naviguer('#atelier'); } })),
          api.panneau('Propositions', null, p.length ? liste : h('p', { class: 'vide', text: 'Aucune proposition.' }), h('p', { class: 'discret', text: 'Rien ne part sans ton accord.' }))),
        JARVIS.panneauDemandesAtelier(api)));
    }
  });
})();
