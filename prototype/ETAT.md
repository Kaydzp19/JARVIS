EN COURS

# État du prototype JARVIS HUD

Ce fichier sert à reprendre le travail après une coupure.
Il dit ce qui est fait, ce qui reste à faire, et les mesures.

## Lots

| Lot | Sujet | État |
|-----|-------|------|
| 1 | En-tête et salon (accueil) | fait |
| 2 | La sphère (js/sphere.js) | fait |
| 3 | Le noyau et les pages de widget | fait |
| 4 | La mémoire (vues Sphère et Réseau) | fait |
| 5 | Les widgets | fait |
| 6 | Conversation | fait |
| 7 | Personnaliser et Demander un widget | fait |
| 8 | Publication et mode d'emploi | à faire |
| 9 | Tests et revue visuelle | à faire |

## Choix faits (cas ambigus, le plus simple)

- Fichiers en plus de la liste : `js/memoire.js`, `js/conversation.js`, `js/reglages.js`
  (pour garder `js/noyau.js` lisible). `tests/serveur.js` sert les fichiers pour les tests.
- Rayon de la sphère : 37 % du plus petit côté, réduit si besoin pour que
  l'anneau extérieur (1,42 R) ne soit jamais coupé.
- Une branche sans note disparaît (après suppression de sa dernière note).
- Le journal garde 600 lignes au plus, la conversation 300 messages.
- Une tâche, une note ou un minuteur créé depuis sa page ajoute aussi le widget à l'accueil.
- Mots-clés du journal en plus : forme, objectif, minuteur, rappel.
- Les captures de la revue visuelle ne sont pas publiées dans le dépôt (trop lourdes).
