EN COURS

# État du prototype JARVIS · HUD V3

Ce fichier sert à reprendre le travail après une coupure.
Branche : `prototype-hud-v3` (créée depuis `main`). On ne travaille que dans `prototype/`.
À chaque reprise : lire ce fichier et continuer au premier lot « à faire ».

## Lots

| Lot | Sujet | État |
|-----|-------|------|
| 1 | Style sombre, sobre, hologramme (couleurs, .holo, viseur, textes sans « … ») | fait |
| 2 | La sphère plus détaillée, sans anneau, onde pleine largeur | fait |
| 3 | Défilement (js/defilement.js) et conversation en bas | fait |
| 4 | Mode démo (js/demo.js, clé `jarvis.demo.v1`) | fait |
| 5 | Widgets et modules (un fichier chacun) | à faire |
| 6 | Hologrammes à la demande et « JARVIS agit sur l'écran » | à faire |
| 7 | Chat et Personnaliser | à faire |
| 8 | Mode d'emploi (LISEZMOI.md) | à faire |
| 9 | Tests Playwright et revue visuelle | à faire |

## Choix faits (cas ambigus, le plus simple)

- Lot 1 : la grille de fond, la ligne d'horizon, les coins d'écran et la ligne sous l'en-tête sont supprimés.
- Lot 1 : les équerres sont dessinées en fond (dégradés) ; le pseudo-élément `::before` porte les lignes
  de balayage. Tous les panneaux ont la classe `holo` (ajoutée par `api.panneau`).
- Lot 1 : `couper()` coupe à la fin d'un mot, sans « … ». Les lignes grises des cartes tiennent sur deux lignes.
- Lot 2 : la sphère n'utilise aucun dessin d'arc ni de cercle : les lueurs sont de petites images floues
  préparées une fois (plus rapide), les points sont de petits carrés.
- Lot 2 : la trame (méridiens, parallèles) s'efface près du bord pour ne jamais tracer de cercle net.
- Lot 2 : le sélecteur des 4 vues et « État des branches » (actif / en attente) sont faits au lot 5,
  avec les vues Galaxie et Silhouette.
- Lot 3 : la sphère est un canvas plein écran, fixe ; les cartes défilent par-dessus.
- Lot 3 : espace vide en bas = 95 % de la hauteur sur PC, 72 % sur téléphone (assez pour tout effacer).
- Lot 3 : l'espace de conversation fait au moins 232 px de haut sur PC.
- Lot 3 : sur PC, « Personnaliser » est dans l'en-tête ; sur téléphone, sous les cartes.
- Lot 3 : les alertes s'affichent sous la sphère et, en bas, dans la conversation.
- Lot 3 : une carte qui s'efface ne joue pas son apparition en projection.
- Lot 4 : le mode est rangé dans la clé `jarvis.mode` (« demo » ou « reel ») ; sans cette clé, les exemples sont actifs,
  même si de vraies données existent déjà (elles restent à part, intactes).
- Lot 4 : les exemples sont refaits chaque jour (dates relatives justes) ; ce qu'on y ajoute dure donc une journée.
- Lot 4 : basculer ne sauvegarde rien : les vraies données ne sont jamais réécrites.
- Lot 4 : « Tout effacer » en mode exemples remet des exemples neufs.
- Lot 4 : le nouveau modèle de données (sport, carnet, trading, X, équipe…) est décrit dans `vierge()` du noyau.
- Lot 4 : le Radar des objectifs passe au format « maxxing » (domaines, compétences départ → actuel → cible, projets) ;
  l'ancien format ({ nom, pct }) est converti au chargement.
- Lot 1 : dans une scène, le viseur se place sur la première étiquette ; un clic sur une étiquette le déplace.

## Mesures

(à remplir au lot 9)

## Reste à faire

Voir le tableau des lots.
