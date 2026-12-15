/* =====================================================================
   WIDGET « Machine » : la carte graphique et l'ordinateur, en hologramme
   ---------------------------------------------------------------------
   Deux scènes : « Carte graphique » et « Machine » (objets 3D en fil de fer).
   Le navigateur ne peut PAS lire ces mesures : elles arriveront avec
   l'application Windows. En mode données d'exemple, des valeurs inventées
   bougent doucement (simulation), pour voir le rendu.
   ===================================================================== */
(function () {
  'use strict';

  /* Valeurs simulées (mode exemple seulement), lisses dans le temps */
  function simulation() {
    var t = Date.now() / 1000, s = Math.sin;
    return {
      temp: Math.round(61 + 7 * s(t / 23) + 2 * s(t / 5)),
      charge: Math.round(48 + 28 * s(t / 17) + 6 * s(t / 3)),
      vram: Math.round((6.4 + 1.4 * s(t / 29)) * 10) / 10,
      ventil: Math.round(1450 + 380 * s(t / 19)),
      watts: Math.round(185 + 55 * s(t / 13)),
      cpu: Math.round(32 + 18 * s(t / 11) + 4 * s(t / 2)),
      ram: Math.round(54 + 6 * s(t / 31)),
      disque: 63,
      reseau: Math.round(14 + 10 * s(t / 7))
    };
  }
  var historique = []; // dernières températures (simulées)
  setInterval(function () { if (window.JARVIS.api.enDemo()) { historique.push(simulation().temp); if (historique.length > 40) historique.shift(); } }, 2000);

  JARVIS.widget({
    id: 'machine',
    titre: 'Machine',
    aide: 'Carte graphique et ordinateur.',

    info: function (api) { return api.enDemo() ? 'simulé' : 'avec le PC'; },

    carte: function (api) {
      if (!api.enDemo()) return { vide: { texte: 'Arrive avec l’application Windows.' } };
      var m = simulation();
      return { valeur: m.temp, unite: '°C', attention: m.temp >= 75,
        ligne: 'Carte graphique · charge ' + m.charge + '\u00a0%',
        visuel: api.mini('cadran', function () { var x = simulation(); return { valeurs: [x.temp], max: 100, seuil: 75, jauges: [['Charge', x.charge], ['Processeur', x.cpu], ['Mémoire', x.ram]] }; }, { cle: 'carte-machine', direct: true }) };
    },

    page: function (el, api) {
      var h = api.h, demo = api.enDemo(), vue = api.vueDemandee('machine') || 'carte-graphique';
      var tiret = '–';
      function etiquettesCarte(m) {
        return [
          { point: 'coeur', nom: 'Température', valeur: m ? m.temp + ' °C' : tiret, attention: m && m.temp >= 75 },
          { point: 'ventilateurs', nom: 'Ventilateurs', valeur: m ? m.ventil + ' tr/min' : tiret },
          { point: 'memoire', nom: 'Mémoire vidéo', valeur: m ? api.nombre(m.vram) + ' / 12 Go' : tiret },
          { point: 'alimentation', nom: 'Puissance', valeur: m ? m.watts + ' W' : tiret },
          { point: 'connecteur', nom: 'Charge', valeur: m ? m.charge + ' %' : tiret }
        ];
      }
      function etiquettesMachine(m) {
        return [
          { point: 'processeur', nom: 'Processeur', valeur: m ? m.cpu + ' %' : tiret },
          { point: 'memoire', nom: 'Mémoire vive', valeur: m ? m.ram + ' %' : tiret },
          { point: 'graphique', nom: 'Carte graphique', valeur: m ? m.charge + ' %' : tiret },
          { point: 'disque', nom: 'Disque', valeur: m ? m.disque + ' %' : tiret },
          { point: 'alimentation', nom: 'Réseau', valeur: m ? m.reseau + ' Mo/s' : tiret }
        ];
      }
      var boite = h('div', {});
      var scene = api.holo(vue === 'machine' ? 'Machine' : 'Carte graphique', boite, { vue: 'Fil de fer' });
      var objet = null;
      function montrer() {
        boite.innerHTML = '';
        objet = api.filaire({ modele: vue, hauteur: 380 });
        boite.appendChild(objet);
        scene.querySelector('.p-tete .etiquette').textContent = 'JARVIS · ' + (vue === 'machine' ? 'MACHINE' : 'CARTE GRAPHIQUE');
        maj();
      }
      var cadrans = h('div', { class: 'cadrans' }), anneau = h('div', {});
      function maj() {
        var m = demo ? simulation() : null;
        if (objet) objet.etiquettes(vue === 'machine' ? etiquettesMachine(m) : etiquettesCarte(m));
        cadrans.innerHTML = '';
        cadrans.appendChild(api.cadran(m ? m.temp : 0, 100, { nom: 'Température', unite: '°C', attention: 75, texte: m ? String(m.temp) : tiret }));
        cadrans.appendChild(api.cadran(m ? m.charge : 0, 100, { nom: 'Charge', unite: '%', attention: 90, texte: m ? String(m.charge) : tiret }));
        anneau.innerHTML = '';
        anneau.appendChild(api.anneauJauges([
          ['Processeur', m ? m.cpu : 0, m ? m.cpu + ' %' : tiret],
          ['Mémoire', m ? m.ram : 0, m ? m.ram + ' %' : tiret],
          ['Disque', m ? m.disque : 0, m ? m.disque + ' %' : tiret],
          ['Graphique', m ? m.charge : 0, m ? m.charge + ' %' : tiret]
        ]));
      }
      montrer();
      var minuterie = setInterval(maj, 1000);
      api.surQuitter(function () { clearInterval(minuterie); });

      var choix = api.choixVue([['carte-graphique', 'Carte graphique'], ['machine', 'Machine']], vue, function (v) { vue = v; montrer(); }, 'Scène');
      api.page(el, {
        scene: h('div', { class: 'page-cote' }, choix, scene),
        cote: [api.panneau('Cadrans', demo ? 'simulé' : 'en attente', cadrans), api.panneau('Ordinateur', null, anneau),
          demo ? api.analyse('Valeurs inventées pour voir le rendu.', 'ok') : api.analyse('Mesures avec l’application Windows.', 'attention')]
      });
    }
  });
})();
