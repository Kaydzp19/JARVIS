/* =====================================================================
   WIDGET « Système » : SEULEMENT ce que le navigateur sait vraiment
   (en ligne ou non, espace utilisé, cœurs, mémoire indiquée, images par seconde).
   Processeur, carte graphique et températures viendront avec l'application Windows.
   ===================================================================== */
(function () {
  'use strict';

  var ouvertA = Date.now();
  var espace = { usage: null, quota: null }, protege = null;

  /* Le navigateur répond « plus tard » (promesse) : on garde la dernière réponse. */
  var derniereMesure = 0;
  /* Mesure à la demande (carte ou page dessinée), 15 s au plus souvent : aucune minuterie permanente */
  function mesurer() {
    if (Date.now() - derniereMesure < 15000) return;
    derniereMesure = Date.now();
    if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then(function (e) { espace = { usage: e.usage || 0, quota: e.quota || 0 }; }, function () {});
    if (navigator.storage && navigator.storage.persisted) navigator.storage.persisted().then(function (p) { protege = p; }, function () {});
  }
  mesurer();

  function taille(octets) {
    if (octets == null) return '–';
    if (octets < 1024) return octets + ' o';
    if (octets < 1048576) return (octets / 1024).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' Ko';
    if (octets < 1073741824) return (octets / 1048576).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' Mo';
    return (octets / 1073741824).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' Go';
  }
  function pctEspace() { return espace.quota ? espace.usage / espace.quota * 100 : 0; }
  /* Poids des données JARVIS du mode actif (vraies données ou exemples) */
  function poidsDonnees() { try { return new Blob([localStorage.getItem(window.JARVIS.cle()) || '']).size; } catch (e) { return 0; } }
  function depuis() {
    var min = Math.floor((Date.now() - ouvertA) / 60000);
    if (min < 60) return 'ouvert depuis ' + min + ' min';
    return 'ouvert depuis ' + Math.floor(min / 60) + ' h ' + (min % 60);
  }
  function pctTexte(p) { return p < 0.1 && p > 0 ? '< 0,1 %' : p.toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' %'; }

  JARVIS.widget({
    id: 'systeme',
    titre: 'Système',
    aide: 'Ce que ton navigateur sait vraiment.',
    direct: true,

    info: function () { return depuis(); },

    carte: function (api) {
      mesurer();
      // Ce qui compte vraiment ici : la fluidité (images par seconde) et le poids des données JARVIS
      var enLigne = navigator.onLine !== false, J = window.JARVIS;
      var fps = J.sphereVue ? J.sphereVue.fps() : 0, hist = J.sphereVue ? J.sphereVue.historiqueFps().slice(-30) : [];
      return {
        valeur: fps || '–', unite: 'images/s', attention: fps > 0 && fps < 30,
        ligne: 'Données JARVIS : ' + taille(poidsDonnees()) + ' · ' + (enLigne ? 'en ligne' : 'hors ligne'),
        visuel: api.mini('cadran', function () {
          var f = J.sphereVue ? J.sphereVue.fps() : 0, niv = J.sphereVue ? J.sphereVue.niveau() : 0;
          return { valeurs: [f], max: 60, seuil: 61, jauges: [['Fluidité', f / 60 * 100], ['Données', Math.min(100, poidsDonnees() / 50000)], ['Qualité', (3 - niv) / 3 * 100]] };
        }, { cle: 'carte-systeme', direct: true })
      };
    },

    page: function (el, api) {
      mesurer();
      var h = api.h, J = window.JARVIS;
      var coeurs = navigator.hardwareConcurrency || 0;
      var memoire = navigator.deviceMemory || 0; // indiquée seulement par certains navigateurs (8 Go au plus)
      var enLigne = navigator.onLine !== false, p = pctEspace(), donnees = poidsDonnees();
      var fps = J.sphereVue ? J.sphereVue.fps() : 0;

      /* --- Scène : l'appareil, avec ses étiquettes reliées --- */
      var s = '';
      s += '<rect x="190" y="110" width="220" height="180" rx="6" fill="rgba(76,201,255,.05)" stroke="#4CC9FF" stroke-opacity=".55"/>';
      s += '<rect x="240" y="150" width="120" height="100" fill="rgba(76,201,255,.08)" stroke="#4CC9FF" stroke-opacity=".8"/>';
      for (var i = 0; i < 8; i++) {
        var x = 252 + i * 13.5;
        s += '<line x1="' + x + '" y1="140" x2="' + x + '" y2="150" stroke="#4CC9FF" stroke-opacity=".6"/><line x1="' + x + '" y1="250" x2="' + x + '" y2="260" stroke="#4CC9FF" stroke-opacity=".6"/>';
      }
      for (var k = 0; k < 6; k++) {
        var y = 162 + k * 15;
        s += '<line x1="230" y1="' + y + '" x2="240" y2="' + y + '" stroke="#4CC9FF" stroke-opacity=".6"/><line x1="360" y1="' + y + '" x2="370" y2="' + y + '" stroke="#4CC9FF" stroke-opacity=".6"/>';
      }
      s += '<text class="moyen" x="300" y="200" text-anchor="middle" font-size="22" fill="#4CC9FF" font-family="JetBrains Mono, monospace">' + (coeurs || '–') + '</text><text x="300" y="234" text-anchor="middle" font-size="12" letter-spacing="2" fill="#8FA9C2" font-family="Rajdhani, sans-serif">CŒURS</text>';
      s += '<path d="M150 330 L450 330" stroke="#4CC9FF" stroke-opacity=".25"/><ellipse cx="300" cy="330" rx="170" ry="16" fill="none" stroke="#4CC9FF" stroke-opacity=".18"/>';
      var etiquettes = [
        { x: 240, y: 165, cote: 'g', nom: 'Réseau', valeur: enLigne ? 'En ligne' : 'Hors ligne', attention: !enLigne },
        { x: 210, y: 270, cote: 'g', nom: 'Espace utilisé', valeur: espace.quota ? pctTexte(p) : '–', attention: p > 80 },
        { x: 360, y: 165, cote: 'd', nom: 'Images / seconde', valeur: fps ? String(fps) : '–', attention: fps && fps < 30 },
        { x: 390, y: 270, cote: 'd', nom: 'Données JARVIS', valeur: taille(donnees) }
      ];
      var scene = api.scene(s, etiquettes);

      /* --- Jauges --- */
      var lignes = [
        ['Espace utilisé', p, espace.quota ? pctTexte(p) : '–', p > 80],
        ['Données JARVIS', Math.min(100, donnees / (5 * 1048576) * 100), taille(donnees)],
        ['Cœurs', Math.min(100, coeurs / 16 * 100), coeurs ? String(coeurs) : '–']
      ];
      if (memoire) lignes.push(["Mémoire de l'appareil", Math.min(100, memoire / 8 * 100), memoire + ' Go']);
      var jauges = api.jauges(lignes);

      /* --- Images par seconde de la sphère, mesurées en direct --- */
      var boiteOnde = h('div', { class: 'visuel', style: 'width:100%;height:70px' });
      var valeurFps = h('span', { class: 'p-info' });
      function majFps() {
        var hist = J.sphereVue ? J.sphereVue.historiqueFps() : [];
        boiteOnde.innerHTML = hist.length >= 2 ? api.onde(hist.slice(-40)).replace('<svg ', '<svg preserveAspectRatio="none" style="width:100%;height:70px" ') : '<p class="texte-aide" style="margin:0">Mesure en cours.</p>';
        valeurFps.textContent = J.sphereVue ? J.sphereVue.fps() + ' images/s' : '';
      }
      majFps();
      var minuterie = setInterval(majFps, 1000);
      api.surQuitter(function () { clearInterval(minuterie); });
      var pFps = api.panneau('Images par seconde', null, boiteOnde);
      pFps.querySelector('.p-tete').appendChild(valeurFps);

      /* --- Liste et protection des données --- */
      var liste = h('ul', { class: 'liste' },
        h('li', {}, h('span', { class: 'lt', text: 'Navigateur' }), h('span', { class: 'lh', text: enLigne ? 'en ligne' : 'hors ligne' })),
        h('li', {}, h('span', { class: 'lt', text: 'Données protégées' }), h('span', { class: 'lh', text: protege === true ? 'oui' : protege === false ? 'non' : 'inconnu' })),
        h('li', {}, h('span', { class: 'lt', text: 'Page' }), h('span', { class: 'lh', text: depuis() })));
      var msg = h('div', { class: 'message-ok', 'aria-live': 'polite' });
      var proteger = h('button', { class: 'btn', type: 'button', text: 'Protéger mes données', onclick: function () {
        if (!navigator.storage || !navigator.storage.persist) { msg.className = 'message-attention'; msg.textContent = 'Ce navigateur ne le permet pas.'; return; }
        navigator.storage.persist().then(function (ok) {
          protege = ok;
          msg.className = ok ? 'message-ok' : 'message-attention';
          msg.textContent = ok ? 'Données protégées.' : 'Le navigateur a refusé.';
          api.journal('réglage', ok ? 'Données protégées' : 'Protection refusée');
        });
      } });

      var probleme = !enLigne ? 'Hors ligne. JARVIS marche quand même.' : p > 80 ? 'Espace presque plein.' : fps && fps < 30 ? 'Sphère lente sur cet appareil.' : "Rien d'anormal.";
      api.page(el, {
        scene: api.holo('Système', scene, { vue: 'Cet appareil' }),
        cote: [api.panneau('Mesures', null, jauges), pFps, api.analyse(probleme, probleme === "Rien d'anormal." ? 'ok' : 'attention')],
        bas: [api.panneau('Détails', null, liste, h('div', { class: 'formulaire', style: 'margin-top:12px' }, proteger), msg),
          h('p', { class: 'texte-aide', text: 'Processeur, carte graphique et températures : avec l’application Windows.' })]
      });
    }
  });
})();
