/* =====================================================================
   LA COQUE · Atelier, première partie : mes agents et mes projets
   ---------------------------------------------------------------------
   Un agent = une fiche que Kayd remplit. Les exemples sont des textes : ils remplissent
   le formulaire, ils ne créent rien. Un projet est étanche : ses agents ne lisent que lui.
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
  function geste(cle, g, x) { return C.agir(cle, 'entreprise_geste', { geste: g }, Object.assign({ relire: ['entreprise', 'libres'] }, x || {})); }

  /* =================================================================
     1. AGENTS
     ================================================================= */
  var OUTILS = { notes: 'Lire les notes utiles', chercher_fichier: 'Chercher un fichier', lire_fichier: 'Lire un fichier', creer_dossier: 'Créer un dossier', creer_fichier: 'Créer un fichier', copier: 'Copier un fichier', deplacer: 'Déplacer un fichier', renommer: 'Renommer un fichier', corbeille: 'Mettre à la corbeille', ouvrir_fichier: 'Ouvrir un fichier', ouvrir_application: 'Ouvrir une application', ouvrir_site: 'Ouvrir un site' };
  var PENSE = 'Il réfléchit…';
  var DROITS = [['demander', 'Me demander avant chaque action'], ['auto', 'Agir seul, sauf pour ce qui est risqué'], ['jamais', 'Répondre seulement, ne rien faire']];
  var ETAPES = [['qui', '1. Qui'], ['avec', '2. Avec quoi'], ['quand', '3. Quand'], ['limites', '4. Ses limites']];
  var EXEMPLES = [
    { nom: 'Chercheur', service: 'Savoir', role: 'Trouve la réponse dans mes notes et dit où il l’a lue.', consignes: 'Cherche dans mes notes. Donne la réponse en 5 lignes au plus, puis le nom des notes utilisées. Si tu ne trouves pas, dis-le.', outils: ['notes', 'chercher_fichier', 'lire_fichier'] },
    { nom: 'Secrétaire', service: 'Quotidien', role: 'Prépare ma journée et range mes papiers dans les bons dossiers.', consignes: 'Fais des listes courtes. Propose un rangement avant de bouger un fichier. Ne supprime rien.', outils: ['notes', 'chercher_fichier', 'creer_dossier', 'deplacer', 'renommer'] },
    { nom: 'Rédacteur', service: 'Écriture', role: 'Écrit des textes clairs à partir de mes idées.', consignes: 'Phrases courtes, mots simples. Garde mon ton. N’invente aucun fait : s’il manque une information, demande-la.', outils: ['notes', 'creer_fichier'] },
    { nom: 'Plume', service: 'Écriture', role: 'Corrige mes textes sans changer ce que je veux dire.', consignes: 'Corrige l’orthographe et la grammaire. Montre le texte corrigé, puis la liste des changements.', outils: ['notes'] }
  ];
  var ui = { a: null, neuf: false, avant: '', etape: 'qui', essai: { nom: '', phrase: '', texte: '', etat: '', source: '' }, double: null, p: null, projet: { nom: '', but: '' }, but: null, note: { titre: '', texte: '' } };
  function vierge(x) {
    return Object.assign({ nom: '', service: '', role: '', consignes: '', outils: ['notes'], notes: [], moteur: 'ia', reglage: 'demander', modele: '', pause: false, embauche: true, projet: '', declencheur: { genre: 'aucun', heure: '08:00', jours: [], dossier: '', texte: '' }, limites: { par_jour: 10, minutes: 5 } }, x ? C.copie(x) : {});
  }
  function editer(a, neuf, etape) { ui.a = vierge(a); ['declencheur', 'limites'].forEach(function (k) { if (!ui.a[k]) ui.a[k] = vierge()[k]; }); if (!ui.a.notes) ui.a.notes = []; ui.neuf = neuf; ui.avant = JSON.stringify(ui.a); ui.etape = etape || 'qui'; ui.essai = { nom: '', phrase: '', texte: '', etat: '', source: '' }; ui.double = null; C.redessiner(); }
  C.nouvelAgent = function (x) { editer(x, true); J.naviguer('#a-atelier/agents'); };
  function quand(d) {
    if (!d || d.genre === 'aucun') return 'Quand je lui demande';
    if (d.genre === 'heure') return 'À ' + d.heure + ', ' + C.jours(d.jours);
    if (d.genre === 'fichier') return 'Quand un fichier arrive dans ' + (d.dossier || '…');
    return 'Quand j’écris « ' + (d.texte || '…') + ' »';
  }
  C.page({ id: 'coque-agents', vue: function () { return ui.a ? ui.etape : ''; }, titre: 'Agents', aide: 'Créer des aides qui ont chacune leur travail.', sources: ['entreprise', 'modeles'], facultatives: ['libres', 'mcp'], dessiner: function (el) {
    if (ui.a) { el.appendChild(formAgent()); return; }
    var l = E.v.agents;
    el.appendChild(h('div', { class: 'etroit' },
      l.length ? C.brique(null, [C.lignes(l.map(rangAgent)), C.barre(C.bouton('Nouvel agent', function () { editer(null, true); }, { cls: 'plein', id: 'agent-neuf' }))])
        : h('div', { class: 'coque-vide' }, h('p', { class: 'grand-titre', text: 'Aucun agent' }), C.dit('Un agent est une aide qui a un seul travail, avec tes consignes et tes limites.'), C.barre(C.bouton('Créer un agent', function () { editer(null, true); }, { cls: 'plein', id: 'agent-neuf' }))),
      C.brique('Partir d’un exemple', [C.discret('Un exemple remplit le formulaire. Tu changes ce que tu veux, et rien n’est créé avant ton accord.'), C.lignes(EXEMPLES.map(function (x) {
        return C.ligne({ titre: x.nom, detail: x.role, cle: 'exemple ' + x.nom, fin: C.bouton('Partir de lui', function () { editer(x, true); }, { cls: 'petit', dit: 'Partir de ' + x.nom }) });
      }))])));
  } });
  function rangAgent(a) {
    var double = ui.double && ui.double.de === a.nom, interne = a.moteur === 'interne';
    return C.ligne({ titre: a.nom, detail: [a.role, quand(a.declencheur) + (a.projet ? ', dans le projet ' + a.projet : '') + (a.pause ? '. Coupé' : '')], cle: 'agent ' + a.nom, eteinte: a.pause, ouverte: double, fin: [
      interne ? null : C.bouton('Ouvrir', function () { editer(a, false); }, { cls: 'petit', dit: 'Ouvrir ' + a.nom }), interne ? null : C.bouton('Dupliquer', function () { ui.double = double ? null : { de: a.nom, nouveau: a.nom + ' 2' }; C.redessiner(); }, { cls: 'petit discret', ouvert: double, dit: 'Dupliquer ' + a.nom }),
      C.bascule(a.nom, !a.pause, function () { geste('pause ' + a.nom, { type: 'couper', nom: a.nom, pause: !a.pause }, { ok: a.nom + (a.pause ? ' reprend.' : ' est coupé.') }); }, { cle: 'pause ' + a.nom })],
      dessous: double ? h('form', { class: 'saisie coque-dessous', onsubmit: function (e) { e.preventDefault(); geste('double', { type: 'dupliquer', nom: a.nom, nouveau: ui.double.nouveau.trim() }, { ok: 'Copie créée.' }).then(function (r) { if (r) { ui.double = null; C.redessiner(); } }); } }, C.saisie(ui.double, 'nouveau', { id: 'agent-double', dit: 'Nom de la copie', max: 40, requis: true }), C.bouton('Créer la copie', null, { envoi: true, cle: 'double' })) : null });
  }
  function changement() { return ui.neuf || JSON.stringify(ui.a) !== ui.avant; }
  function manque(a) {
    if ((a.nom || '').replace(/[^a-zà-ÿ]/gi, '').length < 3) return ['qui', 'Il lui faut un nom d’au moins 3 lettres.'];
    if ((a.role || '').trim().length < 10) return ['qui', 'Écris son travail en une phrase.'];
    if (a.declencheur.genre === 'fichier' && !a.declencheur.dossier.trim()) return ['quand', 'Dis quel dossier il doit surveiller.'];
    if (a.declencheur.genre === 'phrase' && !a.declencheur.texte.trim()) return ['quand', 'Écris la phrase qui l’appelle.'];
    return null;
  }
  function garder() {
    var a = ui.a, m = manque(a); if (m) { ui.etape = m[0]; C.rater(m[1]); return; }
    a.nom = a.nom.trim(); a.service = a.service.trim() || /* langue:non */'Mes agents'/* langue:oui */; a.role = a.role.trim();
    geste('garder', { type: 'enregistrer', agent: a, nouveau: ui.neuf }, { ok: a.nom + ' est prêt.' }).then(function (r) { if (!r) return; ui.neuf = false; ui.avant = JSON.stringify(ui.a); C.redessiner(); });
  }
  function formAgent() {
    var a = ui.a, i = ETAPES.findIndex(function (x) { return x[0] === ui.etape; });
    return h('div', { class: 'etroit' }, C.barre(C.bouton('Tous les agents', function () { ui.a = null; C.redessiner(); }, { cls: 'petit discret', id: 'agent-retour' }), ui.neuf || !changement() ? null : C.discret('Changements pas encore gardés')),
      h('section', { class: 'brique', id: 'agent-form' }, h('h2', { text: ui.neuf ? 'Un nouvel agent' : a.nom }),
        h('div', { class: 'coque-etapes', role: 'tablist' }, ETAPES.map(function (x) { return h('button', { class: 'puce' + (x[0] === ui.etape ? ' choisie' : ''), type: 'button', role: 'tab', 'aria-selected': String(x[0] === ui.etape), 'data-etape': x[0], text: x[1], onclick: function () { ui.etape = x[0]; C.redessiner(); } }); })),
        h('div', { class: 'formulaire' }, { qui: qui, avec: avec, quand: lequand, limites: limites }[ui.etape](a)),
        C.barre(i < 3 ? C.bouton('Suite', function () { ui.etape = ETAPES[i + 1][0]; C.redessiner(); }, { id: 'agent-suite', cls: ui.neuf ? 'plein' : '' }) : null, C.bouton(ui.neuf ? 'Créer cet agent' : 'Garder', garder, { cls: i === 3 || !ui.neuf ? 'plein' : '', cle: 'garder', id: 'agent-garder' }),
          ui.neuf ? null : C.confirme('Supprimer', 'Oui, supprimer', function () { geste('sup', { type: 'supprimer', nom: a.nom }, { ok: a.nom + ' est supprimé.' }).then(function (r) { if (r) { ui.a = null; C.redessiner(); } }); }, { cle: 'sup', id: 'agent-supprimer' }))),
      ui.neuf ? null : essayer(a));
  }
  function qui(a) {
    var nom = C.saisie(a, 'nom', { id: 'agent-nom', max: 40 }); if (!ui.neuf) nom.disabled = true;
    return [C.champ('Son nom', nom, ui.neuf ? null : 'Pour changer de nom, duplique-le.'), C.champ('Son équipe', C.saisie(a, 'service', { id: 'agent-service', max: 40, place: 'Mes agents' })), C.champ('Son travail, en une phrase', C.saisie(a, 'role', { id: 'agent-role', max: 400 }), null, 'large'),
      C.champ('Tes consignes', C.saisie(a, 'consignes', { id: 'agent-consignes', lignes: 5, max: 4000 }), 'Comment il doit s’y prendre, ce qu’il ne doit pas faire. Écris comme tu parles.', 'large')];
  }
  function avec(a) {
    var projets = P.v ? P.v.projets : [], outils = (E.v.outils || []).map(function (o) { return [o, OUTILS[o] || o]; }), l = C.dossiers();
    (T.v || []).filter(function (s) { return s.active; }).forEach(function (s) { s.outils.forEach(function (o) { if (o.droit !== 'jamais') outils.push(['mcp:' + s.id + ':' + o.nom, s.nom + ' : ' + o.nom, api.couper(o.description || '', 90)]); }); });
    a.outils.forEach(function (o) { if (!outils.some(function (x) { return x[0] === o; })) outils.push([o, OUTILS[o] || o, 'N’est plus là']); });
    a.notes.forEach(function (n) { if (l.indexOf(n) < 0) l.push(n); });
    return [C.champ('Son modèle', C.liste(a, 'modele', [['', 'Comme la conversation']].concat(C.modeles.options()), { id: 'agent-modele' }), 'Le privé reste sur ton PC, même avec un modèle en ligne.'),
      C.champ('Son projet', C.liste(a, 'projet', [['', 'Aucun']].concat(projets.map(function (p) { return [p.nom, p.nom]; })), { id: 'agent-projet' }), 'Dans un projet, il ne lit que les notes de ce projet.'),
      h('div', { class: 'champ large' }, h('span', { text: 'Ce qu’il sait faire' }), C.cases(a.outils, outils, { id: 'agent-outil', dit: 'Ce qu’il sait faire' })),
      a.projet || a.outils.indexOf('notes') < 0 ? null : h('div', { class: 'champ large' }, h('span', { text: 'Les dossiers de notes qu’il lit' }), l.length ? C.cases(a.notes, l.map(function (n) { return [n, n]; }), { id: 'agent-dossier', dit: 'Les dossiers de notes qu’il lit' }) : null, h('span', { class: 'champ-aide', text: l.length ? 'Rien de coché : il lit toutes les notes libres.' : 'Aucun dossier de notes pour l’instant.' }))];
  }
  C.champsQuand = function (d, id, genres) {
    return [C.champ('Il se met au travail', C.liste(d, 'genre', genres, { id: id + '-genre' })),
      d.genre === 'heure' ? C.champ('À', C.saisie(d, 'heure', { id: id + '-heure', type: 'time', requis: true })) : null, d.genre === 'heure' ? h('div', { class: 'champ large' }, h('span', { text: 'Quels jours' }), C.choixJours(d, 'jours', id + '-jours'), h('span', { class: 'champ-aide', text: d.jours.length ? 'Choisi : ' + C.jours(d.jours) + '.' : 'Rien de choisi : tous les jours.' })) : null,
      d.genre === 'fichier' ? C.champ('Le dossier à surveiller', C.saisie(d, 'dossier', { id: id + '-dossier', max: 400, place: 'C:\\Users\\…\\Documents', brut: true }), 'Dans l’Explorateur, ouvre le dossier et copie son adresse, en haut.', 'large') : null,
      d.genre === 'phrase' ? C.champ('La phrase', C.saisie(d, 'texte', { id: id + '-texte', max: 120 }), 'Tu l’écris ou tu la dis à JARVIS.', 'large') : null];
  };
  function lequand(a) { return C.champsQuand(a.declencheur, 'agent-quand', [['aucun', 'Quand je lui demande'], ['heure', 'À une heure précise'], ['fichier', 'Quand un fichier arrive'], ['phrase', 'Quand j’écris une phrase']]); }
  function limites(a) {
    return [C.champ('Ses droits', C.liste(a, 'reglage', DROITS, { id: 'agent-droits' }), 'Effacer, payer ou envoyer demande toujours ton accord dans une fenêtre de Windows.', 'large'),
      C.champ('Au plus, par jour', C.saisie(a.limites, 'par_jour', { type: 'number', vide: 0, min: 0, haut: 500, id: 'agent-parjour' }), 'Nombre de fois où il travaille. 0 : pas de limite.'), C.champ('Au plus, à chaque fois', C.saisie(a.limites, 'minutes', { type: 'number', vide: 0, min: 0, haut: 120, id: 'agent-minutes' }), 'En minutes. Après, il s’arrête. 0 : pas de limite.')];
  }
  /* L'essai : la vraie réponse, avec la fiche gardée */
  function essayer(a) {
    var s = ui.essai; if (s.nom !== a.nom) { s.nom = a.nom; s.texte = ''; s.etat = ''; }
    return C.brique('L’essayer', [h('form', { class: 'saisie', onsubmit: function (e) {
      e.preventDefault(); if (!s.phrase.trim()) return; s.texte = ''; s.etat = PENSE; s.source = '';
      var voir = C.calme(function () { var t = document.getElementById('agent-reponse'); if (t) { t.textContent = s.texte || s.etat; } else C.redessiner(); });
      C.agir('essai', 'agent_tester', { nom: a.nom, phrase: s.phrase.trim() }, { suivi: function (m) {
        var x = m.type || m.quoi; if (x === 'debut') s.source = 'Modèle : ' + (m.cle ? C.modeles.nom(m.cle) : m.modele || '') + (m.local === false ? ', en ligne' : ', sur ton PC'); else if (x === 'morceau') s.texte += m.texte; else if (x === 'panne' || x === 'sans_modele') s.etat = m.message; else if (x === 'refus_local') s.etat = m.raison; voir(); } })
        .then(function (r) { if (!r && !s.texte) s.etat = ''; else if (!s.texte && s.etat === PENSE) s.etat = 'Il n’a rien répondu.'; C.redessiner(); });
    } }, C.saisie(s, 'phrase', { id: 'agent-phrase', place: 'Écris-lui une phrase', dit: 'Phrase d’essai', max: 1000, requis: true }), C.bouton('Essayer', null, { envoi: true, cle: 'essai', pendant: 'Il répond…', id: 'agent-essayer' })),
      changement() ? C.discret('Garde d’abord tes changements : l’essai utilise la fiche gardée.') : null,
      s.texte || s.etat ? h('div', { class: 'coque-reponse', id: 'agent-reponse', 'aria-live': 'polite', text: s.texte || s.etat }) : null, s.source ? C.discret(s.source) : null, C.occupe('essai') ? C.barre(C.bouton('Arrêter', C.arreter, { cls: 'discret' })) : null], { id: 'agent-essai' });
  }

  /* =================================================================
     2. PROJETS ÉTANCHES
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
        C.brique('Ses agents', [p.agents.length ? C.lignes(p.agents.map(function (a) { return C.ligne({ titre: a.nom, detail: a.role, cle: 'pagent ' + a.nom, fin: C.bouton('Ouvrir', function () { E.lire().then(function () { var x = E.v && E.v.agents.find(function (y) { return y.nom === a.nom; }); if (x) { editer(x, false); J.naviguer('#a-atelier/agents'); } }); }, { cls: 'petit', dit: 'Ouvrir ' + a.nom }) }); })) : h('p', { class: 'vide', text: 'Aucun agent.' }), C.discret('Un agent d’ici ne lit que ce projet.'), C.barre(C.bouton('Créer un agent pour ce projet', function () { C.nouvelAgent({ projet: p.nom }); }, { id: 'projet-agent' }))])),
        h('div', { class: 'pile' }, C.brique('À quoi il sert', h('form', { class: 'pile', onsubmit: function (e) { e.preventDefault(); ordre('but', { quoi: 'but', id: p.id, but: ui.but.v }, { ok: 'Gardé.' }); } }, C.champ('En une ou deux phrases', C.saisie(ui.but, 'v', { id: 'projet-but-v', lignes: 3, max: 600 })), C.barre(C.bouton('Garder', null, { envoi: true, cle: 'but', id: 'projet-but-garder' })))),
          C.brique('Son widget', [C.dit(pose ? 'Il est sur l’accueil. Un clic l’agrandit.' : 'Pose-le sur l’accueil : ses tâches et ses notes à portée de main.'), C.barre(pose ? C.bouton('Ouvrir sa page', function () { J.naviguer('#a-' + idApp(p)); }, { id: 'projet-app' }) : C.bouton('Poser sur l’accueil', function () { poserApp(p); C.redessiner(); }, { cls: 'plein', id: 'projet-poser' }))]),
          C.brique('Supprimer ce projet', [C.discret('Ses réglages, son widget et ses agents partent. Ses notes restent dans ton dossier de notes.'), C.barre(C.confirme('Supprimer', 'Oui, supprimer', function () { ordre('oublier', { quoi: 'oublier', id: p.id }, { ok: p.nom + ' est supprimé.' }).then(function (r) { if (r) { oublierApp(p); J.sauver(); ui.p = null; C.redessiner(); } }); }, { cle: 'oublier', id: 'projet-supprimer' }))]))));
  }

  /* ---------------- La mini-app Atelier ---------------- */
  function o(id, nom, module) { return { id: id, nom: nom, module: module }; }
  C.fiche({ id: 'atelier', nom: 'Atelier', question: 'Qu’est-ce que je fabrique ?', entree: true, app: { onglets: [o('agents', 'Agents', 'coque-agents'), o('projets', 'Projets', 'coque-projets'), o('widgets', 'Widgets', 'coque-widgets'), o('routines', 'Routines', 'coque-routines'), o('outils', 'Outils extérieurs', 'coque-mcp'), o('catalogue', 'Catalogue', 'coque-briques'), o('systeme', 'Mon système', 'coque-systeme')] } });
  C.aide('atelier/agents', 'Un agent est une aide qui a un seul travail, avec tes consignes et tes limites.', '« Créer un agent » et réponds aux 4 étapes, ou pars d’un exemple.', ['Essaie-le avec une phrase avant de lui faire confiance.', 'Effacer, payer ou envoyer demande toujours ton accord.'], ['ouvre Agents', 'qui travaille ?']);
  C.aide('atelier/projets', 'Un projet a ses notes, ses agents et son widget. Rien ne passe d’un projet à l’autre.', 'Donne-lui un nom et dis à quoi il sert.', ['Supprimer un projet ne supprime pas ses notes.'], ['crée un projet Vente en ligne', 'ouvre Projets']);
})();
