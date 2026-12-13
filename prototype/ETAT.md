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
| 5 | Widgets et modules (un fichier chacun) | fait |
| 6 | Hologrammes à la demande et « JARVIS agit sur l'écran » | fait |
| 7 | Chat et Personnaliser | fait |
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
- Lot 5 : outils hologramme communs dans `js/holo.js` (holo, anneauJauges, cadran, filaire, carte3d, fluxCarres,
  vignette, choixVue). Les animations s'arrêtent seules quand la page est quittée ; mouvement réduit = image fixe.
- Lot 5 : « Ce que j'ai appris » s'appelle « J'ai appris » (titre de 3 mots maximum).
- Lot 5 : Machine, Météo, Énergie : valeurs inventées seulement en mode exemples ; sinon « Arrive avec le PC ».
  Machine affiche « simulé » (pas de badge).
- Lot 5 : Équipe : 9 services, 13 agents ; les 4 outils irréversibles (supprimer, envoyer, publier, dépenser)
  sont verrouillés sur « Demander » (les autres boutons sont désactivés).
- Lot 5 : Trading papier : un trade hors du mur de risque est refusé ET noté (statut « refusé »).
  Paliers : 0, 5, 15, 30, 60 trades clos.
- Lot 5 : X : écrire un post crée une note de la branche X (rien n'est publié).
- Lot 5 : Mémoire : 4 vues (js/galaxie.js, js/silhouette.js), même interface que la vue Réseau, plus `compte()`.
  État des branches : « actif » ou « en attente » (orange, aucune note depuis 7 jours).
  Région du corps : choisie en vue Silhouette, rangée dans la branche (`region`).
- Lot 5 : correction de la sphère quand des branches disparaissent (index de couleur borné).
- Lot 6 : un hologramme à la demande ouvre la page du widget, avec sa scène (`JARVIS.hologramme(sujet)`).
  Un sujet inconnu donne une réponse courte avec la liste des sujets.
- Lot 6 : chaque page de widget a « Épingler » (ou « Sur l'accueil » s'il y est déjà).
- Lot 6 : « JARVIS en action » dure environ 8 secondes, 4 étapes, bouton « Arrêter ».
  La sphère devient petite en haut ; rien n'est exécuté.
- Lot 7 : « séance : … » enregistre la séance et répond en 3 lignes, sans changer de page.
- Lot 7 : « bilan du matin / du soir » ouvre le Carnet et place le curseur sur le premier champ.
- Lot 7 : « démo action » revient d'abord à l'accueil.
- Lot 7 : Personnaliser : la colonne de gauche a 1 et 2, celle de droite 3 à 6 (sur téléphone : 1 à 6 dans l'ordre).
  « Densité de la sphère » est remplacée par « Qualité » (Auto, Légère, Pleine) dans « Effets ».
- Lot 1 : dans une scène, le viseur se place sur la première étiquette ; un clic sur une étiquette le déplace.

## Mesures

(à remplir au lot 9)

## Reste à faire

Voir le tableau des lots.
