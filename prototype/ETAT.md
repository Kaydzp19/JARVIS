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
| 3 | Défilement (js/defilement.js) et conversation en bas | à faire |
| 4 | Mode démo (js/demo.js, clé `jarvis.demo.v1`) | à faire |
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
- Lot 1 : dans une scène, le viseur se place sur la première étiquette ; un clic sur une étiquette le déplace.

## Mesures

(à remplir au lot 9)

## Reste à faire

Voir le tableau des lots.
