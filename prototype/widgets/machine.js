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

  /* V4 bis : profils du PC (un clic). Répartition fictive de la carte graphique et de la mémoire vive, en %. */
  var PROFILS = {
    nuit: { nom: 'Nuit', phrase: 'Nuit : l’IA locale a presque toute la carte graphique (tri, rêve, digestion).', gpu: [['IA locale', 80], ['Jeu', 0], ['Système', 20]], ram: [['IA locale', 60], ['Jeu', 0], ['Système et autres', 25]] },
    jeu: { nom: 'Jeu', phrase: 'Jeu : l’IA locale se met en pause.', gpu: [['IA locale', 0], ['Jeu', 85], ['Système', 15]], ram: [['IA locale', 5], ['Jeu', 70], ['Système et autres', 20]] },
    mixte: { nom: 'Mixte', phrase: 'Mixte : l’IA locale et le jeu se partagent la carte graphique.', gpu: [['IA locale', 40], ['Jeu', 45], ['Système', 15]], ram: [['IA locale', 35], ['Jeu', 40], ['Système et autres', 20]] }
  };
  function panneauProfils(api) {
    var h = api.h, d = api.d, P = PROFILS[d.profilPC] || PROFILS.mixte;
    var phrase = h('p', { class: 'phrase', id: 'profil-phrase', text: P.phrase });
    function barres(titre, cle) {
      var j = api.jauges(P[cle].map(function (x) { return [x[0], x[1], x[1] + ' %']; }));
      j.setAttribute('data-profil', cle);
      return h('div', { class: 'profil-barres' }, h('div', { class: 'etiquette', text: titre }), j);
    }
    var gpu = barres('Carte graphique', 'gpu'), ram = barres('Mémoire vive', 'ram');
    function appliquer(Q) {
      phrase.textContent = Q.phrase;
      [[gpu, 'gpu'], [ram, 'ram']].forEach(function (z) {
        var lignes = z[0].querySelectorAll('.jauge');
        Q[z[1]].forEach(function (x, k) { lignes[k].querySelector('.jb i').style.width = x[1] + '%'; lignes[k].querySelector('.jt').textContent = x[1] + ' %'; });
      });
    }
    var choix = api.choixVue(Object.keys(PROFILS).map(function (k) { return [k, PROFILS[k].nom]; }), d.profilPC || 'mixte', function (v) {
      d.profilPC = v; JARVIS.sauver(); appliquer(PROFILS[v]); api.journal('machine', 'Profil du PC : ' + PROFILS[v].nom + ' (exemple)');
    }, 'Profil du PC');
    choix.id = 'profil-choix';
    return api.panneau('Profils du PC', 'un clic', choix, phrase, h('div', { class: 'profil-grille' }, gpu, ram));
  }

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
      el.classList.add('v4bis'); // V4 bis : textes de 16 px, boutons de 46 px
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
          demo ? api.analyse('Valeurs inventées pour voir le rendu.', 'ok') : api.analyse('Mesures avec l’application Windows.', 'attention')],
        bas: demo ? [panneauProfils(api)] : []
      });
    }
  });
})();
