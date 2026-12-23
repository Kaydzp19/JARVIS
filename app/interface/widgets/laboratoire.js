/* =====================================================================
   WIDGET « Laboratoire » : chaque mécanisme a un interrupteur et une mesure
   La mesure : 15 questions tirées de tes notes ; la bonne note est-elle retrouvée, sans puis avec ?
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, Pont = window.Pont;
  var etat = null, suivi = null;
  var MECANISMES = [
    ['sens', 'Chercher par le sens', 'Retrouve une note même avec d’autres mots.', 'bonne note retrouvée'],
    ['liens', 'Suivre les liens', 'Une note trouvée appelle celles qui lui sont reliées.', 'bonne note retrouvée'],
    ['lecons', 'Appliquer les leçons', 'Les règles tirées de tes corrections.', 'correction respectée']
  ];
  function voir() { if (J.vue() === 'w-laboratoire' || J.vue() === 'accueil') J.rafraichir(); }
  function lire() { return Pont.appeler('labo').then(function (x) { etat = x; voir(); }, function () {}); }
  function mesurer() {
    suivi = { nom: 'Préparation', fait: 0, total: 1 }; voir();
    Pont.suivre('labo_mesurer', {}, function (x) { suivi = x; voir(); }).catch(function (e) { J.dire(String(e), 9000); }).then(function () { suivi = null; lire(); });
  }

  JARVIS.widget({
    id: 'laboratoire', titre: 'Laboratoire', aide: 'Ce que chaque mécanisme apporte vraiment.',
    info: function () { return etat && etat.coupes.length ? J.api.pluriel(etat.coupes.length, 'coupé', 'coupés') : ''; },
    carte: function () {
      var m = etat && etat.mesures.sens;
      if (!m) return { vide: { texte: 'Aucune mesure.', action: 'Mesurer' } };
      return { valeur: m.avec, unite: 'sur ' + m.total, ligne: 'Notes retrouvées par le sens' };
    },
    page: function (el, api) {
      var h = api.h;
      if (!etat) { el.appendChild(h('p', { class: 'phrase', text: 'Lecture en cours.' })); lire(); return; }
      api.page(el, {
        scene: api.panneau('Les mécanismes', null, h('ul', { class: 'liste' }, MECANISMES.map(function (x) {
          var m = etat.mesures[x[0]], on = etat.coupes.indexOf(x[0]) < 0;
          var texte = m ? 'Sans : ' + m.sans + ' · avec : ' + m.avec + ' sur ' + m.total + ' (' + x[3] + ')' + (m.avec === m.sans ? '. Aucune différence.' : m.avec < m.sans ? '. Il fait baisser le résultat.' : '.') : 'Pas encore mesuré.';
          return h('li', {}, h('span', { class: 'lt' }, h('b', { text: x[1] }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: x[2] }), h('span', { class: m && m.avec < m.sans ? 'message-attention' : 'texte-aide', style: 'display:block;margin:0', text: texte })),
            h('button', { class: 'btn petit' + (on ? ' actif' : ''), type: 'button', 'aria-pressed': String(on), text: on ? 'Actif' : 'Coupé', onclick: function () {
              J.reglerIa({ coupes: on ? etat.coupes.concat([x[0]]) : etat.coupes.filter(function (c) { return c !== x[0]; }) }).then(lire);
            } }));
        }))),
        cote: [api.panneau('Mesurer', null,
          suivi ? [h('p', { class: 'texte-aide', text: suivi.nom + ' : ' + suivi.fait + ' sur ' + suivi.total }), h('div', { class: 'avance' }, h('i', { style: 'width:' + Math.round(100 * suivi.fait / Math.max(1, suivi.total)) + '%' }))]
            : h('button', { class: 'btn plein', type: 'button', text: 'Lancer la mesure', onclick: mesurer }),
          h('p', { class: 'texte-aide', text: 'L’IA locale écrit 15 questions à partir de 15 de tes notes, puis JARVIS cherche avec et sans chaque mécanisme. Tout reste sur ton PC.' }))]
      });
    }
  });
  document.addEventListener('DOMContentLoaded', lire);
})();
