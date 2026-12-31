/* =====================================================================
   JARVIS · Ce qui est allumé
   ---------------------------------------------------------------------
   Au départ, JARVIS est vide : chaque fonction est une « brique », éteinte. Kayd allume ce qu'il veut
   dans Atelier, Catalogue. Ici : la liste du moteur (`briques`), relue à chaque événement `briques`.
   Une brique éteinte n'a ni widget, ni onglet, ni source, ni phrase qui marche : on propose de l'allumer.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS;
  var liste = null, attente = [], enCours = false, encore = false, essais = 0;

  J.etatBriques = function () { return liste || []; };
  J.briquesLues = function () { return liste !== null; };
  J.quandBriques = function (fn) { if (liste) fn(); else attente.push(fn); };
  J.brique = function (id) { return !!liste && liste.some(function (b) { return b.id === id && b.active; }); };
  /* ouverte('nuit'), ouverte(['pc', 'disques']) : une seule suffit ; '*' : n'importe laquelle ; rien : toujours */
  function ouverte(b) { return b == null ? true : b === '*' ? !!liste && liste.some(function (x) { return x.active; }) : [].concat(b).some(J.brique); }
  J.ouverte = ouverte;
  J.relireBriques = function () {
    if (enCours) { encore = true; return Promise.resolve(); }
    enCours = true;
    return J.pont.appeler('briques').then(function (l) {
      enCours = false; essais = 0;
      var avant = JSON.stringify(liste && liste.map(function (b) { return [b.id, b.active]; })); liste = l || [];
      if (JSON.stringify(liste.map(function (b) { return [b.id, b.active]; })) !== avant) changer();
      attente.splice(0).forEach(function (fn) { try { fn(); } catch (e) { console.error(e); } });
      if (encore) { encore = false; return J.relireBriques(); }
    }, function (e) { enCours = false; encore = false; console.warn('briques : ' + e); if (essais++ < 5) setTimeout(J.relireBriques, 1500 * essais); });
  };
  function changer() { if (J.moteur) J.moteur.toutLire(); if (J.filtrerSources) J.filtrerSources(); if (J.poserFiches) J.poserFiches(); J.toutRafraichir(); }

  /* ---------------- Les mini-apps : atteignables ou non ---------------- */
  /* Un onglet hérite de la brique de sa fiche ; `toujours` : la page reste ouverte même tout éteint */
  J.ongletOuvert = function (f, o) { return 'brique' in o ? ouverte(o.brique) : f.toujours || ouverte(f.brique); };
  J.ongletsDe = function (f) {
    return f.app.onglets.map(function (o) {
      if (!o.sous) return J.ongletOuvert(f, o) ? o : null;
      var s = o.sous.filter(function (x) { return J.ongletOuvert(f, 'brique' in x || !('brique' in o) ? x : Object.assign({ brique: o.brique }, x)); });
      return s.length ? Object.assign({}, o, { sous: s }) : null;
    }).filter(Boolean);
  };
  J.entree = function (f) { return !!(f && (f.entree || f.systeme)); }; // Modèles, Connexions, Atelier : toujours là
  J.atteignable = function (id) { var f = J.fiche(id); return !!f && (J.entree(f) || J.ongletsDe(f).length > 0); };
  /* Un widget de l'accueil : seulement si sa brique est allumée (Journée : aussi dès qu'il y a une tâche ou un minuteur) */
  J.widgetPossible = function (id) {
    var f = J.fiche(id); if (!f || J.entree(f)) return false;
    if (f.quand && f.quand()) return true;
    return f.brique == null ? !f.toujours : ouverte(f.brique);
  };
  /* « Ouvre X », « note : … » avec la brique éteinte : on le dit, avec le bouton pour l'allumer */
  J.eteint = function (nom) { return { texte: '« ' + nom + ' » est éteint. Allume-le dans l’Atelier, onglet Catalogue.', actions: [{ texte: 'Ouvrir le Catalogue', aller: '#a-atelier/catalogue', plein: true }], eteint: true }; };

  /* ---------------- « ? » : l'aide de chaque mini-app ---------------- */
  /* J.aideDe[fiche] ou J.aideDe['fiche/onglet'] = { quoi, debut, phrases } ; l'onglet d'abord */
  J.aideDe = {
    journee: { quoi: 'Ta journée en un coup d’œil : tes tâches, tes minuteurs, tes rappels.', debut: 'Écris une tâche dans le champ « Ajouter une tâche », ou dis-la à JARVIS.', phrases: ['ajoute une tâche appeler à 18h', 'minuteur 10 min', 'rappel 18h30 : arroser'] },
    'journee/meteo': { quoi: 'Le temps qu’il fait chez toi, heure par heure et pour la semaine.', debut: 'Choisis ta ville dans Connexions, puis Météo.', phrases: ['ouvre Météo'] },
    'journee/carte': { quoi: 'Les lieux dont parlent tes notes, sur une carte dessinée sans internet.', debut: 'Tourne la Terre avec la souris et clique un point.', phrases: ['ouvre Carte'] },
    forme: { quoi: 'Ton sport, ton sommeil et ta récupération. Tout reste sur ton PC.', debut: 'Note une séance, ou importe un fichier de séances dans l’onglet Analyse.', phrases: ['séance : course 30 min', 'ouvre Forme'] },
    controle: { quoi: 'Ce qui attend ton accord, tout ce que JARVIS a fait, et comment revenir en arrière.', debut: 'Rien à faire : une demande apparaît ici quand JARVIS a besoin de toi.', phrases: ['annule', 'ouvre Journal', 'ouvre la corbeille'] },
    mails: { quoi: 'Tes derniers mails, en lecture seule : JARVIS ne peut ni répondre ni effacer.', debut: 'Relie ta boîte dans Connexions, puis Mails.', phrases: ['mes mails'] },
    revisions: { quoi: 'Tes contrôles, ton planning et tes séances de révision, faits avec tes cours.', debut: 'Ouvre « Séances et cours », choisis ton dossier de cours, puis ajoute un contrôle.', phrases: ['ouvre Révisions'] },
    nuit: { quoi: 'Quand tu t’absentes, JARVIS relit tes notes, les relie et te propose des idées. Quand tu joues, il rend la carte graphique.', debut: 'Laisse le PC allumé en partant, ou touche « Travailler maintenant ».', phrases: ['ouvre Pendant ton absence', 'fais le point'] },
    'nuit/appris': { quoi: 'Ce que JARVIS a retenu de tes corrections. Tu peux couper ou oublier chaque leçon.', debut: 'Touche « Corriger » sous une réponse qui ne va pas.', phrases: ['ouvre J’ai appris'] },
    memoire: { quoi: 'Toutes tes notes, reliées entre elles. Ce sont de vrais fichiers .md, à toi.', debut: 'Écris ta première note, ou relie ton coffre dans Connexions, puis Obsidian.', phrases: ['note : idée de sortie', 'cherche sommeil', 'mémoire galaxie'] },
    'memoire/documents': { quoi: 'Des fichiers lus, résumés et rangés dans tes notes.', debut: 'Glisse un fichier sur la fenêtre, ou touche « Choisir ».', phrases: ['ouvre Documents'] },
    veille: { quoi: 'Les nouveautés que tu as choisi de suivre : articles, posts X, vidéos.', debut: 'Ajoute un site à suivre dans Articles, ou une playlist dans Connexions.', phrases: ['ouvre Veille'] },
    carnet: { quoi: 'Un point le matin, un point le soir. Avec le temps, JARVIS montre ce qui change.', debut: 'Remplis le bilan du moment : une minute suffit.', phrases: ['bilan du matin', 'bilan du soir'] },
    'carnet/reflexion': { quoi: 'Écris ce qui te passe par la tête, JARVIS le met au clair. L’IA de ton PC, jamais internet.', debut: 'Écris, puis touche « Mettre au clair ».', phrases: ['ouvre Réflexion'] },
    maxxing: { quoi: 'Tes objectifs, coupés en petites étapes, avec une carte de tes domaines.', debut: 'Réponds aux 5 questions pour ton premier objectif.', phrases: ['ouvre Maxxing'] },
    entreprise: { quoi: 'Tes agents : qui travaille, sur quoi, et ce qu’ils ont rendu.', debut: 'Crée un agent dans Mon équipe, puis donne-lui un ordre.', phrases: ['équipe : cherche trois idées de titre', 'ouvre Entreprise'] },
    trading: { quoi: 'Des règles d’achat essayées avec de l’argent fictif. Jamais d’argent réel.', debut: 'Écris une idée, puis touche « Essayer ».', phrases: ['ouvre Trading'] },
    machine: { quoi: 'L’état de ton PC, tes jeux, la voix et l’entretien de JARVIS.', debut: 'Regarde « État ». « Diagnostic » vérifie que tout marche.', phrases: ['diagnostic', 'profil jeu'] },
    'machine/voix': { quoi: 'Parler à JARVIS et l’entendre répondre. Tout se passe sur ton PC.', debut: 'Installe « Écouter » et « Parler », puis allume le micro.', phrases: ['ouvre Voix', 'stop'] },
    'machine/laboratoire': { quoi: 'JARVIS se mesure lui-même : avec et sans chaque aide, pour savoir ce qui sert.', debut: 'Touche « Mesurer ». C’est long : fais-le quand tu ne joues pas.', phrases: ['ouvre Laboratoire'] },
    projet: { quoi: 'Un projet à toi, étanche : ses notes, ses étapes, ses suivis. JARVIS ne mélange rien.', debut: 'Ajoute une première étape, ou une note.', phrases: ['ajoute une tâche relire le plan', 'ajoute un suivi des dépenses'] },
    widget: { quoi: 'Un widget fait par toi. Il montre une donnée que tu as choisie.', debut: 'Change-le par une phrase, ou dans l’Atelier.', phrases: ['annule', 'ouvre Atelier'] },
    compteur: { quoi: 'Un nombre que tu suis à la main, jour après jour.', debut: 'Écris la valeur du jour, puis Entrée.', phrases: ['annule'] }
  };
  J.aidePour = function (f, onglet) { return J.aideDe[f.id + '/' + onglet] || J.aideDe[f.id] || J.aideDe[f.projet ? 'projet' : f.compteur ? 'compteur' : 'widget']; };

  J.pont.ecouter('briques', J.relireBriques);
  document.addEventListener('DOMContentLoaded', J.relireBriques);
})();
