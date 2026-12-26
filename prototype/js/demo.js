/* =====================================================================
   JARVIS · Les données d'exemple (mode démo)
   ---------------------------------------------------------------------
   Des données INVENTÉES pour voir à quoi l'interface ressemble.
   Aucun nom réel, aucun chiffre réel : tout est générique.
   Elles sont rangées à part (clé « jarvis.demo.v1 ») : les vraies données
   (clé « jarvis.v1 ») ne sont jamais touchées.
   Les dates sont relatives : « aujourd'hui », « il y a 3 jours »…
   Le tirage est fixe (même graine) : les exemples sont les mêmes à chaque fois.
   Ce fichier est chargé AVANT le noyau : il expose window.JarvisDemo.generer.
   ===================================================================== */
(function () {
  'use strict';

  /* Petit tirage au sort à graine fixe (toujours la même suite de nombres) */
  function tirage(graine) {
    var a = graine >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------------- Mémoire : branches et notes ---------------- */
  // Chaque branche : nom, région du corps (vue Silhouette), il y a combien de jours, notes.
  // Une note : [titre, texte]. [[Titre]] crée un lien vers une autre note.
  var MEMOIRE = [
    { nom: 'Sport', region: 'jambes', recent: 0, notes: [
      ['Programme de la semaine', 'Trois séances. Voir [[Échauffement de base]].'],
      ['Échauffement de base', 'Dix minutes. Mobilité puis gainage.'],
      ['Course lente du dimanche', 'Allure facile. Voir [[Programme de la semaine]].'],
      ['Séance haut du corps', 'Pompes, tractions, dips. Voir [[Échauffement de base]].'],
      ['Récupération active', 'Marche et étirements. Lien avec [[Sommeil régulier]].'],
      ['Objectif dix kilomètres', 'Progression douce sur huit semaines.'],
      ['Gainage quotidien', 'Trois minutes par jour.'],
      ['Carnet de charges', 'Noter poids et répétitions.']
    ] },
    { nom: 'Études', region: 'tete', recent: 1, notes: [
      ['Plan de révision', 'Une matière par soir. Voir [[Méthode des fiches]].'],
      ['Méthode des fiches', 'Une question, une réponse courte.'],
      ['Phases de la Lune', 'Huit phases, un cycle de vingt-neuf jours et demi. Voir [[Étoiles et planètes]].'],
      ['Étoiles et planètes', 'Une étoile brille, une planète renvoie la lumière.'],
      ['Familles de feuilles', 'Simples ou composées. Voir [[Herbier]].'],
      ['Répétition espacée', 'Revoir à un, trois, sept jours. Voir [[Méthode des fiches]].'],
      ['Nœuds marins', 'Le nœud de chaise tient sans glisser.'],
      ['Capteurs d’un robot', 'Distance, lumière, contact.'],
      ['Pause toutes les heures', 'Cinq minutes debout. Voir [[Récupération active]].']
    ] },
    { nom: 'Projets', region: 'brasD', recent: 0, notes: [
      ['Assistant personnel', 'Interface, mémoire et agents. Voir [[Liste des modules]].'],
      ['Liste des modules', 'Mémoire, journée, forme, équipe.'],
      ['Atelier du dimanche', 'Deux heures pour avancer un projet.'],
      ['Idées de widgets', 'Voir [[Boîte à idées]].'],
      ['Sauvegardes', 'Exporter les données chaque semaine.'],
      ['Tableau des priorités', 'Urgent, important, plus tard.']
    ] },
    { nom: 'Lecture', region: 'tete', recent: 12, notes: [
      ['Liste de lecture', 'Trois livres pour le trimestre.'],
      ['Résumé du chapitre un', 'Les habitudes se construisent petit à petit.'],
      ['Citations à garder', 'Peu de mots, beaucoup de sens.'],
      ['Lire avant de dormir', 'Vingt pages, sans écran. Voir [[Sommeil régulier]].'],
      ['Fiche de lecture type', 'Idée clé, exemple, action.']
    ] },
    { nom: 'Idées', region: 'tete', recent: 2, notes: [
      ['Boîte à idées', 'Tout noter, trier le dimanche.'],
      ['Carnet de voyage', 'Une page par journée.'],
      ['Défi trente jours', 'Une petite action chaque jour.'],
      ['Mini podcast', 'Dix minutes, un seul sujet.'],
      ['Jardin sur le balcon', 'Herbes aromatiques en pot.'],
      ['Cuisine de la semaine', 'Préparer trois plats le dimanche.']
    ] },
    { nom: 'Réflexion', region: 'poitrine', recent: 0, notes: [
      ['Ce qui compte vraiment', 'Santé, proches, apprendre.'],
      ['Moins mais mieux', 'Choisir trois priorités. Voir [[Tableau des priorités]].'],
      ['Gérer une mauvaise journée', 'Marcher, écrire, dormir tôt.'],
      ['Patience', 'Les progrès se voient sur des mois.'],
      ['Dire non', 'Protéger le temps important.'],
      ['Bilan du mois', 'Ce qui a marché, ce qui coince.']
    ] },
    { nom: 'Santé', region: 'ventre', recent: 3, notes: [
      ['Sommeil régulier', 'Coucher à heure fixe, même le week-end.'],
      ['Boire de l’eau', 'Une gourde le matin, une l’après-midi.'],
      ['Repas simples', 'Légumes, protéines, féculents.'],
      ['Moins d’écran le soir', 'Couper une heure avant le coucher.'],
      ['Marche quotidienne', 'Trente minutes. Voir [[Récupération active]].']
    ] },
    { nom: 'Argent', region: 'brasG', recent: 4, notes: [
      ['Budget du mois', 'Trois enveloppes : fixe, envies, épargne.'],
      ['Épargne automatique', 'Un virement le jour de la paie.'],
      ['Règles du trading papier', 'Risque petit et fixe. Voir [[Journal de trading]].'],
      ['Journal de trading', 'Chaque idée notée avant d’agir.'],
      ['Dépenses inutiles', 'Abonnements oubliés à revoir.']
    ] },
    { nom: 'X', region: 'brasD', recent: 1, notes: [
      ['Fil sur la concentration', 'Cinq conseils simples, un par message.'],
      ['Idées de posts', 'Une question par semaine. Voir [[Boîte à idées]].'],
      ['Ton des messages', 'Court, utile, sans jargon.'],
      ['Calendrier de publication', 'Lundi, mercredi, vendredi.']
    ] }
  ];

  /* ---------------- Notes en plus (V4) : la mémoire d'exemple passe à environ 180 notes ----------------
     Titres plausibles et génériques ; les liens [[…]] sont tirés au sort (graine fixe, à part). */
  var PLUS = {
    'Sport': [['Fractionné court', 'Six fois une minute vite.'], ['Sortie longue', 'Une heure, allure très facile.'], ['Étirements du soir', 'Dix minutes au calme.'], ['Mobilité des hanches', 'Cercles lents, deux séries.'], ['Tractions assistées', 'Avec un élastique, trois séries.'], ['Squat au poids du corps', 'Quatre séries de quinze.'], ['Pompes inclinées', 'Mains sur une chaise.'], ['Corde à sauter', 'Cinq minutes pour chauffer.'], ['Repos complet', 'Un jour sans sport par semaine.'], ['Allure de course', 'Pouvoir parler en courant.'], ['Chaussures de course', 'Changer tous les huit cents kilomètres.'], ['Vélo en douceur', 'Quarante minutes, sans forcer.'], ['Natation technique', 'Respiration tous les trois mouvements.'], ['Bilan du mois sportif', 'Séances faites, douleurs, envies.']],
    'Études': [['Carte du ciel d’hiver', 'Orion se voit au sud, le soir.'], ['Éclipses', 'La Lune passe devant le Soleil, ou dans l’ombre.'], ['Saisons', 'Elles viennent de l’axe penché.'], ['Herbier', 'Une feuille par page, un nom, un lieu.'], ['Fleurs et graines', 'Du bouton au fruit.'], ['Lire une boussole', 'L’aiguille montre le nord.'], ['Vents et voiles', 'Régler la voile selon le vent.'], ['Prise de notes', 'Abréviations et titres clairs.'], ['Carte mentale', 'Un mot au centre, des branches.'], ['Lecture active', 'Surligner peu, résumer beaucoup.'], ['Moteurs de robot', 'Un moteur par roue.'], ['Planning des contrôles', 'Dates, matières, révisions.'], ['Oral blanc', 'Cinq minutes, devant le miroir.'], ['Questions fréquentes', 'Ce qui revient souvent.']],
    'Projets': [['Maquette de l’accueil', 'La sphère au centre, les cartes autour.'], ['Couleurs du thème', 'Bleu glacé, orange pour l’attention.'], ['Polices locales', 'Rien à télécharger en ligne.'], ['Tests automatiques', 'Un test par fonction importante.'], ['Liste des bugs', 'Noter, reproduire, corriger.'], ['Idées pour la mémoire', 'Liens, branches, recherche.'], ['Agents de l’équipe', 'Chaque agent a une fiche.'], ['Sauvegarde chiffrée', 'Un mot de passe, un fichier.'], ['Version hors ligne', 'Tout marche sans réseau.'], ['Notes de version', 'Ce qui change, en trois lignes.'], ['Feuille de route', 'Trois étapes pour le trimestre.'], ['Revue du code', 'Relire avant de fusionner.'], ['Documentation simple', 'Un fichier qui explique tout.'], ['Raccourcis clavier', 'Échap, barre oblique, flèches.']],
    'Lecture': [['Livre sur les habitudes', 'Petites actions, grands effets.'], ['Roman du moment', 'Un chapitre par soir.'], ['Essai sur l’attention', 'La concentration se protège.'], ['Biographie à lire', 'Une vie racontée simplement.'], ['Notes de marge', 'Une idée par page lue.'], ['Relire les classiques', 'Un par saison.'], ['Bibliothèque du quartier', 'Rendre les livres le samedi.'], ['Livre audio', 'Pendant la marche.'], ['Résumé du chapitre deux', 'Le contexte compte autant que l’effort.'], ['Résumé du chapitre trois', 'Rendre l’action facile.'], ['Idées à appliquer', 'Trois idées testées ce mois.'], ['Mots nouveaux', 'Une liste au fil des pages.'], ['Livres prêtés', 'Qui a quoi, depuis quand.'], ['Club de lecture', 'Une rencontre par mois.']],
    'Idées': [['Application de recettes', 'Trier par temps de préparation.'], ['Carte des balades', 'Les chemins faits le week-end.'], ['Boîte à outils du code', 'Petites fonctions réutilisables.'], ['Album photo annuel', 'Douze photos, une par mois.'], ['Atelier de dessin', 'Un croquis par jour.'], ['Défi sans sucre', 'Une semaine pour essayer.'], ['Liste de films', 'Un film par semaine.'], ['Cadeaux à offrir', 'Noter les idées au fil de l’année.'], ['Week-end sans écran', 'Un par mois.'], ['Rangement du garage', 'Trois zones, trois samedis.'], ['Jeu de piste', 'Dix indices, un trésor.'], ['Soirée jeux', 'Un jeu court, un jeu long.'], ['Lettre à soi-même', 'À rouvrir dans un an.'], ['Musique pour travailler', 'Sans paroles, volume bas.']],
    'Réflexion': [['Gratitude du soir', 'Trois choses de la journée.'], ['Peur de mal faire', 'Commencer petit aide.'], ['Choisir ses combats', 'Garder l’énergie pour l’essentiel.'], ['Le temps libre', 'Le protéger comme un rendez-vous.'], ['Relations importantes', 'Appeler une personne par semaine.'], ['Se comparer moins', 'Regarder son propre chemin.'], ['Apprendre de ses erreurs', 'Une erreur, une leçon notée.'], ['Rythme de la semaine', 'Lundi calme, vendredi léger.'], ['Valeurs personnelles', 'Trois mots qui guident.'], ['Silence du matin', 'Dix minutes sans écran.'], ['Ralentir', 'Faire moins, mais finir.'], ['Décisions difficiles', 'Dormir dessus une nuit.'], ['Fierté du jour', 'Une chose bien faite.'], ['Questions ouvertes', 'Ce que je ne sais pas encore.']],
    'Santé': [['Petit-déjeuner', 'Protéines et fruits.'], ['Posture au bureau', 'Écran à hauteur des yeux.'], ['Pauses des yeux', 'Regarder loin toutes les vingt minutes.'], ['Respiration lente', 'Quatre secondes, quatre secondes.'], ['Vitamines et soleil', 'Sortir à midi en hiver.'], ['Collations simples', 'Noix, yaourt, fruit.'], ['Hydratation à l’effort', 'Boire avant d’avoir soif.'], ['Sieste courte', 'Vingt minutes au plus.'], ['Dos et gainage', 'Gainage doux tous les jours.'], ['Rendez-vous de contrôle', 'Un par an, noté au calendrier.'], ['Moins de café', 'Pas après quinze heures.'], ['Marche après repas', 'Dix minutes suffisent.'], ['Écran et sommeil', 'Lumière douce le soir.'], ['Journal du sommeil', 'Heure de coucher, réveil, forme.']],
    'Argent': [['Fonds d’urgence', 'Trois mois de dépenses de côté.'], ['Abonnements actifs', 'Liste à revoir chaque trimestre.'], ['Courses au mois', 'Une liste, un budget.'], ['Objectif d’épargne', 'Un montant par mois, automatique.'], ['Frais bancaires', 'Comparer une fois par an.'], ['Achats réfléchis', 'Attendre trois jours avant.'], ['Revenus annexes', 'Petites missions ponctuelles.'], ['Tableau des dépenses', 'Fixe, envies, épargne.'], ['Taille de position', 'Petite et toujours la même.'], ['Stop de protection', 'Placé avant d’entrer.'], ['Erreurs de trading', 'Entrer trop tôt, sortir trop tard.'], ['Plan de trading', 'Entrée, sortie, risque, notés avant.'], ['Impôts : rappel', 'Déclaration au printemps.'], ['Comparer avant d’acheter', 'Trois prix, puis décider.']],
    'X': [['Fil sur le sommeil', 'Cinq habitudes simples.'], ['Fil sur le sport', 'Débuter sans se blesser.'], ['Fil sur les études', 'Réviser sans s’épuiser.'], ['Réponses aux questions', 'Une réponse courte et utile.'], ['Statistiques de la semaine', 'Ce qui a plu, ce qui a moins plu.'], ['Sujets qui marchent', 'Concret, court, utile.'], ['Brouillons en attente', 'Relire avant de publier.'], ['Format court', 'Une idée par message.'], ['Images des posts', 'Simples, sans texte dessus.'], ['Heures de publication', 'Matin et début de soirée.'], ['Série du lundi', 'Un conseil chaque lundi.'], ['Idées de fils', 'Une liste qui grandit.'], ['Abonnés : retours', 'Lire les réponses le soir.'], ['Règles de publication', 'Jamais de données personnelles.']]
  };
  // Branche → branches voisines (pour les liens entre branches)
  var PROCHES = { 'Sport': ['Santé', 'Réflexion'], 'Études': ['Lecture', 'Projets'], 'Projets': ['Idées', 'Études'], 'Lecture': ['Études', 'Réflexion'],
    'Idées': ['Projets', 'X'], 'Réflexion': ['Santé', 'Lecture'], 'Santé': ['Sport', 'Réflexion'], 'Argent': ['Projets', 'Réflexion'], 'X': ['Idées', 'Projets'] };

  /* ---------------- Les 340 posts X d'exemple (6 thèmes) ---------------- */
  var THEMES_X = {
    'Productivité': ['Une seule tâche importante par matin.', 'Couper les notifications pendant une heure.', 'Préparer la journée la veille au soir.', 'Le plus dur : commencer cinq minutes.', 'Une liste courte vaut mieux qu’une longue.'],
    'Sport': ['Trois séances par semaine suffisent pour progresser.', 'Le gainage change tout pour le dos.', 'Marcher compte aussi comme du sport.', 'Dormir fait partie de l’entraînement.', 'Progresser doucement évite les blessures.'],
    'Études': ['Les fiches courtes marchent mieux que les longues.', 'Expliquer à voix haute aide à retenir.', 'Revoir après un jour, puis une semaine.', 'Un sujet d’annales vaut trois relectures.', 'Le téléphone dans une autre pièce.'],
    'Code': ['Un petit fichier par idée, c’est plus clair.', 'Nommer les choses en clair fait gagner du temps.', 'Tester tôt évite les mauvaises surprises.', 'Un commit par étape, pas un énorme.', 'Lire son code le lendemain aide beaucoup.'],
    'Argent': ['Payer son épargne en premier.', 'Noter ses dépenses une semaine ouvre les yeux.', 'Le risque d’abord, le gain ensuite.', 'Un budget simple tient plus longtemps.', 'Éviter les achats le soir tard.'],
    'Mental': ['Écrire trois lignes le soir calme la tête.', 'Une marche dehors remet les idées en place.', 'Comparer moins, avancer plus.', 'Les petites victoires comptent aussi.', 'Respirer lentement avant une décision.']
  };
  var DEBUTS_X = ['', 'Rappel : ', 'Astuce : ', 'Leçon du jour : ', 'Petit conseil : ', 'Constat : '];

  /* Les notes en plus, avec 1 à 4 liens chacune (surtout dans la même branche, parfois vers une branche proche) */
  function ajouterNotesPlus(d, o, ilYa) {
    var r = tirage(20261214); // graine à part : le reste des exemples ne change pas
    var parNom = {}, titres = {};
    d.branches.forEach(function (b) { parNom[b.nom] = b; titres[b.nom] = []; });
    d.notes.forEach(function (n) { var b = d.branches.find(function (x) { return x.id === n.branche; }); titres[b.nom].push(n.titre); });
    MEMOIRE.forEach(function (bm) { titres[bm.nom] = titres[bm.nom].concat(PLUS[bm.nom].map(function (x) { return x[0]; })); });
    MEMOIRE.forEach(function (bm) {
      var b = parNom[bm.nom];
      PLUS[bm.nom].forEach(function (n) {
        var nb = 2 + Math.floor(r() * 3), cibles = [];
        for (var k = 0; k < nb; k++) {
          var nomB = r() < 0.72 ? bm.nom : PROCHES[bm.nom][Math.floor(r() * 2)];
          var l = titres[nomB], c = l[Math.floor(r() * l.length)];
          if (c !== n[0] && cibles.indexOf(c) < 0) cibles.push(c);
        }
        var liens = cibles.length ? ' Voir ' + cibles.map(function (c) { return '[[' + c + ']]'; }).join(', ') + '.' : '';
        var t = ilYa(bm.recent + 3 + Math.floor(r() * 58), 8 + r() * 14);
        d.notes.push({ id: o.uid(), titre: n[0], texte: n[0] + '\n' + n[1] + liens, branche: b.id, cree: t, modifie: t });
      });
    });
  }

  /* Version des exemples : quand elle change, les exemples rangés sont refaits */
  var VERSION_DEMO = 8; // V5.5 : fausses conversations datées ; V5 : matières inventées, projets, nuits, sources, documents, séances cohérentes avec les muscles

  /* ---------------- La génération ---------------- */
  // d : données vierges (du noyau) ; o : outils du noyau { auj, uid }
  function generer(d, o) {
    var r = tirage(20261213);
    var maintenant = Date.now(), JOUR = 86400000;
    function entre(a, b) { return a + r() * (b - a); }
    function entier(a, b) { return Math.floor(entre(a, b + 1)); }
    function choisir(l) { return l[Math.floor(r() * l.length)]; }
    function ilYa(jours, heureDuJour) {
      var x = new Date(maintenant - jours * JOUR);
      if (heureDuJour != null) x.setHours(Math.floor(heureDuJour), Math.round((heureDuJour % 1) * 60), 0, 0);
      return Math.min(x.getTime(), maintenant);
    }

    d.demo = { jour: o.auj(), version: VERSION_DEMO };
    d.assistant = 'JARVIS';

    // Mémoire
    MEMOIRE.forEach(function (b, ib) {
      var branche = { id: o.uid(), nom: b.nom, cree: ilYa(60 + ib * 3), region: b.region };
      d.branches.push(branche);
      b.notes.forEach(function (n, k) {
        // La note la plus récente de la branche date de « recent » jours ; les autres sont plus anciennes
        var age = b.recent + (k === 0 ? 0 : entier(1, 40));
        var t = ilYa(age, entre(8, 22));
        d.notes.push({ id: o.uid(), titre: n[0], texte: n[0] + '\n' + n[1], branche: branche.id, cree: t, modifie: t });
      });
    });
    ajouterNotesPlus(d, o, ilYa);

    // Tâches : aujourd'hui, hier, demain
    [['Séance haut du corps', 0, '18:00', false], ['Réviser les phases de la Lune', 0, '20:00', false],
     ['Ranger le bureau', 0, '', true], ['Exporter les données', 0, '', true], ['Lire vingt pages', 0, '22:00', false],
     ['Préparer le sac de sport', 1, '', false], ['Quiz d’astronomie', 1, '14:00', false], ['Courses de la semaine', -1, '', true],
     ['Appeler le club', 0, '12:30', true], ['Point projet', 1, '10:00', false],
     ['Bibliothèque', 2, '16:00', false], ['Séance jambes', 2, '18:30', false], ['Contrôle d’astronomie', 3, '09:00', false], ['Rendez-vous fictif', 3, '11:00', false]
    ].forEach(function (t) {
      d.taches.push({ id: o.uid(), titre: t[0], jour: o.auj(t[1]), heure: t[2], faite: t[3], cree: ilYa(Math.max(0, -t[1]) + 1) });
    });

    // Forme : les 30 derniers jours (sommeil en heures, énergie et humeur de 1 à 5)
    for (var i = 29; i >= 0; i--) {
      var s = Math.round(entre(5.5, 8.5) * 2) / 2;
      d.forme[o.auj(-i)] = { sommeil: s, energie: Math.max(1, Math.min(5, Math.round(s - 3.5 + entre(-1, 1)))), humeur: entier(2, 5) };
    }
    // V4 bis : trois nuits courtes de suite (récupération faible) pour l'exemple des ajustements du radar
    [6, 6, 6.5].forEach(function (s, k) { d.forme[o.auj(-k)] = { sommeil: s, energie: 2, humeur: 3 }; });

    // Objectifs « maxxing » : domaines, compétences (score de départ, actuel, cible) et projets
    d.objectifs = [
      { id: o.uid(), nom: 'Sport', modifie: ilYa(1), competences: [{ nom: 'Endurance', depart: 30, actuel: 52, cible: 80 }, { nom: 'Force', depart: 25, actuel: 48, cible: 70 }, { nom: 'Souplesse', depart: 20, actuel: 31, cible: 60 }], projets: [{ nom: 'Courir dix kilomètres', fait: false }, { nom: 'Dix tractions', fait: true }] },
      { id: o.uid(), nom: 'Study', modifie: ilYa(3), competences: [{ nom: 'Astronomie', depart: 40, actuel: 61, cible: 85 }, { nom: 'Botanique', depart: 50, actuel: 64, cible: 80 }, { nom: 'Méthode', depart: 30, actuel: 58, cible: 75 }], projets: [{ nom: 'Fiches du trimestre', fait: false }] },
      { id: o.uid(), nom: 'Money', competences: [{ nom: 'Budget', depart: 20, actuel: 55, cible: 75 }, { nom: 'Épargne', depart: 10, actuel: 34, cible: 60 }, { nom: 'Trading papier', depart: 5, actuel: 22, cible: 50 }], projets: [{ nom: 'Trois mois de budget', fait: false }] },
      { id: o.uid(), nom: 'Sleep', competences: [{ nom: 'Régularité', depart: 30, actuel: 57, cible: 85 }, { nom: 'Durée', depart: 45, actuel: 60, cible: 80 }, { nom: 'Soirée sans écran', depart: 10, actuel: 28, cible: 70 }], projets: [{ nom: 'Coucher fixe un mois', fait: false }] },
      { id: o.uid(), nom: 'Build', competences: [{ nom: 'Code', depart: 35, actuel: 63, cible: 85 }, { nom: 'Design', depart: 20, actuel: 41, cible: 65 }, { nom: 'Écriture', depart: 30, actuel: 44, cible: 70 }], projets: [{ nom: 'Site vitrine', fait: false }, { nom: 'Potager du balcon', fait: false }] }
    ];

    // Minuteurs : un rappel ce soir
    d.minuteurs.push({ id: o.uid(), type: 'rappel', texte: 'Préparer le sac de sport', fin: maintenant + 3 * 3600000, duree: 0 });

    // Widget simple d'exemple
    var eau = { id: o.uid(), titre: 'Verres d’eau', aide: 'Les verres bus chaque jour.', unite: 'verres', valeurs: [] };
    for (i = 13; i >= 0; i--) eau.valeurs.push({ t: ilYa(i, 21), v: entier(4, 9) });
    d.compteurs.push(eau);

    // Sport : séances des 5 dernières semaines (l'avant-veille : jambes au repos ; hier : course). Les muscles récupérés en découlent.
    [[1, 'Course', 45, 7], [3, 'Gainage', 20, 5], [5, 'Haut du corps', 50, 7], [6, 'Jambes', 45, 8], [8, 'Course', 40, 6], [10, 'Marche rapide', 40, 4], [12, 'Haut du corps', 50, 7],
     [13, 'Gainage', 20, 5], [15, 'Course', 40, 7], [17, 'Jambes', 45, 7], [19, 'Haut du corps', 45, 7], [22, 'Course', 35, 6], [24, 'Gainage', 15, 5], [26, 'Haut du corps', 45, 6], [29, 'Course', 35, 6], [32, 'Jambes', 40, 7], [34, 'Haut du corps', 40, 6]
    ].reverse().forEach(function (x) { d.sport.push({ id: o.uid(), jour: o.auj(-x[0]), type: x[1], minutes: x[2], effort: x[3], ressenti: choisir(['Bonne séance.', 'Un peu de fatigue.', 'Très bonne énergie.', 'Courte mais utile.']) }); });
    // Progrès : trois mesures suivies (charges et temps inventés)
    [['Développé couché', 'kg', 40, 1.5, 47.5], ['Tractions', 'répétitions', 4, 0.8, 9], ['Course de 5 km', 'min', 31, -0.6, 27.5]].forEach(function (x) {
      var pts = []; for (var k = 0; k < 9; k++) pts.push({ jour: o.auj(-56 + k * 7), v: Math.round((x[2] + (x[4] - x[2]) * k / 8 + (k && k < 8 ? entre(-0.6, 0.6) : 0)) * (x[1] === 'répétitions' ? 1 : 2)) / (x[1] === 'répétitions' ? 1 : 2) });
      d.progres.push({ id: o.uid(), nom: x[0], unite: x[1], points: pts });
    });

    // Carnet : bilans du matin et du soir (la partie privée n'est jamais copiée au journal)
    for (i = 6; i >= 1; i--) {
      d.carnet.push({ id: o.uid(), jour: o.auj(-i), moment: 'matin', sommeil: d.forme[o.auj(-i)].sommeil, energie: d.forme[o.auj(-i)].energie, intention: choisir(['Avancer le projet.', 'Bien réviser.', 'Rester calme.', 'Bouger un peu.']) });
      d.carnet.push({ id: o.uid(), jour: o.auj(-i), moment: 'soir', score: entier(5, 9), bilan: choisir(['Journée correcte.', 'Bonne journée, bien concentré.', 'Fatigue, mais bonne humeur.', 'Journée chargée.']), fierte: choisir(['Séance faite.', 'Fiches terminées.', 'Couché tôt.', 'Tâches finies.']), prive: '' });
    }
    d.carnet.push({ id: o.uid(), jour: o.auj(), moment: 'matin', sommeil: d.forme[o.auj()].sommeil, energie: d.forme[o.auj()].energie, intention: 'Finir la séance et réviser.' });

    // Révisions
    [['Astronomie', 'Les phases de la Lune', 0, false, 0], ['Botanique', 'Les familles de feuilles', 2, false, 0],
     ['Navigation', 'Les nœuds marins', 5, false, 0], ['Astronomie', 'Étoiles et planètes', -2, true, 45],
     ['Robotique', 'Les capteurs', -5, true, 60], ['Robotique', 'Les moteurs', 8, false, 0]
    ].forEach(function (x) { d.revisions.push({ id: o.uid(), matiere: x[0], sujet: x[1], jour: o.auj(x[2]), faite: x[3], minutes: x[4] }); });

    // Ce que j'ai appris, idées du matin
    ['Les pauses courtes aident la mémoire.', 'Un stop protège le capital.', 'Expliquer un cours le fait comprendre.', 'Le gainage soulage le dos.', 'Une liste courte est plus tenue.', 'Dormir tôt rend la séance meilleure.']
      .forEach(function (t, k) { d.appris.push({ id: o.uid(), jour: o.auj(-k * 2), texte: t }); });
    ['Regrouper les idées par projet.', 'Revoir ses notes le dimanche soir.', 'Une playlist pour réviser.', 'Marcher pendant les appels.']
      .forEach(function (t, k) { d.idees.push({ id: o.uid(), jour: o.auj(-k), texte: t, gardee: k === 1 }); });

    // Trading papier : capital fictif, quelques trades passés
    d.trading.capital = 10000;
    var actifs = ['Indice A', 'Action B', 'Métal C', 'Devise D'];
    for (i = 29; i >= 1; i--) {
      if (r() < 0.45) {
        var gain = r() < 0.55;
        var risque = 0.5, montant = Math.round(d.trading.capital * risque / 100);
        d.trading.trades.push({ id: o.uid(), t: ilYa(i, entre(9, 17)), actif: choisir(actifs), sens: r() < 0.6 ? 'achat' : 'vente',
          entree: Math.round(entre(90, 210) * 100) / 100, risque: risque, statut: gain ? 'gagne' : 'perdu',
          resultat: gain ? Math.round(montant * entre(1.2, 2.2)) : -montant, raison: choisir(['Rebond sur support.', 'Cassure de range.', 'Suite de tendance.']) });
      }
    }
    d.trading.trades.push({ id: o.uid(), t: ilYa(0, 10), actif: 'Indice A', sens: 'achat', entree: 152.4, risque: 0.5, statut: 'ouvert', resultat: 0, raison: 'Suite de tendance.' });

    // X : 340 posts sur 6 thèmes, sur 120 jours
    var themes = Object.keys(THEMES_X);
    for (i = 0; i < 340; i++) {
      var th = themes[i % themes.length];
      var vues = Math.round(Math.pow(r(), 2.2) * 9000 + 120);
      d.x.posts.push({ id: o.uid(), jour: o.auj(-Math.floor(i * 120 / 340)), theme: th, texte: choisir(DEBUTS_X) + choisir(THEMES_X[th]),
        vues: vues, likes: Math.round(vues * entre(0.01, 0.06)), reponses: Math.round(vues * entre(0.001, 0.008)) });
    }
    d.x.signets = [d.x.posts[3].id, d.x.posts[17].id, d.x.posts[42].id];

    // Dépense IA : coûts inventés des 30 derniers jours (en euros)
    for (i = 29; i >= 0; i--) d.depense.push({ jour: o.auj(-i), euros: Math.round(entre(0.05, 0.9) * 100) / 100 });

    // À valider : propositions des agents
    d.aValider = [
      { id: o.uid(), t: ilYa(0, 8.2), agent: 'Archiviste', quoi: 'Ranger quatre documents dans Études', irreversible: false },
      { id: o.uid(), t: ilYa(0, 9.4), agent: 'Documents', quoi: 'Supprimer trois brouillons anciens', irreversible: true },
      { id: o.uid(), t: ilYa(0, 10.1), agent: 'Trading', quoi: 'Trade papier Indice A, risque 0,5 %', irreversible: false },
      { id: o.uid(), t: ilYa(1, 18.5), agent: 'Réseaux', quoi: 'Publier le fil sur la concentration', irreversible: true }
    ];

    // Équipe : services ouverts et budgets du mois (le reste vient des réglages par défaut du widget)
    d.equipe = { services: {}, agents: {}, usage: { Documents: 4.2, Qualité: 1.6, Mémoire: 0.9, Recherche: 0.7, Développeur: 1.1, Trading: 0.4, Réseaux: 0.3, Santé: 0.2, Études: 0.5 } };

    // Écrans (fictifs)
    d.ecrans = [
      { id: o.uid(), nom: 'Écran principal', largeur: 2560, hauteur: 1440, role: 'Travail' },
      { id: o.uid(), nom: 'Écran gauche', largeur: 1920, hauteur: 1080, role: 'Mémoire' },
      { id: o.uid(), nom: 'Écran droit', largeur: 1920, hauteur: 1080, role: 'Équipe' }
    ];

    // Météo d'une ville imaginaire
    var ciels = ['Soleil', 'Nuageux', 'Éclaircies', 'Pluie', 'Couvert'];
    d.meteo = { lieu: 'Ville d’exemple', jours: [], heures: [] };
    for (i = 0; i < 7; i++) {
      var mn = entier(2, 8);
      d.meteo.jours.push({ jour: o.auj(i), min: mn, max: mn + entier(4, 9), ciel: choisir(ciels), pluie: entier(0, 80) });
    }
    for (i = 0; i < 24; i++) d.meteo.heures.push({ h: i, temp: Math.round(d.meteo.jours[0].min + (d.meteo.jours[0].max - d.meteo.jours[0].min) * (0.5 + 0.5 * Math.sin((i - 9) / 24 * 2 * Math.PI))), pluie: entier(0, 40) });

    // Énergie de la maison (kWh inventés) : 30 jours, 24 heures chacun
    for (i = 29; i >= 0; i--) {
      var heures = [];
      for (var hh = 0; hh < 24; hh++) heures.push(Math.round((0.15 + (hh >= 7 && hh <= 9 ? 0.6 : 0) + (hh >= 18 && hh <= 22 ? 0.9 : 0) + r() * 0.25) * 100) / 100);
      d.energie.push({ jour: o.auj(-i), heures: heures });
    }

    // Carte : lieux d'une ville imaginaire (coordonnées de 0 à 100)
    d.lieux = [
      { id: o.uid(), nom: 'Maison', type: 'maison', x: 42, y: 58 },
      { id: o.uid(), nom: 'Salle de sport', type: 'sport', x: 63, y: 40 },
      { id: o.uid(), nom: 'Bibliothèque', type: 'etude', x: 30, y: 30 },
      { id: o.uid(), nom: 'Parc', type: 'parc', x: 70, y: 70 },
      { id: o.uid(), nom: 'Marché', type: 'courses', x: 52, y: 22 }
    ];

    // Atelier d'images : créations faites par le code (des formes, pas des photos)
    ['Ville de nuit', 'Vague abstraite', 'Grille lumineuse', 'Forêt de points', 'Spirale bleue', 'Montagnes'].forEach(function (t, k) {
      d.images.push({ id: o.uid(), t: ilYa(k, 15), invite: t, graine: 1000 + k * 77 });
    });

    // Mails (inventés, adresses en exemple.test) : 14 messages, quelques-uns privés
    var expediteurs = [['Club de sport', 'club@exemple.test'], ['Bibliothèque', 'pret@exemple.test'], ['Banque fictive', 'info@exemple.test'], ['Équipe projet', 'projet@exemple.test'],
      ['Lettre du soir', 'lettre@exemple.test'], ['Professeur A', 'prof.a@exemple.test'], ['Ami B', 'ami.b@exemple.test'], ['Service client', 'aide@exemple.test']];
    [['Horaires des vacances', 'Le club ferme plus tôt la semaine prochaine.', 0, 0, false, false, 0.2],
     ['Livre à rendre', 'Ton livre est à rendre dans trois jours.', 1, 0, true, false, 1.5],
     ['Relevé du mois', 'Ton relevé fictif est prêt.', 2, 1, false, true, 3],
     ['Point de jeudi', 'On avance le point à 10 h ?', 3, 0, true, false, 4.5],
     ['Les nouvelles du soir', 'Trois articles choisis pour toi.', 4, 1, false, false, 9],
     ['Fiche à rendre', 'La fiche d’astronomie est à rendre vendredi.', 5, 0, true, false, 20],
     ['Sortie samedi', 'Partant pour une marche samedi matin ?', 6, 0, false, true, 26],
     ['Ta demande est close', 'Merci, ta demande est traitée.', 7, 1, false, false, 30],
     ['Nouveau planning', 'Le planning des cours est en ligne.', 0, 1, false, false, 48],
     ['Rappel de retour', 'Deux livres sont à rendre.', 1, 1, false, false, 52],
     ['Code d’accès', 'Ton code fictif expire bientôt.', 2, 1, true, true, 70],
     ['Maquette prête', 'La maquette est prête à relire.', 3, 1, true, false, 75],
     ['Lettre de la semaine', 'Le résumé de la semaine est là.', 4, 1, false, false, 100],
     ['Photos de la sortie', 'Les souvenirs de dimanche sont rangés.', 6, 1, false, true, 120],
     // V4 bis : un mail contient un lien de vidéo (imaginaire) : l'Archiviste le détecte (scénario A)
     ['Vidéo à regarder', 'Regarde cette vidéo sur les semis au chaud : lien YouTube (vidéo imaginaire).', 3, 0, false, false, 1]
    ].forEach(function (m) {
      d.mails.push({ id: o.uid(), t: maintenant - m[6] * 3600000, de: expediteurs[m[2]][0], adresse: expediteurs[m[2]][1], sujet: m[0], texte: m[1], lu: !!m[3], important: m[4], prive: m[5] });
    });

    // Atelier : 8 demandes (Demande → Préparation → Vérification → Validation)
    [['Widget Pas du jour', 3, 6], ['Modèle manquant : volcan', 0, 1], ['Thème plus contrasté', 1, 3], ['Export des notes en texte', 2, 4],
     ['Rappel de pause toutes les heures', 0, 2], ['Résumé du dimanche', 1, 8], ['Compteur de pages lues', 2, 10], ['Modèle manquant : marées', 0, 12]
    ].forEach(function (x) { d.atelier.push({ id: o.uid(), t: ilYa(x[2] / 24, 12), titre: x[0], etape: x[1] }); });

    // Conversation et journal
    d.conversation = [
      { qui: 'toi', t: ilYa(0, 8.1), texte: 'bonjour' },
      { qui: 'jarvis', t: ilYa(0, 8.1), texte: 'Bonjour. Une séance à 18 h, puis les phases de la Lune.' },
      { qui: 'toi', t: ilYa(0, 8.3), texte: 'note Idées : une carte des balades en forêt' },
      { qui: 'jarvis', t: ilYa(0, 8.3), texte: 'Note ajoutée dans Idées.' }
    ];
    [['note', 'Note créée dans Réflexion', 0, 7.9], ['tâche', 'Tâche faite : Ranger le bureau', 0, 8.6], ['forme', 'Forme du jour enregistrée', 0, 8.0],
     ['sport', 'Séance enregistrée : Gainage', 1, 19.2], ['trading', 'Trade papier refusé : risque trop haut', 1, 15.4], ['note', 'Note créée dans Sport', 2, 18.1],
     ['réglage', 'Données d’exemple activées', 0, 7.5]
    ].forEach(function (j) { d.journal.push({ t: ilYa(j[2], j[3]), mot: j[0], texte: j[1] }); });
    d.journal.sort(function (a, b) { return a.t - b.t; });

    /* ---------------- V5 : projets, nuits, sources (X et YouTube), documents, machine ---------------- */
    var parNom = {}; d.branches.forEach(function (b) { parNom[b.nom] = b; });
    // Deux projets, chacun avec son dossier dans la Mémoire (sous « Projets »), ses tâches et ses suivis
    function projet(id, nom, cree, phase, taches, notes, blocs) {
      var b = { id: 'b-' + id, nom: nom, cree: ilYa(cree), region: 'brasD', parent: parNom.Projets.id };
      d.branches.push(b);
      d.projets.push({ id: id, nom: nom, cree: ilYa(cree), branche: b.id, phase: phase, taches: taches.map(function (x, k) { return { id: id + '-t' + k, titre: x[0], faite: x[1] }; }), blocs: blocs });
      notes.forEach(function (n, k) { d.notes.push({ id: o.uid(), titre: n[0], texte: n[0] + '\n' + n[1], branche: b.id, cree: ilYa(cree - k), modifie: ilYa(k * 2 + 1, 18) }); });
    }
    projet('potager', 'Potager du balcon', 24, 'Semis', [['Choisir les pots', true], ['Commander les graines', true], ['Semer le basilic', true], ['Repiquer les tomates', false], ['Installer l’arrosage', false], ['Noter les récoltes', false]],
      [['Plan des bacs', 'Trois bacs au sud : tomates, basilic, salade. Voir [[Calendrier des semis]].'], ['Calendrier des semis', 'Basilic au chaud, puis dehors quand il fait doux.'], ['Matériel du potager', 'Pots, terreau, petit arrosoir.']],
      [{ id: 'potager-eau', type: 'calendrier', titre: 'Arrosage', suivi: true }]);
    projet('site', 'Site vitrine', 40, 'Maquette', [['Écrire les textes', true], ['Dessiner la page d’accueil', true], ['Choisir les couleurs', true], ['Faire la page Contact', false], ['Tester sur un petit écran', false]],
      [['Plan du site', 'Trois pages : accueil, travaux, contact.'], ['Textes courts', 'Une idée par écran. Voir [[Plan du site]].']],
      [{ id: 'site-heures', type: 'barres', titre: 'Heures par semaine', unite: 'h', suivi: true }]);
    d.suivis['potager-eau'] = { unite: '', valeurs: [] };
    [0, 2, 3, 5, 7, 8, 10, 12, 14, 15, 17, 19].forEach(function (k) { d.suivis['potager-eau'].valeurs.push({ id: o.uid(), t: ilYa(k, 9), v: 1 }); });
    d.suivis['site-heures'] = { unite: 'h', valeurs: [] };
    [2, 3.5, 3, 4.5, 4, 5].forEach(function (v, k) { d.suivis['site-heures'].valeurs.push({ id: o.uid(), t: ilYa((5 - k) * 7, 18), v: v }); });

    // La nuit : ce qui a été étudié, une idée au plus par projet
    d.nuit = {
      nuits: [0, 1, 2, 3, 4, 5, 6].map(function (k) { return { jour: o.auj(-k), etudiees: [9, 6, 11, 4, 8, 7, 5][k], liens: [4, 2, 6, 1, 3, 3, 2][k], idees: [2, 1, 1, 0, 1, 2, 0][k], duree: [48, 35, 62, 20, 41, 44, 26][k] }; }),
      idees: [
        { id: 'nuit-1', jour: o.auj(), projet: 'potager', titre: 'Arroser avant neuf heures', texte: 'Tes notes sur l’arrosage et sur le soleil disent la même chose : l’eau du matin s’évapore moins.', pas: 'Mettre un rappel à 8 h 30, trois fois par semaine.', sources: ['Calendrier des semis', 'Plan des bacs'], sort: 'nouvelle' },
        { id: 'nuit-2', jour: o.auj(), projet: null, titre: 'Réviser juste après la séance', texte: 'Les jours de sport, tes révisions du soir durent plus longtemps.', pas: 'Essayer deux soirs cette semaine.', sources: ['Plan de révision', 'Programme de la semaine'], sort: 'nouvelle' },
        { id: 'nuit-3', jour: o.auj(-1), projet: 'site', titre: 'Une seule phrase par page', texte: 'La note « Textes courts » et ton post le plus lu vont dans le même sens.', pas: 'Couper la page d’accueil de moitié.', sources: ['Textes courts'], sort: 'gardee' },
        { id: 'nuit-4', jour: o.auj(-2), projet: null, titre: 'Trier les photos par lieu', texte: 'Deux notes parlent d’un album.', pas: 'Faire un essai sur dix photos.', sources: ['Album photo annuel'], sort: 'rejetee' }
      ]
    };

    // Veille : posts X et vidéos YouTube enregistrés (tout est inventé), rangés par sujet
    [['video', 0.3, 'Semis au chaud : les cinq erreurs', 'Chaîne Balcon vert', 'Potager', 'Trop d’eau et pas assez de lumière : les deux causes des semis qui filent.', [['Arroser par le dessous', 2], ['Tourner les pots chaque jour', 5], ['Attendre deux vraies feuilles', 9]], ['potager'], 12, false],
     ['x', 0.5, 'Le quiz avant le cours', '@methode_exemple', 'Apprendre', 'Se tester avant de lire aide à retenir ce qui suit.', [['Trois questions suffisent'], ['Se tromper aide à retenir']], [], 0, false],
     ['video', 1.4, 'Une page web de dix kilo-octets', 'Chaîne Web léger', 'Web simple', 'Une page rapide se gagne sur les images et les polices.', [['Deux polices au plus', 3], ['Des images à la bonne taille', 7], ['Mesurer avant de couper', 11]], ['site'], 14, true],
     ['x', 2.2, 'Un bouton, une action', '@interface_exemple', 'Web simple', 'Chaque page a une seule chose à faire, visible sans défiler.', [['Un bouton principal par écran'], ['Le reste en texte simple']], ['site'], 0, true],
     ['video', 3.1, 'Observer la Lune sans matériel', 'Chaîne Ciel ouvert', 'Apprendre', 'La même heure chaque soir montre le cycle en deux semaines.', [['Dessiner la forme chaque soir', 1], ['La Lune se lève plus tard chaque jour', 6]], [], 8, true],
     ['x', 5.0, 'Dormir, le vrai entraînement', '@forme_exemple', 'Sommeil', 'La séance fatigue, la nuit fait progresser.', [['Une heure fixe'], ['Pas d’écran la dernière heure']], [], 0, true],
     ['video', 6.3, 'Tomates en pot : l’année entière', 'Chaîne Balcon vert', 'Potager', 'Un grand pot et une taille simple valent mieux que dix petits pots.', [['Pot de vingt litres au moins', 4], ['Tailler les gourmands', 10]], ['potager'], 16, true]
    ].forEach(function (x, k) { d.sources.push({ id: 'src-' + k, t: ilYa(x[1]), type: x[0], titre: x[2], auteur: x[3], sujet: x[4], resume: x[5], idees: x[6].map(function (y) { return { texte: y[0], min: y[1] }; }), projets: x[7], minutes: x[8], lu: x[9] }); });

    // Documents entrés dans la Mémoire (l'original n'est jamais modifié)
    [['Guide des constellations.pdf', 'PDF', 0.2, 'range', 'Études', 98, 0], ['Photo du tableau.jpg', 'Photo', 0.4, 'averifier', 'Études', 81, 2], ['Mémo vocal de lundi.m4a', 'Audio', 1.1, 'range', 'Idées', 95, 0],
     ['Facture de graines.pdf', 'PDF', 2.3, 'range', 'Projets', 99, 0], ['Conversations exportées.zip', 'Conversations', 3, 'range', 'Réflexion', 92, 0], ['Livret du robot.docx', 'Word', 0.1, 'attente', null, 0, 0]
    ].forEach(function (x, k) { d.documents.push({ id: 'doc-' + k, nom: x[0], sorte: x[1], t: ilYa(x[2]), etat: x[3], dossier: x[4], couverture: x[5], doutes: x[6] }); });

    // Machine : connecteurs, voix, diagnostic (simulés)
    d.connecteurs = [['agenda', 'Agenda', 'Tes rendez-vous dans Journée', true], ['mails', 'Mails, en lecture seule', 'Tes mails importants', true], ['notes', 'Dossier de notes', 'La Mémoire en fichiers', true], ['sport', 'Fichier de séances', 'Import CSV dans Forme', true], ['x', 'X', 'Tes posts enregistrés', false], ['video', 'YouTube', 'Les sous-titres des vidéos enregistrées', false]]
      .map(function (x) { return { id: x[0], nom: x[1], role: x[2], actif: x[3] }; });
    d.voix = { ecoute: false, lire: false, sensibilite: 'normale' };
    d.diagnostic = [['Mémoire', 'Toutes les notes se lisent', 'bon'], ['Sauvegarde', 'Copie de dimanche vérifiée', 'bon'], ['IA locale', 'Répond en moins de deux secondes', 'bon'], ['Carte graphique', 'Température normale', 'bon'], ['Pilote graphique', 'Une mise à jour attend', 'attention'], ['Espace disque', '63 % utilisés', 'bon'], ['Réseau', 'Seuls les services choisis sortent', 'bon'], ['Verrous', 'Tous fermés', 'bon']]
      .map(function (x) { return { nom: x[0], texte: x[1], etat: x[2] }; });
    // V5.5 : les anciennes conversations (inventées), avec le projet et le modèle utilisé
    function ia(nom, local, raison, effort) { return { nom: nom, local: local, effort: effort || 'Normal', auto: true, raison: raison }; }
    d.discussions = [
      [0.16, 'potager', 'Quand repiquer les tomates ?', ia('Claude Sonnet', false, 'question de tous les jours, rien de sensible'), [['quand repiquer les tomates ?', 'Tes notes disent : tomates au sud, dans le bac le plus profond. Repique quand le plant a cinq ou six feuilles et que les nuits sont douces.'], ['et l’arrosage ?', 'Le matin, trois fois par semaine. C’est dans « Calendrier des semis ».']]],
      [1.1, 'revisions', 'Les phases de la Lune, simplement', ia('Grand Chêne', true, 'ça touche à tes cours, donc ça reste sur ton PC'), [['explique les phases de la Lune', 'La Lune tourne autour de la Terre en vingt-neuf jours et demi. On voit plus ou moins sa partie éclairée : huit phases.'], ['fais-moi trois questions dessus', '1. Combien de phases ? 2. Combien de jours dure le cycle ? 3. Que voit-on à la nouvelle Lune ?']]],
      [1.4, 'site', 'Une page d’accueil plus courte', ia('Claude Opus', false, 'il faut réfléchir, rien de sensible', 'Approfondi'), [['compare mes deux idées de page d’accueil', 'La première dit tout, la seconde dit une seule chose. Tes notes préfèrent les textes courts : garde la seconde.']]],
      [3.2, 'forme', 'Mieux dormir avant une séance', ia('Grand Chêne', true, 'ça touche à ta santé, donc ça reste sur ton PC'), [['comment mieux dormir avant une séance ?', 'Tes notes conseillent une heure fixe et pas d’écran la dernière heure. Tes meilleures nuits suivent ces deux règles.']]],
      [4.3, '', 'Un script pour renommer des photos', ia('Rouage', true, 'ça parle de code, et il est déjà sur ton PC'), [['écris un script pour renommer des photos par date', 'Voici le plan : lire la date de la photo, fabriquer le nom, demander ton accord avant de renommer.']]],
      [9.5, 'potager', 'Trois bacs sur un petit balcon', ia('Claude Haiku', false, 'question courte, rien de sensible', 'Rapide'), [['comment ranger trois bacs ?', 'Le plus haut au fond, le basilic devant, la salade à mi-ombre.']]],
      [16.2, '', 'Des idées pour un mini podcast', ia('Claude Sonnet', false, 'question de tous les jours, rien de sensible'), [['propose des sujets pour mon mini podcast', 'Ta note dit dix minutes et un seul sujet. Trois pistes : le ciel du mois, un légume par épisode, apprendre à apprendre.']]],
      [24.4, 'site', 'Les couleurs du site', ia('Iris', true, 'il est question d’images'), [['quelle image pour la page d’accueil ?', 'Une seule grande image, claire, avec de l’espace à gauche pour le titre.']]],
      [47, '', 'Organiser la semaine', ia('Claude Sonnet', false, 'question de tous les jours, rien de sensible'), [['aide-moi à organiser ma semaine', 'Une matière par soir, trois séances, et le dimanche pour les projets.']]]
    ].map(function (x) {
      var t = Math.min(ilYa(x[0]), Date.now() - 60000 * 40), l = [];
      x[4].forEach(function (y, k) { l.push({ qui: 'toi', t: t + k * 120000, texte: y[0] }); l.push({ qui: 'jarvis', t: t + k * 120000 + 9000, texte: y[1], ia: x[3] }); });
      return { id: o.uid(), titre: x[2], projet: x[1], modele: x[3].nom, t: l[l.length - 1].t, messages: l };
    });
    // Business : une structure prête, éteinte (rien n'est vendu)
    d.business = { actif: false, etapes: [['Choisir une offre', true], ['Écrire la page de l’offre', true], ['Faire un essai avec une personne', false], ['Fixer un prix', false], ['Allumer la vente', false]].map(function (x, k) { return { id: 'biz-' + k, titre: x[0], faite: x[1] }; }) };
    return d;
  }

  window.JarvisDemo = { generer: generer, version: VERSION_DEMO };
})();
