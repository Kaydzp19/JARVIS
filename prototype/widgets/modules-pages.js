/* =====================================================================
   Les modules de la V4 bis : les PAGES (chargées à la première ouverture)
   Veille, Sauvegarde, Premier lancement, Contexte. Tout est fictif.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, P = J.pagesModules, etat = J.etatModule;
  var minuteries = {};   // une animation courte à la fois (rien ne tourne en continu)

  /* ---------------- Veille : 3 thèmes, 3 éléments chacun, Garder ou Ignorer ---------------- */
  P.veille = function (el, api) {
    var h = api.h, e = etat(api, 'veille', { gardes: [], ignores: [] });
    var themes = []; J.VEILLE.forEach(function (x) { if (themes.indexOf(x[0]) < 0) themes.push(x[0]); });
    var colonnes = themes.map(function (t) {
      return api.panneau(t, null, h('ul', { class: 'liste' }, J.VEILLE.map(function (x, i) {
        if (x[0] !== t) return null;
        var g = e.gardes.indexOf(i) >= 0, ig = e.ignores.indexOf(i) >= 0;
        return h('li', { 'data-veille': i, class: ig ? 'ignore' : '' }, h('span', { class: 'lt' }, h('b', { text: x[1] }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: x[2] + (g ? ', gardé dans tes notes' : ig ? ', ignoré' : '') })),
          g || ig ? null : h('button', { class: 'btn petit', type: 'button', text: 'Garder', onclick: function () {
            e.gardes.push(i); api.creerNote({ branche: 'Idées', titre: x[1], texte: x[1] + '\nVeille, thème « ' + x[0] + ' ». Source fictive : ' + x[2] + '.' }); api.journal('veille', 'Élément gardé : ' + x[1]); api.rafraichir();
          } }),
          g || ig ? null : h('button', { class: 'btn petit discret', type: 'button', text: 'Ignorer', onclick: function () { e.ignores.push(i); api.journal('veille', 'Élément ignoré'); api.rafraichir(); } }));
      }).filter(Boolean)));
    });
    el.appendChild(h('div', { class: 'briques' }, colonnes));
  };

  /* ---------------- Sauvegarde : dernière sauvegarde, essai de restauration hebdomadaire ---------------- */
  P.sauvegarde = function (el, api) {
    var h = api.h, e = etat(api, 'sauvegarde', { essai: Date.now() - 5 * 86400000 });
    var barre = h('div', { class: 'sc-jauge', id: 'sv-barre' }), plein = h('i'); barre.appendChild(plein); plein.style.width = e.progres != null ? e.progres + '%' : '0%';
    var resultat = h('p', { class: 'phrase', id: 'sv-resultat', text: e.progres == null ? 'Aucun essai en cours.' : e.progres < 100 ? 'Essai en cours : ' + e.progres + ' %.' : '100 % restauré. Les fichiers sont identiques.' });
    var bouton = h('button', { class: 'btn', type: 'button', id: 'sv-essai', text: 'Essayer maintenant', disabled: e.progres != null && e.progres < 100, onclick: function () {
      e.progres = 0; api.rafraichir();
      clearTimeout(minuteries.sv);
      (function pas() {
        minuteries.sv = setTimeout(function () {
          e.progres = Math.min(100, e.progres + 20);
          if (e.progres >= 100) { e.essai = Date.now(); api.journal('sauvegarde', 'Essai de restauration : 100 % restauré (simulation)'); }
          api.rafraichir(); if (e.progres < 100) pas();
        }, 350);
      })();
    } });
    var jours = Math.floor((Date.now() - e.essai) / 86400000);
    el.appendChild(h('div', { class: 'etroit' }, h('p', { class: 'grand-titre', text: 'Sauvegardé cette nuit à 03:10' }), h('section', { class: 'brique' }, h('h2', { text: 'Sait-on tout remettre ?' }),
      h('p', { class: 'dit', text: 'Dernier essai ' + (jours ? 'il y a ' + api.pluriel(jours, 'jour', 'jours') : 'aujourd’hui') + '. Un essai par semaine.' }), e.progres == null ? null : barre, e.progres == null ? null : resultat, h('div', { class: 'barre-actions' }, bouton)), h('p', { class: 'discret', text: 'Exemple : copie chiffrée sur un disque à part.' })));
  };

  /* ---------------- Premier lancement : les autorisations uniques, testées une par une ---------------- */
  P.lancement = function (el, api) {
    var h = api.h, e = etat(api, 'lancement', { testes: [], encours: null });
    function tester(i, ensuite) {
      e.encours = i; api.rafraichir();
      clearTimeout(minuteries.lc);
      minuteries.lc = setTimeout(function () { if (e.testes.indexOf(i) < 0) e.testes.push(i); e.encours = null; api.journal('lancement', 'Autorisation testée (fictif) : ' + J.AUTORISATIONS[i]); api.rafraichir(); if (ensuite) ensuite(); }, 500);
    }
    var liste = h('ul', { class: 'liste', id: 'lc-liste' }, J.AUTORISATIONS.map(function (nom, i) {
      var ok = e.testes.indexOf(i) >= 0;
      return h('li', { 'data-autorisation': i, class: ok ? 'teste' : '' }, h('span', { class: 'lt' }, h('b', { text: nom }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: ok ? 'Test réussi.' : e.encours === i ? 'Test en cours.' : 'À tester' })),
        ok ? h('span', { class: 'lc-coche', html: '<svg viewBox="0 0 20 20" width="20" height="20" aria-label="testée"><path d="M3 10 L8 15 L17 4" fill="none" stroke="#4CC9FF" stroke-width="2"/></svg>' })
          : h('button', { class: 'btn petit', type: 'button', text: 'Tester', disabled: e.encours != null, onclick: function () { tester(i); } }));
    }));
    var tout = h('button', { class: 'btn', type: 'button', id: 'lc-tout', text: 'Tout tester', disabled: e.encours != null || e.testes.length === J.AUTORISATIONS.length, onclick: function () {
      var reste = J.AUTORISATIONS.map(function (x, i) { return i; }).filter(function (i) { return e.testes.indexOf(i) < 0; });
      (function suivant() { var i = reste.shift(); if (i != null) tester(i, suivant); })();
    } });
    el.appendChild(h('div', { class: 'etroit' }, h('section', { class: 'brique' }, h('h2', { text: e.testes.length + ' sur ' + J.AUTORISATIONS.length + ' testées' }), liste), h('div', { class: 'barre-actions' }, tout), h('p', { class: 'discret', text: 'Démo : rien n’est demandé au navigateur.' })));
  };

  /* ---------------- Contexte : global et par projet ; ta version prime ; résumé de nuit ; notes libres ---------------- */
  var ongletContexte = 'global';
  P.contexte = function (el, api) {
    var h = api.h, e = etat(api, 'contexte', { global: null, projets: {}, resume: false }), C = J.CONTEXTE;
    var onglets = [['global', 'Global']].concat(Object.keys(C.projets).map(function (p) { return [p, p]; }));
    var choix = api.choixVue(onglets, ongletContexte, function (v) { ongletContexte = v; api.rafraichir(); }, 'Contexte');
    choix.style.flexWrap = 'wrap';
    var g = ongletContexte === 'global', tienne = g ? e.global : e.projets[ongletContexte], machine = g ? (e.resume ? C.resume : C.global) : C.projets[ongletContexte];
    var zone = h('textarea', { id: 'ctx-texte', rows: '10', 'aria-label': 'Texte du contexte' }); zone.value = tienne || machine;
    var badge = h('span', { class: 'texte-aide', id: 'ctx-badge', text: tienne ? 'Ta version, elle prime' : 'Version de JARVIS' });
    var actions = h('div', { class: 'sc-ligne' },
      h('button', { class: 'btn plein', type: 'button', id: 'ctx-enregistrer', text: 'Enregistrer ta version', onclick: function () {
        var t = zone.value.trim(); if (!t) return; if (g) e.global = t; else e.projets[ongletContexte] = t; api.journal('contexte', 'Ta version du contexte est enregistrée : elle prime'); api.rafraichir();
      } }),
      tienne ? h('button', { class: 'btn discret', type: 'button', text: 'Revenir à celle de JARVIS', onclick: function () { if (g) e.global = null; else delete e.projets[ongletContexte]; api.rafraichir(); } }) : null);
    var avant = J.mots(C.global), apres = J.mots(C.resume);
    var resume = h('section', { class: 'brique' }, h('h2', { text: 'Raccourci chaque nuit' }), h('div', { class: 'gros' }, h('b', { text: String(e.resume ? apres : avant) }), h('span', { text: 'mots' })),
      h('p', { class: 'dit', text: e.global ? 'Ta version prime : la nuit n’y touche pas.' : e.resume ? 'C’était ' + avant + ' mots hier.' : 'Demain matin : ' + apres + ' mots.' }),
      e.resume || e.global ? null : h('button', { class: 'btn', type: 'button', id: 'ctx-resume', text: 'Simuler la nuit', onclick: function () { e.resume = true; api.journal('contexte', 'Résumé de nuit : ' + avant + ' puis ' + apres + ' mots'); api.rafraichir(); } }));
    var libres = [['Idée de projet sans nom', ['Études', 'Potager du balcon']], ['Lecture du soir', ['Sport', 'Études']], ['Questions à garder', ['Sport', 'Études', 'Potager du balcon']]];
    var pLibres = h('section', { class: 'brique' }, h('h2', { text: 'Notes libres' }), h('ul', { class: 'liste', id: 'ctx-libres' }, libres.map(function (x) {
      return h('li', {}, h('span', { class: 'lt' }, h('b', { text: x[0] }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: 'Lue par ' + x[1].join(', ') })));
    })));
    el.appendChild(h('div', { class: 'briques' }, h('section', { class: 'brique l2 contexte' }, h('h2', { text: 'Ce que JARVIS sait' }), choix, zone, h('div', { class: 'barre-actions' }, actions, badge, h('span', { class: 'texte-aide', text: api.pluriel(J.mots(zone.value), 'mot', 'mots') }))), resume, pLibres));
  };
})();
