/* =====================================================================
   WIDGET « Ce que j'ai appris » : les leçons tirées de tes corrections
   Une correction attend 3 cas semblables, la règle est essayée la nuit,
   et ne sert que si elle améliore. Tu peux la récrire, la couper ou l'oublier.
   Elle ne touche jamais aux droits, au budget ni aux verrous.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, Pont = window.Pont;
  var etat = null, retouche = null, brouillon = { m: null, texte: '' }; // le texte en cours survit à un redessin
  var NOMS = { quarantaine: 'en quarantaine', proposee: 'à décider', active: 'active', ecartee: 'écartée', coupee: 'coupée' };
  var LIBERTES = [['observer', 'Observer', 'Il note et essaie, sans rien proposer.'], ['proposer', 'Proposer', 'Tu décides de chaque leçon.'], ['appliquer', 'Appliquer', 'Il applique ce qui améliore, et revient en arrière sinon.']];

  function lire() {
    return Pont.appeler('lecons').then(function (x) {
      etat = x;
      if (x.lecons.length || x.attente) J.api.ajouterWidget('appris', true);
      if (J.vue() === 'w-appris' || J.vue() === 'accueil') J.rafraichir();
    }, function () {});
  }
  function agir(nom, args) { retouche = null; return Pont.appeler(nom, args).catch(function (e) { J.dire(String(e), 9000); }).then(lire); }

  /* Sous une réponse : « Corriger » ouvre un champ */
  J.formCorriger = function (m, demande) {
    if (brouillon.m !== m) brouillon = { m: m, texte: '' };
    var api = J.api, champ = api.h('input', { type: 'text', maxlength: '400', value: brouillon.texte, oninput: function () { brouillon.texte = champ.value; }, placeholder: 'Ce qui n’allait pas', 'aria-label': 'Ce qui n’allait pas' });
    return api.h('form', { class: 'fil-corriger', onsubmit: function (e) {
      e.preventDefault();
      Pont.appeler('corriger', { demande: demande, reponse: m.texte, correction: champ.value }).then(function () {
        brouillon.texte = ''; m.corrigee = true; m.corrige = false; J.dire('Noté. J’en tirerai une leçon après 3 cas semblables.'); api.rafraichir(); lire();
      }, function (x) { J.dire(String(x)); });
    } }, champ, api.h('button', { class: 'btn petit plein', type: 'submit', text: 'Noter' }));
  };

  function ligne(l, api) {
    var h = api.h, m = l.mesure;
    var details = [l.agent, NOMS[l.sort] || l.sort, l.sort === 'quarantaine' ? l.cas.length + ' cas sur 3' : api.pluriel(l.cas.length, 'cas', 'cas'),
      m ? 'essai : ' + m[0] + ' puis ' + m[1] + ' sur ' + m[2] : null, l.raison || null].filter(Boolean).join(' · ');
    if (retouche === l.id) {
      var champ = h('input', { type: 'text', maxlength: '240', value: l.regle, 'aria-label': 'La règle' });
      return h('li', {}, h('form', { class: 'fil-corriger', onsubmit: function (e) { e.preventDefault(); agir('lecon_regler', { id: l.id, active: true, regle: champ.value }); } }, champ, h('button', { class: 'btn petit plein', type: 'submit', text: 'Garder' })));
    }
    function b(t, fn, plein) { return h('button', { class: 'btn petit' + (plein ? ' plein' : ' discret'), type: 'button', text: t, onclick: fn }); }
    return h('li', {}, h('span', { class: 'lt' }, h('b', { text: l.regle }), h('span', { class: l.sort === 'proposee' ? 'message-attention' : 'texte-aide', style: 'display:block;margin:0', text: details })),
      l.sort === 'active' ? b('Couper', function () { agir('lecon_regler', { id: l.id, active: false }); }) : b('Activer', function () { agir('lecon_regler', { id: l.id, active: true }); }, l.sort === 'proposee'),
      b('Récrire', function () { retouche = l.id; J.rafraichir(); }), b('Oublier', function () { agir('lecon_oublier', { id: l.id }); }));
  }

  JARVIS.widget({
    id: 'appris', titre: 'Ce que j’ai appris', aide: 'Les leçons tirées de tes corrections.',
    info: function (api) { return etat && etat.attente ? api.pluriel(etat.attente, 'correction à lire', 'corrections à lire') : ''; },
    carte: function (api) {
      if (!etat || !etat.lecons.length) return { vide: { texte: etat && etat.attente ? 'Lues cette nuit.' : 'Aucune leçon.', action: 'Ouvrir' } };
      var a = etat.lecons.filter(function (l) { return l.sort === 'active'; }), p = etat.lecons.filter(function (l) { return l.sort === 'proposee'; });
      return { valeur: p.length || a.length, unite: p.length ? 'à décider' : a.length > 1 ? 'leçons actives' : 'leçon active', attention: p.length > 0, ligne: (p[0] || a[0] || etat.lecons[0]).regle };
    },
    page: function (el, api) {
      var h = api.h;
      if (!etat) { el.appendChild(h('p', { class: 'phrase', text: 'Lecture en cours.' })); lire(); return; }
      var ordre = ['proposee', 'active', 'quarantaine', 'coupee', 'ecartee'];
      var l = etat.lecons.slice().sort(function (a, b) { return ordre.indexOf(a.sort) - ordre.indexOf(b.sort) || b.id - a.id; });
      api.page(el, {
        scene: api.panneau('Les leçons', api.pluriel(l.length, 'leçon', 'leçons'), l.length ? h('ul', { class: 'liste' }, l.map(function (x) { return ligne(x, api); }))
          : h('p', { class: 'texte-aide', text: 'Sous une réponse, touche « Corriger » et écris ce qui n’allait pas. Une idée rejetée avec une raison compte aussi.' })),
        cote: [
          api.panneau('L’Évaluateur', null, h('div', { class: 'choix', id: 'choix-liberte' }, LIBERTES.map(function (x) {
            return h('button', { class: 'btn petit' + (etat.liberte === x[0] ? ' actif' : ''), type: 'button', 'aria-pressed': String(etat.liberte === x[0]), text: x[1], onclick: function () { J.reglerIa({ liberte: x[0] }).then(lire); } });
          })), h('p', { class: 'texte-aide', text: LIBERTES.find(function (x) { return x[0] === etat.liberte; })[2] })),
          api.panneau('Comment ça marche', null, h('p', { class: 'texte-aide', text: 'Il faut 3 corrections semblables. La nuit, la règle est essayée sur ces cas, sans puis avec. Elle ne change jamais les droits, le budget ni les verrous.' }))
        ]
      });
    }
  });
  Pont.ecouter('nuit', function (x) { if (!x) lire(); });
  document.addEventListener('DOMContentLoaded', lire);
})();
