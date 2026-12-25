/* =====================================================================
   JARVIS · Le moteur de scénarios (V4 bis) : « les agents travaillent »
   ---------------------------------------------------------------------
   UN seul moteur pour toutes les démonstrations d'agents. Un scénario :
     JARVIS.scenario({ id, titre, statut ('décidé' | 'proposé' | 'à vérifier'), resume (12 mots au plus),
       heure ('00:00', heure simulée du début), graine, fiches: { idTache: { quoi, pourquoi, ou, comment, fin, apres } },
       etapes: [{ agent, service, action, detail, evt, duree (ms à ×1), etat ('travail' | 'attente' | 'bloque'),
                  ordre (qui a donné l'ordre), heure, tache: { id, titre, col, modele, contexte, part, par }, effet(ctx) }],
       decisions: { nom: function (ctx, ok, demande) }, bilan: [passé, demandé, appris], trace: { … } })
   Rien n'est exécuté pour de vrai : aucune IA ne tourne. Le déroulé est DÉTERMINISTE (graine fixe) :
   le même scénario donne le même résultat à chaque fois. Les traces laissées dans la démo (notes,
   cartes « À valider », leçons) portent la marque « sc » du scénario : Rejouer les enlève d'abord.
   L'état des agents est en mémoire seulement (jamais sauvegardé) et remis à zéro à la fin.
   Aucune boucle : une seule minuterie attend l'étape suivante, seulement pendant la lecture.
   Ce fichier est chargé à la demande (widgets/entreprise.js : JARVIS.chargerScenarios).
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api;
  var defs = {}, ordreDefs = [], abonnes = [];
  var run = null;            // le scénario en cours (un seul à la fois)
  var controles = {};        // contrôles directs : { idAgent | 'service:id' : 'pause' | 'stop' }
  var dernierLot = null;     // id du dernier scénario qui a modifié la démo (retour arrière)
  var VITESSES = [1, 4, 16];
  var TABLEAUX = ['notes', 'aValider', 'appris', 'idees', 'compteurs', 'taches', 'atelier', 'dossiers'];

  J.scenario = function (def) {
    if (!defs[def.id]) ordreDefs.push(def.id);
    var t = 0;
    def.etapes.forEach(function (e) { e.debut = t; t += e.duree || 2500; });
    def.duree = t;
    defs[def.id] = def;
  };

  /* Tirage à graine fixe (le même que celui des données d'exemple) */
  function tirage(graine) {
    var a = graine >>> 0;
    return function () { a = (a + 0x6D2B79F5) >>> 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function agentInfo(id) {
    if (id === 'orchestrateur') return { id: id, nom: 'Orchestrateur', service: { id: 'direction', nom: 'Direction' } };
    if (id === 'toi') return { id: id, nom: 'Toi', service: { id: 'direction', nom: 'Direction' } };
    var a = (J.equipeAgents ? J.equipeAgents() : []).find(function (x) { return x.id === id; });
    if (!a && /^chef-/.test(id)) {
      var sv = (J.equipeServices ? J.equipeServices() : []).find(function (x) { return 'chef-' + x.id === id; });
      if (sv) return { id: id, nom: 'Chef ' + sv.nom, chef: true, service: sv };
    }
    return a || { id: id, nom: api.majuscule(id), service: { id: 'direction', nom: 'Direction' } };
  }
  function heurePlus(h0, ms, def) {
    // L'heure simulée avance au rythme du scénario (def.echelle : minutes simulées par seconde réelle)
    var p = String(h0 || '09:00').split(':'), m = (+p[0]) * 60 + (+p[1]) + Math.round(ms / 1000 * (def.echelle || 1));
    m = ((m % 1440) + 1440) % 1440;
    return (m < 600 ? '0' : '') + Math.floor(m / 60) + ':' + ((m % 60) < 10 ? '0' : '') + (m % 60);
  }

  /* --- Traces : tout ce qu'un scénario a ajouté porte « sc » ; nettoyer les enlève et restaure les notes --- */
  function nettoyer(id) {
    var d = api.d;
    TABLEAUX.concat(['journal']).forEach(function (k) { if (Array.isArray(d[k])) d[k] = d[k].filter(function (x) { return x.sc !== id; }); });
    (d.sauvegardesNotes || []).filter(function (s) { return s.sc === id; }).reverse().forEach(function (s) {
      var n = d.notes.find(function (x) { return x.id === s.id; });
      if (n) { n.titre = s.titre; n.texte = s.texte; n.modifie = Date.now(); }
    });
    d.sauvegardesNotes = (d.sauvegardesNotes || []).filter(function (s) { return s.sc !== id; });
    d.branches = d.branches.filter(function (b) { return d.notes.some(function (n) { return n.branche === b.id; }); });
    if (defs[id] && defs[id].nettoyer) defs[id].nettoyer(contexte(id));
  }
  function traces(id) {
    var d = api.d, res = {};
    TABLEAUX.forEach(function (k) { res[k] = (d[k] || []).filter(function (x) { return x.sc === id; }).map(function (x) { return x.titre || x.quoi || x.texte || x.nom || ''; }); });
    res.journal = d.journal.filter(function (x) { return x.sc === id; }).map(function (x) { return x.texte; });
    res.modifiees = (d.sauvegardesNotes || []).filter(function (s) { return s.sc === id; }).length;
    return res;
  }

  /* --- Ce que les étapes peuvent faire (ctx) : toujours marqué du scénario --- */
  function contexte(id) {
    var def = defs[id];
    return {
      api: api, def: def, r: run && run.id === id ? run.r : tirage(def.graine || 1), etat: run && run.id === id ? run : null,
      note: function (o) { var n = api.creerNote(o); n.sc = id; dernierLot = id; return n; },
      modifier: function (note, o) {
        (api.d.sauvegardesNotes = api.d.sauvegardesNotes || []).push({ sc: id, id: note.id, titre: note.titre, texte: note.texte });
        note.titre = o.titre || note.titre; note.texte = o.texte; note.modifie = Date.now(); dernierLot = id;
        if (J.activite) J.activite.emettre('note-modifiee', { id: note.id });
      },
      demande: function (o) { var x = { id: api.uid(), t: Date.now(), agent: o.agent, quoi: o.quoi, irreversible: !!o.irreversible, sc: id, effet: o.effet || null, donnees: o.donnees || null, lot: o.lot || null }; api.d.aValider.unshift(x); return x; },
      lecon: function (texte, o) { var x = { id: api.uid(), jour: api.auj(), texte: texte, sc: id, etat: (o && o.etat) || 'active', cas: (o && o.cas) || 0 }; api.d.appris.push(x); dernierLot = id; return x; },
      ajouter: function (tableau, x) { x.sc = id; (api.d[tableau] = api.d[tableau] || []).push(x); dernierLot = id; return x; },
      journal: function (texte) { api.journal('simulation', texte); api.d.journal[api.d.journal.length - 1].sc = id; }
    };
  }

  function prevenir() { abonnes.forEach(function (f) { try { f(run); } catch (e) { console.error(e); } }); }
  function bloque(e) { var a = agentInfo(e.agent); return controles[a.id] || controles['service:' + a.service.id] || null; }

  /* --- Une étape --- */
  function executer(k, silencieux) {
    var def = run.def, e = def.etapes[k], a = agentInfo(e.agent), svc = e.service || a.service.nom, ctrl = bloque(e);
    Object.keys(run.agents).forEach(function (x) { if (run.agents[x] === 'travail') run.agents[x] = 'repos'; });
    run.agents[a.id] = ctrl === 'stop' ? 'bloque' : (e.etat || 'travail');
    run.actif = { agent: a.id, ordre: e.ordre || (a.id === 'orchestrateur' || a.id === 'toi' ? 'toi' : 'chef:' + a.service.id), service: a.service.id };
    var h = e.heure || heurePlus(def.heure, e.debut, def);
    var texte = a.nom + ' (' + svc + ') : ' + e.action + (ctrl === 'stop' ? ' · arrêté par toi' : '');
    run.lignes.push({ h: h, agent: a.nom, service: svc, action: e.action + (ctrl === 'stop' ? ' · arrêté par toi' : ''), detail: e.detail || '' });
    if (e.tache) {
      var t = run.taches.find(function (x) { return x.id === e.tache.id; });
      if (!t) { t = { id: e.tache.id, par: e.tache.par || 'Toi', fiche: (def.fiches || {})[e.tache.id] || null }; run.taches.push(t); }
      ['titre', 'col', 'modele', 'contexte', 'part'].forEach(function (c) { if (e.tache[c] != null) t[c] = e.tache[c]; });
      t.agent = a.nom; t.service = svc;
      if (ctrl === 'stop') { t.col = 'fait'; t.arretee = true; }
    }
    var ctx = contexte(run.id);
    ctx.journal(texte);
    if (ctrl !== 'stop' && e.effet) { try { e.effet(ctx); } catch (err) { console.error(err); } }
    if (!silencieux && e.evt && J.activite) J.activite.emettre('scenario', { texte: e.evt });
    if (run.fil) run.fil.scenario.lignes.push(h + ' · ' + texte);
  }

  /* --- Lecture : une minuterie jusqu'à l'étape suivante --- */
  function position() { return run ? (run.lecture ? run.posBase + (performance.now() - run.tBase) * run.vitesse : run.posBase) : 0; }
  function planifier() {
    clearTimeout(run.minuterie);
    if (!run.lecture || run.fini) return;
    var def = run.def, pos = position();
    if (run.i < def.etapes.length) {
      var e = def.etapes[run.i];
      if (e.debut > pos) { run.minuterie = setTimeout(avancer, (e.debut - pos) / run.vitesse); return; }
      if (bloque(e) === 'pause') { run.posBase = e.debut; run.tBase = performance.now(); run.lecture = false; run.attente = agentInfo(e.agent).nom; run.agents[agentInfo(e.agent).id] = 'bloque'; prevenir(); return; }
      run.attente = null;
      executer(run.i++, false); api.rafraichir(); prevenir(); planifier(); return;
    }
    if (def.duree > pos) { run.minuterie = setTimeout(avancer, (def.duree - pos) / run.vitesse); return; }
    terminer();
  }
  function avancer() { if (run) planifier(); }
  function terminer() {
    run.fini = true; run.lecture = false; run.posBase = run.def.duree; run.actif = null;
    Object.keys(run.agents).forEach(function (x) { run.agents[x] = 'repos'; });
    if (run.fil) { run.fil.scenario.bilan = run.def.bilan; run.fil.scenario.fini = true; }
    if (J.activite) J.activite.emettre('scenario', { fin: true });
    api.journal('simulation', 'Scénario terminé : ' + run.def.titre); api.d.journal[api.d.journal.length - 1].sc = run.id;
    api.rafraichir(); prevenir();
  }

  function lancer(id, o) {
    o = o || {};
    var def = defs[id]; if (!def) return null;
    if (run) { clearTimeout(run.minuterie); }
    nettoyer(id);
    run = { id: id, def: def, i: 0, posBase: 0, tBase: performance.now(), vitesse: o.vitesse || (run ? run.vitesse : 1), lecture: o.lecture !== false,
      fini: false, agents: {}, taches: [], lignes: [], r: tirage(def.graine || 1), actif: null, attente: null, fil: null, minuterie: 0 };
    if (o.fil) {
      run.fil = { qui: 'jarvis', t: Date.now(), texte: 'Scénario lancé : ' + def.titre + '. Simulation fictive.', scenario: { id: id, titre: def.titre, lignes: [], bilan: null } };
      api.d.conversation.push(run.fil);
    }
    api.journal('simulation', 'Scénario lancé : ' + def.titre); api.d.journal[api.d.journal.length - 1].sc = id;
    dernierLot = id;
    planifier(); prevenir();
    return run;
  }
  function pause() { if (!run || !run.lecture) return; run.posBase = position(); run.lecture = false; clearTimeout(run.minuterie); prevenir(); }
  function lecture() { if (!run) return; if (run.fini) { lancer(run.id); return; } run.tBase = performance.now(); run.lecture = true; run.attente = null; planifier(); prevenir(); }
  function vitesse(v) { if (!run) return; run.posBase = position(); run.tBase = performance.now(); run.vitesse = VITESSES.indexOf(v) >= 0 ? v : 1; planifier(); prevenir(); }
  /* Aller à une fraction (barre de progression) : vers l'arrière, on rejoue depuis le début, sans attendre */
  function aller(f) {
    if (!run) return;
    var cible = Math.max(0, Math.min(1, f)) * run.def.duree, enLecture = run.lecture && !run.fini;
    if (cible < position() || run.fini) lancer(run.id, { lecture: false, vitesse: run.vitesse });
    clearTimeout(run.minuterie);
    var dernier = -1;
    while (run.i < run.def.etapes.length && run.def.etapes[run.i].debut <= cible && bloque(run.def.etapes[run.i]) !== 'pause') { dernier = run.i; executer(run.i++, true); }
    if (dernier >= 0 && run.def.etapes[dernier].evt && J.activite) J.activite.emettre('scenario', { texte: run.def.etapes[dernier].evt });
    run.posBase = cible; run.tBase = performance.now();
    if (cible >= run.def.duree && run.i >= run.def.etapes.length) { terminer(); return; }
    run.lecture = enLecture; api.rafraichir(); planifier(); prevenir();
  }
  function arreter() { if (!run) return; clearTimeout(run.minuterie); run.lecture = false; run.fini = true; run.actif = null; Object.keys(run.agents).forEach(function (x) { run.agents[x] = 'repos'; }); prevenir(); }

  /* --- Décision prise dans « À valider » sur une demande d'un scénario --- */
  function decision(x, ok) {
    var def = defs[x.sc];
    if (run && run.id === x.sc) Object.keys(run.agents).forEach(function (a) { if (run.agents[a] === 'attente') run.agents[a] = 'repos'; });
    if (def && x.effet && def.decisions && def.decisions[x.effet]) { try { def.decisions[x.effet](contexte(x.sc), ok, x); } catch (e) { console.error(e); } }
    api.rafraichir(); prevenir();
  }
  /* --- Contrôles directs : Pause / Stop / Reprendre d'un agent ou d'un service --- */
  function controle(cible, action) {
    if (action === 'reprendre') delete controles[cible]; else controles[cible] = action;
    api.journal('simulation', 'Contrôle : ' + action + ' · ' + cible.replace('service:', 'service '));
    if (action === 'reprendre' && run && !run.fini && !run.lecture && run.attente) lecture();
    prevenir();
  }
  function annulerLot() {
    if (!dernierLot) return false;
    var id = dernierLot; nettoyer(id); dernierLot = null;
    api.journal('simulation', 'Retour arrière : modifications de « ' + defs[id].titre + ' » annulées');
    api.rafraichir(); prevenir(); return defs[id].titre;
  }

  J.scenarios = {
    // Ordre des lettres (A à L, puis X et le Réviseur), quel que soit l'ordre d'écriture
    liste: function () { var o = 'ABCDEFGHIJKLXR'; return ordreDefs.map(function (id) { return defs[id]; }).sort(function (a, b) { return o.indexOf(a.lettre) - o.indexOf(b.lettre); }); },
    def: function (id) { return defs[id]; },
    etat: function () { return run; }, position: position,
    lancer: lancer, pause: pause, lecture: lecture, vitesse: vitesse, aller: aller, arreter: arreter,
    rejouer: function () { if (run) lancer(run.id, { vitesse: run.vitesse }); },
    finir: function () { aller(1); },
    sur: function (f) { abonnes.push(f); return function () { abonnes = abonnes.filter(function (x) { return x !== f; }); }; },
    decision: decision, controle: controle, controles: function () { return Object.assign({}, controles); },
    annulerLot: annulerLot, nettoyer: nettoyer, traces: traces, ctx: contexte, agentInfo: agentInfo, VITESSES: VITESSES,
    etatAgents: function () { return run ? Object.assign({}, run.agents) : {}; }
  };
})();
