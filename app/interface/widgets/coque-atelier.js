/* =====================================================================
   LA COQUE · Atelier, première partie : mes projets
   ---------------------------------------------------------------------
   Un projet est étanche : ses agents ne lisent que lui. Les agents sont dans « Mon équipe » (coque-equipe.js).
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h, C = J.coque;
  var E = C.source('entreprise'), M = C.source('modeles'), P = C.source('libres'), T = C.source('mcp');
  var JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
  /* Les jours : 0 = lundi, comme dans le moteur */
  C.jours = function (l) { return !l || !l.length || l.length === 7 ? 'tous les jours' : l.length === 5 && l.every(function (x) { return x < 5; }) ? 'du lundi au vendredi' : l.slice().sort().map(function (x) { return 'le ' + JOURS[x]; }).join(', ').replace(/, ([^,]*)$/, ' et $1'); };
  C.choixJours = function (o, cle, id) {
    if (!o[cle]) o[cle] = [];
    return h('div', { class: 'coque-jours', role: 'group', 'aria-label': 'Jours', id: id }, JOURS.map(function (j, i) {
      var on = o[cle].indexOf(i) >= 0;
      return h('button', { class: 'puce' + (on ? ' choisie' : ''), type: 'button', 'aria-pressed': String(on), text: j, onclick: function () { if (on) o[cle].splice(o[cle].indexOf(i), 1); else o[cle].push(i); C.redessiner(); } });
    }));
  };
  var ui = { p: null, projet: { nom: '', but: '' }, but: null, note: { titre: '', texte: '' } };
  function geste(cle, g, x) { return C.agir(cle, 'entreprise_geste', { geste: g }, Object.assign({ relire: ['entreprise', 'libres'] }, x || {})); }

  /* =================================================================
     PROJETS ÉTANCHES
     ================================================================= */
  function ordre(cle, o, x) { return C.agir(cle, 'libres_ordre', { ordre: o }, Object.assign({ relire: ['libres', 'entreprise'] }, x || {})); }
  /* La mini-app d'un projet : une fiche à lui, posée sur l'accueil si Kayd le veut */
  function idApp(p) { return 'p-' + p.id; }
  function poserApp(p) {
    var id = idApp(p), v = J.v5(); if (v.accueil.some(function (x) { return x.id === id; })) return;
    J.entretien.direct('Projet posé sur l’accueil : ' + p.nom, function () { if (!J.fiche(id)) v.fiches[id] = J.ficheProjet(id, p.nom); api.d.v5.accueil.unshift({ id: id, taille: 'moyen' }); }); J.rafraichir();
  }
  function oublierApp(p) { var id = idApp(p), v = J.v5(); v.accueil = v.accueil.filter(function (x) { return x.id !== id; }); delete v.fiches[id]; }
  C.page({ id: 'coque-projets', vue: function () { return ui.p || 0; }, titre: 'Projets', aide: 'Des espaces séparés, avec leurs notes et leurs agents.', sources: ['libres'], dessiner: function (el) {
    var l = P.v.projets, p = ui.p && l.find(function (x) { return x.id === ui.p; });
    if (p) { el.appendChild(unProjet(p)); return; }
    var f = ui.projet;
    el.appendChild(h('div', { class: 'etroit' }, l.length ? C.brique(null, C.lignes(l.map(function (x) {
      return C.ligne({ titre: x.nom, detail: [x.but, api.pluriel(x.notes, 'note', 'notes') + ', ' + api.pluriel(x.agents.length, 'agent', 'agents')], cle: 'projet ' + x.nom, fin: C.bouton('Ouvrir', function () { ui.p = x.id; ui.but = null; ui.note = { titre: '', texte: '' }; C.redessiner(); }, { cls: 'petit', dit: 'Ouvrir ' + x.nom }) });
    }))) : h('div', { class: 'coque-vide' }, h('p', { class: 'grand-titre', text: 'Aucun projet' }), C.dit('Un projet a ses notes, ses agents et son widget. Rien ne passe d’un projet à l’autre.')),
      C.brique('Un nouveau projet', h('form', { class: 'formulaire', onsubmit: function (e) {
        e.preventDefault(); ordre('creer', { quoi: 'creer', plan: { nom: f.nom.trim(), but: f.but.trim(), gabarits: [], agents: [] } }, { ok: 'Projet créé.' }).then(function (r) { if (r) { ui.projet = { nom: '', but: '' }; ui.p = r.r; C.redessiner(); } });
      } }, C.champ('Son nom', C.saisie(f, 'nom', { id: 'projet-nom', max: 50, requis: true })), C.champ('À quoi il sert', C.saisie(f, 'but', { id: 'projet-but', max: 600 }), 'Ses agents liront cette phrase.', 'large'), C.bouton('Créer ce projet', null, { cls: l.length ? '' : 'plein', envoi: true, cle: 'creer', id: 'projet-creer' })))));
  } });
  function unProjet(p) {
    var n = ui.note, pose = J.v5().accueil.some(function (x) { return x.id === idApp(p); }); if (!ui.but) ui.but = { v: p.but };
    return h('div', { class: 'coque-pile' }, C.barre(C.bouton('Tous les projets', function () { ui.p = null; C.redessiner(); }, { cls: 'petit discret', id: 'projet-retour' })), h('p', { class: 'grand-titre', text: p.nom }),
      h('div', { class: 'coque-colonnes' }, h('div', { class: 'pile' },
        C.brique('Ses notes', [p.dernieres.length ? C.lignes(p.dernieres.map(function (x) { return C.ligne({ titre: x.titre, detail: x.dossier, cle: 'note ' + x.titre, fin: C.bouton('Lire', function () { J.ouvrirNote(x.chemin); }, { cls: 'petit', dit: 'Lire ' + x.titre }) }); })) : h('p', { class: 'vide', text: 'Aucune note.' }),
          h('form', { class: 'formulaire', onsubmit: function (e) {
            e.preventDefault(); C.agir('note', 'note_enregistrer', { chemin: null, titre: n.titre.trim(), branche: /* langue:non */'Projets/'/* langue:oui */ + p.nom, texte: n.texte, avant: null }, { relire: ['libres'], ok: 'Note gardée dans ce projet.' }).then(function (r) { if (r) { ui.note = { titre: '', texte: '' }; C.redessiner(); } });
          } }, C.champ('Titre d’une nouvelle note', C.saisie(n, 'titre', { id: 'projet-note-titre', max: 100, requis: true }), null, 'large'), C.champ('Texte', C.saisie(n, 'texte', { id: 'projet-note', lignes: 3, max: 20000, requis: true }), null, 'large'), C.bouton('Garder la note', null, { envoi: true, cle: 'note', id: 'projet-note-garder' }))]),
        C.brique('Ses agents', [p.agents.length ? C.lignes(p.agents.map(function (a) { return C.ligne({ titre: a.nom, detail: a.role, cle: 'pagent ' + a.nom, fin: C.bouton('Ouvrir', function () { E.lire().then(function () { var x = E.v && E.v.agents.find(function (y) { return y.nom === a.nom; }); if (x) C.ouvrirAgent(x.nom); }); }, { cls: 'petit', dit: 'Ouvrir ' + a.nom }) }); })) : h('p', { class: 'vide', text: 'Aucun agent.' }), C.discret('Un agent d’ici ne lit que ce projet.'), C.barre(C.bouton('Créer un agent pour ce projet', function () { C.nouvelAgent({ projet: p.nom }); }, { id: 'projet-agent' }))])),
        h('div', { class: 'pile' }, C.brique('À quoi il sert', h('form', { class: 'pile', onsubmit: function (e) { e.preventDefault(); ordre('but', { quoi: 'but', id: p.id, but: ui.but.v }, { ok: 'Gardé.' }); } }, C.champ('En une ou deux phrases', C.saisie(ui.but, 'v', { id: 'projet-but-v', lignes: 3, max: 600 })), C.barre(C.bouton('Garder', null, { envoi: true, cle: 'but', id: 'projet-but-garder' })))),
          C.brique('Son widget', [C.dit(pose ? 'Il est sur l’accueil. Un clic l’agrandit.' : 'Pose-le sur l’accueil : ses tâches et ses notes à portée de main.'), C.barre(pose ? C.bouton('Ouvrir sa page', function () { J.naviguer('#a-' + idApp(p)); }, { id: 'projet-app' }) : C.bouton('Poser sur l’accueil', function () { poserApp(p); C.redessiner(); }, { cls: 'plein', id: 'projet-poser' }))]),
          C.brique('Supprimer ce projet', [C.discret('Ses réglages, son widget et ses agents partent. Ses notes restent dans ton dossier de notes.'), C.barre(C.confirme('Supprimer', 'Oui, supprimer', function () { ordre('oublier', { quoi: 'oublier', id: p.id }, { ok: p.nom + ' est supprimé.' }).then(function (r) { if (r) { oublierApp(p); J.sauver(); ui.p = null; C.redessiner(); } }); }, { cle: 'oublier', id: 'projet-supprimer' }))]))));
  }

  /* ---------------- La mini-app Atelier ---------------- */
  function o(id, nom, module) { return { id: id, nom: nom, module: module }; }
  C.fiche({ id: 'atelier', nom: 'Atelier', question: 'Qu’est-ce que je fabrique ?', entree: true, app: { onglets: [o('projets', 'Projets', 'coque-projets'), o('widgets', 'Widgets', 'coque-widgets'), o('routines', 'Routines', 'coque-routines'), o('outils', 'Outils extérieurs', 'coque-mcp'), o('catalogue', 'Catalogue', 'coque-briques'), o('systeme', 'Mon système', 'coque-systeme')] } });
  C.aide('atelier/projets', 'Un projet a ses notes, ses agents et son widget. Rien ne passe d’un projet à l’autre.', 'Donne-lui un nom et dis à quoi il sert.', ['Supprimer un projet ne supprime pas ses notes.'], ['crée un projet Vente en ligne', 'ouvre Projets']);
})();
