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

    info: function (api) { return api.d.energie.length ? api.pluriel(api.d.energie.length, 'jour', 'jours') : 'avec le PC'; },

    carte: function (api) {
      var e = api.d.energie;
      if (!e.length) return { vide: { texte: 'Arrive avec le PC.' } };
      var auj = e[e.length - 1], heureNow = new Date().getHours();
      var jusque = somme(auj.heures.slice(0, heureNow + 1));
      var moy = somme(e.slice(0, -1).map(function (x) { return somme(x.heures.slice(0, heureNow + 1)); })) / Math.max(1, e.length - 1);
      return { valeur: Math.round(jusque * 10) / 10, unite: 'kWh aujourd’hui', attention: jusque > moy * 1.2,
        ligne: jusque > moy ? 'Au-dessus de la moyenne' : 'Sous la moyenne', visuel: api.mini('filament', { series: [{ valeurs: auj.heures }, { valeurs: auj.heures.map(function (v, h) { return somme(e.slice(0, -1).map(function (x) { return x.heures[h]; })) / Math.max(1, e.length - 1); }) }] }, { cle: 'carte-energie' }) };
    },

    page: function (el, api) {
      var h = api.h, e = api.d.energie;
      if (!e.length) {
        api.page(el, { scene: api.holo('Énergie', api.scene('', [], { vide: 'Les mesures arrivent avec le PC.' })), cote: [api.analyse('Aucune mesure pour le moment.', 'ok')] });
        return;
      }
      var auj = e[e.length - 1].heures, hNow = new Date().getHours();
      var totaux = e.map(function (x) { return somme(x.heures); }), moy = somme(totaux) / totaux.length;

      /* --- Scène : les 24 heures d'aujourd'hui en barres, heure actuelle en orange --- */
      var s = '', max = Math.max.apply(null, auj) * 1.15, etiquettes = [];
      for (var i = 0; i < 24; i++) {
        var x = 40 + i * 22, hh = auj[i] / max * 250, futur = i > hNow;
        s += '<rect x="' + x + '" y="' + (320 - hh).toFixed(1) + '" width="14" height="' + hh.toFixed(1) + '" fill="' + (i === hNow ? '#FF8A3D' : '#4CC9FF') + '" fill-opacity="' + (futur ? .15 : .7) + '"/>';
        if (i % 3 === 0) s += '<text x="' + (x + 7) + '" y="342" text-anchor="middle" fill="#86A3BF" font-family="JetBrains Mono, monospace">' + i + 'h</text>';
      }
      var passe = auj.slice(0, hNow + 1), pic = passe.indexOf(Math.max.apply(null, passe)); // pic des heures passées
      etiquettes.push({ x: 47 + hNow * 22, y: 320 - auj[hNow] / max * 250, cote: hNow < 12 ? 'g' : 'd', nom: 'Cette heure', valeur: api.nombre(auj[hNow], 2) + ' kWh', attention: true });
      etiquettes.push({ x: 47 + pic * 22, y: 320 - auj[pic] / max * 250, cote: pic < 12 ? 'g' : 'd', nom: 'Pic du jour', valeur: pic + 'h · ' + api.nombre(auj[pic], 2) + ' kWh', texte: true });
      var scene = api.holo('Énergie', api.scene(s, etiquettes), { vue: '24 heures' });

      var jusque = somme(auj.slice(0, hNow + 1));
      api.page(el, {
        scene: scene,
        cote: [api.panneau('Chiffres clés', null, api.chiffres([
            ['Aujourd’hui', Math.round(jusque * 10) / 10, false, 'kWh'],
            ['Moyenne', Math.round(moy * 10) / 10, false, 'kWh/jour'],
            ['Pic', pic + 'h']
          ])),
          api.panneau('Ce jour', null, h('div', { class: 'cadrans' }, api.cadran(jusque, Math.max(moy * 1.5, jusque), { nom: 'Consommé', unite: 'kWh', texte: api.nombre(jusque, 1), attention: moy * 1.2 }))),
          api.analyse(jusque > moy ? 'Journée plus gourmande que d’habitude.' : 'Consommation normale.', jusque > moy ? 'attention' : 'ok')],
        bas: [api.panneau('Quatorze jours', 'kWh par jour', api.barres(totaux.map(function (t) { return Math.round(t * 10) / 10; }), e.map(function (x) { return api.jourCourt(x.jour).split(' ')[0]; })))]
      });
    }
  });
})();
