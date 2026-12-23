/* =====================================================================
   WIDGET « À valider » : les actions verrouillées qui attendent, et ce qui peut s'annuler.
   « Valider » ouvre toujours la fenêtre Windows de confirmation : la page seule ne peut rien autoriser.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, Pont = window.Pont, attente = [], faites = [], idees = [];
  function rafraichir() {
    return Promise.all([Pont.appeler('a_valider'), Pont.appeler('annulables'), Pont.appeler('propositions')]).then(function (r) { attente = r[0]; faites = r[1]; idees = r[2]; J.rafraichir(); }, function () {});
  }
  J.mains = { rafraichir: rafraichir };
  document.addEventListener('DOMContentLoaded', rafraichir);
  function agir(commande, numero) {
    Pont.appeler(commande, { numero: numero }).then(function (r) { if (r) J.dire(r.message, 8000); if (commande === 'valider' && J.activite) J.activite.emettre('valider', {}); }, function (e) { J.dire(String(e)); }).then(rafraichir);
  }

  /* Ce qui change, ligne par ligne (plus longue suite commune) */
  function difference(h, a, b) {
    var x = a.split('\n'), y = b.split('\n'), el = h('div', { class: 'diff' });
    if (x.length * y.length > 400000) { el.textContent = b; return el; }
    var t = x.map(function () { return []; }); t.push([]);
    for (var i = x.length; i >= 0; i--) for (var j = y.length; j >= 0; j--) t[i][j] = i === x.length || j === y.length ? 0 : x[i] === y[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
    function ligne(c, v) { el.appendChild(h('div', { class: c, text: v || ' ' })); }
    i = 0; j = 0;
    while (i < x.length || j < y.length) {
      if (i < x.length && j < y.length && x[i] === y[j]) { ligne('', x[i]); i++; j++; }
      else if (j === y.length || (i < x.length && t[i + 1][j] >= t[i][j + 1])) ligne('moins', x[i++]);
      else ligne('plus', y[j++]);
    }
    return el;
  }

  JARVIS.widget({
    id: 'avalider', titre: 'À valider', aide: 'Les actions qui attendent ton accord.',
    info: function (api) { return faites.length ? api.pluriel(faites.length, 'annulable', 'annulables') : ''; },
    carte: function (api) {
      var n = attente.length + idees.length;
      if (!n) return { vide: { texte: 'Rien à valider.' } };
      var x = attente[0];
      return { valeur: n, unite: 'en attente', attention: attente.length > 0, ligne: x ? x.agent + ' : ' + x.action : idees[0].agent + ' propose un changement',
        visuel: api.mini('points', { points: attente.concat(idees).slice(0, 3).map(function () { return { couleur: 'orange' }; }) }, { cle: 'carte-avalider' }) };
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
        bas: idees.length ? idees.map(function (x) {
          return api.panneau('Proposition · ' + x.chemin.replace(/\.md$/, ''), x.agent, h('p', { class: 'texte-aide', text: x.raison }), difference(h, x.actuel || '', x.contenu),
            h('div', { class: 'choix' }, h('button', { class: 'btn plein', type: 'button', text: 'Accepter', onclick: function () { agir('proposition_accepter', x.numero); } }),
              h('button', { class: 'btn discret', type: 'button', text: 'Refuser', onclick: function () { agir('proposition_refuser', x.numero); } })));
        }) : null,
        cote: [api.panneau('Annuler une action', null, faites.length ? h('ul', { class: 'liste' }, faites.map(function (x) {
          return h('li', {}, h('span', { class: 'lt' }, h('span', { text: x.titre }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: api.jourMoyen(api.jourDe(x.t)) + ', ' + api.heure(x.t) })),
            h('button', { class: 'btn petit', type: 'button', text: 'Annuler', onclick: function () { agir('annuler', x.numero); } }));
        })) : vide('Aucune action à annuler.'))]
      });
    }
  });
})();
