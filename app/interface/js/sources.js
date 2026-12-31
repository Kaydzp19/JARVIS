/* =====================================================================
   JARVIS · Les sources : les données qu'une brique peut montrer
   ---------------------------------------------------------------------
   Une fiche cite une source par son nom (« revisions.controle »). Ici : comment la lire.
   J.sources[nom] = { nom, app, mots, formes, lire(api, fiche, brique) }
     nom    : son nom en clair (dit dans l'aperçu) ;
     app    : la mini-app d'où elle vient ;
     mots   : les mots qui la désignent dans une phrase (sans accents) ;
     formes : les façons de la montrer ;
     lire   : renvoie la donnée (formes simples décrites dans js/briques.js).
   Tout vient du moteur (J.moteur.v) ou de ce que Kayd a saisi. Une brique éteinte n'a pas de source.
   Les données d'un projet n'ont pas de source nommée : elles restent dans sa fiche (projets étanches).
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, V = J.moteur.v;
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
  function controles(api) { return V.revisions ? V.revisions.controles.filter(function (c) { return jours(api, c.jour) >= 0; }).sort(function (a, b) { return a.jour < b.jour ? -1 : 1; }) : []; }
  /* Les Révisions sont étanches : hors de leur page, seulement une matière et une date. Jamais un titre de cours, une note ni une moyenne. */
  function matiereDe(c) { var x = V.revisions.chapitres.find(function (y) { return y.chemin === c; }); return x ? x.matiere : 'Révisions'; }
  function sorties(api) { var s = V.revisions && V.revisions.sortie; return s ? s.infos.filter(function (i) { return jours(api, i.jour) >= 0; }) : []; }
  function seancesRev() { return V.revisions ? V.revisions.seances.filter(function (s) { return s.etat === 'prevue'; }).sort(function (a, b) { return a.jour < b.jour ? -1 : 1; }) : []; }
  function entrees(api, n) { var t = Date.now() - n * 86400000; return api.d.notes.filter(function (x) { return x.modifie > t; }).sort(function (a, b) { return b.modifie - a.modifie; }); }
  function parJour(api, n, fn) { var p = []; for (var i = n - 1; i >= 0; i--) { var j = api.auj(-i); p.push({ nom: 'DLMMJVS'[api.versJour(j).getDay()], texte: api.jourMoyen(j), v: fn(j) || 0 }); } return p; }
  function ms(t) { return typeof t === 'number' ? t : new Date(t).getTime(); }
  /* Les nouveautés : articles, posts X enregistrés. t = date de l'original. */
  function nouveautes(api) {
    var l = [];
    if (V.monde && V.monde.veille.active) V.monde.veille.nouvelles.forEach(function (n) { l.push({ titre: n.titre, de: n.source, sujet: n.theme || 'Divers', t: n.t, lien: n.lien, resume: n.resume, genre: 'article' }); });
    if (V.x) V.x.posts.forEach(function (p) { if (p.origines.indexOf('signet') >= 0 || p.origines.indexOf('like') >= 0) l.push({ titre: api.couper(p.texte || 'Image ou vidéo', 110), de: '@' + p.compte, sujet: p.theme || 'À classer', t: ms(p.t), lien: p.lien, resume: p.texte, genre: 'post' }); });
    return l.sort(function (a, b) { return b.t - a.t; });
  }
  function nouvelles(api) { return nouveautes(api).filter(function (x) { return Date.now() - x.t < 86400000; }); }
  function idees() { return V.nuit ? V.nuit.idees.filter(function (i) { return i.sort === 'nouvelle'; }) : []; }
  function jourVie(j) { return V.vie && V.vie.jours[j] || {}; }
  function plein(b) { return !!b && Object.keys(b).some(function (k) { return b[k] !== '' && b[k] != null; }); }
  function bilans(api) { var x = jourVie(api.auj()); return { matin: plein(x.matin), soir: plein(x.soir) }; }
  function domaines() { return V.vie ? V.vie.radar.map(function (x) { return { nom: x.nom, court: x.nom, v: Math.round(x.maintenant), gain: Math.round(x.maintenant - x.depart), depart: Math.round(x.depart) }; }) : []; }
  function agents() {
    var e = V.entreprise; if (!e) return [];
    return e.agents.map(function (a) { var l = e.taches.filter(function (t) { return t.agent === a.nom; }); return { id: a.nom, nom: a.nom, service: a.service || 'Équipe', etat: e.actifs[a.nom] ? 'travail' : l.some(function (t) { return t.etat === 'demandee'; }) ? 'attente' : l.some(function (t) { return t.etat === 'a_valider'; }) ? 'fini' : 'repos' }; });
  }
  function urgents() { return V.monde ? V.monde.mails.liste.filter(function (m) { return m.genre === 'urgent' && !m.lu; }).sort(function (a, b) { return b.t - a.t; }) : []; }
  function attente() { return ((V.entreprise || {}).embauches || []).map(function (x) { return { texte: x.change ? 'Un agent à changer' : 'Un agent proposé', detail: x.nom, attention: true, aller: '#a-equipe' }; }).concat((V.a_valider || []).map(function (x) { return { texte: x.action, detail: x.agent, attention: true }; }), (V.propositions || []).map(function (x) { return { texte: 'Une note à changer', detail: x.agent, attention: false }; })); }
  J.outilsSources = { suite: suite, duJour: duJour, controles: controles, seances: seancesRev, sorties: sorties, entrees: entrees, nouvelles: nouvelles, nouveautes: nouveautes, idees: idees, bilans: bilans, domaines: domaines, agents: agents, urgents: urgents, attente: attente, jours: jours, maintenant: maintenant, parJour: parJour, jourVie: jourVie, ms: ms };

  /* La brique d'une source : une liste (une seule suffit), '*' (n'importe laquelle), null (toujours là) */
  var MIENNES = {}, brique = null;
  function S(id, nom, mots, formes, lire) { MIENNES[id] = { id: id, nom: nom, app: id.split('.')[0], mots: mots, formes: formes, lire: lire, brique: brique }; }
  J.filtrerSources = function () { Object.keys(MIENNES).forEach(function (k) { if (J.ouverte(MIENNES[k].brique)) J.sources[k] = MIENNES[k]; else delete J.sources[k]; }); };
  J.sourceEteinte = function (id) { return !J.sources[id] && MIENNES[id] ? MIENNES[id] : null; };
  /* Pour une page chargée plus tard : la dernière place dit la brique (coque-suivis.js) */
  J.ajouterSource = function (id, nom, mots, formes, lire, b) { brique = b === undefined ? null : b; S(id, nom, mots, formes, lire); J.filtrerSources(); };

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
  S('journee.minuteurs', 'les minuteurs et rappels', ['minuteur', 'rappel', 'chrono'], ['liste'], function (api) {
    return { lignes: api.d.minuteurs.slice().sort(function (a, b) { return a.fin - b.fin; }).map(function (m) { return { texte: m.texte || 'Minuteur', detail: m.type === 'rappel' ? 'Rappel' : 'Minuteur', valeur: api.heure(m.fin), aller: '#a-journee/minuteurs' }; }), vide: 'Aucun minuteur.' };
  });
  brique = ['meteo'];
  S('journee.meteo', 'la météo', ['meteo', 'temps', 'temperature', 'pluie'], ['barres', 'courbe', 'chiffre'], function (api) {
    var m = V.monde && V.monde.meteo, x = m && m.active && m.donnees; if (!x) return { points: [], valeur: '–', texte: m && m.active ? 'Lecture en cours' : 'Choisis ta ville', vide: 'Choisis ta ville dans Météo.', rien: true };
    var j = x.jours[0];
    return { valeur: Math.round(x.temp) + '°', texte: J.ciel(x.code) + (j ? ', ' + Math.round(j.min) + '° à ' + Math.round(j.max) + '°' : ''), unite: '°', actuel: 0, points: x.jours.map(function (y, i) { return { nom: i ? 'DLMMJVS'[api.versJour(y.jour).getDay()] : 'Auj.', texte: J.ciel(y.code) + ', ' + api.jourMoyen(y.jour), v: Math.round(y.max) }; }) };
  });
  J.ciel = function (c) { return c === 0 ? 'Ciel clair' : c <= 2 ? 'Peu nuageux' : c === 3 ? 'Couvert' : c <= 48 ? 'Brouillard' : c <= 57 ? 'Bruine' : c <= 67 ? 'Pluie' : c <= 77 ? 'Neige' : c <= 82 ? 'Averses' : c <= 86 ? 'Averses de neige' : 'Orage'; };
  /* --- Forme --- */
  brique = ['sante'];
  var RECUP = { basse: 'Basse', normale: 'Normale', haute: 'Haute' };
  S('forme.recuperation', 'ta récupération', ['recuperation', 'forme', 'etat', 'quoi faire', 'conseil'], ['chiffre'], function () { var v = V.vie, r = v && RECUP[v.recuperation]; return r ? { valeur: r, texte: v.conseil || 'Récupération', attention: v.recuperation === 'basse' } : { valeur: '–', texte: 'Pas encore assez de mesures', rien: true }; });
  S('forme.semaine', 'les minutes de sport des 7 derniers jours', ['minutes', '7 jours', 'semaine de sport'], ['barres', 'courbe', 'chiffre'], function (api) { var p = J.forme.septJours(), t = p.reduce(function (a, x) { return a + x.v; }, 0); return { points: p, unite: 'min', valeur: t, texte: 'En 7 jours', vide: 'Aucune séance cette semaine.', rien: !t }; });
  S('forme.sommeil', 'le sommeil', ['sommeil', 'nuits', 'dormi'], ['barres', 'courbe', 'chiffre'], function (api) {
    var p = parJour(api, 7, J.forme.sommeil); return { points: p.some(function (x) { return x.v; }) ? p : [], unite: 'h', cible: 8, valeur: p[6].v, texte: 'La nuit dernière', vide: 'Aucune nuit mesurée.', rien: !p[6].v };
  });
  S('forme.seances', 'les jours de sport', ['jours de sport', 'calendrier de sport'], ['calendrier'], function (api) { var js = {}; (V.vie ? V.vie.seances : []).forEach(function (s) { js[api.jourDe(ms(s.debut))] = s.nom; }); return { jours: js, vers: 'avant' }; });
  /* --- Contrôle --- */
  brique = '*';
  S('controle.attente', 'ce qui attend ton accord', ['valider', 'accord', 'attente'], ['chiffre'], function (api) { var l = attente(); return { valeur: l.length, unite: l.length > 1 ? 'demandes' : 'demande', attention: (V.a_valider || []).length > 0, texte: l.length ? api.majuscule(l[0].texte) : 'Rien ne t’attend', rien: !l.length }; });
  S('controle.demandes', 'les demandes de JARVIS', ['demandes'], ['liste'], function (api) { return { lignes: attente().map(function (x) { return { texte: api.majuscule(x.texte), detail: x.detail, attention: x.attention, aller: '#a-controle/avalider' }; }), vide: 'Rien ne t’attend.' }; });
  /* --- Nuit --- */
  brique = ['nuit', 'matin'];
  S('nuit.idee', 'l’idée trouvée pour toi', ['idee', 'idees'], ['chiffre'], function () { var l = idees(); return { valeur: l.length, unite: l.length > 1 ? 'idées' : 'idée', texte: l.length ? l[0].titre : 'Aucune nouvelle idée', rien: !l.length }; });
  S('nuit.idees', 'les idées à garder ou non', ['idees'], ['liste'], function () { return { lignes: idees().map(function (i) { return { texte: i.titre, detail: i.texte, aller: '#a-nuit/matin' }; }), vide: 'Aucune nouvelle idée.' }; });
  S('nuit.notes', 'les notes étudiées chaque jour', ['notes etudiees', 'travail de fond'], ['barres', 'courbe'], function (api) { return { unite: 'notes', vide: 'Aucune note étudiée.', points: (V.nuit ? V.nuit.nuits.slice(0, 7) : []).slice().reverse().map(function (n) { return { nom: 'DLMMJVS'[api.versJour(n.jour).getDay()], texte: api.jourMoyen(n.jour), v: n.etudiees }; }) }; });
  /* --- Carnet --- */
  brique = ['carnet'];
  S('carnet.bilan', 'le bilan du jour', ['bilan', 'carnet'], ['chiffre', 'jauge', 'anneau'], function (api) { var b = bilans(api), n = (b.matin ? 1 : 0) + (b.soir ? 1 : 0); return { valeur: n + '/2', max: 2, unite: n > 1 ? 'bilans' : 'bilan', texte: b.soir ? 'Journée bouclée' : b.matin ? 'Bilan du soir à faire' : 'Bilan du matin à faire' }; });
  S('carnet.humeur', 'ton humeur chaque jour', ['humeur', 'scores'], ['barres', 'courbe'], function (api) { var p = parJour(api, 7, function (j) { var x = jourVie(j); return x.soir && x.soir.humeur || x.matin && x.matin.humeur || 0; }); return { unite: 'sur 5', max: 5, points: p.some(function (x) { return x.v; }) ? p : [], vide: 'Aucun bilan cette semaine.' }; });
  /* --- Maxxing --- */
  brique = ['maxxing'];
  S('maxxing.moyenne', 'la moyenne des domaines', ['moyenne', 'progression', 'objectif', 'objectifs'], ['chiffre', 'jauge', 'anneau'], function () {
    var l = domaines(); if (!l.length) return { valeur: 0, texte: 'Aucun objectif', rien: true };
    var g = l.slice().sort(function (a, b) { return b.gain - a.gain; })[0]; return { valeur: Math.round(l.reduce(function (a, x) { return a + x.v; }, 0) / l.length), unite: 'sur 100', max: 100, texte: 'Le plus en avance : ' + g.nom };
  });
  S('maxxing.domaines', 'les points gagnés par domaine', ['domaines', 'domaine'], ['barres', 'liste'], function () { var l = domaines(); return { unite: 'sur 100', points: l.map(function (x) { return { nom: x.court.slice(0, 5), texte: x.nom, v: x.v }; }), lignes: l.map(function (x) { return { texte: x.nom, detail: x.gain > 0 ? '+' + x.gain + ' depuis le début' : 'Au départ', valeur: x.v + ' sur 100', aller: '#a-maxxing' }; }), vide: 'Aucun objectif.' }; });
  /* --- Révisions --- */
  brique = ['revisions'];
  S('revisions.controle', 'les jours avant le contrôle', ['controle', 'controles', 'jours avant', 'examen'], ['chiffre', 'anneau'], function (api) {
    var c = controles(api)[0]; if (!c) return { valeur: 0, unite: 'contrôle', texte: 'Aucun contrôle prévu', rien: true };
    var n = jours(api, c.jour); return { valeur: n, max: 14, unite: n > 1 ? 'jours' : 'jour', texte: 'Contrôle : ' + c.matiere, attention: n <= 1 };
  });
  S('revisions.calendrier', 'le calendrier des contrôles', ['calendrier', 'dates'], ['calendrier'], function (api) { var js = {}, al = {}; seancesRev().forEach(function (s) { js[s.jour] = 'réviser : ' + matiereDe(s.chapitre); }); controles(api).forEach(function (c, i) { js[c.jour] = 'contrôle : ' + c.matiere; if (!i) al[c.jour] = 1; }); return { jours: js, alerte: al, vers: 'apres' }; });
  S('revisions.afaire', 'les séances à venir', ['reviser', 'revisions', 'a reviser', 'seances'], ['cases', 'liste'], function (api) {
    return { lignes: seancesRev().map(function (s) { return { id: s.id, texte: matiereDe(s.chapitre), detail: api.majuscule(dans(jours(api, s.jour))), s: s, faite: false }; }), vide: 'Rien à réviser.', cocher: function (x) { J.pont.appeler('revisions_ordre', { ordre: { quoi: 'seance_finir', id: x.s.id, faite: true } }).then(function () { J.moteur.lire('revisions'); }, function (e) { api.dire(String(e), 9000); }); } };
  });
  /* langue:non */ var GENRES = { controle: 0, devoir: 1, annule: 2, change: 3 }; /* langue:oui */
  S('revisions.infos', 'les devoirs à rendre et les cours changés', ['devoirs', 'a rendre', 'emploi du temps'], ['liste'], function (api) {
    var DIT = ['Contrôle', 'À rendre', 'Cours annulé', 'Cours changé'];
    return { lignes: sorties(api).filter(function (i) { return GENRES[i.genre]; }).map(function (i) { var n = jours(api, i.jour); return { texte: DIT[GENRES[i.genre]] + ' : ' + i.matiere, detail: api.jourMoyen(i.jour) + (i.heure ? ' · ' + i.heure : ''), valeur: n ? 'J−' + n : 'auj.', attention: n <= 1 }; }), vide: 'Rien à rendre, aucun cours changé.' };
  });
  S('revisions.controles', 'les prochains contrôles', ['controles'], ['liste'], function (api) { return { lignes: controles(api).map(function (c) { var n = jours(api, c.jour); return { texte: c.matiere, detail: api.jourMoyen(c.jour), valeur: n ? 'J−' + n : 'auj.', attention: n <= 1 }; }), vide: 'Aucun contrôle.' }; });
  /* --- Entreprise --- */
  brique = null;
  S('entreprise.travail', 'les agents au travail', ['agent', 'agents', 'travaille'], ['chiffre'], function (api) { var l = agents(), a = l.filter(function (x) { return x.etat === 'travail' || x.etat === 'attente'; }), n = a.length; return { valeur: n, unite: 'au travail', texte: n ? a.slice(0, 2).map(function (x) { return x.nom; }).join(', ') : l.length ? api.pluriel(l.length, 'agent au repos', 'agents au repos') : 'Aucun agent', rien: !l.length }; });
  S('entreprise.taches', 'ce que font les agents', ['taches des agents'], ['liste'], function () { return { lignes: (V.entreprise ? V.entreprise.taches : []).slice(0, 12).map(function (t) { return { texte: t.quoi, detail: t.agent, attention: t.etat === 'demandee', aller: '#a-entreprise/direct' }; }), vide: 'Aucune tâche.' }; });
  S('entreprise.projets', 'tes projets', ['projets'], ['liste'], function (api) { return { lignes: api.d.projets.map(function (p) { var a = J.avancement(p); return { texte: p.nom, detail: a.suite, valeur: a.pct + ' %', aller: '#a-' + p.id }; }), vide: 'Écris « crée un projet » suivi de son nom.' }; });
  /* --- Veille --- */
  brique = ['veille', 'x'];
  S('veille.nouveau', 'les nouveautés de la veille', ['nouveau', 'nouveautes', 'veille'], ['chiffre'], function (api) { var l = nouvelles(api); return { valeur: l.length, unite: l.length > 1 ? 'nouveautés' : 'nouveauté', texte: l.length ? l[0].titre : 'Rien depuis 24 h', rien: !l.length }; });
  S('veille.liste', 'les derniers articles et posts', ['articles', 'x', 'posts'], ['liste'], function (api) { return { lignes: nouveautes(api).slice(0, 12).map(function (s) { return { texte: s.titre, detail: s.de + ', ' + s.sujet, aller: s.genre === 'post' ? '#a-veille/x' : '#a-veille/articles' }; }), vide: 'Rien pour l’instant.' }; });
  /* --- Mails --- */
  brique = ['mails'];
  S('mails.urgent', 'les mails importants', ['mail', 'mails', 'urgent', 'important'], ['chiffre'], function () { var l = urgents(), m = V.monde && V.monde.mails; return m && !m.actifs ? { valeur: 0, texte: m.relie ? 'La relève est coupée' : 'Relie ta boîte', rien: true } : { valeur: l.length, unite: l.length > 1 ? 'urgents' : 'urgent', texte: l.length ? l[0].sujet : 'Rien d’urgent', attention: l.length > 0, rien: !l.length }; });
  S('mails.liste', 'les mails non lus', ['non lus'], ['liste'], function (api) { return { lignes: (V.monde ? V.monde.mails.liste : []).filter(function (m) { return !m.lu && m.genre !== 'pub'; }).sort(function (a, b) { return b.t - a.t; }).map(function (m) { return { texte: m.sujet, detail: m.de, valeur: api.heure(m.t), attention: m.genre === 'urgent', aller: '#a-mails' }; }), vide: 'Tout est lu.' }; });
  /* --- Trading --- */
  brique = ['trading'];
  function papier() { return V.trading ? V.trading.idees.filter(function (i) { return i.en_papier; })[0] : null; }
  S('trading.papier', 'le trading en papier', ['regle', 'regles', 'trading'], ['chiffre'], function (api) {
    var t = V.trading, p = papier(); if (!t || !t.actif) return { valeur: 0, texte: 'Le service est fermé', rien: true };
    return p ? { valeur: api.nombre(p.en_papier.capital, 0) + ' €', texte: 'Argent fictif, jour ' + p.en_papier.jours + ' sur ' + t.jours } : { valeur: t.idees.length, unite: t.idees.length > 1 ? 'règles essayées' : 'règle essayée', texte: 'Aucune en papier', rien: !t.idees.length };
  });
  S('trading.capital', 'le capital en papier', ['capital', 'argent papier'], ['courbe', 'chiffre'], function () { var p = papier(), c = p ? p.en_papier.courbe : []; return { points: c.map(function (v, i) { return { nom: String(i + 1), v: Math.round(v) }; }), unite: '€', valeur: c.length ? Math.round(c[c.length - 1]) : 0, texte: 'Argent fictif', vide: 'Aucune règle en papier.', rien: !c.length }; });
  /* --- Machine --- */
  brique = ['pc'];
  function charge(a, b) { return b ? Math.round(a / b * 100) : 0; }
  S('machine.etat', 'l’état du PC', ['pc', 'machine', 'ordinateur', 'temperature du pc'], ['chiffre'], function () { var m = V.mesure, c = m && m.carte; if (!m) return { valeur: '–', texte: 'Lecture en cours', rien: true }; var chaud = !!c && c.temperature >= 83, dur = m.processeur > 90; return { valeur: chaud ? 'Chaud' : dur ? 'Chargé' : 'Bien', attention: chaud || dur, texte: c && c.temperature != null ? 'Carte graphique à ' + Math.round(c.temperature) + '\u00a0°C' : 'Processeur à ' + Math.round(m.processeur) + '\u00a0%', direct: true }; });
  S('machine.charges', 'la charge du PC', ['charge', 'processeur', 'memoire vive', 'disque'], ['barres'], function () {
    var m = V.mesure, p = []; if (!m) return { points: [], vide: 'Lecture en cours.' };
    p.push({ nom: 'CPU', texte: 'Processeur', v: Math.round(m.processeur) }); if (m.carte && m.carte.charge != null) p.push({ nom: 'GPU', texte: 'Carte graphique', v: Math.round(m.carte.charge) });
    p.push({ nom: 'RAM', texte: 'Mémoire vive', v: charge(m.memoire_utilisee, m.memoire_totale) }); m.disques.slice(0, 2).forEach(function (x) { p.push({ nom: x.nom.slice(0, 3) || 'SSD', texte: 'Disque ' + x.nom, v: charge(x.total - x.libre, x.total) }); });
    return { unite: '%', actuel: -1, max: 100, points: p, direct: true };
  });
  /* --- Mémoire --- */
  brique = ['memoire'];
  S('memoire.entrees', 'ce qui a bougé cette semaine', ['entre', 'nouvelles notes', 'notes', 'memoire'], ['chiffre'], function (api) { var l = entrees(api, 7); return { valeur: l.length, unite: l.length > 1 ? 'notes' : 'note', texte: l.length ? 'en 7 jours' : api.d.notes.length ? 'Rien de nouveau' : 'Aucune note', rien: !l.length }; });
  S('memoire.semaine', 'les notes écrites chaque jour', ['notes par jour'], ['barres', 'courbe'], function (api) { return { unite: 'notes', points: parJour(api, 7, function (j) { return api.d.notes.filter(function (n) { return api.jourDe(n.modifie) === j; }).length; }) }; });
  S('memoire.recentes', 'les dernières notes', ['dernieres notes', 'recentes'], ['liste', 'notes'], function (api) { return { vide: 'Aucune note.', lignes: api.d.notes.slice().sort(function (a, b) { return b.modifie - a.modifie; }).slice(0, 12).map(function (n) { return { texte: n.titre, detail: api.nomBranche(n.branche), clic: function () { J.ouvrirNote(n.id); } }; }) }; });

  brique = null;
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
  J.filtrerSources();
})();
