# Améliorations pour l'application 0.2

Ce que la démo web V5 (`prototype/`, branche `prototype-hud-v5`) change, à reporter plus tard dans l'application.
Rien n'a été modifié dans l'application. « Vrai » = ce qu'il faudra brancher, simulé dans la démo.

## Accueil

| Changement | Où le voir | Vrai, dans l'application |
|---|---|---|
| Sphère au centre, widgets en 3 tailles, deux pages, aucun défilement | `js/accueil.js` | Rien : même code |
| Barre toujours visible ; la sphère se réduit quand une réponse s'affiche | `js/espace.js`, `css/v5.css` | Rien |
| Une phrase de résumé sous la sphère | `js/accueil.js` | L'IA locale peut l'écrire |
| Points de la sphère répartis régulièrement, noms lisibles, orange seulement en activité | `js/sphere.js` | Rien |
| Stop discret mais toujours là | `index.html` | Garder le vrai Stop |

## Mini-apps

| Changement | Où le voir | Vrai, dans l'application |
|---|---|---|
| 13 mini-apps à onglets à la place des dossiers | `js/fiches.js`, `js/appli.js` | Rien |
| Mémoire en trois colonnes, `[[ ]]`, Ctrl+O, enregistrement automatique, dossiers, annuler | `widgets/cahier.js` | Lire et écrire les vrais fichiers du coffre |
| Forme : score expliqué, muscles colorés, CSV ; aucune dépendance à une application | `widgets/corps.js` | Import de fichier par la passerelle, règles à valider |
| Veille : un flux X et YouTube, regroupé par sujet | `widgets/sources.js` | Sous-titres et posts réels, analyse par l'IA |
| Nuit : idée, raison, premier pas, garder ou rejeter | `widgets/nuit.js` | Brancher sur la vraie nuit |
| Documents, Connexions, Voix, Diagnostic, Business | `widgets/connexions.js` | Déjà dans l'application : reprendre la présentation |
| Contrôle : la liste des changements et la corbeille | `widgets/connexions.js` | Relier au journal des actions |
| Machine : les réglages rares regroupés | `js/fiches.js` | Rien |

## Agent d'entretien et projets

| Changement | Où le voir | Vrai, dans l'application |
|---|---|---|
| Une fiche de données pour chaque widget | `docs/FICHES.md` | L'IA locale remplit la fiche ; le code la vérifie |
| Phrase, aperçu, accord, « annule » | `js/entretien.js` | Garder les mêmes étapes |
| Projets étanches, chacun son widget et ses notes | `js/entretien.js`, `js/fiches.js` | Relier aux projets scellés |
| Brique manquante : le dire, proposer la plus proche | `js/entretien.js` | Claude Code l'écrit, sur accord |
| Ce que l'agent ne peut pas toucher | `js/entretien.js` | Le refuser aussi côté programme, pas seulement à l'écran |

## V5.5 : fluidité, accueil et conversation

Branche `prototype-hud-v5-5`. Ces lignes remplacent celles du dessus quand elles se contredisent (barre, deux pages).

| Changement | Où le voir | Vrai, dans l'application |
|---|---|---|
| Aucune limite d'images par seconde, même vitesse à 60, 144 et 240 Hz | `js/sphere.js`, `js/modeles.js` | Rien ; prévoir une limite sur batterie ou en jeu |
| Qualité qui baisse et remonte seule, « fps » pour la voir | `js/sphere.js`, `js/fluidite.js` | Rien |
| Mise en page de 900 × 600 à 3840 × 2160 | `js/accueil.js`, `css/v5-5.css` | Fixer 900 × 600 comme taille minimale de fenêtre |
| Une page : sphère, tous les widgets, conversation | `js/accueil.js`, `js/noyau.js` | Rien |
| « / » de partout, projet déjà choisi, Échap revient | `js/noyau.js` | Un raccourci Windows global pourrait l'ouvrir |
| La petite sphère ramène à l'accueil | `js/noyau.js` | Rien |
| Choix du modèle, avec Auto et sa raison | `js/ia.js` | Relier au routeur ; lire la vraie liste des modèles installés et leur taille |
| Santé, cours, mots de passe : local seulement | `js/ia.js` | À refaire côté programme : l'écran ne protège rien à lui seul |
| Effort en quatre niveaux | `js/ia.js` | Relier au vrai réglage de réflexion de chaque modèle, avec un budget |
| Conversation limitée à un projet, historique, reprise | `js/dialogue.js` | Enregistrer dans les vrais fichiers, projets scellés compris |

## Retiré

Le viseur, le bouton Personnaliser, le rangement à la souris, les dossiers de l'accueil.

## À décider avant de reporter

0. La règle du local reconnaît des mots. Dans l'application, une IA locale devra relire la question, et garder en local en cas de doute.

1. Le regroupement des 13 mini-apps te convient-il après quelques jours d'essai ?
2. Les seuils de récupération des muscles sont des règles simples : à ajuster avec tes vraies séances.
3. Les phrases que tu utilises vraiment : elles serviront d'exemples à l'IA.
