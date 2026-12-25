/* =====================================================================
   WIDGET « Météo » : la météo du jour et des 7 prochains jours
   ---------------------------------------------------------------------
   JARVIS ne fait aucune requête sur internet : la vraie météo arrivera
   avec l'application Windows. En mode données d'exemple, une ville
   imaginaire montre le rendu.
   Données : api.d.meteo = { lieu, jours: [{ jour, min, max, ciel, pluie }], heures: [{ h, temp, pluie }] }
   ===================================================================== */
(function () {
  'use strict';

  /* Petit dessin du ciel en traits (pas d'emoji) : texte SVG */
  function ciel(nom, taille) {
    var t = taille || 40, s = '', c = 'rgba(76,201,255,.85)';
    if (/soleil|éclair/i.test(nom)) for (var i = 0; i < 8; i++) { var a = i / 8 * Math.PI * 2; s += '<line x1="' + (20 + Math.cos(a) * 8).toFixed(1) + '" y1="' + (16 + Math.sin(a) * 8).toFixed(1) + '" x2="' + (20 + Math.cos(a) * 13).toFixed(1) + '" y2="' + (16 + Math.sin(a) * 13).toFixed(1) + '" stroke="#FF8A3D"/>'; }
    if (/soleil|éclair/i.test(nom)) s += '<rect x="15" y="11" width="10" height="10" fill="none" stroke="#FF8A3D" transform="rotate(45 20 16)"/>';
    if (!/^soleil/i.test(nom)) s += '<path d="M8 30 L32 30 L32 24 L26 24 L24 19 L15 19 L13 24 L8 24 Z" fill="rgba(76,201,255,.12)" stroke="' + c + '"/>';
    if (/pluie/i.test(nom)) for (var k = 0; k < 4; k++) s += '<line x1="' + (11 + k * 6) + '" y1="33" x2="' + (9 + k * 6) + '" y2="38" stroke="' + c + '"/>';
    return '<svg viewBox="0 0 40 40" width="' + t + '" height="' + t + '" aria-hidden="true">' + s + '</svg>';
  }

  JARVIS.widget({
    id: 'meteo',
    titre: 'Météo',
    aide: 'Aujourd’hui et les 7 jours.',

    info: function (api) { var m = api.d.meteo; return m ? m.lieu : 'avec le PC'; },

    carte: function (api) {
      var m = api.d.meteo;
      if (!m || !m.jours.length) return { vide: { texte: 'Arrive avec l’application Windows.' } };
      var j = m.jours[0], maintenant = m.heures[new Date().getHours()] || { temp: j.max };
      return { valeur: maintenant.temp, unite: '°C', ligne: j.ciel + ' · ' + j.min + ' à ' + j.max + '\u00a0°C · pluie ' + j.pluie + '\u00a0%', visuel: api.mini('filament', { icone: /pluie|averse/i.test(j.ciel) ? 'pluie' : /soleil/i.test(j.ciel) ? 'soleil' : 'nuage', series: [{ valeurs: m.heures.map(function (x) { return x.temp; }) }] }, { cle: 'carte-meteo' }) };
    },

    page: function (el, api) {
      var h = api.h, m = api.d.meteo;
      if (!m || !m.jours.length) {
        api.page(el, { scene: api.holo('Météo', api.scene('', [], { vide: 'La météo arrive avec l’application Windows.' })),
          cote: [api.analyse('Aucune requête sur internet ici.', 'ok')] });
        return;
      }
      var j = m.jours[0], hNow = new Date().getHours();

      var temps = m.heures.map(function (x) { return x.temp; });

      /* --- Les 7 jours --- */
      var semaine = h('ul', { class: 'liste' }, m.jours.map(function (x, i) {
        var ic = h('span', { html: ciel(x.ciel, 32), style: 'display:inline-flex' });
        return h('li', {}, ic, h('span', { class: 'lt', text: i === 0 ? "Aujourd'hui" : api.jourMoyen(x.jour) }), h('span', { class: 'lh', text: x.min + '° à ' + x.max + '°' }));
      }));
      var pluieMax = Math.max.apply(null, m.heures.map(function (x) { return x.pluie; }));
      function trois(i) { return i % 3 ? '' : i + 'h'; }
      el.appendChild(h('div', { class: 'briques' },
        h('section', { class: 'brique' }, h('h2', { text: m.lieu }), h('div', { class: 'meteo-la' }, h('span', { html: ciel(j.ciel, 84) }), h('div', { class: 'gros' }, h('b', { text: temps[hNow] + '°' }))), h('p', { class: 'dit', text: j.ciel + ', ' + j.min + '° à ' + j.max + '°. ' + (pluieMax >= 35 ? 'Prends une veste.' : 'Plutôt sec.') })),
        h('section', { class: 'brique l2' }, h('h2', { text: 'Température' }), JARVIS.graphe('courbe', { unite: '°C', points: m.heures.map(function (x, i) { return { nom: i + ' h', v: x.temp }; }) }, 170)),
        api.panneau('Sept jours', null, semaine),
        h('section', { class: 'brique l2' }, h('h2', { text: 'Pluie, en %' }), JARVIS.graphe('barres', { unite: '%', actuel: hNow, points: m.heures.map(function (x, i) { return { nom: trois(i), texte: i + ' h', v: x.pluie }; }) }, 210))));
    }
  });
})();
