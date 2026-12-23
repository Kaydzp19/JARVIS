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

      /* --- Scène : courbe des températures sur 24 heures --- */
      var temps = m.heures.map(function (x) { return x.temp; });
      var min = Math.min.apply(null, temps) - 2, max = Math.max.apply(null, temps) + 2;
      function px(i) { return 40 + i * 520 / 23; }
      function py(t) { return 320 - (t - min) / (max - min) * 240; }
      var s = '';
      for (var g = 0; g < 24; g += 3) s += '<line x1="' + px(g).toFixed(1) + '" y1="70" x2="' + px(g).toFixed(1) + '" y2="330" stroke="#4CC9FF" stroke-opacity=".08"/><text x="' + px(g).toFixed(1) + '" y="352" text-anchor="middle" fill="#86A3BF" font-family="JetBrains Mono, monospace">' + g + 'h</text>';
      m.heures.forEach(function (x, i) { var hp = x.pluie * 0.8; s += '<rect x="' + (px(i) - 6).toFixed(1) + '" y="' + (330 - hp).toFixed(1) + '" width="12" height="' + hp.toFixed(1) + '" fill="rgba(63,214,198,.18)"/>'; });
      s += '<polyline points="' + m.heures.map(function (x, i) { return px(i).toFixed(1) + ',' + py(x.temp).toFixed(1); }).join(' ') + '" fill="none" stroke="#4CC9FF" stroke-width="1.8"/>';
      s += '<line x1="' + px(hNow).toFixed(1) + '" y1="60" x2="' + px(hNow).toFixed(1) + '" y2="330" stroke="#FF8A3D" stroke-opacity=".6" stroke-dasharray="3 4"/>';
      var maxI = temps.indexOf(Math.max.apply(null, temps)), minI = temps.indexOf(Math.min.apply(null, temps));
      var scene = api.holo('Météo', api.scene(s, [
        { x: px(hNow), y: py(temps[hNow]), cote: px(hNow) < 300 ? 'g' : 'd', nom: 'Maintenant', valeur: temps[hNow] + ' °C' },
        { x: px(maxI), y: py(temps[maxI]), cote: px(maxI) < 300 ? 'g' : 'd', nom: 'Plus chaud', valeur: temps[maxI] + ' °C à ' + maxI + 'h', texte: true },
        { x: px(minI), y: py(temps[minI]), cote: px(minI) < 300 ? 'g' : 'd', nom: 'Plus froid', valeur: temps[minI] + ' °C à ' + minI + 'h', texte: true }
      ], { vise: 0 }), { vue: m.lieu });

      /* --- Les 7 jours --- */
      var semaine = h('ul', { class: 'liste' }, m.jours.map(function (x, i) {
        var ic = h('span', { html: ciel(x.ciel, 32), style: 'display:inline-flex' });
        return h('li', {}, ic, h('span', { class: 'lt', text: i === 0 ? "Aujourd'hui" : api.jourMoyen(x.jour) }), h('span', { class: 'lh', text: x.min + ' / ' + x.max + ' °C · ' + x.pluie + ' %' }));
      }));
      var pluieMax = Math.max.apply(null, m.heures.map(function (x) { return x.pluie; }));
      api.page(el, {
        scene: scene,
        cote: [api.panneau('Aujourd’hui', j.ciel, h('div', { class: 'cadrans' },
            api.cadran(temps[hNow] - min, max - min, { nom: 'Température', unite: '°C', texte: String(temps[hNow]) }),
            api.cadran(j.pluie, 100, { nom: 'Pluie', unite: '%', attention: 60, texte: String(j.pluie) }))),
          api.analyse(pluieMax >= 35 ? 'Pluie possible aujourd’hui. Prends une veste.' : 'Journée plutôt sèche.', pluieMax >= 35 ? 'attention' : 'ok')],
        bas: [api.panneau('Sept jours', m.lieu, semaine)]
      });
    }
  });
})();
