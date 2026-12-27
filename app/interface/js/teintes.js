/* =====================================================================
   Les couleurs, la taille du texte, la densité et le style de la sphère, choisis dans « Personnaliser ».
   Lu avant tout le reste : les dessins prennent leurs couleurs ici.
   ===================================================================== */
(function () {
  'use strict';
  var d = (window.__JARVIS__ || {}).donnees, s = (d && d.style) || {};
  var DEPART = { bleu: '#4CC9FF', orange: '#FF8A3D', jaune: '#FFD84A' };
  function rvb(x) { return [1, 3, 5].map(function (i) { return parseInt(x.slice(i, i + 2), 16); }); }
  /* Une couleur trop sombre ne se lirait pas sur le fond noir : elle est éclaircie. */
  function lisible(x, secours) {
    if (!/^#[0-9a-f]{6}$/i.test(x || '')) return secours;
    var c = rvb(x);
    for (var i = 0; i < 20 && 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2] < 110; i++) c = c.map(function (v) { return Math.min(255, v + 12); });
    return '#' + c.map(function (v) { return v.toString(16).padStart(2, '0'); }).join('').toUpperCase();
  }
  var hex = {}, T = window.TEINTE = { hex: hex, rvb: {}, sphere: { points: 1, fils: 1, lueur: 1 }, depart: DEPART, lisible: lisible };
  Object.keys(DEPART).forEach(function (n) { hex[n] = lisible((s.couleurs || {})[n], DEPART[n]); T.rvb[n] = rvb(hex[n]); T[n] = T.rvb[n].join(','); });
  T.rvb.profond = hex.bleu === DEPART.bleu ? [31, 120, 200] : T.rvb.bleu.map(function (v) { return Math.round(v * 0.55); });
  T.profond = T.rvb.profond.join(',');
  var r = document.documentElement.style;
  if (hex.bleu !== DEPART.bleu) { r.setProperty('--bleu', hex.bleu); r.setProperty('--bleu-profond', 'rgb(' + T.profond + ')'); }
  if (hex.orange !== DEPART.orange) r.setProperty('--orange', hex.orange);
  if (hex.jaune !== DEPART.jaune) r.setProperty('--jaune', hex.jaune);
  /* Taille et densité s'appliquent tout de suite, sans rouvrir la page. */
  T.appliquer = function (st) {
    r.setProperty('--taille', typeof st.texte === 'number' ? st.texte : { grand: 1.12, 'tres-grand': 1.25 }[st.texte] || 1);
    var p = { fine: [0.7, 0.75, 0.8], constellation: [0.55, 1.9, 0.7], lumineuse: [1.3, 1.15, 1.35] }[st.sphere] || [1, 1, 1];
    T.sphere.points = p[0]; T.sphere.fils = p[1]; T.sphere.lueur = p[2];
    r.setProperty('--serre', { serree: 0.6, aeree: 1.35 }[st.espace] || 1);
  };
  T.appliquer(s);
})();
