/* =====================================================================
   WIDGET « Révisions » : ce qu'il faut réviser, et quand
   Données : api.d.revisions = [{ id, matiere, sujet, jour, faite, minutes }]
   V4 bis : api.d.controles = [{ id, jour, matiere, chapitres }], api.d.notes_scolaires = [{ jour, matiere, note }],
   api.d.seancesRevision = [{ id, jour, matiere, chapitre }] (séances de 60 min).
   Tout ce qui est scolaire vit ici (et dans revisions-reviseur.js), jamais dans le noyau.
   En données d'exemple, ces listes sont créées ici, à la première ouverture. En mode réel :
   elles restent vides (les contrôles arrivent avec l'application Windows).
   ===================================================================== */
(function () {
  'use strict';

  /* ---------------- Données d'exemple scolaires (fictives, créées seulement en démo) ---------------- */
  var MATIERES = [['Astronomie', 62], ['Botanique', 74], ['Navigation', 55], ['Robotique', 68]];
  var CONTROLES = [[3, 'Astronomie', ['Les phases de la Lune', 'Étoiles et planètes']], [6, 'Botanique', ['Les familles de feuilles']], [10, 'Navigation', ['Les nœuds marins']], [16, 'Robotique', ['Les capteurs']]];
  JARVIS.preparerRevisions = function (api) { preparer(api); };
  function preparer(api) {
    var d = api.d;
    if (!api.enDemo() || d.controles) return;
    d.controles = CONTROLES.map(function (c, i) { return { id: 'ctl-' + i, jour: api.auj(c[0]), matiere: c[1], chapitres: c[2] }; });
    d.notes_scolaires = [];
    MATIERES.forEach(function (m, i) {
      for (var k = 0; k < 6; k++) {
        var v = Math.round((m[1] / 5 + Math.sin(i * 1.7 + k * 1.3) * 2.2 + (k - 3) * 0.25) * 2) / 2;
        d.notes_scolaires.push({ jour: api.auj(-84 + k * 15 + i), matiere: m[0], note: Math.max(4, Math.min(19.5, v)) });
      }
    });
    d.seancesRevision = [];
    d.controles.forEach(function (c, i) {
      var n = CONTROLES[i][0];
      [n - 2, n - 1].forEach(function (j) { if (j >= 0 && j <= 13) d.seancesRevision.push({ id: 'sea-' + i + '-' + j, jour: api.auj(j), matiere: c.matiere, chapitre: c.chapitres[0] }); });
    });
  }
  function maitrise(nom) { var m = MATIERES.find(function (x) { return x[0] === nom; }); return m ? m[1] : null; }
  function joursJusque(api, jour) { return Math.round((api.versJour(jour) - api.versJour(api.auj())) / 86400000); }
  function aVenir(api) { var a = api.auj(); return api.d.revisions.filter(function (r) { return !r.faite; }).sort(function (x, y) { return x.jour < y.jour ? -1 : x.jour > y.jour ? 1 : 0; }).filter(function (r) { return r.jour >= api.auj(-30) || r.jour >= a; }); }
  function dans(api, jour) {
    var n = Math.round((api.versJour(jour) - api.versJour(api.auj())) / 86400000);
    return n < 0 ? 'en retard' : n === 0 ? "aujourd'hui" : n === 1 ? 'demain' : 'dans ' + n + ' jours';
  }

  JARVIS.revisionsOutils = { MATIERES: MATIERES, CONTROLES: CONTROLES, preparer: preparer, maitrise: maitrise, joursJusque: joursJusque, aVenir: aVenir, dans: dans };

  JARVIS.widget({
    id: 'revisions',
    titre: 'Révisions',
    aide: 'Ce qu’il faut réviser, et quand.',

    info: function (api) { return api.pluriel(aVenir(api).length, 'à faire', 'à faire'); },

    carte: function (api) {
      var l = aVenir(api);
      if (!l.length) return { vide: { texte: 'Rien à réviser.', action: 'Ajouter' } };
      return { valeur: l.length, unite: 'à réviser', attention: l[0].jour < api.auj(), ligne: 'Prochaine : ' + l[0].matiere + ', ' + dans(api, l[0].jour),
        visuel: api.mini('frise', (function () { var t = api.d.revisions.slice().sort(function (a, b) { return a.jour < b.jour ? -1 : 1; }).slice(-7), a = api.auj(), m = -0.5;
          t.forEach(function (r, i) { if (r.jour <= a) m = i; });
          return { maintenant: Math.max(0, m + 0.5), etapes: t.map(function (r) { return { nom: r.matiere, etat: r.faite ? 'fait' : (r.jour < a ? 'encours' : 'afaire') }; }) }; })(), { cle: 'carte-revisions' }) };
    },

    page: function (el, api) {
      el.classList.add('v4bis');
      // V4 bis : le code de la page arrive à la première ouverture (moins de poids au démarrage)
      if (JARVIS.pagesModules && JARVIS.pagesModules.revisions) { JARVIS.pagesModules.revisions(el, api); return; }
      JARVIS.chargerFichier('widgets/revisions-page.js').then(function () { if (el.isConnected && JARVIS.pagesModules.revisions) JARVIS.pagesModules.revisions(el, api); });
    }
  });

  /* V5 : l'onglet « Réviser » */
  JARVIS.widget({ id: 'revisions-atelier', titre: 'Réviser', aide: 'Quiz, fiche et carte mentale.', page: function (el, api) {
    el.classList.add('v4bis');
    var P = JARVIS.pagesModules || {};
    if (P.atelierRevisions) { P.atelierRevisions(el, api); return; }
    JARVIS.chargerFichier('widgets/revisions-page.js').then(function () { if (el.isConnected) JARVIS.pagesModules.atelierRevisions(el, api); });
  } });
})();
