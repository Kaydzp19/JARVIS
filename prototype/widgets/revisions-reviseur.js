/* =====================================================================
   Le Réviseur en action (V4 bis) : un scénario des Révisions
   ---------------------------------------------------------------------
   Il vit avec les Révisions (tout ce qui est scolaire reste ici, jamais
   dans le noyau). Chargé seulement avec la salle de contrôle.
   Cours INVENTÉ : 5 pages manuscrites, 1 audio, 1 PDF. Rien n'est exécuté.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, S = J.scenario, O = J.scenarioOutils;
  if (!S || !O) return;
  function h() { return J.api.h.apply(null, arguments); }

  /* Segments de la transcription : [n°, source, texte, confiance] */
  var SEGMENTS = [
    [1, 'page 1', 'Chapitre : la cellule, unité de base du vivant.', 0.97], [2, 'page 1', 'Tous les êtres vivants sont faits de cellules.', 0.95],
    [3, 'page 2', 'La membrane limite la cellule ; le cytoplasme est à l’intérieur.', 0.91], [4, 'page 2', 'Le noyau contient l’ADN.', 0.93],
    [5, 'page 3', 'Cellule végétale : paroi et chloro... (mot effacé).', 0.52], [6, 'page 3', 'On observe les cellules au microscope.', 0.9],
    [7, 'page 4', 'Grossissement : objectif × oculaire.', 0.88], [8, 'page 4', 'Exemple : 40 × 10 = 400.', 0.86],
    [9, 'page 5', 'Bactérie : pas de vrai noyau.', 0.71], [10, 'audio', 'Le professeur rappelle : dessin d’observation avec titre et légende.', 0.84],
    [11, 'audio', 'Contrôle prévu le jeudi (date mal entendue).', 0.58], [12, 'PDF', 'Schéma d’une cellule animale et d’une cellule végétale.', 0.99]
  ];
  function moyenne() { return SEGMENTS.reduce(function (s, x) { return s + x[3]; }, 0) / SEGMENTS.length; }
  function douteux() { return SEGMENTS.filter(function (x) { return x[3] < 0.75; }); }
  /* Règle de validation : automatique au niveau « moyen » si confiance moyenne ≥ 0,80 et aucun passage < 0,60 */
  function verdict() { var m = moyenne(), bas = SEGMENTS.some(function (x) { return x[3] < 0.6; }); return { m: m, auto: m >= 0.8 && !bas }; }

  S({
    id: 'reviseur', lettre: 'R', titre: 'Le Réviseur en action', statut: 'décidé', resume: 'Un cours devient fiche, carte mentale et quiz.',
    heure: '18:00', echelle: 2, graine: 1414,
    fiches: { r1: { quoi: 'Transformer un cours déposé (5 pages, 1 audio, 1 PDF).', pourquoi: 'Réviser à partir de ton propre cours.', ou: 'Service Études, puis Révisions.', comment: 'Transcription complète, segments numérotés, couverture 100 %, passages douteux signalés.', fin: 'Fiche, carte mentale, quiz.', apres: 'Tu relis seulement les passages douteux.' } },
    etapes: [
      { agent: 'toi', action: 'déposes un cours : 5 pages manuscrites, 1 audio, 1 PDF', duree: 2500, evt: 'études fiches', tache: { id: 'r1', titre: 'Cours de SVT', col: 'afaire', par: 'Toi' } },
      { agent: 'reviseur', action: 'transcrit tout : 12 segments numérotés', detail: 'pages, audio et PDF, rien n’est résumé à ce stade', duree: 3500, tache: { id: 'r1', col: 'encours', modele: 'local', contexte: 'moyen', part: '0 %' } },
      { agent: 'reviseur', action: 'restructure en notes par chapitre', duree: 3000, evt: 'méthode des fiches' },
      { agent: 'relecteur', action: 'contrôle de couverture : 12 segments sur 12, 100 %', duree: 3000 },
      { agent: 'relecteur', action: 'signale 3 passages douteux, original à côté', detail: 'confiance 0,52, 0,71 et 0,58', duree: 3500 },
      { agent: 'archiviste', action: 'matière incertaine pour un segment : « À classer », sans bloquer', duree: 2500,
        effet: function (c) { c.note({ branche: 'Études', titre: 'À classer : remarque du professeur', texte: 'À classer : remarque du professeur\nContrôle prévu le jeudi (date mal entendue). Matière à confirmer.' }); } },
      { agent: 'evaluateur', action: 'confiance moyenne 0,84, mais un passage sous 0,60 : pas de validation automatique', detail: 'tu relis seulement les 3 passages douteux', etat: 'attente', duree: 3500, tache: { id: 'r1', col: 'avalider' },
        effet: function (c) { c.demande({ agent: 'Réviseur', quoi: 'Relire 3 passages douteux du cours de SVT', effet: 'relire' }); } },
      { agent: 'reviseur', action: 'sort une fiche d’une page, une carte mentale et un quiz', duree: 3500, evt: 'études', tache: { id: 'r1', col: 'fait' },
        effet: function (c) { c.note({ branche: 'Études', titre: 'Fiche : la cellule', texte: 'Fiche : la cellule\nMembrane, cytoplasme, noyau (ADN). Végétale : paroi et chloroplastes. Microscope : grossissement = objectif × oculaire. Voir [[Méthode des fiches]].' }); } },
      { agent: 'tuteur', action: 'ajoute le quiz à l’atelier de séance des Révisions', duree: 2500 }
    ],
    decisions: { relire: function (c, ok) { c.journal(ok ? 'Réviseur (Études) : passages relus, la note est validée' : 'Réviseur (Études) : relecture remise à plus tard'); } },
    bilan: ['Le cours est transcrit en entier (12 segments, 100 %) ; 3 passages douteux sont signalés.', 'Relire seulement les 3 passages douteux dans « À valider ».', 'Validation automatique seulement si confiance moyenne ≥ 0,80 et aucun passage sous 0,60.'],
    trace: { notes: ['Fiche : la cellule'], aValider: 1 },
    panneau: function (api, r) {
      if (r.i < 2) return null;
      var v = verdict(), d = douteux();
      var lignes = h('ol', { class: 'rev-segments', id: 'r-segments' }, SEGMENTS.map(function (x) {
        return h('li', { class: x[3] < 0.75 ? 'sc-doute' : '' }, h('b', { text: x[0] + '. ' }), x[2], h('span', { class: 'texte-aide', text: ' · ' + x[1] + ' · ' + J.api.nombre(x[3], 2) }));
      }));
      var cote = r.i >= 5 ? O.bloc.apply(null, ['Passages douteux (original à côté)'].concat(d.map(function (x) { return O.p('Doute : segment ' + x[0] + ', confiance ' + J.api.nombre(x[3], 2) + '. Original : ' + x[1] + '.', 'sc-doute'); }), [
        O.p('Couverture : ' + SEGMENTS.length + ' sur ' + SEGMENTS.length + ' segments, 100 %.'),
        O.p('Confiance moyenne : ' + J.api.nombre(v.m, 2) + (v.auto ? ' : validation automatique (moyen).' : ' : un passage sous 0,60, ta relecture est demandée.'))])) : O.bloc('Contrôle', O.p('En cours.', 'texte-aide'));
      return O.panneau('Transcription complète', '12 segments numérotés', h('div', { class: 'sc-grille' }, O.bloc('Segments', lignes), cote));
    }
  });
})();
