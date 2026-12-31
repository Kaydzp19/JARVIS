/* =====================================================================
   JARVIS · Les fiches (V5) : chaque widget et sa mini-app, décrits par des DONNÉES
   ---------------------------------------------------------------------
   Une fiche = { id, nom, question, brique, zone, widget, app }. Des données, pas de code.
   Rangement (d.v5), vide au premier lancement :
     accueil   : [{ id, taille: 'petit' | 'moyen' | 'grand', cote }] dans l'ordre des places
     fiches    : { id: fiche } (les fiches changées ou créées ; les autres viennent d'ici)
     corbeille : [{ t, type: 'projet' | 'widget', … }] ce qui a été supprimé, à remettre
     retires   : [ids] le dernier retiré à la fin (« remets-la »)
     vues      : [ids] les mini-apps déjà posées une fois sur l'accueil
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api;

  /* Un onglet = une page de module. brique absente : celle de la fiche ; null : toujours ouvert */
  function m(id, nom, module, brique) { var x = { id: id, nom: nom, module: module || id }; if (brique !== undefined) x.brique = brique; return x; }
  function o(id, nom, briques) { return { id: id, nom: nom, briques: briques }; }                 // un onglet = des briques
  function b(id, type, titre, source, plus) { return Object.assign({ id: id, type: type, titre: titre, source: source }, plus || {}); }

  /* ---------------- Les mini-apps ----------------
     brique : ce qui l'allume (une liste : une seule suffit ; '*' : n'importe laquelle). Un onglet peut avoir la sienne.
     toujours : la page s'ouvre même tout éteint, mais sans widget sur l'accueil. quand() : le widget vient aussi dans ce cas. */
  var DEPART = [
    { id: 'journee', nom: 'Journée', question: 'C’est quoi la suite ?', zone: 'Projets', toujours: true, brique: ['meteo'], quand: function () { return api.d.taches.some(function (t) { return !t.faite || t.jour === api.auj(); }) || api.d.minuteurs.length > 0; },
      widget: { chiffre: 'journee.suite', moyen: { type: 'dessin', dessin: 'journee.ligne' }, grand: [{ type: 'dessin', dessin: 'journee.ligne', part: 1 }, { type: 'liste', source: 'journee.taches', part: 2, attente: 'suite' }, { type: 'bandeau', source: 'journee.meteo' }] },
      app: { onglets: [Object.assign(o('jour', 'Aujourd’hui', [b('j-ligne', 'dessin', null, null, { dessin: 'journee.ligne', hauteur: 84, largeur: 3 }), b('j-taches', 'cases', 'Aujourd’hui', 'journee.taches'), b('j-ensuite', 'liste', 'Ensuite', 'journee.ensuite'), b('j-meteo', 'barres', 'Météo', 'journee.meteo', { hauteur: 150 }), b('j-minuteurs', 'liste', 'Minuteurs et rappels', 'journee.minuteurs')]), { brique: null }),
        m('taches', 'Tâches', null, null), m('minuteurs', 'Minuteurs', null, null), m('meteo', 'Météo', null, ['meteo']), m('carte', 'Carte', null, ['meteo'])] } },
    { id: 'forme', nom: 'Forme', question: 'Je fais quoi aujourd’hui ?', zone: 'Santé', brique: ['sante'],
      widget: { chiffre: 'forme.recuperation', moyen: { type: 'barres', source: 'forme.semaine' }, grand: [{ type: 'dessin', dessin: 'forme.accueil' }] },
      app: { onglets: [m('jour', 'Aujourd’hui', 'forme-jour'), m('corps', 'Corps', 'forme-corps'), m('progres', 'Progrès', 'forme-progres'), m('seances', 'Séances', 'forme-seances'), m('sport', 'Analyse', 'sport')] } },
    { id: 'controle', nom: 'Contrôle', question: 'Qu’est-ce qui m’attend ?', toujours: true, brique: '*',
      widget: { chiffre: 'controle.attente', moyen: { type: 'liste', source: 'controle.demandes', max: 2 }, grand: [{ type: 'liste', source: 'controle.demandes' }] },
      app: { onglets: [m('avalider', 'À valider', null, null), m('journal', 'Journal', null, null), m('changements', 'Changements', null, null)] } },
    { id: 'mails', nom: 'Mails', question: 'Quoi d’urgent ?', brique: ['mails'],
      widget: { chiffre: 'mails.urgent', moyen: { type: 'liste', source: 'mails.liste', max: 2 }, grand: [{ type: 'liste', source: 'mails.liste' }] },
      app: { onglets: [m('mails', 'Mails')] } },
    { id: 'revisions', nom: 'Révisions', question: 'Prochain contrôle ?', zone: 'Études', brique: ['revisions'],
      widget: { chiffre: 'revisions.controle', moyen: { type: 'calendrier', source: 'revisions.calendrier' }, grand: [{ type: 'calendrier', source: 'revisions.calendrier', part: 3 }, { type: 'liste', source: 'revisions.controles', part: 2 }] },
      app: { onglets: [o('jour', 'Prochain contrôle', [b('r-ctl', 'chiffre', 'Prochain contrôle', 'revisions.controle'), b('r-cal', 'calendrier', 'Les cinq semaines à venir', 'revisions.calendrier', { hauteur: 250 }), b('r-liste', 'liste', 'Contrôles', 'revisions.controles'), b('r-faire', 'cases', 'À réviser', 'revisions.afaire'), b('r-infos', 'liste', 'À rendre et cours changés', 'revisions.infos', { largeur: 2 })]),
        m('planning', 'Séances et cours', 'revisions')] } },
    { id: 'nuit', nom: 'Pendant ton absence', question: 'Qu’as-tu trouvé ?', zone: 'Idées', brique: ['nuit', 'matin'],
      widget: { chiffre: 'nuit.idee', moyen: { type: 'barres', source: 'nuit.notes' }, grand: [{ type: 'liste', source: 'nuit.idees', part: 2 }, { type: 'barres', source: 'nuit.notes', part: 1 }] },
      app: { onglets: [m('matin', 'Trouvé pour toi', 'nuit', ['nuit', 'matin']), m('idees', 'Mes idées', 'idees'), m('appris', 'J’ai appris', null, ['appris']), m('progression', 'Progression', null, ['entraineur'])] } },
    { id: 'memoire', nom: 'Mémoire', question: 'Qu’est-ce qui a bougé ?', zone: 'Lecture', brique: ['memoire', 'obsidian'],
      widget: { chiffre: 'memoire.entrees', moyen: { type: 'dessin', dessin: 'memoire.reseau' }, grand: [{ type: 'dessin', dessin: 'memoire.reseau', part: 3 }, { type: 'liste', source: 'memoire.recentes', part: 2 }] },
      app: { onglets: [m('notes', 'Notes', 'cahier'), m('documents', 'Documents', null, ['documents', 'youtube']), m('chats', 'Anciens chats', null, ['imports']), m('dossier', 'Mon dossier'), m('fichiers', 'Le coffre', 'memoire'), { id: 'vues', nom: 'Sphère et vues', aller: '#memoire' }] } },
    { id: 'veille', nom: 'Veille', question: 'Quoi de neuf ?', zone: 'X', brique: ['veille', 'x'],
      widget: { chiffre: 'veille.nouveau', moyen: { type: 'dessin', dessin: 'veille.sujets' }, grand: [{ type: 'dessin', dessin: 'veille.sujets', part: 1 }, { type: 'liste', source: 'veille.liste', part: 1 }] },
      app: { onglets: [m('sources', 'Sources'), m('sujets', 'Sujets'), m('articles', 'Articles', 'veille', ['veille']), m('x', 'X', null, ['x']), m('comparer', 'Comparer', 'x-comparer', ['x'])] } },
    { id: 'carnet', nom: 'Carnet', question: 'Mon bilan est-il fait ?', zone: 'Réflexion', brique: ['carnet'],
      widget: { chiffre: 'carnet.bilan', moyen: { type: 'barres', source: 'carnet.humeur' }, grand: [{ type: 'barres', source: 'carnet.humeur' }] },
      app: { onglets: [m('carnet', 'Bilans'), m('reflexion', 'Réflexion', null, ['reflexion'])] } },
    { id: 'maxxing', nom: 'Maxxing', question: 'Où j’avance ?', zone: 'Projets', brique: ['maxxing'],
      widget: { chiffre: 'maxxing.moyenne', moyen: { type: 'dessin', dessin: 'maxxing.radar' }, grand: [{ type: 'dessin', dessin: 'maxxing.radar' }] },
      app: { onglets: [o('radar', 'Radar', [{ id: 'm-radar', type: 'dessin', titre: 'Aujourd’hui et au départ', dessin: 'maxxing.radar', hauteur: 380, largeur: 2 }, b('m-liste', 'liste', 'Domaines', 'maxxing.domaines')]), m('objectifs', 'Objectifs', 'maxxing')] } },
    { id: 'entreprise', nom: 'Entreprise', question: 'Qui travaille ?', zone: 'Projets', toujours: true, brique: ['developpeur', 'business'], quand: function () { return !!J.moteur.v.entreprise && J.moteur.v.entreprise.agents.length > 0; },
      widget: { chiffre: 'entreprise.travail', moyen: { type: 'dessin', dessin: 'entreprise.agents' }, grand: [{ type: 'dessin', dessin: 'entreprise.agents' }] },
      app: { onglets: [m('direct', 'En direct', 'entreprise', null), m('projets', 'Projets', null, null), m('atelier', 'Développeur', 'developpeur', ['developpeur']), m('business', 'Business', null, ['business'])] } },
    { id: 'trading', nom: 'Trading', question: 'Mes règles tiennent-elles ?', zone: 'Argent', brique: ['trading'],
      widget: { chiffre: 'trading.papier', moyen: { type: 'courbe', source: 'trading.capital' }, grand: [{ type: 'courbe', source: 'trading.capital' }] },
      app: { onglets: [m('papier', 'En papier', 'trading')] } },
    { id: 'machine', nom: 'Machine', question: 'Mon PC va-t-il bien ?', toujours: true, brique: ['pc'],
      widget: { chiffre: 'machine.etat', moyen: { type: 'barres', source: 'machine.charges' }, grand: [{ type: 'barres', source: 'machine.charges' }] },
      app: { onglets: [m('etat', 'État', 'systeme'), m('fichiers', 'Fichiers', 'disques', ['disques']), m('voix', 'Voix', null, ['voix']), m('soins', 'Sauvegardes', 'solide', ['sauvegarde', 'maj']), m('diagnostic', 'Diagnostic', null, null), m('laboratoire', 'Laboratoire', null, ['laboratoire'])] } }
  ];
  /* La taille à la première apparition */
  var TAILLE = { journee: 'grand', mails: 'petit', controle: 'petit', revisions: 'moyen', nuit: 'moyen', forme: 'grand', memoire: 'moyen', veille: 'moyen', carnet: 'petit', maxxing: 'petit', entreprise: 'grand', machine: 'moyen', trading: 'moyen', suivis: 'moyen' };
  J.fichesDepart = DEPART;

  /* La fiche d'un nouveau projet : trois zones (où ça en est, ce qu'il reste à faire, les notes) */
  J.ficheProjet = function (id, nom, blocs) {
    return { id: id, nom: nom, projet: true, question: 'Où ça en est ?', zone: 'Projets',
      widget: { chiffre: 'projet.avancement', moyen: { type: 'anneau', source: 'projet.avancement' }, grand: [{ type: 'anneau', source: 'projet.avancement', part: 1 }, { type: 'cases', source: 'projet.taches', part: 1, attente: true }] },
      app: { onglets: [o('projet', 'Projet', [b(id + '-etat', 'anneau', 'Où ça en est', 'projet.avancement'), b(id + '-faire', 'cases', 'Ce qu’il reste à faire', 'projet.taches'), b(id + '-notes', 'notes', 'Notes', 'projet.notes')].concat(blocs || [])), m('documents', 'Documents et agents', 'projet-moteur')] } };
  };
  /* Un widget qui suit un nombre (widgets/compteur.js) : sa fiche se déduit de lui */
  function ficheCompteur(c) {
    return { id: 'c-' + c.id, nom: c.titre, question: c.aide || 'Où j’en suis ?', compteur: c.id,
      widget: { chiffre: 'compteur.valeur', moyen: { type: 'barres', source: 'compteur.serie' }, grand: [{ type: 'barres', source: 'compteur.serie' }] }, app: { onglets: [m('suivi', c.titre, 'c-' + c.id)] } };
  }
  /* Un widget fabriqué par le Développeur, un hologramme épinglé : une carte et une page, sans rien à régler */
  function ficheModule(w) {
    return { id: w.id, nom: w.titre, question: w.aide || 'Ouvrir', module: w.id, brique: w.brique, taille: w.dessin ? 'moyen' : 'petit',
      widget: { chiffre: 'module.carte', moyen: w.dessin ? { type: 'module' } : null, grand: w.dessin ? [{ type: 'module' }] : [] }, app: { onglets: [m('vue', w.titre, w.id)] } };
  }
  J.sources['module.carte'] = { id: 'module.carte', nom: 'sa carte', app: 'module', mots: [], formes: ['chiffre'], lire: function (a, f) { var w = f && api.trouverWidget(f.module), c = w && w.carte ? w.carte(api) : null; return !c ? { valeur: 'Ouvrir' } : c.vide ? { rien: true, texte: c.vide.texte } : { valeur: c.valeur, unite: c.unite, texte: c.ligne }; } };
  /* Retiré par son bouton : sa place part avec lui */
  J.retirerFiche = function (id) { var v = etat(); v.accueil = v.accueil.filter(function (x) { return x.id !== id; }); v.vues = v.vues.filter(function (x) { return x !== id; }); delete v.fiches[id]; };
  function compteur(f) { return api.d.compteurs.find(function (c) { return f && c.id === f.compteur; }); }
  J.sources['compteur.valeur'] = { id: 'compteur.valeur', nom: 'la dernière valeur', app: 'compteur', mots: [], formes: ['chiffre'], lire: function (a, f) { var c = compteur(f), v = c ? c.valeurs : [], x = v[v.length - 1], y = v[v.length - 2]; return x ? { valeur: x.v, unite: c.unite, texte: y ? (x.v >= y.v ? '+' : '−') + api.nombre(Math.abs(x.v - y.v), 2) + ' depuis la dernière fois' : 'Première valeur' } : { valeur: 0, unite: c && c.unite, texte: 'Note la première valeur', rien: true }; } };
  J.sources['compteur.serie'] = { id: 'compteur.serie', nom: 'toutes les valeurs', app: 'compteur', mots: [], formes: ['barres', 'courbe'], lire: function (a, f) { var c = compteur(f); return { unite: c && c.unite, points: c ? c.valeurs.slice(-7).map(function (x) { return { nom: 'DLMMJVS'[new Date(x.t).getDay()], texte: api.jourMoyen(api.jourDe(x.t)), v: x.v }; }) : [] }; } };

  /* ---------------- L'état de l'accueil : vide au premier lancement ---------------- */
  function etat() {
    var d = api.d;
    if (!d.v5 || !Array.isArray(d.v5.accueil)) d.v5 = {};
    ['accueil', 'corbeille', 'retires', 'vues'].forEach(function (k) { if (!Array.isArray(d.v5[k])) d.v5[k] = []; });
    if (!d.v5.fiches || typeof d.v5.fiches !== 'object') d.v5.fiches = {};
    return d.v5;
  }
  /* Une mini-app dont la brique vient de s'allumer se pose sur l'accueil, une seule fois : si Kayd la retire, elle reste retirée.
     Éteinte, elle garde sa place sans être montrée. */
  J.poserFiches = function () {
    var v = etat(), n = v.vues.length;
    J.fiches().forEach(function (f) {
      if (v.vues.indexOf(f.id) >= 0 || !J.widgetPossible(f.id) || !f.widget) return;
      v.vues.push(f.id);
      if (!v.accueil.some(function (x) { return x.id === f.id; })) v.accueil.push({ id: f.id, taille: f.taille || TAILLE[f.id] || (f.projet ? 'moyen' : 'petit') });
    });
    if (v.vues.length !== n) J.sauver();
    return v.vues.length !== n;
  };
  /* Les projets : l'interface suit la liste du moteur (créés ou oubliés ailleurs) */
  function suivreLibres(x) {
    if (!x || (J.apercuEnCours && J.apercuEnCours())) return;
    var d = api.d, v = etat(), l = x.projets.map(function (p) { return p.id; }), change = false;
    x.projets.forEach(function (p) {
      if (v.corbeille.some(function (c) { return c.projet && c.projet.moteur === p.id; })) return;
      var y = d.projets.find(function (q) { return q.moteur === p.id; });
      if (y) { y.but = p.but; return; }
      if (d.projets.some(function (q) { return !q.moteur && api.normal(q.nom) === api.normal(p.nom); })) return; // en train d'être créé (js/entretien.js)
      y = { id: 'p-' + p.id, nom: p.nom, but: p.but, branche: 'b:Projets/' + p.nom, moteur: p.id, taches: [] };
      d.projets.push(y); if (!v.fiches[y.id]) v.fiches[y.id] = J.ficheProjet(y.id, y.nom); change = true;
    });
    d.projets.filter(function (p) { return p.moteur && l.indexOf(p.moteur) < 0; }).forEach(function (p) { d.projets.splice(d.projets.indexOf(p), 1); delete v.fiches[p.id]; v.accueil = v.accueil.filter(function (q) { return q.id !== p.id; }); change = true; });
    v.corbeille = v.corbeille.filter(function (c) { return !c.projet || !c.projet.moteur || l.indexOf(c.projet.moteur) >= 0; }); // oublié ailleurs
    if (change) { J.poserFiches(); J.sauver(); }
  }
  J.moteur.suivre('libres', suivreLibres);
  J.suivreLibres = function () { suivreLibres(J.moteur.v.libres); };
  J.v5 = etat;
  J.fiche = function (id) {
    var v = etat();
    if (v.fiches[id]) return v.fiches[id];
    if (/^(fait|holo)-/.test(id)) { var w = J.widgetsEnPlus().find(function (x) { return x.id === id; }); return w ? ficheModule(w) : null; }
    if (/^c-/.test(id)) { var c = api.d.compteurs.find(function (x) { return 'c-' + x.id === id; }); return c ? ficheCompteur(c) : null; }
    return DEPART.find(function (f) { return f.id === id; }) || null;
  };
  /* Toutes les fiches : départ, puis créées (projets, widgets, compteurs) */
  J.fiches = function () {
    var v = etat(), ids = DEPART.map(function (f) { return f.id; });
    Object.keys(v.fiches).forEach(function (k) { if (ids.indexOf(k) < 0) ids.push(k); });
    api.d.compteurs.forEach(function (c) { if (ids.indexOf('c-' + c.id) < 0) ids.push('c-' + c.id); });
    J.widgetsEnPlus().forEach(function (w) { if (ids.indexOf(w.id) < 0) ids.push(w.id); });
    return ids.map(J.fiche).filter(Boolean);
  };
  /* Une fiche modifiable : la version de départ est copiée la première fois */
  J.ficheAModifier = function (id) { var v = etat(); if (!v.fiches[id]) v.fiches[id] = JSON.parse(JSON.stringify(J.fiche(id))); return v.fiches[id]; };

  /* ---------------- Un système importé (Atelier, Mon système) ----------------
     Il vient peut-être de quelqu'un d'autre : on ne garde que ce que l'interface connaît, en texte et en nombres.
     Rien de ce que Kayd a déjà n'est touché : un identifiant pris est laissé de côté. Renvoie ce qui a été ajouté. */
  var IDENT = /^[a-z0-9][a-z0-9_-]{0,79}$/i, TAILLES = ['petit', 'moyen', 'grand'];
  function objet(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }
  function a(o, k) { return Object.prototype.hasOwnProperty.call(objet(o), k) ? o[k] : undefined; }
  function texte(x, max) { return typeof x === 'string' ? x.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max) : ''; }
  function nombre(x, mini, maxi) { return typeof x === 'number' && isFinite(x) ? Math.max(mini, Math.min(maxi, x)) : undefined; }
  function ident(x) { return typeof x === 'string' && IDENT.test(x) && !(x in {}) ? x : ''; }
  function nomConnu(x, table) { return typeof x === 'string' && Object.prototype.hasOwnProperty.call(table, x) ? x : ''; }
  function sourceSure(x) { return typeof x === 'string' && /^[a-z]+\.[a-z_]+$/i.test(x) ? x : ''; }
  /* Un morceau de fiche : son type doit exister, sa donnée est une source nommée, un dessin connu ou un suivi à la main */
  function briqueSure(x) {
    var type = nomConnu(a(x, 'type'), J.briques) || (a(x, 'type') === 'bandeau' ? 'bandeau' : ''), y = { type: type }, k; if (!type) return null;
    y.id = ident(a(x, 'id')) || 'i-' + api.uid(); while (api.d.suivis[y.id]) y.id = 'i-' + y.id; // jamais les nombres d'un autre widget
    if ((k = texte(a(x, 'titre'), 60))) y.titre = k;
    if (type === 'dessin') { if (!(y.dessin = nomConnu(a(x, 'dessin'), J.dessins))) return null; }
    else if (type === 'bouton') { y.texte = texte(a(x, 'texte'), 60); if (/^#a-[a-z0-9_-]+(\/[a-z0-9_-]+)?$/i.test(a(x, 'aller'))) y.aller = a(x, 'aller'); else return null; } // jamais une phrase toute prête : elle partirait à ta place
    else if (a(x, 'suivi') === true) { y.suivi = true; y.unite = texte(a(x, 'unite'), 12); if (a(x, 'mesure') === 'dernier') y.mesure = 'dernier'; if (a(x, 'libre') === true) y.libre = true; }
    else if (!(y.source = sourceSure(a(x, 'source')))) return null;
    [['max', 1, 1e9], ['hauteur', 60, 600], ['largeur', 1, 2], ['part', 1, 6]].forEach(function (c) { var v = nombre(a(x, c[0]), c[1], c[2]); if (v !== undefined) y[c[0]] = v; });
    return y;
  }
  function plusieurs(x, max) { return (Array.isArray(x) ? x : []).slice(0, max).map(briqueSure).filter(Boolean); }
  function chiffreSur(x) { return typeof x === 'string' ? sourceSure(x) || null : x ? briqueSure(x) : null; }
  /* Seuls les widgets faits à la main voyagent ici : les projets et leurs notes viennent du moteur */
  function ficheSure(id, x) {
    var nom = texte(a(x, 'nom'), 40), w = objet(a(x, 'widget')), l = a(objet(a(x, 'app')), 'onglets'); if (!nom || !ident(id) || a(x, 'projet')) return null;
    var onglets = (Array.isArray(l) ? l : []).slice(0, 6).map(function (o, i) { return { id: ident(a(o, 'id')) || 'o' + i, nom: texte(a(o, 'nom'), 40) || nom, briques: plusieurs(a(o, 'briques'), 12) }; }).filter(function (o) { return o.briques.length; });
    return onglets.length ? { id: id, nom: nom, question: texte(a(x, 'question'), 80) || 'Où j’en suis ?', widget: { chiffre: chiffreSur(a(w, 'chiffre')), moyen: a(w, 'moyen') ? briqueSure(a(w, 'moyen')) : null, grand: plusieurs(a(w, 'grand'), 2) }, app: { onglets: onglets } } : null;
  }
  J.recevoirInterface = function (x) {
    var d = api.d, v = etat(), f = objet(a(x, 'fiches')), places = Array.isArray(a(x, 'accueil')) ? a(x, 'accueil') : [], cs = Array.isArray(a(x, 'compteurs')) ? a(x, 'compteurs') : [], n = { fiches: 0, compteurs: 0 };
    function place(id) { var p = objet(places.find(function (q) { return a(q, 'id') === id; })); return { id: id, taille: TAILLES.indexOf(a(p, 'taille')) >= 0 ? a(p, 'taille') : 'moyen' }; }
    function poser(id) { if (v.vues.indexOf(id) < 0) v.vues.push(id); if (!v.accueil.some(function (q) { return q.id === id; })) v.accueil.push(place(id)); }
    Object.keys(f).slice(0, 100).forEach(function (id) {
      if (!ident(id) || J.fiche(id) || v.corbeille.some(function (c) { return c.id === id; })) return;
      var y = ficheSure(id, f[id]); if (!y) return;
      v.fiches[id] = y; poser(id); n.fiches++;
    });
    cs.slice(0, 100).forEach(function (c) {
      var id = ident(a(c, 'id')), titre = texte(a(c, 'titre'), 40); if (!id || !titre || d.compteurs.some(function (q) { return q.id === id; })) return;
      d.compteurs.push({ id: id, titre: titre, aide: texte(a(c, 'aide'), 80), unite: texte(a(c, 'unite'), 12), valeurs: [] }); poser('c-' + id); n.compteurs++; // les nombres saisis ne voyagent pas
    });
    if (n.fiches || n.compteurs) { J.sauver(); J.toutRafraichir(); }
    return n;
  };

  /* ---------------- Les adresses des modules (#w-sport…) mènent au bon onglet ---------------- */
  var AILLEURS = { forme: 'forme/jour', memoire: 'memoire/notes', idee: 'nuit/idees', veille: 'veille/articles', objectifs: 'maxxing/objectifs', connecteurs: 'connexions', depense: 'modeles', sources: 'veille/sources' };
  J.adresseModule = function (id) {
    if (id === 'historique') return 'conversation';
    if (id.slice(0, 2) !== 'w-') return id;
    id = id.slice(2);
    if (/^[cp]-/.test(id)) return 'a-' + (id.charAt(0) === 'c' ? id : (api.d.projets.find(function (p) { return 'p-' + p.moteur === id; }) || { id: id }).id);
    var plan = {}; DEPART.forEach(function (f) { f.app.onglets.forEach(function (y) { (y.sous || [y]).forEach(function (x) { if (x.module && !plan[x.module]) plan[x.module] = f.id + '/' + x.id; }); }); });
    return 'a-' + (AILLEURS[id] || plan[id] || id);
  };
  /* La page du module est-elle sous les yeux de Kayd ? */
  J.moduleVisible = function (id) { var x = J.appli && J.appli.ici(); return !!x && !!x.onglet && x.onglet.module === id && /^a-/.test(J.vue() || ''); };
  /* Ouvrir une note dans le cahier de la Mémoire, depuis n'importe où */
  J.ouvrirNote = function (id) { J.noteOuverte = id; if (/^a-memoire/.test(J.vue()) && J.cahier) { J.cahier.ouvrir(id); return; } J.naviguer('#a-memoire/notes'); };
  /* Une note d'un projet étanche s'ouvre dans la page de ce projet */
  J.voirNote = function (id) { if (!(J.noteEtanche && J.noteEtanche(id))) J.ouvrirNote(id); };
  /* Une note écrite d'une phrase, dans un dossier précis */
  J.noteDansBranche = function (branche, texte) { return api.enregistrerNote({ texte: texte, branche: branche }).then(function (r) { if (r.etat !== 'fait') J.dire(r.message, 9000); return r; }, function (e) { J.dire(String(e), 9000); }); };
})();
