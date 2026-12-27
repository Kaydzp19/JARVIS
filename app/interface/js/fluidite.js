/* =====================================================================
   JARVIS · La fluidité (V5.5)
   ---------------------------------------------------------------------
   « fps » (tapé dans la conversation, ou au clavier n'importe où) affiche les images par seconde,
   la fréquence de l'écran et le niveau de qualité. La mesure et le choix du niveau sont dans js/sphere.js ;
   ici on les montre, et on prévient la feuille de style (lueurs et ombres en moins sur un ordinateur faible).
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api;
  var NOMS = { pleine: 'pleine', normale: 'normale', legere: 'légère', minimale: 'minimale' }, tape = '', quand = 0;
  function texte() {
    var s = J.sphereVue.stats();
    return { fps: s.fps, suite: s.reduit ? ' images/s · animations coupées dans Windows · qualité ' + NOMS[s.nomNiveau] : ' images/s · écran ' + s.frequence + ' Hz · qualité ' + NOMS[s.nomNiveau] + (s.qualite === 'auto' ? ' (auto)' : ' (choisie)') };
  }
  function rendre() {
    var p = document.getElementById('fps'), oui = !!api.d.style.fps;
    p.hidden = !oui;
    if (document.body.classList.contains('avec-fps') !== oui) { document.body.classList.toggle('avec-fps', oui); if (J.accueil) J.accueil.mesurerPage(); }
    if (!oui || !J.sphereVue) return;
    var t = texte(); p.textContent = ''; p.appendChild(api.h('b', { text: String(t.fps) })); p.appendChild(document.createTextNode(t.suite));
  }
  function basculer() {
    api.d.style.fps = !api.d.style.fps; J.sauver(); rendre();
    return { texte: api.d.style.fps ? 'Images par seconde affichées en bas à gauche. Redis « fps » pour les cacher.' : 'Images par seconde cachées.', reglage: true };
  }
  /* Le mot « fps » tapé hors d'un champ */
  function lettre(c) { var t = Date.now(); tape = (t - quand > 1200 ? '' : tape).slice(-2) + c.toLowerCase(); quand = t; if (tape === 'fps') { tape = ''; J.dire(basculer().texte); } }
  document.addEventListener('DOMContentLoaded', function () {
    var s = J.sphereVue;
    function niveau() { document.body.setAttribute('data-qualite', s.stats().nomNiveau); rendre(); }
    if (s) { s.surNiveau(niveau); niveau(); }
    setInterval(function () { if (!document.hidden && api.d.style.fps) rendre(); }, 1000);
  });
  J.fluidite = { basculer: basculer, lettre: lettre, rendre: rendre };
})();
