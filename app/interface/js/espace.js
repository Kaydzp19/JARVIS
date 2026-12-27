/* =====================================================================
   JARVIS · Échap et l'aide
   ---------------------------------------------------------------------
   #aide : tout ce qu'on peut demander, en phrases cliquables ; ce qui est éteint n'y est pas.
   La conversation est dans js/dialogue.js et js/conversation.js (Stop compris).
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h;
  var $ = function (id) { return document.getElementById(id); };

  J.espace = { rendre: function () { if (J.dialogue) J.dialogue.rendre(); } };
  /* Échap : d'abord fermer un menu ou l'historique, puis refuser un aperçu, puis revenir où l'on était */
  J.echapAvant = function () {
    if (J.appli.fermerGuide()) return true;
    if (J.dialogue.fermer()) { if (J.vue() === 'conversation') $('chat-champ').focus({ preventScroll: true }); return true; }
    if (J.vue() === 'conversation' && J.entretien.enApercu()) { J.envoyer('non'); return true; }
    return false;
  };

  J.vues.conversation = { titre: 'Conversation' }; // la dernière partie de l'accueil (js/dialogue.js)

  /* ---------------- #aide ---------------- */
  J.vues.aide = {
    titre: 'Ce que tu peux demander',
    rendre: function (el) {
      el.classList.add('p-aide');
      el.appendChild(h('div', { class: 'aide-groupes' }, J.GROUPES.map(function (g, i) {
        if (!J.commandesOuvertes().some(function (c) { return c.groupe === i; })) return null;
        return h('section', {}, h('h2', { text: g }), h('ul', { class: 'lignes serrees' }, J.commandesOuvertes().filter(function (c) { return c.groupe === i; }).map(function (c) {
          var t = c.exemple || c.texte.trim(), direct = !c.exemple && !/[:\s]$/.test(c.texte);
          return h('li', {}, h('button', { class: 'ligne', type: 'button', 'data-commande': c.id, onclick: function () { if (direct) { J.envoyer(t); return; } J.parler(t); $('chat-champ').setSelectionRange(c.texte.length > t.length ? t.length : Math.min(c.texte.length, t.length), t.length); } }, h('span', { class: 'l-texte' }, h('b', { text: t }), h('span', { text: c.aide }))));
        })));
      }).concat(h('section', {}, h('h2', { text: 'Au clavier et à la souris' }), h('ul', { class: 'lignes serrees' }, J.gestes.map(function (g) { return h('li', {}, h('div', { class: 'ligne' }, h('span', { class: 'l-texte' }, h('b', { text: g[0] }), h('span', { text: g[1] })))); }))))));
    }
  };

  document.addEventListener('DOMContentLoaded', function () {
    $('btn-aide').addEventListener('click', function () { if (J.vue() === 'aide') J.retour(); else J.naviguer('#aide'); });
  });
})();
