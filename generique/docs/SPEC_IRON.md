# Spécification — interface « Iron Man » de la version générique web

Source : la demande du propriétaire du dépôt du 05/12/2026, sans donnée personnelle. Objectif : refaire l'ergonomie
et le visuel de l'interface web pour un résultat ultra propre, futuriste, fluide et sans bug.

## Règles

- Dépôt public : aucun secret, aucune donnée personnelle. Données fictives : voir « Suite du 05/12/2026 » plus bas.
- Branche `generique-iron` créée depuis `generique-web`. Travail dans `generique/` seulement (plus la CI si besoin).
  PR vers `generique-web`. Ni `main` ni `prototype-*`.
- Réutiliser ce qui marche (sphère, accueil, widgets, pages, conversation, tests). La personnalisation
  (mode édition, widgets sur mesure, apparence, export / import) ne régresse pas : adaptée, pas étendue.
- Reprise : `ETAT_IRON.md` (« TERMINÉ » en première ligne à la fin). Chaque lot : tests verts (Python, JavaScript,
  navigateur), CI verte Linux et Windows, commit en français, push.
- Style : fond #010409, bleu glacé #4CC9FF, orange activité #FF8A3D, jaune alerte #FFD84A, texte #F1F8FF,
  gris-bleu #8FA9C2 ; polices locales ; casse normale ; pas d'emoji ; contraste ≥ 4,5 ; zones tactiles ≥ 44 px ;
  carte ≤ 15 mots, ligne de liste ≤ 8 mots, aucune phrase > 10 mots ; mouvement réduit respecté ; aucun son ;
  aucune séquence de démarrage ; aucune barre ni menu latéral ; rien d'externe.

## Règles d'or

1. **Rien ne recouvre jamais la sphère.** Elle vit dans une zone exclusive, le **plateau**. Aucun autre élément ne
   coupe le rectangle du plateau, à aucune position de défilement ni pendant aucune transition. S'il faut de la
   place, c'est la sphère qui rapetisse ou se déplace.
2. **Une seule page.** Tout part des widgets : cliquer un widget en fait une page. Pas de barre, pas de menu.
3. **Tout est fluide** : transitions à ressort, aucune saccade, aucun saut de mise en page (CLS 0).

## Lots

- **I0** lire, mesurer (images par seconde, Lighthouse PC et mobile, poids, nombre de points), écrire cette spec
  et `ETAT_IRON.md`.
- **I1** structure de la page.
  - PC (≥ 1024 px) : plateau au centre, une voie de 3 widgets de chaque côté, tous visibles sans défiler à
    1440 × 900 et 1920 × 1080.
  - Mobile et tablette : plateau fixe en haut (≈ 45 % de la hauteur au départ, ≈ 22 % dès qu'on descend, de
    nouveau grand en bas), contenu qui défile dans sa propre zone, coupé net sous le plateau.
  - Six widgets globaux présents dès le premier lancement : santé, radar des objectifs, système, à valider,
    dépense IA, planification du jour ; état vide expliqué (une ligne, une action) ; ordre réglable.
  - Puis : idée du matin, journal récent, mémoire, dernière nuit, réglages ; une section par projet ;
    la conversation tout en bas.
  - Les trois actions guidées forment une rangée fine sous le plateau tant que rien n'est créé.
  - Apparition en fondu ; rotation de la sphère liée au défilement ; widget entièrement cliquable, au clavier aussi.
- **I2** widget → page : le widget s'agrandit en page (zoom uniforme et fondu, transform et opacity seulement), la sphère rapetisse en haut ;
  retour et Échap rendent l'accueil à l'identique (défilement compris) ; adresse `#/…` ; focus ; mouvement réduit = fondu.
  Page détail : graphique et historique des données saisies, réglages du widget, actions (ajouter une valeur,
  exporter, « Demander à JARVIS d'expliquer » = pas encore disponible ici).
- **I3** sphère : rendu GPU (points en instances, filaments en courbes, tout dans les shaders) ; cœur, halo,
  profondeur, impulsions sur les filaments, anneaux, titres au zoom ; respiration, dérive, rotation ; états veille,
  écoute, recherche, réponse, alerte ; qualité automatique (élevé, moyen, léger) avec régulateur et pause onglet caché ;
  vide au départ (structure seule, aucun faux neurone) ; un neurone par note réelle, un filament par lien réel ;
  titres seulement ; aucune synapse entre deux projets.
- **I4** naviguer : glisser pour tourner (inertie), flèches au clavier ; exploration plein écran au clic : tourner,
  zoomer, cliquer un neurone, suivre les liens, chercher un mot ; fiche du neurone à côté ou sous la sphère ;
  liste des notes équivalente au clavier et au lecteur d'écran ; sans note, un message et rien d'inventé.
- **I5** conversation en bas : sphère grande, dernier échange, champ ; historique dans sa page ; « / » et flèche
  ronde ; clavier iPhone géré ; écoute et pulsation ; assistant intégré sans IA, jamais de réponse simulée.
- **I6** hologrammes : scène JSON versionnée validée par `scene.schema.json`, catalogue fermé de briques ;
  sphère en haut, hologramme dessous avec balayage ; épingler = widget (exportable) ; aucun code exécuté ;
  aucune scène d'exemple ; entrée pour une future IA documentée dans `docs/SCENES_IA.md` (pas de clé, pas d'IA ici).
- **I7** performance : CLS 0, Lighthouse mobile visé 90, poids noté, chargement différé, aucun travail GPU hors écran ;
  honnêteté sur les mesures sans vrai GPU.
- **I8** tests automatiques : non-chevauchement (4 tailles, défilement de 0 à 100 % par pas de 10 %, pendant les
  transitions), premier écran, widget → page → retour, sphère, qualité, scènes, garde-fous, captures relues (4 tours max).
- **I9** docs : README FR et EN, `docs/INTERFACE.md`, `docs/SCENES_IA.md`. Pas de licence choisie. Pas de déploiement.

Priorités : I0, I1, I3, I4, I2, I5, I6, I8, I7, I9.

Cas « STOP » : secret ou donnée personnelle ; une règle d'or imposerait de recouvrir la sphère ou de retirer une
fonction voulue ; modification hors `generique/` ; clé ou service d'IA requis.

## Choix de réalisation

- **Le plateau** est un seul élément (`#plateau`) qui porte la toile de la sphère. Il change de place selon le mode :
  - PC, accueil : dans la case centrale du premier écran (entre les deux voies), puis dans la case au-dessus de la
    conversation en bas de page ; il défile avec la page, aucune autre case ne le touche ;
  - mobile : fixé en haut, sa hauteur suit le défilement ; la zone de défilement commence sous lui ;
  - page ouverte, hologramme : bande en haut ; la page commence sous la bande ;
  - exploration : plein écran, le reste a glissé hors de l'écran avant qu'il grandisse.
- **La zone de défilement** (`#defilement`) est séparée de la fenêtre : son bord haut suit le bas du plateau quand le
  plateau est fixé, ce qui coupe le contenu net sous la sphère.
- **Moteur** : WebGL écrit à la main (plus de bibliothèque 3D de 1,2 Mo), shaders pour tout le mouvement.

## Suite du 05/12/2026 : données fictives et fluidité

Demande : « tout ultra fluide » (iPhone et PC) et une version avec des données fictives, **remplie dès l'ouverture**
(choix du propriétaire du dépôt, qui remplace la règle « aucune donnée de démonstration » pour la version web).

- Données fictives : un fichier (`interface/donnees/fictif.json`), construites par les vraies opérations
  (`js/noyau/fictif.js`) aux dates du jour ; liens par le vrai rêve, planning par le vrai planificateur ; aucune personne
  réelle ; signalées en haut ; rien d'écrit avant une action ; « Tout effacer » définitif ; `?vide` pour un départ vide.
- Fluidité : animations en `transform` et `opacity` seulement (carte graphique), aucune capture d'écran, aucune
  réallocation de la toile pendant une animation, aucune mesure de mise en page pendant le défilement.

