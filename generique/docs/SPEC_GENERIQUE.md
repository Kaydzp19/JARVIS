# Cahier des charges — JARVIS générique (G1 révisé, 04/12/2026)

Ce fichier reprend la demande, **sans aucune donnée personnelle**, pour pouvoir reprendre le travail à tout moment.
L'état d'avancement est dans `../ETAT_GENERIQUE.md`.

## But

Une version **générique et vide** de JARVIS, que n'importe qui personnalise entièrement **depuis l'application**,
jamais en modifiant des fichiers, avec des écrans simples et compréhensibles. Pour d'autres personnes (ouverture
du code plus tard) et comme base propre.

## Règles

- Dépôt public : aucun secret, aucune donnée personnelle, données fictives seulement. Aucune fusion dans la branche principale.
- Branche `generique` créée depuis `prototype-v7`. Tout le travail est dans `generique/` (code autonome : `noyau/`,
  `interface/`, `modules/`, `connecteurs/`, `tests/`, `docs/`, `i18n/`). Hors de ce dossier : seulement la CI (pour lancer
  ses tests) et une ligne de renvoi dans `ETAT_V7.md`. PR finale vers `prototype-v7`.
- À chaque fin de lot : tests verts (Python, JavaScript, navigateur, croisés), CI verte Linux et Windows, commit en français, push.
- Arrêt seulement si : un secret ou une donnée perso risque d'aller dans le dépôt ; une modification hors `generique/`
  serait nécessaire (la signaler, ne pas la faire) ; une dépense hors plafond.

## Principes

1. Tout se personnalise depuis l'interface : aucun nom de personne, de projet, de sujet, de service ou de langue dans le code.
   Un fichier de réglages avancé peut exister, jamais obligatoire.
2. Chaque réglage : un libellé simple, une aide d'une phrase (15 mots au plus) avec un exemple, une valeur par défaut sûre,
   un bouton Réinitialiser. Éditeurs guidés pas à pas.
3. Au départ tout est vide et coupé, sauf le cerveau (mémoire, journal, à valider). Chaque module montre ses permissions avant activation.
4. La configuration est une donnée JSON validée par un schéma, exportable et importable.
5. La logique du noyau Python a un jumeau JS, avec des tests croisés.
6. Style : page unique qui défile, sphère fixe, conversation en bas ; pas de barres ; les pages s'ouvrent depuis les widgets ;
   pas de majuscules forcées, pas de texte coupé, pas d'emoji ; budgets de mots ; contraste 4,5 et cibles de 44 px.
7. Extensions (voix, mails, veille web, contrôle du PC) : coquilles de démonstration marquées « démo ».
   Les 4 actions irréversibles demandent une confirmation et ne sont pas modifiables par l'IA.

## Lots

- **G0** inventaire des données personnelles ; test de généricité (mots interdits + secrets) ; copie des seules parties génériques ; risque de divergence noté.
- **G1** projets étanches (créer, renommer, archiver, supprimer avec confirmation ; icône SVG et couleur ; `projet.json`) ;
  registre de modules (`module.json`) ; dossier de données hors du dépôt ; schémas avec libellé, aide, exemple, défaut ;
  historique des 20 derniers changements avec sauvegarde automatique.
- **G2** accueil vide avec 3 actions guidées qui disparaissent une fois faites ; mode édition (ajouter, retirer, renommer,
  taille S/M/L, ordre par glisser sur PC ou haut/bas sur iPhone, interrupteur par module et par projet, disposition
  enregistrée et réinitialisable) ; assistant de widget sur mesure (titre, 8 types, 6 sources, rafraîchissement, seuils,
  projet) avec aperçu en direct et page automatique ; les 11 widgets de base.
- **G3** créer un projet vide, ou par un entretien de 5 questions dont le résultat va dans « À valider » ; page du projet.
- **G4** assistant d'assistants (nom, rôle, consigne, liste fermée d'outils expliqués, niveau de modèle, mémoire propre,
  tours max, droits d'écriture lecture seule par défaut, « Essayer » en bac à sable ; jamais plus que les droits du projet) ;
  modèles de sortie (sections ordonnées, variables {sujet} {date} {sources} {projet}, Markdown, nommage, aperçu) ; 4 modèles neutres.
- **G5** dépôt par projet ; faux lecteurs génériques ; constructeur de traitement (déclencheur ; étapes extraire, classer,
  restructurer, vérifier, valider, ranger, compresser ; « À classer » ; local par défaut ; « Traiter maintenant » ;
  relecture des seuls passages douteux) ; planificateur générique (blocs d'un calendrier ICS cible, les autres en lecture,
  déplacements manuels respectés, avis d'une ligne avec Annuler).
- **G6** imports de fichiers CSV/JSON/ICS/Markdown avec correspondance des colonnes et essai à blanc ;
  connecteurs dans `connecteurs/<nom>/` ; `docs/CREER_UN_CONNECTEUR.md` ; un `exemple-api` fictif.
- **G7** modules organisation, agenda, briefing, santé, objectifs (un seul scénario, jalons, score, radar), cerveau, coquilles d'extensions.
- **G8** aide de chaque champ ; niveaux Simple / Avancé ; assistants de 7 étapes au plus avec résumé et « Passer en mode libre » ;
  glossaire ; pas de jargon en Simple ; messages d'erreur simples avec une solution ; personnalisation par la conversation
  (intentions scriptées, propositions dans « À valider ») ; apparence (nom, ton, palette avec garde de contraste 4,5, densité,
  taille du texte 16–20, sphère, animations réductibles) ; français et anglais, toutes les chaînes dans `i18n/`, tests de complétude et d'absence de texte en dur.
- **G9** export / import sans données ni secrets (aller-retour testé) ; « Charger des données d'exemple » retirable sans trace ; Réglages en 16 sections repliées.
- **G10** test central dans un navigateur sans écran, depuis la version VIDE, uniquement par l'interface :
  1. projet « Étude » ; 2. assistant de relecture ; 3. modèle « Séance » (quiz de 8, fiche d'une page, explication, exercices) ;
  4. traitement dépôt → transcrire → classer → restructurer (assistant + modèle) → valider si confiance ≥ 0,8 → ranger ;
  5. dépôt d'un faux fichier et « Traiter maintenant » : la note suit le modèle, couverture 100 %, passage douteux signalé ;
  6. règle de planification sur un ICS fictif, séances de 60 min ; 7. trois widgets sur mesure (prochaine séance, notes
  à valider, courbe de progression depuis un CSV) ; 8. ils apparaissent dans la section du projet et ouvrent leur page ;
  9. exporter, remettre à zéro, importer : tout est identique. Compter clics et étapes.
  Tests de simplicité : chaque champ a libellé, aide ≤ 15 mots et défaut ; chacun se réinitialise ; chaque assistant ≤ 7 étapes
  avec résumé ; chaque écran d'édition ≤ 60 mots ; pas de jargon en Simple ; Annuler et Rétablir ; configuration invalide →
  message simple ; premier widget sur mesure en 6 clics au plus depuis l'accueil vide. Tests croisés Python ↔ JS : validation,
  rendu des modèles, traitement, planificateur, score d'objectif, intentions.
- **G11** captures 390×844, 1440×900, 1920×1080 relues (4 tours au plus) ; docs FR + EN : README, `PREMIERS_PAS`, `PERSONNALISER`,
  `CREER_UN_CONNECTEUR`, `RECREER_UN_PROJET`, `CHANGEMENTS_GENERIQUE` ; aucun vrai nom, service ou sujet ; « licence à décider » dans l'état.

Priorité si le temps manque : G0, G1, G2, G3, G4, G5, G8, G10, puis G9, G6, G7, G11.
