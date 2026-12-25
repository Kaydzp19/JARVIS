/* =====================================================================
   WIDGET « Énergie » : la consommation électrique de la maison
   ---------------------------------------------------------------------
   Les vraies mesures arriveront avec le PC. En mode données d'exemple,
   14 jours inventés montrent le rendu.
   Données : api.d.energie = [{ jour, heures: [24 valeurs en kWh] }]
   ===================================================================== */
(function () {
  'use strict';
  function somme(l) { return l.reduce(function (a, b) { return a + b; }, 0); }

  JARVIS.widget({
    id: 'energie',
    titre: 'Énergie',
    aide: 'Consommation de la maison.',

    info: function (api) { return api.d.energie.length ? api.pluriel(api.d.energie.length, 'jour', 'jours') : 'plus tard'; },

    carte: function (api) {
      var e = api.d.energie;
      if (!e.length) return { vide: { texte: 'Arrivera avec l’application.' } };
      var auj = e[e.length - 1], heureNow = new Date().getHours();
      var jusque = somme(auj.heures.slice(0, heureNow + 1));
      var moy = somme(e.slice(0, -1).map(function (x) { return somme(x.heures.slice(0, heureNow + 1)); })) / Math.max(1, e.length - 1);
      return { valeur: Math.round(jusque * 10) / 10, unite: 'kWh aujourd’hui', attention: jusque > moy * 1.2,
        ligne: jusque > moy ? 'Au-dessus de la moyenne' : 'Sous la moyenne', visuel: api.mini('filament', { series: [{ valeurs: auj.heures }, { valeurs: auj.heures.map(function (v, h) { return somme(e.slice(0, -1).map(function (x) { return x.heures[h]; })) / Math.max(1, e.length - 1); }) }] }, { cle: 'carte-energie' }) };
    },

    page: function (el, api) {
      var h = api.h, e = api.d.energie;
      if (!e.length) {
        api.page(el, { scene: api.holo('Énergie', api.scene('', [], { vide: 'Les mesures arriveront avec l’application.' })), cote: [api.analyse('Aucune mesure pour le moment.', 'ok')] });
        return;
      }
      var auj = e[e.length - 1].heures, hNow = new Date().getHours();
      var totaux = e.map(function (x) { return somme(x.heures); }), moy = somme(totaux) / totaux.length;

      var pic = auj.slice(0, hNow + 1).reduce(function (m, v, i, l) { return v > l[m] ? i : m; }, 0);
      var jusque = somme(auj.slice(0, hNow + 1));
      el.appendChild(h('div', { class: 'briques' },
        h('section', { class: 'brique' }, h('h2', { text: 'Aujourd’hui' }), h('div', { class: 'gros' }, h('b', { text: api.nombre(jusque, 1) }), h('span', { text: 'kWh' })),
          h('p', { class: 'dit', text: jusque > moy ? 'Plus que d’habitude.' : 'Dans la normale : ' + api.nombre(moy, 1) + ' kWh par jour.' }), h('p', { class: 'discret', text: 'Pic à ' + pic + ' h.' })),
        h('section', { class: 'brique l2' }, h('h2', { text: 'Heure par heure' }), JARVIS.graphe('barres', { unite: 'kWh', actuel: hNow, points: auj.map(function (v, i) { return { nom: i % 3 ? '' : i + 'h', texte: i + ' h', v: i > hNow ? 0 : v }; }) }, 200)),
        h('section', { class: 'brique l3' }, h('h2', { text: 'Quatorze jours, en kWh' }), JARVIS.graphe('barres', { unite: 'kWh', points: totaux.slice(-14).map(function (v, i) { return { nom: api.jourCourt(e.slice(-14)[i].jour), v: v }; }) }, 190))));
    }
  });
})();
