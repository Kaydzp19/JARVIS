TERMINÉ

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
| 8 | Publication et mode d'emploi | fait |
| 9 | Tests et revue visuelle | fait |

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

## Mesures (13/12/2026)

- Tests automatiques : `node prototype/tests/tests.js` → 312 réussis, 0 échoué.
- Captures de revue : `node prototype/tests/captures.js` (dans `tests/captures/`, non publiées).
- Sphère : 60 images/s en 1440 × 900 ; 57 à 60 images/s en 390 × 844 avec processeur ralenti × 4.
- Aucune erreur dans la console, aucune requête vers un autre site.

## Revue visuelle (3 tours)

1. Téléphone : la sphère passait après les widgets → corrigé (sphère et chat d'abord).
   Mini-radar qui débordait de sa carte → corrigé. Textes des scènes trop petits sur
   téléphone → taille constante à l'écran. Neurones trop petits → agrandis, grappes plus larges.
   Vue Réseau qui sortait une branche de l'écran en choisissant une note → corrigé.
2. Téléphone : la petite sphère des pages était en bas → remise en haut. Chiffre « cœurs »
   du widget Système qui touchait son étiquette → corrigé. Cases à cocher au style HUD.
3. Vérification aux 4 tailles (390, 768, 1440, 1920) : rien de coupé, sphère jamais recouverte.

## Non vérifié

- Sur un vrai iPhone ou Android (seulement simulé dans Chromium).
- Le glisser au doigt sur un vrai écran tactile.
- Le déploiement Vercel (à faire par toi, voir LISEZMOI.md).

## Reste à faire (plus tard)

- IA, voix, hologrammes, vue « anneau » de la mémoire, application Windows.
