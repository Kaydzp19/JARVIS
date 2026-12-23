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
      /* --- Scène : les 4 étapes reliées, l'étape en cours en orange --- */
      var s = '', etiquettes = [];
      ETAPES.forEach(function (e, i) {
        var y = 60 + i * 93, actif = i === etape, fait = i < etape; // étapes en colonne, au centre
        if (i) s += '<line x1="300" y1="' + (y - 69) + '" x2="300" y2="' + (y - 24) + '" stroke="#4CC9FF" stroke-opacity="' + (fait || actif ? .7 : .25) + '"/>';
        s += '<rect x="276" y="' + (y - 24) + '" width="48" height="48" fill="rgba(' + (actif ? '255,138,61' : '76,201,255') + ',' + (actif ? .18 : fait ? .14 : .04) + ')" stroke="' + (actif ? '#FF8A3D' : '#4CC9FF') + '" stroke-opacity="' + (fait || actif ? 1 : .4) + '"/>';
        s += '<text class="moyen" x="300" y="' + (y + 8) + '" text-anchor="middle" fill="' + (actif ? '#FF8A3D' : '#4CC9FF') + '" font-family="JetBrains Mono, monospace">' + (i + 1) + '</text>';
        etiquettes.push({ x: i % 2 ? 324 : 276, y: y, cote: i % 2 ? 'd' : 'g', nom: 'Étape ' + (i + 1) + (actif ? ' · en cours' : fait ? ' · faite' : ''), valeur: e[0], texte: true, attention: actif });
      });
      var scene = api.holo('Atelier du Développeur', api.scene(s, etiquettes, { vise: etape }), { vue: ETAPES[etape][0] });

      var liste = h('ul', { class: 'liste' }, p.map(function (x) {
        return h('li', {}, h('span', { class: 'lt' }, h('b', { text: x.quoi }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: 'Proposé à ' + api.heure(x.t) })),
          h('button', { class: 'btn petit', type: 'button', text: 'Voir', onclick: function () { api.ouvrir('avalider'); } }));
      }));
      var regles = h('ul', { class: 'liste' }, ['Un fichier par widget.', 'Aucune bibliothèque, aucune ressource en ligne.', 'Tests et captures avant validation.', 'Rien ne part sans ton accord.'].map(function (r) { return h('li', {}, h('span', { class: 'lt', text: r })); }));
      api.page(el, {
        scene: scene,
        cote: [api.panneau('Nouvelle idée', null, h('p', { class: 'phrase', style: 'margin:0 0 12px', text: ETAPES[0][1] }),
            h('button', { class: 'btn plein', type: 'button', text: 'Demander un widget', onclick: function () { api.naviguer('#atelier'); } })),
          api.panneau('Propositions', api.pluriel(p.length, 'proposition', 'propositions'), p.length ? liste : h('p', { class: 'texte-aide', style: 'margin:0', text: 'Aucune proposition.' })),
          api.panneau('Règles du Développeur', null, regles)],
        bas: [JARVIS.panneauDemandesAtelier(api)]
      });
    }
  });
})();
