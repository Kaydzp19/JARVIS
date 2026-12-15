/* =====================================================================
   WIDGET « Journal » : ce que JARVIS a fait, heure par heure
   Le journal ne garde jamais le contenu de tes notes, seulement l'action.
   Les données sont dans api.d.journal : [{ t, mot, texte }]
   ===================================================================== */
(function () {
  'use strict';

  function jourDe(api, t) { var x = new Date(t); return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2); }

  JARVIS.widget({
    id: 'journal',
    titre: 'Journal',
    aide: 'Ce que JARVIS a fait aujourd’hui.',

    info: function () { return "aujourd'hui"; },

    carte: function (api) {
      var j = api.d.journal, a = api.auj();
      var duJour = j.filter(function (e) { return jourDe(api, e.t) === a; });
      if (!duJour.length) return { vide: { texte: "Rien aujourd'hui.", action: 'Voir' } };
      var der = duJour[duJour.length - 1];
      return { valeur: duJour.length, unite: duJour.length > 1 ? 'actions' : 'action', ligne: api.heure(der.t) + ' ' + der.texte,
        visuel: api.mini('frise', { maintenant: Math.min(6, duJour.length) - 1, etapes: duJour.slice(-6).map(function (e) { return { nom: e.texte, quand: api.heure(e.t), etat: 'fait' }; }) }, { cle: 'carte-journal' }) };
    },

    page: function (el, api) {
      var h = api.h, d = api.d, a = api.auj(), limite7 = api.auj(-6);
      var duJour = d.journal.filter(function (e) { return jourDe(api, e.t) === a; }).length;
      var sept = d.journal.filter(function (e) { return jourDe(api, e.t) >= limite7; }).length;

      /* --- Lignes groupées par jour (les plus récentes en haut) --- */
      var groupes = {}, ordre = [];
      d.journal.slice().reverse().forEach(function (e) {
        var j = jourDe(api, e.t);
        if (!groupes[j]) { groupes[j] = []; ordre.push(j); }
        groupes[j].push(e);
      });
      var lignes = h('div', {});
      if (!ordre.length) lignes.appendChild(h('p', { class: 'phrase', text: 'Le journal est vide.' }));
      ordre.slice(0, 30).forEach(function (j) {
        lignes.appendChild(h('div', { class: 'etiquette groupe-titre', text: api.jourMoyen(j) }));
        groupes[j].forEach(function (e) {
          lignes.appendChild(h('div', { class: 'journal-ligne' },
            h('span', { class: 'jh', text: api.heure(e.t) }),
            h('span', {}, h('span', { class: 'jm', text: e.mot }), h('div', { class: 'jx', text: e.texte }))));
        });
      });

      /* --- Activité des 7 derniers jours --- */
      var vals = [], noms = [];
      for (var i = 6; i >= 0; i--) {
        var k = api.auj(-i);
        vals.push(d.journal.filter(function (e) { return jourDe(api, e.t) === k; }).length);
        noms.push(new Intl.DateTimeFormat('fr-FR', { weekday: 'short' }).format(api.versJour(k)).replace('.', ''));
      }

      api.page(el, {
        scene: api.holo('Journal', lignes, { vue: api.pluriel(d.journal.length, 'ligne', 'lignes') }),
        cote: [
          api.panneau('Chiffres clés', null, api.chiffres([["Aujourd'hui", duJour], ['7 jours', sept], ['Total', d.journal.length]])),
          api.panneau('7 derniers jours', 'actions', api.barres(vals, noms, { attention: [6] })),
          d.journal.length ? h('div', {}, api.boutonConfirme('Vider le journal', 'Confirmer : tout vider', function () { d.journal = []; api.rafraichir(); })) : null
        ].filter(Boolean)
      });
    }
  });
})();
