/* =====================================================================
   JARVIS · La liste des commandes (UNE seule liste)
   ---------------------------------------------------------------------
   Elle nourrit : la saisie assistée (js/saisie.js), l'aide « ? » (js/espace.js, page #aide),
   les propositions du champ vide et la réponse à « aide ».
   Une commande : { id, groupe, texte, aide, accueil, suite, sauf }
     texte   : ce qui est mis dans le champ. S'il finit par « : » ou une espace, il reste à compléter ;
     aide    : à quoi ça sert, en quelques mots ;
     accueil : vrai = proposée quand le champ est vide (4 au plus) ;
     suite   : (facultatif) les compléments possibles.
   POUR AJOUTER UNE COMMANDE : une ligne ici, puis son traitement dans js/conversation.js
   (ou js/entretien.js si elle change l'accueil ou une mini-app).
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS;

  function cibles() {
    var res = J.fiches().map(function (f) { return [f.nom.toLowerCase(), f.question]; }).concat([['la sphère', 'Explorer la Mémoire en 3D'], ['les réglages', 'Noms, effets, sauvegarde'], ['la corbeille', 'Ce qui a été supprimé'], ['la galerie', 'Les 16 modèles d’hologrammes']]);
    J.tousLesWidgets().forEach(function (w) { if (!res.some(function (r) { return r[0] === w.titre.toLowerCase(); })) res.push([w.titre.toLowerCase(), w.aide || '']); });
    return res.map(function (c) { return { texte: 'ouvre ' + c[0], aide: c[1] }; });
  }
  function sujets() { return J.sujetsHologramme().map(function (s) { return { texte: 'hologramme : ' + s, aide: 'En 3D, à faire tourner' }; }); }
  function scenarios() { return (J.catalogueScenarios || []).map(function (c) { return { texte: 'lance : ' + c.commande, aide: c.titre }; }); }
  function enleve() { return J.v5().accueil.map(function (x) { var f = J.fiche(x.id); return f && { texte: 'enlève ' + f.nom, aide: 'De l’accueil, annulable' }; }).filter(Boolean); }
  function tailles() { var l = []; J.v5().accueil.forEach(function (x) { var f = J.fiche(x.id); if (f) l.push({ texte: 'mets ' + f.nom + ' en grand, en haut', aide: 'Avec un aperçu' }); }); return l; }

  function modeles() { var l = []; J.ia.CLOUD.forEach(function (c) { c.niveaux.forEach(function (n) { l.push({ texte: 'passe sur ' + c.nom + ' ' + n[1], aide: 'IA cloud' }); }); }); J.ia.LOCAUX.forEach(function (x) { l.push({ texte: 'passe sur ' + x.nom, aide: 'Local, ' + x.role + ', ' + x.taille }); }); return l; }
  function efforts() { return J.ia.EFFORTS.map(function (e) { return { texte: 'effort ' + e.nom.toLowerCase(), aide: e.dit }; }); }
  function projets() { return J.fiches().filter(function (f) { return f.projet; }).map(function (f) { return { texte: 'projet ' + f.nom, aide: 'Ne regarder que lui' }; }); }

  J.GROUPES = ['Noter', 'Ouvrir et chercher', 'Mes projets et mes widgets', 'Apparence', 'Les agents (simulation)', 'La conversation'];
  J.commandes = [
    { id: 'tache', groupe: 0, texte: 'ajoute une tâche ', exemple: 'ajoute une tâche appeler à 18h', aide: 'Dans la mini-app ouverte, sinon dans Journée' },
    { id: 'note', groupe: 0, texte: 'note : ', exemple: 'note : idée de sortie', aide: 'Rangée dans la Mémoire' },
    { id: 'note-branche', groupe: 0, texte: 'note sport : ', exemple: 'note sport : dos plus souple', aide: 'Rangée dans un dossier précis' },
    { id: 'minuteur', groupe: 0, texte: 'minuteur 10 min', aide: 'Compte à rebours' },
    { id: 'rappel', groupe: 0, texte: 'rappel 18h30 : ', exemple: 'rappel 18h30 : arroser', aide: 'Un rappel à une heure' },
    { id: 'seance', groupe: 0, texte: 'séance : ', exemple: 'séance : course 30 min', aide: 'Dans Forme' },
    { id: 'bilan-soir', groupe: 0, texte: 'bilan du soir', aide: 'Dans Carnet' },
    { id: 'bilan-matin', groupe: 0, texte: 'bilan du matin', aide: 'Dans Carnet' },

    { id: 'ouvre', groupe: 1, texte: 'ouvre ', exemple: 'ouvre Révisions', aide: 'N’importe quelle mini-app ou page', suite: cibles },
    { id: 'cherche', groupe: 1, texte: 'cherche ', exemple: 'cherche sommeil', aide: 'Dans tes notes' },
    { id: 'vue', groupe: 1, texte: 'mémoire galaxie', aide: 'Ou sphère, réseau, silhouette' },
    { id: 'hologramme', groupe: 1, texte: 'hologramme : ', exemple: 'hologramme : carte graphique', aide: 'Un sujet en 3D, à faire tourner', suite: sujets },
    { id: 'galerie', groupe: 1, texte: 'galerie', aide: 'Les 16 modèles d’hologrammes' },
    { id: 'mails', groupe: 1, texte: 'mes mails', aide: 'Lecture seule' },
    { id: 'aide', groupe: 1, texte: 'aide', aide: 'Cette page' },

    { id: 'projet', groupe: 2, texte: 'crée un projet ', exemple: 'crée un projet Vente en ligne', aide: 'Son widget et sa mini-app', accueil: true },
    { id: 'suivi', groupe: 2, texte: 'ajoute un suivi ', exemple: 'ajoute un suivi des dépenses à Potager', aide: 'Un nombre à suivre, dans un projet' },
    { id: 'widget', groupe: 2, texte: 'fais-moi un widget ', exemple: 'fais-moi un widget Révisions avec les jours avant le contrôle', aide: 'Avec la donnée que tu veux voir' },
    { id: 'taille', groupe: 2, texte: 'mets ', exemple: 'mets Forme en grand, en haut', aide: 'Taille et place', suite: tailles, accueil: true },
    { id: 'enleve', groupe: 2, texte: 'enlève ', exemple: 'enlève la météo', aide: 'De l’accueil', suite: enleve, accueil: true },
    { id: 'remets', groupe: 2, texte: 'remets-la', aide: 'Le dernier élément enlevé' },
    { id: 'renomme', groupe: 2, texte: 'renomme ', exemple: 'renomme Potager du balcon en Jardin', aide: 'Un widget, un projet, un bloc' },
    { id: 'supprime', groupe: 2, texte: 'supprime le projet ', exemple: 'supprime le projet Site vitrine', aide: 'Il part à la corbeille' },
    { id: 'corbeille', groupe: 2, texte: 'corbeille', aide: 'Remettre un projet supprimé' },
    { id: 'annule', groupe: 2, texte: 'annule', aide: 'Revient sur le dernier changement' },

    { id: 'texte', groupe: 3, texte: 'texte plus grand', aide: 'Ou plus petit, ou normal', accueil: true },
    { id: 'reglages', groupe: 3, texte: 'ouvre les réglages', aide: 'Noms, effets, sauvegarde' },

    { id: 'visite', groupe: 4, texte: 'visite de la démo', aide: '6 scénarios, 90 secondes' },
    { id: 'lance', groupe: 4, texte: 'lance : ', exemple: 'lance : la nuit', aide: 'Un scénario d’agents', suite: scenarios },
    { id: 'pause', groupe: 4, texte: 'pause', aide: 'Le scénario en cours' },
    { id: 'rejoue', groupe: 4, texte: 'rejoue', aide: 'Le scénario en cours' },
    { id: 'qui', groupe: 4, texte: 'qui travaille ?', aide: 'Les agents au travail' },
    { id: 'ordre', groupe: 4, texte: 'demande à l’archiviste : ', exemple: 'demande à l’archiviste : relier mes notes sur le sommeil', aide: 'Un ordre à un agent' },
    { id: 'reveil', groupe: 4, texte: 'je me réveille', aide: 'Le résumé du matin' },
    { id: 'profil', groupe: 4, texte: 'profil jeu', aide: 'Ou nuit, ou mixte' },
    { id: 'action', groupe: 4, texte: 'démo action', aide: 'JARVIS agit à l’écran, pour de faux' },

    { id: 'question', groupe: 5, texte: 'résume mes notes sur ', exemple: 'résume mes notes sur les semis', aide: 'Une question libre : réponse simulée' },
    { id: 'local', groupe: 5, texte: 'passe en local', aide: 'Un modèle de ton PC' },
    { id: 'auto', groupe: 5, texte: 'passe en auto', aide: 'JARVIS choisit, et dit pourquoi' },
    { id: 'modele', groupe: 5, texte: 'passe sur ', exemple: 'passe sur Claude Opus', aide: 'Ou ChatGPT, Gemini, Grok, Mistral', suite: modeles },
    { id: 'effort', groupe: 5, texte: 'effort ', exemple: 'effort maximum', aide: 'Rapide, normal, approfondi, maximum', suite: efforts },
    { id: 'sur-projet', groupe: 5, texte: 'projet ', exemple: 'projet Potager', aide: 'Ne regarder que lui', suite: projets },
    { id: 'tous', groupe: 5, texte: 'tous les projets', aide: 'Regarder tout' },
    { id: 'nouvelle', groupe: 5, texte: 'nouvelle conversation', aide: 'L’ancienne reste dans l’historique' },
    { id: 'historique', groupe: 5, texte: 'historique', aide: 'Chercher, reprendre une conversation' },
    { id: 'fps', groupe: 3, texte: 'fps', aide: 'Images par seconde et qualité' }
  ];
  J.gestes = [['/', 'Parler à JARVIS, de n’importe où'], ['Échap', 'Fermer, revenir où tu étais'], ['Molette', 'La sphère, les widgets, puis la conversation'], ['Clic sur la petite sphère', 'Retour en haut de l’accueil'], ['Ctrl + O', 'Ouvrir une note'], ['Glisser la sphère', 'La faire tourner']];
  J.texteAide = function () { return 'Voici tout ce que tu peux demander.'; };
})();
