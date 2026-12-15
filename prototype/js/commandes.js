/* =====================================================================
   JARVIS · La liste des commandes (UNE seule liste)
   ---------------------------------------------------------------------
   Elle nourrit tout ce qui aide à parler à JARVIS :
     - les puces de suggestion sous le champ (4 au plus : « puce: true ») ;
     - la saisie assistée (liste de 3 lignes au-dessus du champ, flèches + Entrée) ;
     - la feuille « Gestes et commandes » (bouton « ? » en bas à droite) ;
     - la réponse à « aide » ;
     - les exemples du champ, qui changent toutes les 6 secondes.
   Une commande : { id, texte, aide, puce, exemple, ligne, suite, sauf }
     id      : nom court, unique ;
     texte   : ce qui est mis dans le champ. S'il finit par « : » ou une espace, il reste à compléter ;
     aide    : explication de 8 mots au plus ;
     puce    : vrai = proposée en puce sous le champ ;
     exemple : vrai (ou un texte) = montrée comme exemple dans le champ vide ;
     ligne   : sa ligne dans la réponse à « aide » ;
     suite   : (facultatif) fonction qui donne les compléments possibles (ex. les widgets après « ouvre ») ;
     sauf    : (facultatif) état où elle ne sert à rien (ex. « memoire » : on y est déjà).
   POUR AJOUTER UNE COMMANDE : ajoute une ligne ici, puis son traitement dans js/conversation.js (comprendre).
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS;

  /* Compléments de « ouvre » : les widgets, puis les pages */
  function cibles() {
    var res = [['la mémoire', 'Mémoire'], ['personnaliser', 'Personnaliser'], ['historique', 'Historique'], ['atelier', 'Atelier']];
    (J.tousLesWidgets ? J.tousLesWidgets() : []).forEach(function (w) { res.push([w.titre.toLowerCase(), w.titre]); });
    if (J.vues && J.vues.modeles) res.push(['galerie', 'Galerie des modèles']);
    return res.map(function (c) { return { texte: 'ouvre ' + c[0], aide: c[1] }; });
  }
  /* Compléments de « hologramme : » : les sujets connus */
  function sujets() {
    var liste = J.sujetsHologramme ? J.sujetsHologramme() : ['mémoire', 'forme', 'trading', 'carte graphique'];
    return liste.map(function (s) { return { texte: 'hologramme : ' + s, aide: 'Hologramme ' + s }; });
  }

  /* V4 bis : compléments de « lance : » (les scénarios d'agents, voir widgets/entreprise.js) */
  function scenarios() {
    return (J.catalogueScenarios || []).map(function (c) { return { texte: 'lance : ' + c.commande, aide: c.titre }; });
  }

  J.commandes = [
    { id: 'aide',        texte: 'aide',               aide: 'Tout ce que je sais faire',       puce: true },
    { id: 'entreprise',  texte: 'ouvre l’entreprise', aide: 'Tes agents au travail, en démo',  puce: true, exemple: true, ligne: 'ouvre l’entreprise (la salle de contrôle des agents)' },
    { id: 'visite',      texte: 'visite de la démo',  aide: '6 scénarios à la suite, 90 secondes', exemple: true, ligne: 'visite de la démo (6 scénarios, 90 secondes)' },
    { id: 'reveil',      texte: 'je me réveille',     aide: 'Le brief du matin, ligne par ligne',     ligne: 'je me réveille (le brief du matin)' },
    { id: 'profil',      texte: 'profil jeu',         aide: 'Profil du PC : nuit, jeu, mixte',  ligne: 'profil nuit, profil jeu, profil mixte' },
    { id: 'lance',       texte: 'lance : ',           aide: 'Rejouer un scénario d’agents',     suite: scenarios, exemple: 'lance : lien YouTube', ligne: 'lance : lien YouTube, lance : la nuit' },
    { id: 'pause',       texte: 'pause',              aide: 'Mettre le scénario en pause',      ligne: 'pause, rejoue (le scénario en cours)' },
    { id: 'rejoue',      texte: 'rejoue',             aide: 'Rejouer le scénario' },
    { id: 'qui',         texte: 'qui travaille ?',    aide: 'Les agents au travail',            ligne: 'qui travaille ?' },
    { id: 'ordre',       texte: 'demande à l’archiviste : ', aide: 'Donner un ordre à un agent', ligne: 'demande à l’archiviste : relier mes notes sur le sommeil' },
    { id: 'ouvre',       texte: 'ouvre ',             aide: 'Ouvrir un widget ou une page',     suite: cibles, ligne: 'ouvre trading, ouvre la mémoire' },
    { id: 'memoire',     texte: 'ouvre la mémoire',   aide: 'Voir toutes tes notes reliées',    puce: true, exemple: true, sauf: 'memoire' },
    { id: 'hologramme',  texte: 'hologramme : ',      aide: 'Voir un sujet en hologramme',      suite: sujets, ligne: 'hologramme : carte graphique' },
    { id: 'holo-forme',  texte: 'hologramme : forme', aide: 'Ta forme en hologramme',           exemple: true },
    { id: 'note',        texte: 'note : ',            aide: 'Ajouter une note',                 exemple: 'note : idée de sortie', ligne: 'note : ton texte' },
    { id: 'note-branche', texte: 'note sport : ',     aide: 'Ajouter une note dans une branche', ligne: 'note sport : ton texte' },
    { id: 'tache',       texte: 'tâche : ',           aide: 'Ajouter une tâche, heure possible', exemple: 'tâche : appeler à 18h', ligne: 'tâche : ton texte à 18h' },
    { id: 'minuteur',    texte: 'minuteur 10 min',    aide: 'Lancer un minuteur',               exemple: true, ligne: 'minuteur 10 min' },
    { id: 'rappel',      texte: 'rappel 18h30 : ',    aide: 'Un rappel à une heure',            ligne: 'rappel 18h30 : ton texte' },
    { id: 'cherche',     texte: 'cherche ',           aide: 'Chercher un mot dans tes notes',   exemple: 'cherche sommeil', ligne: 'cherche un mot' },
    { id: 'vue',         texte: 'mémoire galaxie',    aide: 'Changer la vue de la Mémoire',     ligne: 'mémoire galaxie (ou silhouette, réseau, sphère)' },
    { id: 'seance',      texte: 'séance : ',          aide: 'Noter une séance de sport',        exemple: 'séance : course 30 min', ligne: 'séance : course 30 min' },
    { id: 'bilan-soir',  texte: 'bilan du soir',      aide: 'Faire le bilan du soir',           puce: true, ligne: 'bilan du matin, bilan du soir' },
    { id: 'bilan-matin', texte: 'bilan du matin',     aide: 'Faire le bilan du matin' },
    { id: 'action',      texte: 'démo action',        aide: 'Voir JARVIS agir, sans rien exécuter', ligne: 'démo action' },
    { id: 'widget',      texte: 'crée un widget : ',  aide: 'Demander un nouveau widget',       ligne: 'crée un widget : ta description' },
    { id: 'galerie',     texte: 'galerie',            aide: 'Les 16 modèles de visuels',         exemple: true, ligne: 'galerie (les modèles de visuels)' },
    { id: 'mails',       texte: 'mes mails',          aide: 'Lire tes mails, sans rien envoyer',  ligne: 'mes mails' }
  ];

  /* Gestes (feuille « Gestes et commandes ») : 6 lignes, courtes */
  J.gestes = [
    ['/ ou une lettre', 'Écrire à JARVIS'],
    ['Entrée', 'Envoyer ; la sphère monte'],
    ['Échap', 'Revenir d’un pas'],
    ['Glisser la sphère', 'La faire tourner'],
    ['Double-clic', 'Une branche vient en face'],
    ['« aide »', 'Toutes les commandes']
  ];

  /* Réponse à « aide » : une ligne par commande qui a une « ligne » */
  J.texteAide = function () {
    return ['Voici ce que je sais faire :'].concat(J.commandes.filter(function (c) { return c.ligne; }).map(function (c) { return c.ligne; })).join('\n');
  };

  /* Exemples montrés dans le champ vide (un toutes les 6 secondes) */
  J.exemplesChamp = function () {
    var ici = J.modeActuel ? J.modeActuel() : '';
    return J.commandes.filter(function (c) { return c.exemple && c.sauf !== ici; }).map(function (c) { return typeof c.exemple === 'string' ? c.exemple : c.texte; });
  };
})();
