/* =====================================================================
   JARVIS · Le bus d'activité : la sphère réagit à ce que tu fais
   ---------------------------------------------------------------------
   Tous les modules annoncent ce qui se passe avec UNE fonction :
       JARVIS.activite.emettre('tache-cochee', { id: '…' });
   La sphère (et qui le veut) s'abonne :
       JARVIS.activite.sur(function (type, details) { … });
   Les types possibles sont dans TYPES ci-dessous (une ligne chacun).

   Connexions orange : chemin(sources) les prépare à partir des passages vraiment
   choisis par l'application (coeur/src/memoire). Rien n'est deviné ici.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS;

  /* Les types d'événements  */
  var TYPES = {
    'saisie':         'Tu tapes dans le champ : la sphère écoute (contraction, halo plus fort).',
    'question':       'Message envoyé : une vague de recherche parcourt la sphère.',
    'sources':        'Les notes choisies pour répondre s’allument ; à la fin, seules celles qui ont servi.',
    'reponse':        'JARVIS commence à répondre : la sphère parle.',
    'mot':            'Un mot de la réponse s’affiche : une pulsation (force selon la longueur).',
    'fin-reponse':    'La réponse est finie : les connexions orange s’éteignent 9 s plus tard.',
    'note-creee':     'Une note est créée : un neurone naît, ses liens se tracent un à un.',
    'note-supprimee': 'Une note est supprimée : son neurone se dissout.',
    'note-modifiee':  'Une note est modifiée : halo bref sur son neurone.',
    'tache-cochee':   'Une tâche est cochée : éclair bleu court.',
    'valider':        'Une demande est validée : éclair bleu court.',
    'bilan':          'Un bilan du carnet est gardé : impulsion douce.',
    'seance':         'Une séance de sport est notée : impulsion douce.',
    'module':         'Un module s’ouvre : sa zone de la sphère s’allume 0,6 s.',
    'alerte':         'Une alerte arrive : halo jaune.',
    'action':         'JARVIS agit sur le PC : état Action.',
    'calme':          'Retour au calme : respiration lente.'
  };

  var abonnes = [];
  var historique = []; // les 60 derniers événements (pour les tests et le journal de bord)

  function emettre(type, details) {
    if (!TYPES[type]) { console.warn('Type d’activité inconnu : ' + type); return; }
    details = details || {};
    historique.push({ type: type, t: Date.now() });
    if (historique.length > 60) historique.shift();
    for (var i = 0; i < abonnes.length; i++) {
      try { abonnes[i](type, details); } catch (e) { console.error(e); }
    }
    return details;
  }
  function sur(fn) {
    abonnes.push(fn);
    return function () { abonnes = abonnes.filter(function (x) { return x !== fn; }); };
  }

  /* ---------------- Chemin d'activation ----------------
     Fait à partir des passages vraiment choisis par l'application (sources), jamais deviné ici.
     { neurones: [{ id, score, saut, ordre }], liens: [{ a, b, ordre }], vide, aucun } */
  function chemin(sources, seulement) {
    var res = { neurones: [], liens: [], vide: false, aucun: false }, vus = {};
    sources.forEach(function (s) {
      if ((seulement && seulement.indexOf(s.numero) < 0) || vus[s.chemin]) return;
      vus[s.chemin] = true;
      res.neurones.push({ id: s.chemin, score: s.force, saut: s.directe ? 0 : 1, ordre: res.neurones.length });
    });
    J.api.liens().forEach(function (l) { if (vus[l[0]] && vus[l[1]]) res.liens.push({ a: l[0], b: l[1], ordre: res.liens.length }); });
    res.aucun = !res.neurones.length;
    return res;
  }

  J.activite = { emettre: emettre, sur: sur, TYPES: TYPES, chemin: chemin, historique: function () { return historique.slice(); } };
})();
