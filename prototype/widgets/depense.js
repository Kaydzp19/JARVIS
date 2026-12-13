/* =====================================================================
   WIDGET « Dépense IA » : ce que coûte l'IA
   ---------------------------------------------------------------------
   Aucune IA n'est branchée dans cette version : avec tes vraies données,
   tout reste à 0,00 €. En mode données d'exemple, 30 jours inventés
   montrent le rendu. Plafond indicatif : 20 € par mois.
   Données : api.d.depense = [{ jour, euros }]
   ===================================================================== */
(function () {
  'use strict';
  var PLAFOND = 20;
  function euros(api, x) { return api.nombre(x, 2).replace(/^(\d+)$/, '$1,00').replace(/,(\d)$/, ',$10') + ' €'; }
  function totaux(api) {
    var l = api.d.depense, a = api.auj(), mois = a.slice(0, 7), lim7 = api.auj(-6);
    function somme(f) { return l.filter(f).reduce(function (s, x) { return s + x.euros; }, 0); }
    return { jour: somme(function (x) { return x.jour === a; }), sept: somme(function (x) { return x.jour >= lim7; }), mois: somme(function (x) { return x.jour.slice(0, 7) === mois; }) };
  }

  JARVIS.widget({
    id: 'depense',
    titre: 'Dépense IA',
    aide: 'Ce que coûte l’IA.',

    info: function (api) { return api.d.depense.length ? 'plafond ' + PLAFOND + ' €' : 'aucune IA'; },

    carte: function (api) {
      var t = totaux(api);
      return {
        trio: [["Aujourd'hui", euros(api, t.jour)], ['7 jours', euros(api, t.sept)], ['Ce mois', euros(api, t.mois)]],
        ligne: api.d.depense.length ? Math.round(t.mois / PLAFOND * 100) + ' % du plafond du mois.' : 'Aucune IA branchée dans cette version.'
      };
    },

    page: function (el, api) {
      var h = api.h, t = totaux(api), l = api.d.depense;
      var cadran = api.cadran(t.mois, PLAFOND, { nom: 'Ce mois', unite: '€ sur ' + PLAFOND, attention: PLAFOND * 0.8, texte: api.nombre(t.mois, 2) });
      var scene = api.holo('Dépense IA', h('div', { style: 'max-width:320px;margin:0 auto' }, cadran), { vue: l.length ? 'Plafond ' + PLAFOND + ' €' : 'Aucune IA' });
      api.page(el, {
        scene: scene,
        cote: [api.panneau('Chiffres clés', null, api.chiffres([["Aujourd'hui", euros(api, t.jour)], ['7 jours', euros(api, t.sept)], ['Ce mois', euros(api, t.mois)]])),
          l.length ? api.analyse(t.mois > PLAFOND * 0.8 ? 'Plafond bientôt atteint.' : 'Dépense sous contrôle.', t.mois > PLAFOND * 0.8 ? 'attention' : 'ok')
            : api.analyse('Aucune IA branchée dans cette version.', 'ok')],
        bas: l.length ? [api.panneau('Trente jours', '€ par jour', api.barres(l.map(function (x) { return x.euros; }), l.map(function (x, i) { return i % 5 === 0 || i === l.length - 1 ? x.jour.slice(8) : ''; })))] : []
      });
    }
  });
})();
