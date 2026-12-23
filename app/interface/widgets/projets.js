/* =====================================================================
   WIDGET « Projets » : fabriquer un projet sans coder.
   Un contexte, des gabarits à remplir, des chaînes de dépôt, des agents.
   Chaque projet a aussi sa propre carte sur l'accueil.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, Pont = window.Pont, v = null;
  var QUESTIONS = ['À quoi sert ce projet ?', 'Quels documents vas-tu y déposer ?', 'Que veux-tu obtenir de chaque document ?', 'Faut-il quelqu’un pour t’aider ? À quoi faire ?', 'Autre chose à savoir ?'];
  var GENRES = { texte: 'Texte', liste: 'Liste', questions: 'Questions' };
  var ui = { id: null, neuf: null, reponses: QUESTIONS.map(function () { return ''; }), n: 0, plan: null, occupe: '', gabarit: null };
  var cartes = {};
  function rate(e) { J.dire(String(e), 12000); }
  function ici() { return J.vue() === 'accueil' || J.vue() === 'w-projets' || J.vue().indexOf('w-p-') === 0; }
  function lire() { return Pont.appeler('libres').then(function (x) { v = x; declarer(); if (ici()) J.rafraichir(); }, function () {}); }
  function ordre(o) { return Pont.appeler('libres_ordre', { ordre: o }).then(function (r) { return lire().then(function () { return r; }); }, function (e) { rate(e); return null; }); }
  document.addEventListener('DOMContentLoaded', lire);
  Pont.ecouter('libres', lire);
  Pont.ecouter('memoire', function () { if (v && v.projets.length) lire(); });

  /* Chaque projet devient un widget de l'accueil. */
  function declarer() {
    var gardes = {};
    v.projets.forEach(function (p) {
      var id = 'p-' + p.id; gardes[id] = true;
      if (cartes[id]) return;
      cartes[id] = true;
      var lui = function () { return v.projets.find(function (x) { return x.id === p.id; }) || p; };
      JARVIS.widget({ id: id, titre: p.nom, aide: 'Ton projet.',
        info: function () { return 'projet'; },
        carte: function (api) { var x = lui(); return { valeur: x.notes, unite: x.notes > 1 ? 'notes' : 'note', ligne: x.derniere_panne || (x.attente ? api.pluriel(x.attente, 'document attend', 'documents attendent') : 'À jour') }; },
        page: function (el, api) { projet(el, api, lui()); } });
    });
    Object.keys(cartes).forEach(function (id) { if (!gardes[id]) { delete cartes[id]; J.oublierWidget(id); } });
  }

  function bouton(api, x, f, c, id) { return api.h('button', { class: 'btn ' + (c || 'petit'), type: 'button', id: id || null, disabled: !!ui.occupe, text: x, onclick: f }); }

  /* L'éditeur d'un gabarit : des rubriques, une ligne chacune. */
  function editeur(api, g, garder, fermer) {
    var h = api.h, nom = h('input', { type: 'text', maxlength: '50', value: g.nom, id: 'gab-nom', oninput: function () { g.nom = nom.value; } });
    var lignes = g.rubriques.map(function (r, i) {
      var t = h('input', { type: 'text', maxlength: '60', value: r.titre, 'aria-label': 'Titre de la rubrique', placeholder: 'Titre', oninput: function () { r.titre = t.value; } });
      var c = h('input', { type: 'text', maxlength: '400', value: r.consigne, 'aria-label': 'Consigne', placeholder: 'Ce qu’il faut y mettre', oninput: function () { r.consigne = c.value; } });
      var k = h('select', { 'aria-label': 'Forme', onchange: function () { r.genre = k.value; } }, Object.keys(GENRES).map(function (x) { return h('option', { value: x, selected: r.genre === x, text: GENRES[x] }); }));
      return h('div', { class: 'rubrique' }, t, c, k, h('button', { class: 'btn petit discret', type: 'button', 'aria-label': 'Retirer cette rubrique', text: '−', disabled: g.rubriques.length < 2, onclick: function () { g.rubriques.splice(i, 1); J.rafraichir(); } }));
    });
    return h('div', { class: 'gabarit' }, api.champ('Nom de la fiche', nom), lignes, h('div', { class: 'choix' },
      bouton(api, 'Ajouter une rubrique', function () { g.rubriques.push({ titre: '', consigne: '', genre: 'texte' }); J.rafraichir(); }), garder ? bouton(api, 'Garder', garder, 'petit plein') : null, fermer ? bouton(api, 'Fermer', fermer) : null));
  }

  function projet(el, api, p) {
    var h = api.h, gauche = [];
    gauche.push(api.panneau('Déposer un document', p.attente ? api.pluriel(p.attente, 'en attente', 'en attente') : null,
      h('p', { text: 'Mets tes fichiers dans le dossier « Dépôt » de ce projet, dans ton coffre de notes.' }),
      h('p', { class: 'texte-aide', text: 'JARVIS les lit, puis remplit les fiches ci-dessous. Tout reste sur ton PC.' }),
      p.derniere_panne ? h('p', { class: 'alerte', text: p.derniere_panne }) : null));
    gauche.push(api.panneau('Dernières notes', api.pluriel(p.notes, 'note', 'notes'), h('ul', { class: 'liste' }, p.dernieres.map(function (n) {
      var choix = p.gabarits.length && n.dossier === 'Documents' ? h('select', { 'aria-label': 'Remplir une fiche', disabled: !!ui.occupe, onchange: function () {
        var g = +choix.value; if (!g) return; ui.occupe = 'fiche'; J.dire('Je remplis la fiche.'); J.rafraichir();
        Pont.appeler('libres_remplir', { projet: p.id, gabarit: g, note: n.chemin }).then(function () { J.dire('Fiche prête.'); }, rate).then(function () { ui.occupe = ''; lire(); });
      } }, [h('option', { value: '0', text: 'Remplir…' })].concat(p.gabarits.map(function (g) { return h('option', { value: String(g.id), text: g.nom }); }))) : null;
      return h('li', {}, h('span', { class: 'lt', text: n.titre }), h('span', { class: 'texte-aide', text: n.dossier }), choix, bouton(api, 'Lire', function () { J.choixAuDepart = n.chemin; J.naviguer('#memoire'); }));
    }))));
    var g = ui.gabarit && ui.gabarit.projet === p.id ? ui.gabarit.g : null;
    gauche.push(api.panneau('Fiches automatiques', api.pluriel(p.gabarits.length, 'gabarit', 'gabarits'),
      p.gabarits.length ? h('ul', { class: 'liste' }, p.gabarits.map(function (x) {
        var c = p.chaines.find(function (y) { return y.gabarit === x.id; });
        return h('li', {}, h('span', { class: 'lt' }, h('b', { text: x.nom }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: x.rubriques.map(function (r) { return r.titre; }).join(' · ') })),
          h('button', { class: 'btn petit' + (c && c.active ? ' plein' : ''), type: 'button', 'aria-pressed': String(!!(c && c.active)), text: c && c.active ? 'Automatique' : 'À la main', onclick: function () { ordre({ quoi: 'chaine', id: p.id, chaine: c ? Object.assign({}, c, { active: !c.active }) : { id: 0, gabarit: x.id, vers: x.nom, active: true } }); } }),
          bouton(api, 'Modifier', function () { ui.gabarit = { projet: p.id, g: JSON.parse(JSON.stringify(x)) }; J.rafraichir(); }), api.boutonConfirme('Retirer', 'Oui, retirer', function () { ordre({ quoi: 'gabarit_retirer', id: p.id, gabarit: x.id }); }));
      })) : h('p', { class: 'texte-aide', text: 'Aucune. Une fiche est faite de rubriques, remplies d’après le document et lui seul.' }),
      g ? editeur(api, g, function () { ordre({ quoi: 'gabarit', id: p.id, gabarit: g }).then(function (n) {
        if (n == null) return;
        ui.gabarit = null;
        if (!g.id) return ordre({ quoi: 'chaine', id: p.id, chaine: { id: 0, gabarit: n, vers: g.nom, active: true } });
        J.rafraichir();
      }); }, function () { ui.gabarit = null; J.rafraichir(); })
        : h('div', { class: 'choix' }, bouton(api, 'Nouvelle fiche', function () { ui.gabarit = { projet: p.id, g: { id: 0, nom: '', rubriques: [{ titre: 'Résumé', consigne: '', genre: 'texte' }] } }; J.rafraichir(); }, 'plein petit', 'gab-neuf'))));
    var but = h('textarea', { rows: '4', maxlength: '600', id: 'projet-but', 'aria-label': 'But du projet' }); but.value = p.but;
    var nom = h('input', { type: 'text', maxlength: '40', id: 'pa-nom' }), role = h('input', { type: 'text', maxlength: '400', id: 'pa-role', placeholder: 'Son travail, en une phrase' });
    api.page(el, { scene: h('div', { class: 'pile' }, gauche), cote: [
      api.panneau('À quoi il sert', null, but, h('div', { class: 'choix' }, bouton(api, 'Garder', function () { ordre({ quoi: 'but', id: p.id, but: but.value }).then(function (r) { if (r != null) J.dire('Gardé.'); }); }))),
      api.panneau('Son équipe', api.pluriel(p.agents.length, 'agent', 'agents'), p.agents.map(function (a) { return h('p', {}, h('b', { text: a.nom }), document.createTextNode(' : ' + a.role)); }), h('p', { class: 'texte-aide', text: 'Un agent d’ici ne lit que les notes de ce projet et tes notes libres. Donne-lui un ordre par son nom.' }),
        h('form', { class: 'formulaire', onsubmit: function (e) { e.preventDefault(); ordre({ quoi: 'agent', id: p.id, nom: nom.value, role: role.value }); } }, api.champ('Nom', nom), api.champ('Rôle', role), h('button', { class: 'btn petit', type: 'submit', text: 'Embaucher' }))),
      api.panneau('Oublier ce projet', null, h('p', { class: 'texte-aide', text: 'Ses réglages et ses agents partent. Ses notes restent dans ton coffre.' }), h('div', { class: 'choix' }, api.boutonConfirme('Oublier', 'Oui, oublier', function () { ordre({ quoi: 'oublier', id: p.id }).then(function (r) { if (r != null) J.naviguer('#w-projets'); }); })))
    ] });
  }

  function creer(plan) {
    ui.occupe = 'creer'; J.rafraichir();
    ordre({ quoi: 'creer', plan: plan }).then(function (id) { ui.occupe = ''; if (id == null) { J.rafraichir(); return; } ui.neuf = null; ui.plan = null; ui.n = 0; ui.reponses = QUESTIONS.map(function () { return ''; }); J.api.ajouterWidget('p-' + id, true); J.naviguer('#w-p-' + id); });
  }
  function nouveau(api) {
    var h = api.h;
    if (!ui.neuf) return api.panneau('Nouveau projet', null, h('p', { class: 'phrase', text: 'Un projet garde ses documents, ses fiches et ses agents à part.' }), h('div', { class: 'choix' },
      bouton(api, 'Par entretien', function () { ui.neuf = 'entretien'; J.rafraichir(); }, 'plein', 'projet-entretien'), bouton(api, 'Vide', function () { ui.neuf = 'vide'; J.rafraichir(); }, '', 'projet-vide')));
    var annuler = bouton(api, 'Annuler', function () { ui.neuf = null; ui.plan = null; J.rafraichir(); }, '');
    if (ui.neuf === 'vide') {
      var n = h('input', { type: 'text', maxlength: '50', id: 'projet-nom', required: true }), b = h('input', { type: 'text', maxlength: '600', id: 'projet-pour', placeholder: 'En une phrase' });
      return api.panneau('Projet vide', null, h('form', { class: 'formulaire', onsubmit: function (e) { e.preventDefault(); creer({ nom: n.value, but: b.value, gabarits: [], agents: [] }); } }, api.champ('Nom', n), api.champ('À quoi il sert', b), h('button', { class: 'btn plein', type: 'submit', text: 'Créer', id: 'projet-creer' }), annuler));
    }
    if (ui.plan) {
      var p = ui.plan, nom = h('input', { type: 'text', maxlength: '50', value: p.nom, id: 'plan-nom', oninput: function () { p.nom = nom.value; } }), but = h('input', { type: 'text', maxlength: '600', value: p.but, oninput: function () { p.but = but.value; } });
      return api.panneau('Ma proposition', 'corrige ce que tu veux', h('div', { class: 'formulaire' }, api.champ('Nom', nom), api.champ('But', but, 'large')),
        p.gabarits.map(function (g, i) { return h('div', {}, editeur(api, g), p.gabarits.length > 1 ? bouton(api, 'Retirer cette fiche', function () { p.gabarits.splice(i, 1); J.rafraichir(); }) : null); }),
        p.agents.map(function (a, i) { return h('p', {}, h('b', { text: a.nom }), document.createTextNode(' : ' + a.role + ' '), bouton(api, 'Retirer', function () { p.agents.splice(i, 1); J.rafraichir(); })); }),
        h('div', { class: 'choix' }, bouton(api, 'Créer ce projet', function () { creer(p); }, 'plein', 'plan-creer'), annuler));
    }
    var r = h('textarea', { rows: '3', maxlength: '800', id: 'entretien-reponse', 'aria-label': QUESTIONS[ui.n] }); r.value = ui.reponses[ui.n];
    var suite = function (d) { ui.reponses[ui.n] = r.value; ui.n += d; J.rafraichir(); setTimeout(function () { var x = document.getElementById('entretien-reponse'); if (x) x.focus(); }, 0); };
    var dernier = ui.n === QUESTIONS.length - 1;
    return api.panneau('Entretien', (ui.n + 1) + ' / ' + QUESTIONS.length, h('p', { class: 'phrase', text: QUESTIONS[ui.n] }), r, h('div', { class: 'choix' },
      ui.n ? bouton(api, 'Avant', function () { suite(-1); }, '') : null,
      dernier ? bouton(api, ui.occupe === 'plan' ? 'Je prépare…' : 'Proposer un projet', function () {
        ui.reponses[ui.n] = r.value; ui.occupe = 'plan'; J.rafraichir();
        Pont.appeler('libres_entretien', { reponses: QUESTIONS.map(function (q, i) { return [q, ui.reponses[i]]; }) }).then(function (p) { ui.plan = p; }, rate).then(function () { ui.occupe = ''; J.rafraichir(); });
      }, 'plein', 'entretien-fin') : bouton(api, 'Suite', function () { suite(1); }, 'plein', 'entretien-suite'), annuler));
  }

  JARVIS.widget({
    id: 'projets', titre: 'Projets', aide: 'Créer un projet sans coder.',
    info: function (api) { return v && v.projets.length ? api.pluriel(v.projets.length, 'projet', 'projets') : ''; },
    carte: function () { return !v ? { vide: { texte: 'Lecture en cours.' } } : v.projets.length ? { valeur: v.projets.length, unite: v.projets.length > 1 ? 'projets' : 'projet', ligne: v.projets[v.projets.length - 1].nom } : { vide: { texte: 'Aucun projet.', action: 'Créer' } }; },
    page: function (el, api) {
      var h = api.h;
      if (!v) { el.appendChild(h('p', { class: 'phrase', text: 'Lecture en cours.' })); lire(); return; }
      var pas = ['« Par entretien » : réponds aux 5 questions avec tes mots.', 'Corrige la proposition, puis « Créer ce projet ».', 'Mets un document dans le dossier « Dépôt » du projet, dans ton coffre.', 'JARVIS le lit et remplit tes fiches. Elles arrivent dans « Dernières notes ».', 'Interroge ton agent par son nom, dans la conversation.'];
      api.page(el, { scene: h('div', { class: 'pile' }, nouveau(api), ui.neuf ? null : api.panneau('Pas à pas', 'exemple : apprendre un cours', h('ol', { class: 'pas' }, pas.map(function (x) { return h('li', { text: x }); })))), cote: [api.panneau('Tes projets', api.pluriel(v.projets.length, 'projet', 'projets'), v.projets.length ? h('ul', { class: 'liste' }, v.projets.map(function (p) { return h('li', {}, h('span', { class: 'lt', text: p.nom }), bouton(api, 'Ouvrir', function () { J.naviguer('#w-p-' + p.id); })); })) : h('p', { class: 'texte-aide', text: 'Aucun pour l’instant.' }))] });
    }
  });
})();
