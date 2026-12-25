/* =====================================================================
   WIDGET « Nuit et idées » : ce que JARVIS a fait cette nuit
   De minuit à 5 h 45, PC libre : trier, étudier les notes nouvelles, rêver.
   Chaque matin, une idée au plus par projet, en jaune, avec ses sources.
   Le briefing et le bilan sont comptés par du code, à partir de vraies données.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, Pont = window.Pont;
  var etat = null, salue = null;

  function lire() {
    return Pont.appeler('nuit').then(function (x) {
      etat = x;
      if (x.idees.length || x.reglages.nuit_active) J.api.ajouterWidget('nuit', true);
      J.rafraichir();
    }, function () {});
  }
  function neuves() { return etat ? etat.idees.filter(function (i) { return i.sort === 'nouvelle'; }) : []; }
  function titreDe(chemin) { return chemin.split('/').pop().replace(/\.md$/i, ''); }
  function trancher(i, garder, raison) {
    Pont.appeler('idee_trancher', { id: i.id, garder: garder, raison: raison || '' }).then(function () {
      if (garder) J.api.enregistrerNote({ titre: i.titre, branche: 'Libre', texte: i.texte + '\n\nPremier pas : ' + i.premier_pas + '\n\nNée de : ' + i.sources.map(function (s) { return '[[' + titreDe(s) + ']]'; }).join(' ') }).then(function (r) { J.dire(r.message); });
      lire();
    }, function (e) { J.dire(String(e)); });
  }

  /* Le briefing : au premier geste après 5 h, une fois par jour */
  function saluer() {
    var api = J.api, jour = api.auj();
    if (new Date().getHours() < 5 || salue === jour || api.d.briefing === jour || !etat) return;
    salue = jour;
    var n = etat.nuits[0], l = neuves().filter(function (i) { return i.jour === jour; });
    if (!n || n.jour !== jour) return;
    api.d.briefing = jour;
    J.dire('Cette nuit : ' + api.pluriel(n.etudiees, 'note étudiée', 'notes étudiées') + ', ' + api.pluriel(l.length, 'idée', 'idées') + '.', 15000);
    api.rafraichir();
  }

  JARVIS.widget({
    id: 'nuit', titre: 'Nuit et idées', aide: 'Le travail de la nuit, une idée le matin.',
    info: function () { return etat && etat.en_cours ? 'en cours' : etat && etat.nuits[0] ? J.api.jourCourt(etat.nuits[0].jour) : ''; },

    carte: function (api) {
      if (!etat) return { vide: { texte: 'Lecture en cours.' } };
      if (etat.en_cours) return { valeur: etat.en_cours.fait, unite: 'sur ' + etat.en_cours.total, ligne: etat.en_cours.nom };
      var l = neuves();
      if (!l.length) return { vide: { texte: etat.reglages.nuit_active ? 'Aucune nouvelle idée.' : 'La nuit est coupée.', action: 'Ouvrir' } };
      return { valeur: l.length, unite: l.length > 1 ? 'idées' : 'idée', attention: true, ligne: l[0].titre };
    },

    page: function (el, api) {
      var h = api.h;
      if (!etat) { el.appendChild(h('p', { class: 'phrase', text: 'Lecture en cours.' })); lire(); return; }
      var r = etat.reglages, l = neuves(), jour = api.auj(), semaine = Date.now() - 7 * 86400000;
      function inter(nom, cle) { return h('button', { class: 'btn petit' + (r[cle] ? ' plein' : ''), type: 'button', 'aria-pressed': String(!!r[cle]), text: nom + (r[cle] ? ' : oui' : ' : non'), onclick: function () { var x = {}; x[cle] = !r[cle]; J.reglerIa(x).then(lire); } }); }

      var idees = l.length ? l.map(function (i) {
        var pourquoi = h('input', { type: 'text', maxlength: '300', placeholder: 'Pourquoi non ? (facultatif)', 'aria-label': 'Raison du refus' });
        return api.panneau(i.projet || 'Notes libres', api.jourMoyen(i.jour), h('div', { class: 'idee' },
          h('h3', { text: i.titre }), h('p', { text: i.texte }), i.premier_pas ? h('p', { class: 'texte-aide', text: 'Premier pas : ' + i.premier_pas }) : null,
          h('div', { class: 'fil-sources' }, h('span', { text: 'Née de' }), i.sources.map(function (s) { return h('button', { class: 'btn petit', type: 'button', text: titreDe(s), onclick: function () { J.voirNote(s); } }); })),
          h('div', { class: 'choix' }, h('button', { class: 'btn plein', type: 'button', text: 'Garder', onclick: function () { trancher(i, true); } }), pourquoi,
            h('button', { class: 'btn discret', type: 'button', text: 'Rejeter', onclick: function () { trancher(i, false, pourquoi.value); } }))));
      }) : [api.panneau('Idées', null, h('p', { class: 'texte-aide', text: r.nuit_active ? 'Aucune idée à trancher.' : 'Active la nuit pour recevoir une idée le matin. Il faut au moins 3 notes.' }))];

      var taches = api.d.taches, dujour = taches.filter(function (t) { return t.jour === jour; });
      var depuis = api.jourDe(semaine), sept = taches.filter(function (t) { return t.jour > depuis && t.jour <= jour; });
      var changees = function (t0) { return api.d.notes.filter(function (n) { return n.modifie >= t0; }).length; };
      api.page(el, {
        scene: h('div', { class: 'pile' }, idees, (etat.contradictions || []).map(function (x) {
          return api.panneau('Tes notes se contredisent', null, h('div', { class: 'idee' },
            [[x.a, x.dit_a], [x.b, x.dit_b]].map(function (y) { return h('p', {}, h('button', { class: 'btn petit', type: 'button', text: titreDe(y[0]), onclick: function () { J.voirNote(y[0]); } }), ' « ' + y[1] + ' »'); }),
            h('div', { class: 'choix' }, h('button', { class: 'btn discret', type: 'button', text: 'C’est réglé', onclick: function () { Pont.appeler('contradiction_oublier', { a: x.a, b: x.b }).then(lire); } }))));
        })),
        cote: [
          etat.en_cours ? api.panneau('En cours', null, h('p', { text: etat.en_cours.nom + ' : ' + etat.en_cours.fait + ' sur ' + etat.en_cours.total }), h('p', { class: 'texte-aide', text: 'STOP arrête. Ce qui est fait est gardé.' })) : null,
          api.panneau('Aujourd’hui', null, api.chiffres([['Tâches faites', dujour.filter(function (t) { return t.faite; }).length + '/' + dujour.length], ['Notes changées', changees(new Date().setHours(0, 0, 0, 0))]])),
          api.panneau('7 derniers jours', null, api.chiffres([['Tâches faites', sept.filter(function (t) { return t.faite; }).length + '/' + sept.length], ['Notes changées', changees(semaine)],
            ['Idées gardées', etat.idees.filter(function (i) { return i.sort === 'gardee' && i.jour > depuis; }).length]])),
          api.panneau('Réglages', null, h('div', { class: 'choix' }, inter('La nuit', 'nuit_active'), r.nuit_active ? inter('Réveiller le PC', 'nuit_reveil') : null),
            h('p', { class: 'texte-aide', text: 'De minuit à 5 h 45, si le PC n’a pas servi depuis 10 minutes. Le PC doit être en veille ou allumé, pas éteint. Il se rendort à 6 h.' }),
            h('button', { class: 'btn petit', type: 'button', disabled: !!etat.en_cours, text: 'Lancer une nuit maintenant', onclick: function () { Pont.appeler('nuit_maintenant').then(lire, function (e) { J.dire(String(e), 9000); }); } })),
          api.panneau('Les nuits', null, etat.nuits.length ? h('ul', { class: 'liste' }, etat.nuits.map(function (n) {
            return h('li', {}, h('span', { class: 'lt', text: api.jourMoyen(n.jour) + ' : ' + api.pluriel(n.etudiees, 'note', 'notes') + ', ' + api.pluriel(n.idees, 'idée', 'idées') + (n.etat === 'finie' ? '' : ' · ' + n.etat) }),
              n.ecartees && n.ecartees.length ? h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: api.pluriel(n.ecartees.length, 'idée écartée', 'idées écartées') + ' : ' + n.ecartees.map(function (x) { return x[0] ? x[0] + ' (' + x[1] + ')' : x[1]; }).join(' · ') }) : null);
          })) : h('p', { class: 'texte-aide', text: 'Aucune nuit pour l’instant.' }))
        ].filter(Boolean)
      });
    }
  });

  Pont.ecouter('nuit', function (x) { if (etat) etat.en_cours = x; if (!x || !etat) lire(); else if (J.vue() === 'w-nuit' || J.vue() === 'accueil') J.rafraichir(); });
  document.addEventListener('DOMContentLoaded', function () { lire(); ['pointerdown', 'keydown'].forEach(function (t) { document.addEventListener(t, saluer, { passive: true }); }); });
})();
