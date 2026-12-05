# L'interface

Une seule page. Au centre : la **sphère**. Autour : tes **widgets**. En bas : la **conversation**.

## La règle d'or : rien ne recouvre la sphère

La sphère vit dans une zone à elle, le **plateau**. Aucun texte, aucune carte, aucune page ne passe dessus.
Quand il faut de la place, c'est la sphère qui rapetisse ou se déplace.

Un test le vérifie dans un vrai navigateur (`tests/navigateur/iron.mjs`) :

- à 4 tailles : iPhone 390×844, tablette 768×1024, PC 1440×900 et 1920×1080 ;
- en défilant de 0 à 100 %, par pas de 10 % ;
- **pendant** les animations, image par image (ouvrir une page, revenir, explorer).

## Sur PC

- Trois zones : 3 widgets à gauche, la sphère au milieu, 3 widgets à droite. Tout tient sans défiler.
- Les six widgets par défaut : Santé et forme du jour, Radar des objectifs, Système, À valider, Dépense IA,
  Planification du jour. Puis, plus bas : Idée, Journal, Mémoire, Dernière nuit, Réglages, et tes projets.
- Sous la sphère : trois actions (créer un projet, ajouter des widgets, importer), tant que rien n'existe.
- Tout en bas : la sphère revient, grande, au-dessus de la conversation.

## Sur téléphone

- La sphère est fixée en haut : grande au départ (≈ 45 %), petite dès qu'on descend (≈ 22 %), grande en bas.
- Les widgets défilent **sous** elle. Clavier ouvert : la sphère se fait petite, le champ reste visible.

## Un widget devient une page

1. Clic (ou Entrée) sur une carte. Toute la carte est cliquable.
2. La sphère rapetisse en bande en haut. La carte s'agrandit jusqu'à devenir la page (zoom et fondu, sans texte déformé).
3. Retour (bouton, Échap, bouton précédent) : la page redevient la carte. L'accueil revient **à l'identique**,
   position de défilement comprise. Le focus revient sur la carte.

La page d'un widget : sa valeur, **Ajouter une valeur**, la courbe et l'historique, la taille et l'emplacement,
**Exporter ce widget**, et **Demander à JARVIS d'expliquer** (pas encore disponible : aucune IA branchée).

## Explorer la sphère

- Clic sur la sphère, ou Entrée quand elle a le focus : elle prend tout l'écran. Le contenu s'écarte **avant**.
- Glisser pour tourner (avec élan), flèches du clavier, molette ou pincement pour zoomer, boutons − et +.
- Un neurone = une de tes notes. Un filament = un lien entre deux notes **du même projet**. Rien d'inventé.
- Clic sur un neurone : sa fiche (titre, projet, liens). Suivre un lien de neurone en neurone.
- Chercher un mot : une vague orange, puis seules les notes trouvées restent allumées.
- La liste des notes, à côté (PC) ou dessous (téléphone), double la sphère : clavier et lecteur d'écran.
- Sans note : « Ajoute une note pour créer le premier neurone. »

## Les états de la sphère

| État | Quand | Ce qu'on voit |
| --- | --- | --- |
| Veille | par défaut | rotation lente |
| Écoute | le champ de la conversation a le focus | anneau proche, resserrement |
| Recherche | une recherche dans l'exploration | vague orange |
| Réponse | une réponse s'écrit | une pulsation par mot |
| Alerte | un widget dépasse **vraiment** son seuil | anneaux jaunes |

## Qualité automatique

- Trois niveaux : élevé (30 000 points), moyen (12 000), léger (5 000).
- Au départ, un mini-test d'environ 60 images choisit le niveau.
- Ensuite : plus de 20 ms par image pendant 2 s, on baisse d'un niveau. Fluide 10 s (et 20 s après une baisse), on remonte.
- Onglet caché ou sphère hors de l'écran : plus aucun calcul.
- Sans processeur graphique (rendu logiciel) : niveau léger, et la sphère ne bouge que quand on la touche.
- Réglages → Apparence → « Qualité de la sphère » : Automatique, Élevé ou Léger.

## Hologrammes

Une scène de points et de filaments, à partir de tes vraies données : « montre mes notes », « affiche mes
objectifs », « montre <nom d'un widget> ». La sphère passe en bande, la scène apparaît avec un balayage.
**Épingler** en fait un widget de l'accueil. Le format est décrit dans [SCENES_IA.md](SCENES_IA.md).

## Fluidité

- Les animations ne touchent que `transform` et `opacity` : la carte graphique les fait seule, sans recalculer la page.
- Pendant qu'elle change de taille, la sphère garde sa toile ; la toile prend sa vraie taille une fois immobile.
- Au défilement, rien n'est mesuré (des observateurs suivent ce qui est visible) ; les sections loin de l'écran ne
  sont ni mises en page ni dessinées.

## Données fictives

À la première ouverture : 4 projets inventés, des notes reliées, des objectifs, des valeurs et un planning, aux dates
du jour. L'étiquette « Données fictives », en haut, mène à « Tout effacer » : départ vide, pour de bon.

## Accessibilité et confort

- Contraste ≥ 4,5, cibles tactiles ≥ 44 px, tout au clavier, focus visible.
- Mouvement réduit (réglage du système) : fondus simples, sphère immobile, aucun balayage.
- Polices locales, aucun son, aucune séquence de démarrage, rien de chargé depuis un autre site.

## Raccourcis

| Touche | Effet |
| --- | --- |
| `/` | aller à la conversation |
| Échap | fermer la page ou l'exploration |
| Flèches (sphère sélectionnée) | tourner la sphère |
| Entrée ou Espace (sphère sélectionnée) | explorer |
