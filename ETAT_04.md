# JARVIS 0.4 · une équipe qui apprend et s'entraîne : où on en est

Kayd dit « continue la 0.4 » : lire ce fichier, reprendre au premier lot non fini, sur la branche `app-0.4`.
La demande complète n'est pas dans ce dépôt (il est public).

**Preuves** : W = vu sur l'application installée, sur le Windows de GitHub · F = vu contre un faux serveur ou un faux programme · T = essai automatique seulement · N = navigateur.

## Lots
| Lot | Contenu | État |
|---|---|---|
| 0 | Plan, branche, PR en brouillon, documentation du jour | fait |
| 1 | Données de la 0.3 gardées (sauvegarde avant conversion), vitesse mesurée avant et après | écrit, essais de code et de navigateur bons ; essai installé en cours |
| 2 | Équipe : chefs de service, branche Progression, Coach (deux agents réunis), fiches de poste | écrit, essais de code et de navigateur bons ; essai installé en cours |
| 3 | Mémoire : « Corriger » partout, carnet par agent, cas retrouvés par le sens, niveaux, Évaluateur sur le vrai travail | écrit, essais de code et de navigateur bons ; essai installé en cours |
| 4 | Entraîneur : exercices vérifiés, examen réservé, bac à sable, résumé de la semaine | à faire |
| 5 | Entraînement réel : atelier Python à part, LoRA, conversion, Ollama, examen, adoption, retour, page « Progression » | à faire |
| 6 | Analyseur : clic sur un mot douteux, dictionnaire d'écriture | à faire |
| 7 | Révisions étanches, infos du lycée vers le matin, l'agenda et les alertes | à faire |
| 8 | PC : absent, utilisé, jeu ; plus de réveil programmé ni de plage de nuit | à faire |
| 9 | Chercheur : recherche web par la clé Gemini gratuite | à faire |
| Fin | Essais installés, relecture neuve, `GUIDE.md`, rapport, installateur | à faire |

## Architecture
- **Espaces** (`coeur/src/apprendre/mod.rs`) : tout ce qui s'apprend est rangé par espace. « commun », et un dossier à part pour chaque projet scellé. `coeur` ne sait pas ce qu'est un cours : un projet se déclare étanche, et le programme fait le reste.
- **Apprentissage** (`coeur/src/apprendre/`) : `cas` (demande, réponse, bonne réponse, d'où vient le texte), `niveaux`, `evaluer`, `entraineur`, `examen`, `jeu` (ce qui a le droit d'entrer dans un entraînement).
- **D'où vient un texte** : chaque cas porte son origine (Kayd, IA du PC, IA en ligne, page web, inconnue). Seuls « Kayd » et « IA du PC » entrent dans un entraînement. Dans le doute (« inconnue ») : dehors.
- **Atelier d'entraînement** (`modules/entrainement/`) : un programme Python à part, installé par un bouton, jamais chargé dans JARVIS. JARVIS lui donne un fichier de demandes et lit des lignes de nouvelles.
- **Présence** (`mains/src/presence.rs`) : absent, utilisé, jeu. Tout travail long demande à la présence s'il peut continuer.

## Choix faits (les plus prudents)
- **Où va ce qui est appris** : un tiroir commun (`apprentissage/`), un tiroir par projet (`etanches/<projet>/`). Un projet lit les leçons communes, l'inverse n'existe pas.
- **Exemples et exercices en base SQLite**, pas de plafond d'exercices ; les cas anciens de la 0.3 gardent l'origine « inconnue » : ils servent de leçons, jamais à un entraînement.
- **Un cas sûr sur trois** est réservé à l'examen, à partir du 7ᵉ. Un cas réservé ne sert ni d'exemple ni d'exercice.
- **Vitesse avant** (0.3, `coeur/tests/vitesse.rs`, 300 notes, 3 agents) : 7,6 ms entre « Entrée » et la demande envoyée à l'IA, demande de 8 226 octets. **Après** : voir plus bas.

## Documentation du jour (30/12/2026)
**Ollama 0.40.26** : `ADAPTER` est refusé (« LoRA adapters are no longer supported ») et Ollama ne quantifie plus un GGUF. Donc : fusionner, convertir (llama.cpp), quantifier (`llama-quantize`), puis `ollama create` avec deux `FROM` (le modèle, et le projecteur d'images). `RENDERER` et `PARSER` sont recopiés de `ollama show --modelfile` du modèle d'origine, sinon les outils se perdent (Qwen) ; Gemma 4 12B demande « 12b » dans le nom ou `gemma4-large`. llama.cpp conseillé : b13665, celui qu'Ollama embarque.
**Unsloth 2026.12.18** : marche sous Windows 11 sans WSL. Python 3.13, torch 2.14.1+cu130, transformers 5.27.1, trl 1.20.0, peft 0.22.0, environ 2,3 Go à télécharger. Versions figées, jamais mises à jour seules.
**Modèles d'origine** (Apache 2.0, sans compte) : Gemma 4 12B 23,9 Go, Qwen 3.5 9B 19,3 Go, Qwen3-VL 8B 17,5 Go (ou 7,7 Go déjà en 4 bits). 12 Go de carte : Qwen3-VL 8B sûr, Gemma 4 12B juste (chiffre estimé, aucun officiel). **Qwen 3.5 en 4 bits est déconseillé par Unsloth**, et en 16 bits il demande 22 Go : sur ce PC, l'Évaluateur ne pourra sans doute pas s'entraîner.
**Gemini, recherche Google** : gratuite seulement avec `gemini-2.5-flash-lite` (annoncé 500 par jour, plutôt 20 en vrai), et ce modèle peut être refusé à une clé neuve. Conditions du 23/03/2026 : 18 ans, offre payante obligatoire pour une application proposée en Europe, et interdiction d'apprendre, d'entraîner ou de choisir des pages à lire à partir des résultats.
**Pronote** (pronotepy 2.15.7) : contrôles = `Lesson.test` ; changement = `Lesson.canceled` et `Lesson.status` ; pas de notifications, on compare deux lectures.
**Windows** : inactivité `GetLastInputInfo` ; vidéo `CallNtPowerInformation(SystemExecutionState)` avec `ES_DISPLAY_REQUIRED` ; plein écran `SHQueryUserNotificationState` (ne distingue pas un jeu d'un film : liste réglable).
