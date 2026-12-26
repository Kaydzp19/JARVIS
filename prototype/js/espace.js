/* =====================================================================
   JARVIS · Stop, Échap et l'aide
   ---------------------------------------------------------------------
   Le bouton « Stop » de l'en-tête arrête ce qui tourne. #aide : tout ce qu'on peut demander,
   en phrases cliquables. La conversation elle-même est dans js/dialogue.js (V5.5).
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h;
  var $ = function (id) { return document.getElementById(id); };

  J.espace = { rendre: function () { if (J.dialogue) J.dialogue.rendre(); } };
  /* Échap : d'abord fermer un menu ou l'historique, puis refuser un aperçu, puis revenir où l'on était */
  J.echapAvant = function () {
    if (J.dialogue.fermer()) { if (J.vue() === 'conversation') $('chat-champ').focus({ preventScroll: true }); return true; }
    if (J.vue() === 'conversation' && J.entretien.enApercu()) { J.envoyer('non'); return true; }
    return false;
  };

  /* ---------------- STOP : tout arrêter ---------------- */
  function stop() {
    var l = [];
    if (J.scenarios && J.scenarios.etat() && !J.scenarios.etat().fini) { J.scenarios.arreter(); l.push('les agents'); }
    if (J.visite && J.visite.enCours()) { J.visite.arreter(); l.push('la visite'); }
    if (J.actionEnCours) { J.finAction(); l.push('l’action à l’écran'); }
    if (J.ecritureEnCours()) { l.push('la réponse'); J.finirEcriture(); }
    api.journal('stop', 'Stop demandé'); api.rafraichir();
    J.dire(l.length ? 'Arrêté : ' + l.join(', ') + '.' : 'Stop reçu. Rien ne tournait.');
  }
  J.stop = stop;

  J.vues.conversation = { titre: 'Conversation' }; // la dernière partie de l'accueil (js/dialogue.js)

  /* ---------------- #aide ---------------- */
  J.vues.aide = {
    titre: 'Ce que tu peux demander',
    rendre: function (el) {
      el.classList.add('p-aide');
      el.appendChild(h('div', { class: 'aide-groupes' }, J.GROUPES.map(function (g, i) {
        return h('section', {}, h('h2', { text: g }), h('ul', { class: 'lignes serrees' }, J.commandes.filter(function (c) { return c.groupe === i; }).map(function (c) {
          var t = c.exemple || c.texte.trim(), direct = !c.exemple && !/[:\s]$/.test(c.texte);
          return h('li', {}, h('button', { class: 'ligne', type: 'button', 'data-commande': c.id, onclick: function () { if (direct) { J.envoyer(t); return; } J.parler(t); $('chat-champ').setSelectionRange(c.texte.length > t.length ? t.length : Math.min(c.texte.length, t.length), t.length); } }, h('span', { class: 'l-texte' }, h('b', { text: t }), h('span', { text: c.aide }))));
        })));
      }).concat(h('section', {}, h('h2', { text: 'Au clavier et à la souris' }), h('ul', { class: 'lignes serrees' }, J.gestes.map(function (g) { return h('li', {}, h('div', { class: 'ligne' }, h('span', { class: 'l-texte' }, h('b', { text: g[0] }), h('span', { text: g[1] })))); }))))));
    }
  };

  document.addEventListener('DOMContentLoaded', function () {
    $('btn-aide').addEventListener('click', function () { if (J.vue() === 'aide') J.retour(); else J.naviguer('#aide'); });
    $('btn-stop').addEventListener('click', stop);
  });
})();
