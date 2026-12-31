/* =====================================================================
   JARVIS · La liste des commandes (UNE seule liste)
   ---------------------------------------------------------------------
   Elle nourrit : la saisie assistée (js/saisie.js), l'aide « ? » (js/espace.js, page #aide),
   les propositions du champ vide et la réponse à « aide ».
   Une commande : { id, groupe, texte, aide, accueil, suite, sauf }
     texte   : ce qui est mis dans le champ. S'il finit par « : » ou une espace, il reste à compléter ;
     aide    : à quoi ça sert, en quelques mots ;
     accueil : vrai = proposée quand le champ est vide (4 au plus) ;
     suite   : (facultatif) les compléments possibles ;
     brique, si : quand la montrer (une brique allumée, une condition).
   POUR AJOUTER UNE COMMANDE : une ligne ici, puis son traitement dans js/conversation.js
   (ou js/entretien.js si elle change l'accueil ou une mini-app).
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS;

  /* Interface en anglais : une commande anglaise devient la même commande en français. */
  /* langue:non */
  var TAILLES = [[/\b(at )?the top\b|\bat top\b/i, 'en haut'], [/\b(at )?the bottom\b|\bat bottom\b/i, 'en bas'], [/\b(on |to )?the left\b/i, 'à gauche'], [/\b(on |to )?the right\b/i, 'à droite'], [/\b(big|large)\b/i, 'en grand'], [/\bmedium\b/i, 'en moyen'], [/\bsmall\b/i, 'en petit']];
  var ANGLAIS = [[/^help$/i, 'aide'], [/^undo$/i, 'annule'], [/^yes$/i, 'oui'], [/^no$/i, 'non'], [/^thanks?( you)?$/i, 'merci'], [/^catch me up$/i, 'fais le point'], [/^my mails?$/i, 'mes mails'], [/^who is working ?\??$/i, 'qui travaille'],
    [/^open (?:the )?memory$/i, 'ouvre la mémoire'], [/^open (?:the )?settings$/i, 'ouvre les réglages'], [/^open (?:the )?bin$/i, 'ouvre la corbeille'], [/^open (?:the )?history$/i, 'ouvre l’historique'], [/^open (?:the )?home$/i, 'ouvre accueil'], [/^open (?:the )?help$/i, 'ouvre aide'], [/^open (?:the )?holograms?$/i, 'ouvre hologrammes'], [/^open (?:the )?sphere$/i, 'ouvre la sphère'], [/^open (?:the )?/i, 'ouvre '],
    [/^(?:add a )?task(?:\s*:\s*|\s+)([\s\S]*?)(?: at (\d.*))?$/i, function (m, quoi, h) { return 'ajoute une tâche ' + quoi + (h ? ' à ' + h : ''); }], [/^add a note\s*:?\s*/i, 'ajoute une note '],
    [/^session\s*:\s*/i, 'séance : '], [/^(morning|evening) check-in$/i, function (m, v) { return 'bilan du ' + (/^m/i.test(v) ? 'matin' : 'soir'); }],
    [/^timer /i, 'minuteur '], [/^reminder (\d{1,2})[:h](\d{2})?/i, 'rappel $1h$2'], [/^search (?:for )?/i, 'cherche '], [/^what do my notes say about /i, 'que disent mes notes sur '], [/^memory (galaxy|silhouette|network|sphere)$/i, function (m, v) { return 'mémoire ' + { galaxy: 'galaxie', silhouette: 'silhouette', network: 'réseau', sphere: 'sphère' }[v.toLowerCase()]; }],
    [/^take control\s*:\s*/i, 'prends la main : '], [/^hologram\s*:\s*/i, 'hologramme : '], [/^team\s*:\s*/i, 'équipe : '], [/^(game|night|mixed|normal|automatic) profile$/i, function (m, v) { return 'profil ' + { game: 'jeu', night: 'nuit', mixed: 'mixte', normal: 'normal', automatic: 'normal' }[v.toLowerCase()]; }], [/^diagnostics?$/i, 'diagnostic'],
    [/^create (?:a )?project\s*/i, 'crée un projet '], [/^delete (?:the )?project\s*/i, 'supprime le projet '], [/^put back the project\s*/i, 'remets le projet '], [/^add a tracker (?:for )?/i, 'ajoute un suivi '], [/^make me a widget /i, 'fais-moi un widget '],
    [/^put (?:it|that) back$/i, 'remets-la'], [/^put back /i, 'remets '], [/^put (.+)$/i, function (m, r) { TAILLES.forEach(function (t) { r = r.replace(t[0], t[1]); }); return 'mets ' + r; }], [/^remove /i, 'enlève '], [/^rename (.+) to (.+)$/i, 'renomme $1 en $2'],
    [/^(bigger|smaller|normal) text$/i, function (m, v) { return 'texte ' + { bigger: 'plus grand', smaller: 'plus petit', normal: 'normal' }[v.toLowerCase()]; }],
    [/^answer anyway$/i, 'réponds quand même'], [/^(?:switch to|answer) (local|auto)( mode)?$/i, function (m, v) { return (/^answer/i.test(m) ? 'réponds en ' : 'passe en ') + v.toLowerCase(); }], [/^switch to /i, 'passe sur '], [/^effort (quick|thorough)$/i, function (m, v) { return 'effort ' + { quick: 'rapide', thorough: 'approfondi' }[v.toLowerCase()]; }],
    [/^all projects$/i, 'tous les projets'], [/^project (?!:)/i, 'projet '], [/^new conversation$/i, 'nouvelle conversation'], [/^add /i, 'ajoute ']];
  /* langue:oui */
  J.commandeFr = function (t) {
    if (document.documentElement.lang !== 'en') return t;
    for (var i = 0; i < ANGLAIS.length; i++) if (ANGLAIS[i][0].test(t)) return t.replace(ANGLAIS[i][0], ANGLAIS[i][1]);
    return t;
  };

  function cibles() {
    var res = J.fiches().filter(function (f) { return J.atteignable(f.id); }).map(function (f) { return [f.nom.toLowerCase(), f.question]; }).concat([['les réglages', 'Langue, taille du texte, sauvegarde'], ['la corbeille', 'Ce qui a été supprimé']]);
    if (J.brique('memoire')) res.push(['la sphère', 'Explorer la Mémoire en 3D']);
    if (J.brique('hologrammes')) res.push(['hologrammes', 'Un sujet en 3D, à faire tourner']);
    J.fiches().forEach(function (f) { J.ongletsDe(f).forEach(function (o) { (o.sous || [o]).forEach(function (x) { if (!res.some(function (r) { return r[0] === x.nom.toLowerCase(); })) res.push([x.nom.toLowerCase(), 'Dans ' + f.nom]); }); }); });
    return res.map(function (c) { return { texte: 'ouvre ' + c[0], aide: c[1] }; });
  }
  function places() { return J.v5().accueil.map(function (x) { return J.widgetPossible(x.id) && J.fiche(x.id); }).filter(Boolean); }
  function enleve() { return places().map(function (f) { return { texte: 'enlève ' + f.nom, aide: 'De l’accueil, annulable' }; }); }
  function tailles() { return places().map(function (f) { return { texte: 'mets ' + f.nom + ' en grand, en haut', aide: 'Avec un aperçu' }; }); }
  function modeles() { return J.ia.locaux().concat(J.ia.nuages()).map(function (m) { return { texte: 'passe sur ' + m.nom, aide: m.detail }; }); }
  function efforts() { return J.ia.EFFORTS.map(function (e) { return { texte: 'effort ' + e.nom.toLowerCase(), aide: e.dit }; }); }
  function projets() { return J.fiches().filter(function (f) { return f.projet; }).map(function (f) { return { texte: 'projet ' + f.nom, aide: 'Ne regarder que lui' }; }); }
  function unWidget() { return places().length > 0; }
  function unProjet() { return projets().length > 0; }

  J.GROUPES = ['Noter', 'Ouvrir et chercher', 'Mes projets et mes widgets', 'Apparence', 'Les agents et le PC', 'La conversation'];
  /* brique : la commande n'est montrée que si elle est allumée ; si() : une autre condition */
  J.commandes = [
    { id: 'tache', groupe: 0, texte: 'ajoute une tâche ', exemple: 'ajoute une tâche appeler à 18h', aide: 'Dans le projet choisi, sinon dans Journée' },
    { id: 'note', groupe: 0, brique: 'memoire', texte: 'note : ', exemple: 'note : idée de sortie', aide: 'Rangée dans tes notes' },
    { id: 'note-branche', groupe: 0, brique: 'memoire', texte: 'note sport : ', exemple: 'note sport : dos plus souple', aide: 'Rangée dans un dossier précis' },
    { id: 'minuteur', groupe: 0, texte: 'minuteur 10 min', aide: 'Compte à rebours' },
    { id: 'rappel', groupe: 0, texte: 'rappel 18h30 : ', exemple: 'rappel 18h30 : arroser', aide: 'Un rappel à une heure' },
    { id: 'seance', groupe: 0, brique: 'sante', texte: 'séance : ', exemple: 'séance : course 30 min', aide: 'Dans Forme' },
    { id: 'bilan-soir', groupe: 0, brique: 'carnet', texte: 'bilan du soir', aide: 'Dans Carnet' },
    { id: 'bilan-matin', groupe: 0, brique: 'carnet', texte: 'bilan du matin', aide: 'Dans Carnet' },

    { id: 'point', groupe: 1, texte: 'fais le point', aide: 'Où tu en es, en chiffres, sans IA', accueil: true },
    { id: 'ouvre', groupe: 1, texte: 'ouvre ', exemple: 'ouvre Modèles', aide: 'N’importe quelle page allumée', suite: cibles },
    { id: 'cherche', groupe: 1, brique: 'memoire', texte: 'cherche ', exemple: 'cherche sommeil', aide: 'Dans tes notes' },
    { id: 'vue', groupe: 1, brique: 'memoire', texte: 'mémoire galaxie', aide: 'Ou sphère, réseau, silhouette' },
    { id: 'hologramme', groupe: 1, brique: 'hologrammes', texte: 'hologramme : ', exemple: 'hologramme : système solaire', aide: 'Un sujet en 3D, à faire tourner' },
    { id: 'mails', groupe: 1, brique: 'mails', texte: 'mes mails', aide: 'Lecture seule' },
    { id: 'aide', groupe: 1, texte: 'aide', aide: 'Cette page' },

    { id: 'projet', groupe: 2, texte: 'crée un projet ', exemple: 'crée un projet Vente en ligne', aide: 'Ses notes, ses agents, son widget', accueil: true },
    { id: 'suivi', groupe: 2, texte: 'ajoute un suivi ', exemple: 'ajoute un suivi des dépenses', aide: 'Un nombre à suivre' },
    { id: 'widget', groupe: 2, texte: 'fais-moi un widget ', exemple: 'fais-moi un widget Pas du jour', aide: 'Avec la donnée que tu veux voir' },
    { id: 'taille', groupe: 2, si: unWidget, texte: 'mets ', exemple: 'mets Journée en grand, en haut', aide: 'Taille et place', suite: tailles },
    { id: 'enleve', groupe: 2, si: unWidget, texte: 'enlève ', exemple: 'enlève Journée', aide: 'De l’accueil', suite: enleve },
    { id: 'remets', groupe: 2, si: unWidget, texte: 'remets-la', aide: 'Le dernier élément enlevé' },
    { id: 'renomme', groupe: 2, si: unWidget, texte: 'renomme ', exemple: 'renomme Journée en Ma journée', aide: 'Un widget, un projet, un bloc' },
    { id: 'supprime', groupe: 2, si: unProjet, texte: 'supprime le projet ', aide: 'Il part à la corbeille' },
    { id: 'corbeille', groupe: 2, texte: 'ouvre la corbeille', aide: 'Remettre ce qui a été supprimé' },
    { id: 'annule', groupe: 2, texte: 'annule', aide: 'Défait la dernière chose' },

    { id: 'texte', groupe: 3, texte: 'texte plus grand', aide: 'Ou plus petit, ou normal', accueil: true },
    { id: 'reglages', groupe: 3, texte: 'ouvre les réglages', aide: 'Langue, noms, sauvegarde' },
    { id: 'fps', groupe: 3, texte: 'fps', aide: 'Images par seconde et qualité' },

    { id: 'equipe', groupe: 4, si: function () { return J.outilsSources.agents().length > 0; }, texte: 'équipe : ', exemple: 'équipe : trouve trois titres', aide: 'Un ordre à tes agents' },
    { id: 'qui', groupe: 4, si: function () { return J.outilsSources.agents().length > 0; }, texte: 'qui travaille ?', aide: 'Les agents au travail' },
    { id: 'main', groupe: 4, si: function () { return J.aUnModele(); }, texte: 'prends la main : ', exemple: 'prends la main : ouvre le Bloc-notes', aide: 'Souris et clavier, sous tes yeux' },
    { id: 'profil', groupe: 4, brique: 'profils', texte: 'profil jeu', aide: 'Ou nuit, mixte, automatique' },
    { id: 'diagnostic', groupe: 4, texte: 'diagnostic', aide: 'Vérifie que tout marche' },
    { id: 'stop', groupe: 4, texte: 'stop', aide: 'Coupe la voix et la réponse. Partout : Ctrl + Alt + J' },

    { id: 'question', groupe: 5, brique: 'memoire', texte: 'que disent mes notes sur ', exemple: 'que disent mes notes sur le sommeil ?', aide: 'Avec les notes utilisées' },
    { id: 'local', groupe: 5, texte: 'passe en local', aide: 'Un modèle de ton PC' },
    { id: 'auto', groupe: 5, texte: 'passe en auto', aide: 'JARVIS choisit, et dit pourquoi' },
    { id: 'modele', groupe: 5, si: function () { return J.aUnModele(); }, texte: 'passe sur ', aide: 'Un de tes modèles', suite: modeles },
    { id: 'effort', groupe: 5, texte: 'effort ', exemple: 'effort maximum', aide: 'Rapide, normal, approfondi, maximum', suite: efforts },
    { id: 'sur-projet', groupe: 5, si: unProjet, texte: 'projet ', aide: 'Ne regarder que lui', suite: projets },
    { id: 'tous', groupe: 5, si: unProjet, texte: 'tous les projets', aide: 'Sortir du projet choisi' },
    { id: 'nouvelle', groupe: 5, texte: 'nouvelle conversation', aide: 'L’ancienne reste dans l’historique' },
    { id: 'historique', groupe: 5, texte: 'ouvre l’historique', aide: 'Chercher, reprendre une conversation' }
  ];
  J.commandesOuvertes = function () { return J.commandes.filter(function (c) { return (!c.brique || J.brique(c.brique)) && (!c.si || c.si()); }); };
  J.gestes = [['/', 'Parler à JARVIS, de n’importe où'], ['Échap', 'Fermer, revenir où tu étais'], ['Molette', 'La sphère, les widgets, puis la conversation'], ['Clic sur la petite sphère', 'Retour en haut de l’accueil'], ['Ctrl + O', 'Ouvrir une note'], ['Glisser la sphère', 'La faire tourner'], ['Ctrl + Alt + J', 'Stop, partout dans Windows']];
  J.texteAide = function () { return 'Voici tout ce que tu peux demander.'; };
})();
