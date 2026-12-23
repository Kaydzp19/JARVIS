/* =====================================================================
   JARVIS · La liste des commandes comprises sans IA (UNE seule liste)
   ---------------------------------------------------------------------
   Elle nourrit les puces, la saisie assistée, la feuille « ? » et la réponse à « aide ».
   Une commande : { id, texte, aide, puce, exemple, ligne, suite, sauf }
   (voir js/conversation.js, comprendre(), pour leur traitement).
   Tout le reste est une question pour l'IA.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS;

  /* Interface en anglais : une commande anglaise devient la même commande en français. */
  /* langue:non */
  var ANGLAIS = [[/^help$/i, 'aide'], [/^open (?:the )?memory$/i, 'ouvre la mémoire'], [/^open (?:the )?settings$/i, 'ouvre personnaliser'], [/^open (?:the )?/i, 'ouvre '], [/^task\s*:\s*/i, 'tâche : '],
    [/^timer /i, 'minuteur '], [/^reminder (\d{1,2})[:h](\d{2})?/i, 'rappel $1h$2'], [/^search (?:for )?/i, 'cherche '], [/^what do my notes say about /i, 'que disent mes notes sur '], [/^memory (galaxy|silhouette|network|sphere)$/i, function (m, v) { return 'mémoire ' + { galaxy: 'galaxie', silhouette: 'silhouette', network: 'réseau', sphere: 'sphère' }[v.toLowerCase()]; }],
    [/^take control\s*:\s*/i, 'prends la main : '], [/^hologram\s*:\s*/i, 'hologramme : '], [/^team\s*:\s*/i, 'équipe : '], [/^(game|night|mixed|normal) profile$/i, function (m, v) { return 'profil ' + { game: 'jeu', night: 'nuit', mixed: 'mixte', normal: 'normal' }[v.toLowerCase()]; }], [/^diagnostics?$/i, 'diagnostic']];
  /* langue:oui */
  J.commandeFr = function (t) {
    if (document.documentElement.lang !== 'en') return t;
    for (var i = 0; i < ANGLAIS.length; i++) if (ANGLAIS[i][0].test(t)) return t.replace(ANGLAIS[i][0], ANGLAIS[i][1]);
    return t;
  };

  function cibles() {
    var res = [['la mémoire', 'Mémoire'], ['personnaliser', 'Personnaliser'], ['historique', 'Historique'], ['le premier lancement', 'Premier lancement']];
    J.tousLesWidgets().forEach(function (w) { res.push([w.titre.toLowerCase(), w.titre]); });
    return res.map(function (c) { return { texte: 'ouvre ' + c[0], aide: c[1] }; });
  }

  J.commandes = [
    { id: 'aide',        texte: 'aide',               aide: 'Tout ce que je sais faire',       puce: true },
    { id: 'memoire',     texte: 'ouvre la mémoire',   aide: 'Voir toutes tes notes reliées',    puce: true, exemple: true, sauf: 'memoire' },
    { id: 'ouvre',       texte: 'ouvre ',             aide: 'Ouvrir un widget ou une page',     suite: cibles, ligne: 'ouvre la mémoire, ouvre système' },
    { id: 'note',        texte: 'note : ',            aide: 'Ajouter une note',                 puce: true, exemple: 'note : idée de sortie', ligne: 'note : ton texte' },
    { id: 'note-branche', texte: 'note sport : ',     aide: 'Ajouter une note dans une branche', ligne: 'note sport : ton texte' },
    { id: 'tache',       texte: 'tâche : ',           aide: 'Ajouter une tâche, heure possible', puce: true, exemple: 'tâche : appeler à 18h', ligne: 'tâche : ton texte à 18h' },
    { id: 'minuteur',    texte: 'minuteur 10 min',    aide: 'Lancer un minuteur',               exemple: true, ligne: 'minuteur 10 min' },
    { id: 'rappel',      texte: 'rappel 18h30 : ',    aide: 'Un rappel à une heure',            ligne: 'rappel 18h30 : ton texte' },
    { id: 'cherche',     texte: 'cherche ',           aide: 'Chercher un mot dans tes notes',   exemple: 'cherche sommeil', ligne: 'cherche un mot' },
    { id: 'notes',       texte: 'que disent mes notes sur ', aide: 'Répondre d’après tes notes, avec les sources', puce: false, exemple: 'que disent mes notes sur…', ligne: 'que disent mes notes sur un sujet' },
    { id: 'vue',         texte: 'mémoire galaxie',    aide: 'Changer la vue de la Mémoire',     ligne: 'mémoire galaxie (ou silhouette, réseau, sphère)' },
    { id: 'main',        texte: 'prends la main : ',  aide: 'Souris et clavier, sous tes yeux', ligne: 'prends la main : ouvre le Bloc-notes et écris bonjour' },
    { id: 'hologramme',  texte: 'hologramme : ',      aide: 'Voir un sujet en 3D',              puce: true, exemple: 'hologramme : système', ligne: 'hologramme : un sujet (ou « montre ça en hologramme »)' },
    { id: 'equipe',      texte: 'équipe : ',          aide: 'Donner un ordre à tes agents',     ligne: 'équipe : ton ordre (ou « Secrétaire, … », « demande au Chercheur de … »)' },
    { id: 'profil',      texte: 'profil jeu',         aide: 'Régler le PC : jeu, nuit, mixte, normal', ligne: 'profil jeu (ou nuit, mixte, normal)' },
    { id: 'diagnostic',  texte: 'diagnostic',         aide: 'Vérifier que tout va bien',        ligne: 'diagnostic' },
    { id: 'stop',        texte: 'stop',               aide: 'Arrêter l’IA et ses actions',      ligne: 'stop (ou Ctrl+Alt+J)' }
  ];

  J.gestes = [
    ['/ ou une lettre', 'Écrire à JARVIS'],
    ['Entrée', 'Envoyer ; la sphère monte'],
    ['Échap', 'Revenir d’un pas'],
    ['Ctrl + Alt + J', 'STOP, partout dans Windows'],
    ['Glisser la sphère', 'La faire tourner'],
    ['« aide »', 'Toutes les commandes']
  ];

  J.texteAide = function () {
    return ['Pose-moi une question, ou demande une action sur tes fichiers (« crée un dossier Voyage dans Documents », « où est mon devis ? », « ouvre Firefox »).', 'Sans IA, je comprends aussi :']
      .concat(J.commandes.filter(function (c) { return c.ligne; }).map(function (c) { return c.ligne; })).join('\n');
  };
  J.exemplesChamp = function () {
    var ici = J.modeActuel ? J.modeActuel() : '';
    return J.commandes.filter(function (c) { return c.exemple && c.sauf !== ici; }).map(function (c) { return typeof c.exemple === 'string' ? c.exemple : c.texte; });
  };
})();
