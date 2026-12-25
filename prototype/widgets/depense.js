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
      // Grand chiffre : le mois ; barres : un service chacune (coûts du mois)
      var us = api.d.equipe && api.d.equipe.usage || {}, noms = Object.keys(us).sort(function (a, b) { return us[b] - us[a]; });
      return {
        valeur: euros(api, t.mois), attention: t.mois > PLAFOND * 0.8,
        ligne: api.d.depense.length ? Math.round(t.mois / PLAFOND * 100) + ' % du plafond · aujourd’hui ' + euros(api, t.jour) : 'Aucune IA branchée dans cette version.',
        visuel: noms.length ? api.mini('barres', { serie: noms.map(function (n) { return us[n]; }) }, { cle: 'carte-depense' }) : null
      };
    },

    page: function (el, api) {
      var h = api.h, t = totaux(api), l = api.d.depense;
      var us = api.d.equipe && api.d.equipe.usage || {}, noms = Object.keys(us).sort(function (a, b) { return us[b] - us[a]; });
      if (!l.length) { el.appendChild(h('p', { class: 'vide', text: 'Aucune IA branchée : aucune dépense.' })); return; }
      el.appendChild(h('div', { class: 'briques' },
        h('section', { class: 'brique' }, h('h2', { text: 'Ce mois' }), JARVIS.rendreBrique({ id: 'dep-mois', type: 'anneau', nu: true, donnees: { valeur: t.mois, max: PLAFOND, attention: t.mois > PLAFOND * 0.8, texte: 'sur ' + PLAFOND + ' € au plus' } })),
        h('section', { class: 'brique l2' }, h('h2', { text: 'Trente jours, en euros' }), JARVIS.graphe('barres', { unite: '€', points: l.map(function (x, i) { return { nom: i % 5 ? '' : x.jour.slice(8), texte: api.jourMoyen(x.jour), v: x.euros }; }) }, 190), h('p', { class: 'discret', text: 'Aujourd’hui ' + euros(api, t.jour) + ', sept jours ' + euros(api, t.sept) + '.' })),
        h('section', { class: 'brique l3' }, h('h2', { text: 'Par service, ce mois' }), api.jauges(noms.map(function (n) { return [n, us[n] / us[noms[0]] * 100, euros(api, us[n])]; })))));
    }
  });
})();
