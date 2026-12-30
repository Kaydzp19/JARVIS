# JARVIS 0.4 · une équipe qui apprend et s'entraîne : où on en est

Kayd dit « continue la 0.4 » : lire ce fichier, reprendre au premier lot non fini, sur la branche `app-0.4`.
La demande complète n'est pas dans ce dépôt (il est public).

**Preuves** : W = vu sur l'application installée, sur le Windows de GitHub · F = vu contre un faux serveur ou un faux programme · T = essai automatique seulement · N = navigateur.

## Lots
| Lot | Contenu | État |
|---|---|---|
| 0 | Plan, branche, PR en brouillon, documentation du jour | en cours |
| 1 | Données de la 0.3 gardées (sauvegarde avant conversion), vitesse mesurée avant et après | à faire |
| 2 | Équipe : chefs de service, branche Progression, Coach (deux agents réunis), fiches de poste | à faire |
| 3 | Mémoire : « Corriger » partout, carnet par agent, cas retrouvés par le sens, niveaux, Évaluateur sur le vrai travail | à faire |
| 4 | Entraîneur : exercices vérifiés, examen réservé, bac à sable, résumé de la semaine | à faire |
| 5 | Entraînement réel : atelier Python à part, LoRA, conversion, Ollama, examen, adoption, retour, page « Progression » | à faire |
| 6 | Analyseur : clic sur un mot douteux, dictionnaire d'écriture | à faire |
| 7 | Révisions étanches, infos du lycée vers le matin, l'agenda et les alertes | à faire |
| 8 | PC : absent, utilisé, jeu ; plus de réveil programmé ni de plage de nuit | à faire |
| 9 | Chercheur : recherche web par la clé Gemini gratuite | à faire |
| Fin | Essais installés, relecture neuve, `GUIDE.md`, rapport, installateur | à faire |

## Architecture
- **Espaces** (`coeur/src/espaces.rs`) : tout ce qui s'apprend est rangé par espace. « commun », et un dossier à part pour chaque projet scellé. `coeur` ne sait pas ce qu'est un cours : un projet se déclare étanche, et le programme fait le reste.
- **Apprentissage** (`coeur/src/apprentissage/`) : `cas` (demande, réponse, bonne réponse, d'où vient le texte), `carnets` (leçons), `niveaux`, `evaluer`, `entraineur`, `examen`, `jeu` (ce qui a le droit d'entrer dans un entraînement).
- **D'où vient un texte** : chaque cas porte son origine (Kayd, IA du PC, IA en ligne, page web, inconnue). Seuls « Kayd » et « IA du PC » entrent dans un entraînement. Dans le doute (« inconnue ») : dehors.
- **Atelier d'entraînement** (`modules/entrainement/`) : un programme Python à part, installé par un bouton, jamais chargé dans JARVIS. JARVIS lui donne un fichier de demandes et lit des lignes de nouvelles.
- **Présence** (`mains/src/presence.rs`) : absent, utilisé, jeu. Tout travail long demande à la présence s'il peut continuer.

## Choix faits (les plus prudents)
(complété à chaque lot)

## Documentation du jour
(complété au lot 0)
