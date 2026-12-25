/* =====================================================================
   JARVIS · Les fiches (V5) : chaque widget et sa mini-app, décrits par des DONNÉES
   ---------------------------------------------------------------------
   Une fiche = { id, nom, question, zone, widget, app }. Aucun code dedans : c'est ce qu'une
   vraie IA remplira plus tard. Format complet : docs/FICHES.md.
   Rangement (d.v5) :
     accueil   : [{ id, taille: 'petit' | 'moyen' | 'grand', cote }] dans l'ordre des places
     fiches    : { id: fiche } (les fiches changées ou créées ; les autres viennent d'ici)
     corbeille : [{ t, type: 'projet' | 'widget', … }] ce qui a été supprimé, à remettre
     retires   : [ids] le dernier retiré à la fin (« remets-la »)
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api;

  function m(id, nom, module) { return { id: id, nom: nom, module: module || id }; }              // un onglet = une page de module
  function o(id, nom, briques) { return { id: id, nom: nom, briques: briques }; }                 // un onglet = des briques
  function g(id, nom, sous) { return { id: id, nom: nom, sous: sous }; }                          // un onglet rare = plusieurs modules, un choix en haut
  function b(id, type, titre, source, plus) { return Object.assign({ id: id, type: type, titre: titre, source: source }, plus || {}); }

  /* ---------------- Les 13 mini-apps de départ ---------------- */
  var DEPART = [
    { id: 'journee', nom: 'Journée', question: 'C’est quoi la suite ?', zone: 'Projets',
      widget: { chiffre: 'journee.suite', moyen: { type: 'dessin', dessin: 'journee.ligne' }, grand: [{ type: 'dessin', dessin: 'journee.ligne', part: 1 }, { type: 'liste', source: 'journee.taches', part: 2, attente: 'suite' }, { type: 'bandeau', source: 'journee.meteo' }] },
      app: { onglets: [o('jour', 'Aujourd’hui', [b('j-ligne', 'dessin', null, null, { dessin: 'journee.ligne', hauteur: 84, largeur: 3 }), b('j-taches', 'cases', 'Aujourd’hui', 'journee.taches'), b('j-ensuite', 'liste', 'Ensuite', 'journee.ensuite'), b('j-meteo', 'barres', 'Météo', 'journee.meteo', { hauteur: 150 }), b('j-minuteurs', 'liste', 'Minuteurs et rappels', 'journee.minuteurs')]),
        m('taches', 'Tâches'), m('minuteurs', 'Minuteurs'), m('meteo', 'Météo'), m('carte', 'Carte'), m('brief', 'Réveil')] } },
    { id: 'forme', nom: 'Forme', question: 'Je fais quoi aujourd’hui ?', zone: 'Santé',
      widget: { chiffre: 'forme.score', petit: 'forme.score', moyen: { type: 'barres', source: 'forme.semaine' }, grand: [{ type: 'dessin', dessin: 'forme.accueil' }] },
      app: { onglets: [m('jour', 'Aujourd’hui', 'forme-jour'), m('corps', 'Corps', 'forme-corps'), m('progres', 'Progrès', 'forme-progres'), m('seances', 'Séances', 'forme-seances')] } },
    { id: 'controle', nom: 'Contrôle', question: 'Qu’est-ce qui m’attend ?',
      widget: { chiffre: 'controle.attente', moyen: { type: 'liste', source: 'controle.demandes', max: 2 }, grand: [{ type: 'liste', source: 'controle.demandes' }] },
      app: { onglets: [m('avalider', 'À valider'), m('journal', 'Journal'), m('changements', 'Changements')] } },
    { id: 'mails', nom: 'Mails', question: 'Quoi d’urgent ?',
      widget: { chiffre: 'mails.urgent', moyen: { type: 'liste', source: 'mails.liste', max: 2 }, grand: [{ type: 'liste', source: 'mails.liste' }] },
      app: { onglets: [m('mails', 'Mails')] } },
    { id: 'revisions', nom: 'Révisions', question: 'Prochain contrôle ?', zone: 'Études',
      widget: { chiffre: 'revisions.controle', moyen: { type: 'calendrier', source: 'revisions.calendrier' }, grand: [{ type: 'calendrier', source: 'revisions.calendrier', part: 3 }, { type: 'liste', source: 'revisions.controles', part: 2 }] },
      app: { onglets: [o('jour', 'Prochain contrôle', [b('r-ctl', 'chiffre', 'Prochain contrôle', 'revisions.controle'), b('r-cal', 'calendrier', 'Les cinq semaines à venir', 'revisions.calendrier', { hauteur: 250 }), b('r-liste', 'liste', 'Contrôles', 'revisions.controles'), b('r-faire', 'cases', 'À réviser', 'revisions.afaire'), b('r-maitrise', 'barres', 'Maîtrise, sur 100', 'revisions.maitrise', { largeur: 2 })]),
        m('seance', 'Réviser', 'revisions-atelier'), m('planning', 'Planning', 'revisions')] } },
    { id: 'nuit', nom: 'Nuit', question: 'Quelle idée ce matin ?', zone: 'Idées',
      widget: { chiffre: 'nuit.idee', moyen: { type: 'barres', source: 'nuit.notes' }, grand: [{ type: 'liste', source: 'nuit.idees', part: 2 }, { type: 'barres', source: 'nuit.notes', part: 1 }] },
      app: { onglets: [m('matin', 'Ce matin', 'nuit'), m('idees', 'Mes idées', 'idee'), m('appris', 'J’ai appris', 'appris')] } },
    { id: 'memoire', nom: 'Mémoire', question: 'Qu’est-ce qui est entré ?', zone: 'Lecture',
      widget: { chiffre: 'memoire.entrees', moyen: { type: 'dessin', dessin: 'memoire.reseau' }, grand: [{ type: 'dessin', dessin: 'memoire.reseau', part: 3 }, { type: 'liste', source: 'memoire.recentes', part: 2 }] },
      app: { onglets: [m('notes', 'Notes', 'cahier'), m('documents', 'Documents'), m('contexte', 'Contexte'), m('dossier', 'Mon dossier'), { id: 'vues', nom: 'Sphère et vues', aller: '#memoire' }] } },
    { id: 'veille', nom: 'Veille', question: 'Quoi de neuf ?', zone: 'X',
      widget: { chiffre: 'veille.nouveau', moyen: { type: 'dessin', dessin: 'veille.sujets' }, grand: [{ type: 'dessin', dessin: 'veille.sujets', part: 1 }, { type: 'liste', source: 'veille.sources', part: 1 }] },
      app: { onglets: [m('sources', 'Sources'), m('sujets', 'Sujets'), m('articles', 'Articles', 'veille'), m('x', 'Mes posts X', 'x')] } },
    { id: 'carnet', nom: 'Carnet', question: 'Mon bilan est-il fait ?', zone: 'Réflexion',
      widget: { chiffre: 'carnet.bilan', moyen: { type: 'barres', source: 'carnet.scores' }, grand: [{ type: 'barres', source: 'carnet.scores' }] },
      app: { onglets: [m('carnet', 'Bilans'), m('reflexion', 'Réflexion')] } },
    { id: 'maxxing', nom: 'Maxxing', question: 'Où j’avance ?', zone: 'Projets',
      widget: { chiffre: 'maxxing.moyenne', moyen: { type: 'dessin', dessin: 'maxxing.radar' }, grand: [{ type: 'dessin', dessin: 'maxxing.radar' }] },
      app: { onglets: [o('radar', 'Radar', [{ id: 'm-radar', type: 'dessin', titre: 'Aujourd’hui et la cible', dessin: 'maxxing.radar', hauteur: 380, largeur: 2 }, b('m-liste', 'liste', 'Domaines', 'maxxing.domaines')]), m('objectifs', 'Objectifs')] } },
    { id: 'entreprise', nom: 'Entreprise', question: 'Qui travaille ?', zone: 'Projets',
      widget: { chiffre: 'entreprise.travail', moyen: { type: 'dessin', dessin: 'entreprise.agents' }, grand: [{ type: 'dessin', dessin: 'entreprise.agents' }] },
      app: { onglets: [m('direct', 'En direct', 'entreprise'), m('equipe', 'Équipe'), m('projets', 'Projets'), m('atelier', 'Développeur', 'developpeur'), m('images', 'Images'), m('business', 'Business'), m('budget', 'Budget', 'depense')] } },
    { id: 'trading', nom: 'Trading', question: 'Mes règles tiennent-elles ?', zone: 'Argent',
      widget: { chiffre: 'trading.regles', moyen: { type: 'courbe', source: 'trading.capital' }, grand: [{ type: 'courbe', source: 'trading.capital', part: 3 }, { type: 'dessin', dessin: 'trading.regles', part: 2 }] },
      app: { onglets: [m('papier', 'En papier', 'trading')] } },
    { id: 'machine', nom: 'Machine', question: 'Mon PC va-t-il bien ?',
      widget: { chiffre: 'machine.etat', moyen: { type: 'barres', source: 'machine.charges' }, grand: [{ type: 'barres', source: 'machine.charges' }] },
      app: { onglets: [m('etat', 'État', 'machine'), g('pc', 'Détails', [m('systeme', 'Système'), m('ecrans', 'Écrans'), m('energie', 'Énergie')]), g('liens', 'Connexions', [m('connexions', 'Services', 'connecteurs'), m('voix', 'Voix'), m('lancement', 'Autorisations')]), g('entretien', 'Entretien', [m('soins', 'Diagnostic', 'diagnostic'), m('sauvegarde', 'Sauvegarde')]), m('laboratoire', 'Laboratoire')] } }
  ];
  var ACCUEIL = [['journee', 'grand'], ['mails', 'petit'], ['controle', 'petit'], ['revisions', 'moyen'], ['nuit', 'moyen'], ['forme', 'grand'], ['memoire', 'moyen'], ['veille', 'moyen'], ['carnet', 'petit'], ['maxxing', 'petit'], ['entreprise', 'grand'], ['machine', 'moyen'], ['trading', 'moyen']];
  J.fichesDepart = DEPART;

  /* La fiche d'un nouveau projet : trois zones (où ça en est, ce qu'il reste à faire, les notes) */
  J.ficheProjet = function (id, nom, blocs) {
    return { id: id, nom: nom, projet: true, question: 'Où ça en est ?', zone: 'Projets',
      widget: { chiffre: 'projet.avancement', moyen: { type: 'anneau', source: 'projet.avancement' }, grand: [{ type: 'anneau', source: 'projet.avancement', part: 1 }, { type: 'cases', source: 'projet.taches', part: 1, attente: true }] },
      app: { onglets: [o('projet', 'Projet', [b(id + '-etat', 'anneau', 'Où ça en est', 'projet.avancement'), b(id + '-faire', 'cases', 'Ce qu’il reste à faire', 'projet.taches'), b(id + '-notes', 'notes', 'Notes', 'projet.notes')].concat(blocs || []))] } };
  };
  /* Un widget qui suit un nombre (widgets/compteur.js) : sa fiche se déduit de lui */
  function ficheCompteur(c) {
    return { id: 'c-' + c.id, nom: c.titre, question: c.aide || 'Où j’en suis ?', compteur: c.id,
      widget: { chiffre: 'compteur.valeur', moyen: { type: 'barres', source: 'compteur.serie' }, grand: [{ type: 'barres', source: 'compteur.serie' }] }, app: { onglets: [m('suivi', c.titre, 'c-' + c.id)] } };
  }
  function compteur(f) { return api.d.compteurs.find(function (c) { return f && c.id === f.compteur; }); }
  J.sources['compteur.valeur'] = { id: 'compteur.valeur', nom: 'la dernière valeur', app: 'compteur', mots: [], formes: ['chiffre'], lire: function (a, f) { var c = compteur(f), v = c ? c.valeurs : [], x = v[v.length - 1], y = v[v.length - 2]; return x ? { valeur: x.v, unite: c.unite, texte: y ? (x.v >= y.v ? '+' : '−') + api.nombre(Math.abs(x.v - y.v), 2) + ' depuis la dernière fois' : 'Première valeur' } : { valeur: 0, unite: c && c.unite, texte: 'Note la première valeur', rien: true }; } };
  J.sources['compteur.serie'] = { id: 'compteur.serie', nom: 'toutes les valeurs', app: 'compteur', mots: [], formes: ['barres', 'courbe'], lire: function (a, f) { var c = compteur(f); return { unite: c && c.unite, points: c ? c.valeurs.slice(-7).map(function (x) { return { nom: 'DLMMJVS'[new Date(x.t).getDay()], texte: api.jourMoyen(api.jourDe(x.t)), v: x.v }; }) : [] }; } };

  /* ---------------- L'état de l'accueil (créé au premier lancement) ---------------- */
  function etat() {
    var d = api.d;
    if (!d.v5 || !Array.isArray(d.v5.accueil)) {
      d.v5 = { accueil: ACCUEIL.map(function (x) { return { id: x[0], taille: x[1] }; }), fiches: {}, corbeille: [], retires: [] };
      d.projets.forEach(function (p) { d.v5.fiches[p.id] = J.ficheProjet(p.id, p.nom, p.blocs); d.v5.accueil.push({ id: p.id, taille: 'moyen' }); });
      d.compteurs.forEach(function (c) { d.v5.accueil.push({ id: 'c-' + c.id, taille: 'petit' }); });
    }
    return d.v5;
  }
  J.v5 = etat;
  J.fiche = function (id) {
    var v = etat();
    if (v.fiches[id]) return v.fiches[id];
    if (/^c-/.test(id)) { var c = api.d.compteurs.find(function (x) { return 'c-' + x.id === id; }); return c ? ficheCompteur(c) : null; }
    return DEPART.find(function (f) { return f.id === id; }) || null;
  };
  /* Toutes les fiches : départ, puis créées (projets, widgets, compteurs) */
  J.fiches = function () {
    var v = etat(), ids = DEPART.map(function (f) { return f.id; });
    Object.keys(v.fiches).forEach(function (k) { if (ids.indexOf(k) < 0) ids.push(k); });
    api.d.compteurs.forEach(function (c) { if (ids.indexOf('c-' + c.id) < 0) ids.push('c-' + c.id); });
    return ids.map(J.fiche);
  };
  /* Une fiche modifiable : la version de départ est copiée la première fois */
  J.ficheAModifier = function (id) { var v = etat(); if (!v.fiches[id]) v.fiches[id] = JSON.parse(JSON.stringify(J.fiche(id))); return v.fiches[id]; };

  /* ---------------- Les anciennes adresses (#w-sport…) mènent au bon onglet ---------------- */
  var AILLEURS = { sport: 'forme/seances', forme: 'forme/jour', memoire: 'memoire/notes', revisions: 'revisions/jour', idee: 'nuit/idees', veille: 'veille/articles', brief: 'journee/brief', objectifs: 'maxxing/objectifs', entreprise: 'entreprise/direct', machine: 'machine/etat' }, plan = null;
  J.adresseModule = function (id) {
    if (id === 'historique') return 'conversation';
    if (id.slice(0, 2) !== 'w-') return id;
    id = id.slice(2);
    if (/^c-/.test(id)) return 'a-' + id;
    if (!plan) { plan = {}; DEPART.forEach(function (f) { f.app.onglets.forEach(function (y) { (y.sous || [y]).forEach(function (x) { if (x.module && !plan[x.module]) plan[x.module] = f.id + '/' + x.id; }); }); }); }
    return 'a-' + (AILLEURS[id] || plan[id] || id);
  };
  /* Ouvrir une note dans le cahier de la Mémoire, depuis n'importe où */
  J.ouvrirNote = function (id) { J.noteOuverte = id; if (/^a-memoire/.test(J.vue()) && J.cahier) { J.cahier.ouvrir(id); return; } J.naviguer('#a-memoire/notes'); };
  /* Une note écrite d'une phrase, dans un dossier précis */
  J.noteDansBranche = function (branche, texte) {
    var n = api.creerNote({ texte: texte, branche: api.nomBranche(branche) });
    n.branche = branche; n.modifie = Date.now(); api.rafraichir(); return n;
  };
})();
