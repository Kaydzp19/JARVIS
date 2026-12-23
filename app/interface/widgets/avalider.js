/* =====================================================================
   WIDGET « À valider » : les actions verrouillées qui attendent, et ce qui peut s'annuler.
   « Valider » ouvre toujours la fenêtre Windows de confirmation : la page seule ne peut rien autoriser.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, Pont = window.Pont, attente = [], faites = [];
  function rafraichir() {
    return Promise.all([Pont.appeler('a_valider'), Pont.appeler('annulables')]).then(function (r) { attente = r[0]; faites = r[1]; J.rafraichir(); }, function () {});
  }
  J.mains = { rafraichir: rafraichir };
  document.addEventListener('DOMContentLoaded', rafraichir);
  function agir(commande, numero) {
    Pont.appeler(commande, { numero: numero }).then(function (r) { if (r) J.dire(r.message, 8000); if (commande === 'valider' && J.activite) J.activite.emettre('valider', {}); }, function (e) { J.dire(String(e)); }).then(rafraichir);
  }

  JARVIS.widget({
    id: 'avalider', titre: 'À valider', aide: 'Les actions qui attendent ton accord.',
    info: function (api) { return faites.length ? api.pluriel(faites.length, 'annulable', 'annulables') : ''; },
    carte: function (api) {
      if (!attente.length) return { vide: { texte: 'Rien à valider.' } };
      var x = attente[0];
      return { valeur: attente.length, unite: 'en attente', attention: true, ligne: x.agent + ' : ' + x.action,
        visuel: api.mini('points', { points: attente.slice(0, 3).map(function () { return { couleur: 'orange' }; }) }, { cle: 'carte-avalider' }) };
    },
    page: function (el, api) {
      var h = api.h;
      function vide(t) { return h('p', { class: 'texte-aide', style: 'margin:0', text: t }); }
      api.page(el, {
        scene: api.panneau('En attente', api.pluriel(attente.length, 'demande', 'demandes'), attente.length ? h('ul', { class: 'liste' }, attente.map(function (x) {
          return h('li', { 'data-demande': x.numero }, h('span', { class: 'lt' }, h('b', { text: api.majuscule(x.action) }), h('div', { class: 'chemin', text: x.cible }),
            h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: x.agent + ' · ' + api.heure(x.t) + ' · ' + x.verrou + ' : ' + x.raison })),
            h('button', { class: 'btn petit plein', type: 'button', text: 'Valider', onclick: function () { agir('valider', x.numero); } }),
            h('button', { class: 'btn petit discret', type: 'button', text: 'Refuser', onclick: function () { agir('refuser', x.numero); } }));
        })) : vide('Rien à valider.'), h('p', { class: 'texte-aide', text: '« Valider » ouvre la fenêtre Windows de confirmation.' })),
        cote: [api.panneau('Annuler une action', null, faites.length ? h('ul', { class: 'liste' }, faites.map(function (x) {
          return h('li', {}, h('span', { class: 'lt' }, h('span', { text: x.titre }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: api.jourMoyen(api.jourDe(x.t)) + ', ' + api.heure(x.t) })),
            h('button', { class: 'btn petit', type: 'button', text: 'Annuler', onclick: function () { agir('annuler', x.numero); } }));
        })) : vide('Aucune action à annuler.'))]
      });
    }
  });
})();
