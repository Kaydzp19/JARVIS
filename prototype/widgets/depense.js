/* =====================================================================
   WIDGET « Dépense IA » : honnête, il n'y a pas encore d'IA branchée.
   Les trois valeurs restent à 0,00 € tant qu'aucune IA n'est utilisée.
   ===================================================================== */
(function () {
  'use strict';

  JARVIS.widget({
    id: 'depense',
    titre: 'Dépense IA',
    aide: 'Ce que coûte l’IA. Rien pour l’instant.',

    info: function () { return 'aucune IA'; },

    carte: function () {
      return {
        trio: [['Session', '0,00 €'], ["Aujourd'hui", '0,00 €'], ['Ce mois', '0,00 €']],
        ligne: 'Aucune IA branchée dans cette version.'
      };
    },

    page: function (el, api) {
      var h = api.h;
      var s = '<circle cx="300" cy="200" r="130" fill="none" stroke="#4CC9FF" stroke-opacity=".15" stroke-width="12"/>' +
        '<circle cx="300" cy="200" r="150" fill="none" stroke="#4CC9FF" stroke-opacity=".12"/>' +
        '<text class="grand" x="300" y="214" text-anchor="middle" font-size="44" fill="#4CC9FF" font-family="JetBrains Mono, monospace">0,00 €</text>' +
        '<text x="300" y="246" text-anchor="middle" font-size="15" letter-spacing="3" fill="#8FA9C2" font-family="Rajdhani, sans-serif">CE MOIS</text>';
      var scene = api.scene(s, [
        { x: 190, y: 120, cote: 'g', nom: 'Session', valeur: '0,00 €' },
        { x: 190, y: 280, cote: 'g', nom: "Aujourd'hui", valeur: '0,00 €' },
        { x: 410, y: 200, cote: 'd', nom: 'Plafond', valeur: 'à venir', texte: true }
      ]);
      api.page(el, {
        scene: api.panneau('Dépense', 'aucune IA', scene),
        cote: [
          api.panneau('Chiffres clés', null, api.chiffres([['Session', '0,00 €'], ["Aujourd'hui", '0,00 €'], ['Ce mois', '0,00 €']])),
          api.panneau('Pourquoi zéro', null,
            h('p', { class: 'phrase', text: 'Aucune IA n’est branchée dans cette version.' }),
            h('p', { class: 'phrase', text: 'La vraie dépense viendra avec l’IA sur ton PC.' }),
            h('p', { class: 'phrase', style: 'margin:0', text: 'Tu pourras régler un plafond.' })),
          api.analyse('Aucune dépense.', 'ok')
        ]
      });
    }
  });
})();
