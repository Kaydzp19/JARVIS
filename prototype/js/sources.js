/* =====================================================================
   JARVIS · Les sources (V5) : les données qu'une brique peut montrer
   ---------------------------------------------------------------------
   Une fiche cite une source par son nom (« revisions.controle »). Ici : comment la lire.
   J.sources[nom] = { nom, app, mots, formes, lire(api, fiche, brique) }
     nom    : son nom en clair (l'agent d'entretien le dit dans l'aperçu) ;
     app    : la mini-app d'où elle vient ;
     mots   : les mots qui la désignent dans une phrase (sans accents) ;
     formes : les briques qui savent la montrer ;
     lire   : renvoie la donnée (formes simples décrites dans js/briques.js).
   Les données d'un projet n'ont pas de source nommée : elles restent dans sa fiche (projets étanches).
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS;
  function jours(api, j) { return Math.round((api.versJour(j) - api.versJour(api.auj())) / 86400000); }
  function dans(n) { return n < 0 ? 'en retard' : n === 0 ? 'aujourd’hui' : n === 1 ? 'demain' : 'dans ' + n + ' jours'; }
  J.dansJours = dans;
  function maintenant() { var x = new Date(); return (x.getHours() < 10 ? '0' : '') + x.getHours() + ':' + (x.getMinutes() < 10 ? '0' : '') + x.getMinutes(); }
  function duJour(api, j) { return api.d.taches.filter(function (t) { return t.jour === j; }).sort(function (a, b) { return (a.heure || '99') < (b.heure || '99') ? -1 : 1; }); }
  /* La suite : la prochaine tâche à l'heure, sinon la prochaine sans heure, sinon demain */
  function suite(api) {
    var a = duJour(api, api.auj()).filter(function (t) { return !t.faite; }), m = maintenant();
    var t = a.find(function (x) { return x.heure && x.heure >= m; }) || a.find(function (x) { return !x.heure; });
    if (t) return { t: t, quand: t.heure || 'À faire', reste: a.length };
    t = duJour(api, api.auj(1)).filter(function (x) { return !x.faite; })[0];
    return t ? { t: t, quand: 'Demain' + (t.heure ? ' ' + t.heure : ''), reste: a.length } : { t: null, reste: a.length };
  }
  function controles(api) { if (J.preparerRevisions) J.preparerRevisions(api); return (api.d.controles || []).filter(function (c) { return jours(api, c.jour) >= 0; }).sort(function (a, b) { return a.jour < b.jour ? -1 : 1; }); }
  function entrees(api, n) { var t = Date.now() - n * 86400000; return api.d.notes.filter(function (x) { return (x.cree || x.modifie) > t; }).sort(function (a, b) { return b.cree - a.cree; }); }
  function parJour(api, n, fn) { var p = []; for (var i = n - 1; i >= 0; i--) { var j = api.auj(-i); p.push({ nom: 'DLMMJVS'[api.versJour(j).getDay()], texte: api.jourMoyen(j), v: fn(j) }); } return p; }
  function nouvelles(api) { return api.d.sources.filter(function (s) { return !s.lu; }).sort(function (a, b) { return b.t - a.t; }); }
  function idees(api) { return api.d.nuit.idees.filter(function (i) { return i.sort === 'nouvelle'; }); }
  function bilans(api) { var a = api.auj(), l = api.d.carnet.filter(function (b) { return b.jour === a; }); return { matin: l.some(function (b) { return b.moment === 'matin'; }), soir: l.some(function (b) { return b.moment === 'soir'; }) }; }
  function domaines(api) { return api.d.objectifs.map(function (x) { var s = J.scoresObjectif(x); return { nom: J.nomObjectif(x), court: x.nom, v: Math.round(s.actuel), gain: Math.round(s.actuel - s.depart), cible: Math.round(s.cible) }; }); }
  function agents() { var e = J.scenarios ? J.scenarios.etatAgents() : {}; return (J.equipeAgents ? J.equipeAgents() : []).map(function (a) { return { id: a.id, nom: a.nom, service: a.service.nom, etat: e[a.id] || 'repos' }; }); }
  J.outilsSources = { suite: suite, duJour: duJour, controles: controles, entrees: entrees, nouvelles: nouvelles, idees: idees, bilans: bilans, domaines: domaines, agents: agents, jours: jours, maintenant: maintenant };

  function S(id, nom, mots, formes, lire) { J.sources[id] = { id: id, nom: nom, app: id.split('.')[0], mots: mots, formes: formes, lire: lire }; }
  J.sources = {};

  /* --- Journée --- */
  S('journee.suite', 'la prochaine chose à faire', ['suite', 'prochaine tache', 'prochain rendez'], ['chiffre'], function (api) {
    var s = suite(api); return s.t ? { valeur: s.quand, texte: s.t.titre } : { valeur: 'Libre', texte: 'Rien de prévu', rien: true };
  });
  S('journee.reste', 'les tâches qui restent aujourd’hui', ['tache', 'taches', 'a faire', 'reste'], ['chiffre', 'jauge', 'anneau'], function (api) {
    var l = duJour(api, api.auj()), f = l.filter(function (t) { return t.faite; }).length; return { valeur: l.length - f, unite: 'à faire', max: l.length, texte: f + ' sur ' + l.length + ' faites' };
  });
  S('journee.taches', 'les tâches du jour', ['tache', 'taches', 'liste du jour'], ['cases', 'liste'], function (api) {
    return { lignes: duJour(api, api.auj()).map(function (t) { return { id: t.id, texte: t.titre, detail: t.heure, faite: t.faite, t: t, attention: !t.faite && t.heure && t.heure < maintenant() }; }), invite: 'Ajouter une tâche',
      cocher: function (x) { x.t.faite = !x.t.faite; api.journal('tâche', (x.t.faite ? 'Tâche faite : ' : 'Tâche à refaire : ') + x.t.titre); api.rafraichir(); }, retirer: function (x) { api.d.taches = api.d.taches.filter(function (t) { return t !== x.t; }); api.rafraichir(); }, ajouter: function (v) { api.creerTache(J.lireTache(v)); api.rafraichir(); } };
  });
  S('journee.ensuite', 'les jours suivants', ['demain', 'semaine', 'suivants'], ['liste'], function (api) {
    return { lignes: api.d.taches.filter(function (t) { return t.jour > api.auj() && !t.faite; }).sort(function (a, b) { return a.jour + a.heure < b.jour + b.heure ? -1 : 1; }).slice(0, 6).map(function (t) { return { texte: t.titre, detail: jours(api, t.jour) === 1 ? 'Demain' : api.jourMoyen(t.jour), valeur: t.heure }; }), vide: 'Rien de prévu ensuite.' };
  });
  S('journee.meteo', 'la météo', ['meteo', 'temps', 'temperature', 'pluie'], ['barres', 'courbe', 'chiffre'], function (api) {
    var m = api.d.meteo; if (!m || !m.jours.length) return { points: [], vide: 'Pas de météo.' };
    var hh = new Date().getHours(), x = m.heures[hh] || m.heures[0];
    return { valeur: x.temp + '°', texte: m.jours[0].ciel + ', ' + m.jours[0].min + '° à ' + m.jours[0].max + '°', unite: '°', actuel: 0, points: m.jours.map(function (j, i) { return { nom: i ? 'DLMMJVS'[api.versJour(j.jour).getDay()] : 'Auj.', texte: j.ciel + ', ' + api.jourMoyen(j.jour), v: j.max }; }) };
  });
  S('journee.minuteurs', 'les minuteurs et rappels', ['minuteur', 'rappel', 'chrono'], ['liste'], function (api) {
    return { lignes: api.d.minuteurs.slice().sort(function (a, b) { return a.fin - b.fin; }).map(function (m) { return { texte: m.texte || 'Minuteur', detail: m.type === 'rappel' ? 'Rappel' : 'Minuteur', valeur: api.heure(m.fin), aller: '#w-minuteurs' }; }), vide: 'Aucun minuteur.' };
  });
  /* --- Forme --- */
  S('forme.jour', 'la séance conseillée', ['seance', 'quoi faire', 'conseil', 'sport'], ['chiffre'], function () { var c = J.forme.conseil(); return { valeur: c.titre, texte: c.detail }; });
  S('forme.score', 'le score de forme', ['score', 'forme', 'etat'], ['chiffre', 'jauge', 'anneau'], function () { var s = J.forme.score(), c = J.forme.conseil(); return { valeur: s ? s.score : null, unite: 'sur 100', max: 100, texte: c.titre + (c.faite ? ' : ' + c.detail : ', ' + c.detail), rien: !s }; });
  S('forme.semaine', 'les minutes de sport des 7 derniers jours', ['minutes', '7 jours', 'semaine de sport'], ['barres', 'courbe'], function () { return { points: J.forme.septJours(), unite: 'min' }; });
  S('forme.sommeil', 'le sommeil', ['sommeil', 'nuits', 'dormi'], ['barres', 'courbe', 'chiffre'], function (api) {
    var p = parJour(api, 7, function (j) { return (api.d.forme[j] || {}).sommeil || 0; }); return { points: p, unite: 'h', cible: 8, valeur: p[6].v, texte: 'La nuit dernière' };
  });
  S('forme.seances', 'les jours de sport', ['jours de sport', 'calendrier de sport'], ['calendrier'], function (api) { var js = {}; api.d.sport.forEach(function (s) { js[s.jour] = s.type; }); return { jours: js, vers: 'avant' }; });
  /* --- Contrôle --- */
  S('controle.attente', 'ce qui attend ton accord', ['valider', 'accord', 'attente'], ['chiffre'], function (api) {
    var l = api.d.aValider, i = l.filter(function (x) { return x.irreversible; }).length; return { valeur: l.length, unite: l.length > 1 ? 'demandes' : 'demande', attention: i > 0, texte: l.length ? l[0].quoi : 'Rien ne t’attend', rien: !l.length };
  });
  S('controle.demandes', 'les demandes des agents', ['demandes'], ['liste'], function (api) { return { lignes: api.d.aValider.map(function (x) { return { texte: x.quoi, detail: x.agent + (x.irreversible ? ', définitif' : ''), attention: x.irreversible, aller: '#w-avalider' }; }), vide: 'Rien ne t’attend.' }; });
  S('controle.journal', 'les dernières actions', ['journal', 'actions'], ['liste'], function (api) { return { lignes: api.d.journal.slice(-30).reverse().map(function (x) { return { texte: x.texte, valeur: api.heure(x.t) }; }), vide: 'Aucune action.' }; });
  /* --- Nuit --- */
  S('nuit.idee', 'l’idée du matin', ['idee', 'idees'], ['chiffre'], function (api) { var l = idees(api); return { valeur: l.length, unite: l.length > 1 ? 'idées' : 'idée', texte: l.length ? l[0].titre : 'Aucune idée ce matin', rien: !l.length }; });
  S('nuit.idees', 'les idées à garder ou non', ['idees'], ['liste'], function (api) { return { lignes: idees(api).map(function (i) { return { texte: i.titre, detail: i.texte, aller: '#a-nuit' }; }), vide: 'Aucune idée ce matin.' }; });
  S('nuit.notes', 'les notes étudiées chaque nuit', ['notes etudiees', 'nuits de travail'], ['barres', 'courbe'], function (api) { return { unite: 'notes', points: api.d.nuit.nuits.slice().reverse().map(function (n) { return { nom: 'DLMMJVS'[api.versJour(n.jour).getDay()], texte: api.jourMoyen(n.jour), v: n.etudiees }; }) }; });
  /* --- Carnet --- */
  S('carnet.bilan', 'le bilan du jour', ['bilan', 'carnet'], ['chiffre', 'jauge', 'anneau'], function (api) { var b = bilans(api), n = (b.matin ? 1 : 0) + (b.soir ? 1 : 0); return { valeur: n + '/2', max: 2, unite: n > 1 ? 'bilans' : 'bilan', texte: b.soir ? 'Journée bouclée' : b.matin ? 'Bilan du soir à faire' : 'Bilan du matin à faire' }; });
  S('carnet.scores', 'la note de chaque journée', ['note de la journee', 'scores'], ['barres', 'courbe'], function (api) { return { unite: 'sur 10', max: 10, points: parJour(api, 7, function (j) { var b = api.d.carnet.find(function (x) { return x.jour === j && x.moment === 'soir'; }); return b ? b.score : 0; }) }; });
  /* --- Maxxing --- */
  S('maxxing.moyenne', 'la moyenne des domaines', ['moyenne', 'progression', 'objectif', 'objectifs'], ['chiffre', 'jauge', 'anneau'], function (api) {
    var l = domaines(api); if (!l.length) return { valeur: 0, texte: 'Aucun domaine', rien: true };
    var g = l.slice().sort(function (a, b) { return b.gain - a.gain; })[0]; return { valeur: Math.round(l.reduce(function (a, x) { return a + x.v; }, 0) / l.length), unite: 'sur 100', max: 100, texte: 'Le plus en avance : ' + g.nom };
  });
  S('maxxing.domaines', 'les points gagnés par domaine', ['domaines', 'domaine'], ['barres', 'liste'], function (api) { var l = domaines(api); return { unite: 'sur 100', points: l.map(function (x) { return { nom: x.court.slice(0, 5), texte: x.nom, v: x.v }; }), lignes: l.map(function (x) { return { texte: x.nom, valeur: x.v + ' → ' + x.cible, aller: '#a-maxxing' }; }) }; });
  /* --- Révisions --- */
  S('revisions.controle', 'les jours avant le contrôle', ['controle', 'controles', 'jours avant', 'examen'], ['chiffre', 'anneau'], function (api) {
    var c = controles(api)[0]; if (!c) return { valeur: 0, unite: 'contrôle', texte: 'Aucun contrôle prévu', rien: true };
    var n = jours(api, c.jour); return { valeur: n, max: 14, unite: n > 1 ? 'jours' : 'jour', texte: 'Contrôle : ' + c.matiere, attention: n <= 1 };
  });
  S('revisions.calendrier', 'le calendrier des contrôles', ['calendrier', 'dates'], ['calendrier'], function (api) { var js = {}, al = {}; (api.d.seancesRevision || []).forEach(function (s) { js[s.jour] = 'réviser ' + s.matiere; }); controles(api).forEach(function (c, i) { js[c.jour] = 'contrôle : ' + c.matiere; if (!i) al[c.jour] = 1; }); return { jours: js, alerte: al, vers: 'apres' }; });
  S('revisions.maitrise', 'la maîtrise par matière', ['maitrise', 'matiere', 'matieres'], ['barres'], function () { return { unite: '%', actuel: -1, points: J.revisionsOutils.MATIERES.map(function (m) { return { nom: m[0].slice(0, 5) + '.', texte: m[0], v: m[1], attention: m[1] < 60 }; }) }; });
  S('revisions.afaire', 'les révisions à faire', ['reviser', 'revisions', 'a reviser'], ['cases', 'liste'], function (api) {
    return { lignes: J.revisionsOutils.aVenir(api).map(function (r) { return { id: r.id, texte: r.sujet, detail: r.matiere + ', ' + J.revisionsOutils.dans(api, r.jour), r: r, faite: false }; }), vide: 'Rien à réviser.', cocher: function (x) { x.r.faite = true; api.journal('révision', 'Révision faite : ' + x.r.matiere); api.rafraichir(); } };
  });
  S('revisions.controles', 'les prochains contrôles', ['controles'], ['liste'], function (api) { return { lignes: controles(api).map(function (c) { var n = jours(api, c.jour); return { texte: c.matiere, detail: c.chapitres.join(', '), valeur: n ? 'J−' + n : 'auj.', attention: n <= 1 }; }), vide: 'Aucun contrôle.' }; });
  /* --- Entreprise --- */
  S('entreprise.travail', 'les agents au travail', ['agent', 'agents', 'travaille'], ['chiffre'], function () { var l = agents(), n = l.filter(function (a) { return a.etat === 'travail' || a.etat === 'attente'; }).length; return { valeur: n, unite: n > 1 ? 'au travail' : 'au travail', texte: n ? l.filter(function (a) { return a.etat !== 'repos' && a.etat !== 'fini'; }).slice(0, 2).map(function (a) { return a.nom; }).join(', ') : l.length + ' agents au repos' }; });
  S('entreprise.projets', 'tes projets', ['projets'], ['liste'], function (api) { return { lignes: api.d.projets.map(function (p) { var a = J.avancement(p); return { texte: p.nom, detail: a.suite, valeur: a.pct + ' %', aller: '#a-' + p.id }; }), vide: 'Écris « crée un projet » suivi de son nom.' }; });
  S('entreprise.depense', 'le coût de l’IA', ['depense ia', 'cout'], ['barres', 'courbe', 'chiffre'], function (api) { var l = api.d.depense.slice(-7), t = api.d.depense.reduce(function (a, x) { return a + x.euros; }, 0); return { valeur: Math.round(t * 100) / 100, texte: 'En 30 jours', unite: '€', points: l.map(function (x) { return { nom: 'DLMMJVS'[api.versJour(x.jour).getDay()], texte: api.jourMoyen(x.jour), v: x.euros }; }) }; });
  /* --- Veille --- */
  S('veille.nouveau', 'les nouveautés de la veille', ['nouveau', 'nouveautes', 'veille'], ['chiffre'], function (api) { var l = nouvelles(api); return { valeur: l.length, unite: l.length > 1 ? 'nouveautés' : 'nouveauté', texte: l.length ? l[0].titre : 'Tout est lu', rien: !l.length }; });
  S('veille.sources', 'les posts X et les vidéos enregistrés', ['x', 'youtube', 'video', 'videos', 'posts'], ['liste'], function (api) { return { lignes: api.d.sources.slice().sort(function (a, b) { return b.t - a.t; }).map(function (s) { return { texte: s.titre, detail: (s.type === 'video' ? 'Vidéo, ' + s.minutes + ' min' : 'Post X') + ', ' + s.auteur, aller: '#a-veille/sources' }; }), vide: 'Aucune source.' }; });
  /* --- Mails --- */
  S('mails.urgent', 'les mails importants', ['mail', 'mails', 'urgent', 'important'], ['chiffre'], function (api) { var l = api.d.mails.filter(function (m) { return m.important && !m.lu; }).sort(function (a, b) { return b.t - a.t; }); return { valeur: l.length, unite: l.length > 1 ? 'importants' : 'important', texte: l.length ? l[0].sujet : 'Rien d’urgent', rien: !l.length }; });
  S('mails.liste', 'les mails non lus', ['non lus'], ['liste'], function (api) { return { lignes: api.d.mails.filter(function (m) { return !m.lu; }).sort(function (a, b) { return b.t - a.t; }).map(function (m) { return { texte: m.sujet, detail: m.de, valeur: api.heure(m.t), attention: m.important, aller: '#a-mails' }; }), vide: 'Tout est lu.' }; });
  /* --- Trading --- */
  S('trading.regles', 'les règles tenues', ['regle', 'regles', 'risque'], ['chiffre', 'jauge', 'anneau'], function (api) { var r = J.tradingRegles(), ok = r.filter(function (x) { return x.ok; }).length; return { valeur: ok + '/3', max: 3, unite: 'règles', attention: ok < 3, texte: ok === 3 ? 'Toutes tenues ce mois-ci' : 'Une règle a cédé', rien: !api.d.trading.trades.length }; });
  S('trading.capital', 'le capital en papier', ['capital', 'argent papier', 'trading'], ['courbe', 'chiffre'], function () { var p = J.tradingCapital(); return { points: p, unite: '€', valeur: p[p.length - 1].v, texte: 'Argent fictif' }; });
  /* --- Machine --- */
  S('machine.etat', 'l’état du PC', ['pc', 'machine', 'ordinateur', 'temperature du pc'], ['chiffre'], function () { var m = J.simulationMachine(), chaud = m.temp >= 75, dur = m.charge > 90; return { valeur: chaud ? 'Chaud' : dur ? 'Chargé' : 'Bien', attention: chaud || dur, texte: 'Carte graphique à ' + m.temp + '\u00a0°C', direct: true }; });
  S('machine.charges', 'la charge du PC', ['charge', 'processeur', 'memoire vive', 'disque'], ['barres'], function () { var m = J.simulationMachine(); return { unite: '%', actuel: -1, max: 100, points: [{ nom: 'CPU', texte: 'Processeur', v: m.cpu }, { nom: 'GPU', texte: 'Carte graphique', v: m.charge }, { nom: 'RAM', texte: 'Mémoire vive', v: m.ram }, { nom: 'SSD', texte: 'Disque', v: m.disque }], direct: true }; });
  /* --- Mémoire --- */
  S('memoire.entrees', 'ce qui est entré cette semaine', ['entre', 'nouvelles notes', 'notes', 'memoire'], ['chiffre'], function (api) { var l = entrees(api, 7); return { valeur: l.length, unite: l.length > 1 ? 'notes' : 'note', texte: l.length ? 'entrées en 7 jours' : 'Rien de nouveau', rien: !api.d.notes.length }; });
  S('memoire.semaine', 'les notes entrées chaque jour', ['notes par jour'], ['barres', 'courbe'], function (api) { return { unite: 'notes', points: parJour(api, 7, function (j) { return api.d.notes.filter(function (n) { return api.jourDe(n.cree || n.modifie) === j; }).length; }) }; });
  S('memoire.recentes', 'les dernières notes', ['dernieres notes', 'recentes'], ['liste', 'notes'], function (api) { return { lignes: api.d.notes.slice().sort(function (a, b) { return b.modifie - a.modifie; }).slice(0, 12).map(function (n) { return { texte: n.titre, detail: api.nomBranche(n.branche), clic: function () { J.ouvrirNote(n.id); } }; }) }; });

  /* --- Projets : ces trois sources lisent SEULEMENT le projet de la fiche --- */
  function projet(api, f) { return f && api.d.projets.find(function (p) { return p.id === f.id; }); }
  J.avancement = function (p) { var f = p.taches.filter(function (t) { return t.faite; }).length, s = p.taches.find(function (t) { return !t.faite; }); return { faites: f, total: p.taches.length, pct: p.taches.length ? Math.round(f / p.taches.length * 100) : 0, suite: s ? s.titre : p.taches.length ? 'Tout est fait' : 'Rien à faire pour l’instant' }; };
  S('projet.avancement', 'l’avancement du projet', ['avancement', 'ou ca en est'], ['chiffre', 'jauge', 'anneau'], function (api, f) { var p = projet(api, f); if (!p) return {}; var a = J.avancement(p); return { valeur: a.pct, unite: '%', max: 100, texte: a.suite && a.total && a.pct < 100 ? 'Ensuite : ' + a.suite.charAt(0).toLowerCase() + a.suite.slice(1) : a.suite, detail: a.faites + ' sur ' + a.total + ' faites', rien: !a.total }; });
  S('projet.taches', 'ce qu’il reste à faire', ['taches du projet', 'reste a faire'], ['cases', 'liste'], function (api, f) {
    var p = projet(api, f); if (!p) return { lignes: [] };
    return { lignes: p.taches.map(function (t) { return { id: t.id, texte: t.titre, faite: t.faite, t: t }; }).sort(function (a, b) { return a.faite - b.faite; }), invite: 'Ajouter une étape', vide: 'Ajoute la première étape.',
      cocher: function (x) { x.t.faite = !x.t.faite; api.journal('tâche', (x.t.faite ? 'Tâche faite : ' : 'Tâche à refaire : ') + x.t.titre); api.rafraichir(); }, retirer: function (x) { p.taches = p.taches.filter(function (t) { return t !== x.t; }); api.rafraichir(); }, ajouter: function (v) { p.taches.push({ id: api.uid(), titre: api.couper(v, 120), faite: false }); api.rafraichir(); } };
  });
  S('projet.notes', 'les notes du projet', ['notes du projet'], ['notes', 'liste'], function (api, f) {
    var p = projet(api, f); if (!p) return { lignes: [] };
    return { lignes: api.d.notes.filter(function (n) { return api.projetDeBranche(n.branche) === p.id; }).sort(function (a, b) { return b.modifie - a.modifie; }).map(function (n) { return { texte: n.titre, detail: api.jourMoyen(api.jourDe(n.modifie)), clic: function () { J.ouvrirNote(n.id); } }; }), ajouter: function (v) { J.noteDansBranche(p.branche, v); } };
  });
})();
