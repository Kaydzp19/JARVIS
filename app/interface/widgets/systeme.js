/* =====================================================================
   WIDGET « Système » : l'état réel du PC, lu par l'application toutes les 5 secondes
   (jamais quand la fenêtre est cachée). Une valeur illisible n'est pas affichée.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, mesure = null, courbeCpu = [], enCours = false;
  function lire() {
    if (document.hidden || enCours) return;
    enCours = true;
    window.Pont.appeler('mesure').then(function (m) {
      mesure = m; courbeCpu.push(m.processeur); if (courbeCpu.length > 60) courbeCpu.shift();
      if (J.vue && J.vue() === 'w-systeme') J.rafraichir();
    }, function () { mesure = null; }).then(function () { enCours = false; });
  }
  lire(); setInterval(lire, 5000);
  document.addEventListener('visibilitychange', lire);

  function go(o) { return J.api.nombre(o / 1073741824, 1) + ' Go'; }
  function pct(a, b) { return b ? a / b * 100 : 0; }
  function temps(s) { var j = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60); return j ? j + ' j ' + h + ' h' : h + ' h ' + (m < 10 ? '0' : '') + m; }

  JARVIS.widget({
    id: 'systeme', titre: 'Système', aide: 'L’état de ton PC.', direct: true,
    info: function () { return 'toutes les 5 s'; },
    carte: function (api) {
      if (!mesure) return { vide: { texte: 'Pas encore de mesure.' } };
      var c = mesure.carte, ram = pct(mesure.memoire_utilisee, mesure.memoire_totale);
      var chaud = c && c.temperature >= 83;
      return { valeur: Math.round(mesure.processeur), unite: '% processeur', attention: mesure.processeur > 90 || chaud,
        ligne: 'Mémoire ' + Math.round(ram) + ' %' + (c && c.temperature != null ? ' · carte graphique ' + Math.round(c.temperature) + ' °C' : ''),
        visuel: api.mini('cadran', function () {
          return { valeurs: [mesure ? mesure.processeur : 0], max: 100, seuil: 90, jauges: [['Mémoire', ram]].concat(c && c.charge != null ? [['Carte', c.charge]] : []) };
        }, { cle: 'carte-systeme', direct: true }) };
    },
    page: function (el, api) {
      if (!mesure) { el.appendChild(api.h('p', { class: 'phrase', text: 'Pas encore de mesure.' })); return; }
      var m = mesure, c = m.carte, ram = pct(m.memoire_utilisee, m.memoire_totale), j = [
        ['Processeur', m.processeur, Math.round(m.processeur) + ' %', m.processeur > 90],
        ['Mémoire vive', ram, go(m.memoire_utilisee) + ' sur ' + go(m.memoire_totale), ram > 90]];
      var g = c ? [] : null;
      if (c) {
        if (c.charge != null) g.push(['Charge', c.charge, Math.round(c.charge) + ' %']);
        if (c.memoire_totale_mo) g.push(['Mémoire graphique', pct(c.memoire_utilisee_mo, c.memoire_totale_mo), api.nombre(c.memoire_utilisee_mo / 1024, 1) + ' sur ' + api.nombre(c.memoire_totale_mo / 1024, 1) + ' Go']);
        if (c.temperature != null) g.push(['Température', c.temperature, Math.round(c.temperature) + ' °C', c.temperature >= 83]);
      }
      var fps = J.sphereVue ? J.sphereVue.fps() : 0;
      api.page(el, {
        scene: api.panneau('Processeur', '5 dernières minutes', courbeCpu.length > 1 ? api.courbe(courbeCpu, { min: 0, max: 100 }) : api.h('p', { class: 'texte-aide', text: 'La courbe arrive.' }), api.jauges(j)),
        cote: [g ? api.panneau('Carte graphique', c.nom, api.jauges(g)) : null,
          api.panneau('Disques', null, api.jauges(m.disques.map(function (x) { var u = pct(x.total - x.libre, x.total); return [x.nom || 'Disque', u, go(x.libre) + ' libres', u > 90]; }))),
          api.panneau('JARVIS', null, api.chiffres([['Ouverture', m.ouverture_ms == null ? '–' : m.ouverture_ms, false, 'ms'], ['Images', fps || '–', fps > 0 && fps < 30, '/s'], ['PC allumé', temps(m.allume_depuis_s)]]))].filter(Boolean)
      });
    }
  });
})();
