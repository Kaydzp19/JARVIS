# JARVIS 0.4 · une équipe qui apprend et s'entraîne : où on en est

Kayd dit « continue la 0.4 » : lire ce fichier, reprendre au premier lot non fini, sur la branche `app-0.4`.
La demande complète n'est pas dans ce dépôt (il est public).

**Preuves** : W = vu sur l'application installée, sur le Windows de GitHub · F = vu contre un faux serveur ou un faux programme · T = essai automatique seulement · N = navigateur.

## Lots
| Lot | Contenu | État |
|---|---|---|
| 0 | Plan, branche, PR en brouillon, documentation du jour | fait |
| 1 | Données de la 0.3 gardées (sauvegarde avant conversion), vitesse mesurée avant et après | fait, W |
| 2 | Équipe : chefs de service, branche Progression, Coach (deux agents réunis), fiches de poste | fait, W |
| 3 | Mémoire : « Corriger » partout, carnet par agent, cas retrouvés par le sens, niveaux, Évaluateur sur le vrai travail | fait, W (correction, montée, descente) |
| 4 | Entraîneur : exercices vérifiés, examen réservé, sans action réelle, résumé de la semaine | fait, T et F |
| 5 | Entraînement réel : atelier Python à part, LoRA, conversion, Ollama, examen, adoption, retour, page « Progression » | fait, W avec un modèle minuscule et sans carte graphique (0 puis 9 sur 10 à l'examen, adopté, retour). **Jamais vu** : la vraie carte de Kayd et les vrais modèles |
| 6 | Analyseur : clic sur un mot douteux, dictionnaire d'écriture | fait, T et N |
| 7 | Révisions étanches, infos du lycée vers le matin, l'agenda et les alertes | fait, W (mots témoins absents partout ailleurs) |
| 8 | PC : absent, utilisé, jeu ; plus de réveil programmé ni de plage de nuit | fait, W (jeu simulé) |
| 9 | Chercheur : recherche web par la clé Gemini gratuite | fait, F (jamais avec une vraie clé) |
| Fin | Essais installés, relecture neuve, `GUIDE.md`, rapport, installateur | fait ; reste le clic « Publish release » si la publication est refusée depuis la séance |

## Derniers essais (31/12/2026, commit 8f04d06, tous verts)
Mise à jour depuis la 0.3 : 88. Coque vide : 25. Sans IA : 60. Avec une vraie petite IA : 20 et 73, sur six machines différentes. Entraînement : 18. Tests du code : 495.
Enregistrement traité en 50 à 105 s (135 à 325 avant la réparation), réponse de JARVIS pendant ce temps : 0,4 à 3,8 s au pire (5 à 17 avant).

## Architecture
- **Espaces** (`coeur/src/apprendre/mod.rs`) : tout ce qui s'apprend est rangé par espace. « commun », et un dossier à part pour chaque projet scellé. `coeur` ne sait pas ce qu'est un cours : un projet se déclare étanche, et le programme fait le reste.
- **Apprentissage** (`coeur/src/apprendre/`) : `cas` (demande, réponse, bonne réponse, d'où vient le texte), `niveaux`, `evaluer`, `entraineur`, `examen`, `jeu` (ce qui a le droit d'entrer dans un entraînement).
- **D'où vient un texte** : chaque cas porte son origine (Kayd, IA du PC, IA en ligne, page web, inconnue). Seuls « Kayd » et « IA du PC » entrent dans un entraînement. Dans le doute (« inconnue ») : dehors.
- **Atelier d'entraînement** (`modules/entrainement/`) : un programme Python à part, installé par un bouton, jamais chargé dans JARVIS. JARVIS lui donne un fichier de demandes et lit des lignes de nouvelles.
- **Présence** (`mains/src/presence.rs`) : absent, utilisé, jeu. Tout travail long demande à la présence s'il peut continuer.

## Choix faits (les plus prudents)
- **Où va ce qui est appris** : un tiroir commun (`apprentissage/`), un tiroir par projet (`etanches/<projet>/`). Un projet lit les leçons communes, l'inverse n'existe pas.
- **Exemples et exercices en base SQLite**, pas de plafond d'exercices ; les cas anciens de la 0.3 gardent l'origine « inconnue » : ils servent de leçons, jamais à un entraînement.
- **Un cas sûr sur trois** est réservé à l'examen, à partir du 7ᵉ. Un cas réservé ne sert ni d'exemple ni d'exercice, sauf si Kayd repose la même question : sa correction lui est alors rendue. Deux questions presque identiques restent du même côté.
- **Niveaux** : Autonome = une tâche sur cinq relue ; un agent « Auto » de la 0.3 arrive Confirmé ; un agent neuf commence à l'Essai.
- **Web de l'Entraîneur** : seulement les adresses officielles d'encyclopédies libres, avec des recherches écrites d'avance ; jamais Gemini ni Claude (leurs conditions l'interdisent). Le code écrit par une IA n'est jamais exécuté sur le PC.
- **Qui n'apprend que de Kayd** : agents d'écriture et d'idées, Analyseur, Évaluateur. Un doute est écarté au bout de 7 jours.
- **Entraînement** : trois heures au plus d'une traite, exercices par tranches de 45 minutes ; « Entraîner maintenant » marche aussi quand le PC sert et s'arrête pour un jeu ; le fichier d'exemples est effacé à la fin ; une panne : nouvel essai une heure après, deux : le lendemain, trois : on jette. Carte occupée, disque plein ou Ollama fermé ne comptent pas comme une panne. « Entraîner maintenant » pour un autre agent met le premier en attente, il n'est pas perdu. L'atelier et les poids ne vont pas dans les sauvegardes.
- **Qwen 3.5 9B ne s'entraîne pas sur 12 Go** (environ 22 Go : son 4 bits est déconseillé). La page le dit au lieu d'essayer.
- **Recherche Gemini** : ne s'allume qu'après un essai réussi ; un refus met en pause 6 heures ; une question privée n'est jamais envoyée ; une tâche en attente repart seule.
- **Sorties des cours** : le type `Sortie` ne sait porter que matière, date, heure et nombres. Les alertes Windows ne disent rien du contenu. Un document douteux va dans Révisions.
- **Écriture** : un mot deviné par le dictionnaire est marqué ≈ ; un nombre n'est jamais deviné.
- **Effacer un souvenir** : le cas, ses exercices, la copie de l'Évaluateur, la règle (carnet et fiche de poste), la correction sous la tâche et les versions d'avant des fichiers. Les sauvegardes déjà faites, elles, le contiennent encore.
- **Dossier des cours changé** : l'ancien reste fermé tant qu'il contient des notes.
- **Sauvegarde** : ce qui est appris y entre (copie propre de la base). Les poids et les modèles, non.
- **Jeu** : une fenêtre de jeu réduite reste un jeu ; dans le doute sur l'activité, le PC est « utilisé » ; LM Studio ne sait pas rendre la carte.
- **Un modèle sans outils** (vu par l'essai installé) : il répond aux questions, et refuse une action avec une phrase claire. Avant, il ne répondait à rien.
- **Entraînement** : chaque exemple garde la date où il a été demandé, et l'arrêt anticipé attend que tous les exemples aient été vus. Une réponse d'examen longue où aucun mot de la courte bonne réponse n'apparaît est fausse par le code, sans demander à une IA.
- **Texte collé** : seule la demande qui le contient est écartée de l'entraînement, plus toute la conversation. Une réponse d'IA en ligne recollée comme « bonne réponse » n'y entre pas.
- **Vitesse avant** (0.3, `coeur/tests/vitesse.rs`, 300 notes, 3 agents) : 7,6 ms entre « Entrée » et la demande envoyée à l'IA, demande de 8 226 octets. **Après** (0.4) : 8,8 ms, au pire 23,9 ms, demande de 8 415 octets.

## Défauts trouvés par les essais de l'application installée (corrigés)
- **Un seul long travail à la fois** (défaut de la V1, donc présent aussi dans la 0.1, la 0.2 et la 0.3) : un travail qui trouvait la place prise la libérait en repartant. Le même document était lu par cinq travaux à la fois, l'IA locale n'avait plus de place et une tâche confiée à un agent ne finissait pas. Conséquence de la réparation : une demande longue faite pendant un autre long travail répond « réessaie quand il sera fini », et c'est maintenant vrai jusqu'au bout.
- **Écouter un enregistrement** se fait hors des fils de JARVIS (`Lecture::ecouter`) ; JARVIS garde le rang normal même lancé par un programme de rang inférieur.
- **« Arrêter » un entraînement** garde l'avancement (20 secondes au plus). Seul STOP coupe net.
- **Nombres entendus** : une seconde écoute décalée ; un nombre qui change, ou dont Whisper n'est pas sûr à 80 %, est marqué ⚠. Un nombre faux peut encore passer : la fiche le dit.

## Documentation du jour (30/12/2026)
**Ollama 0.40.26** : `ADAPTER` est refusé (« LoRA adapters are no longer supported ») et Ollama ne quantifie plus un GGUF. Donc : fusionner, convertir (llama.cpp), quantifier (`llama-quantize`), puis `ollama create` avec deux `FROM` (le modèle, et le projecteur d'images). `RENDERER` et `PARSER` sont recopiés de `ollama show --modelfile` du modèle d'origine, sinon les outils se perdent (Qwen) ; Gemma 4 12B demande « 12b » dans le nom ou `gemma4-large`. llama.cpp conseillé : b13665, celui qu'Ollama embarque.
**Unsloth 2026.12.18** : marche sous Windows 11 sans WSL. Python 3.13, torch 2.14.1+cu130, transformers 5.27.1, trl 1.20.0, peft 0.22.0, environ 2,3 Go à télécharger. Versions figées, jamais mises à jour seules.
**Modèles d'origine** (Apache 2.0, sans compte) : Gemma 4 12B 23,9 Go, Qwen 3.5 9B 19,3 Go, Qwen3-VL 8B 17,5 Go (ou 7,7 Go déjà en 4 bits). 12 Go de carte : Qwen3-VL 8B sûr, Gemma 4 12B juste (chiffre estimé, aucun officiel). **Qwen 3.5 en 4 bits est déconseillé par Unsloth**, et en 16 bits il demande 22 Go : sur ce PC, l'Évaluateur ne pourra sans doute pas s'entraîner.
**Gemini, recherche Google** : gratuite seulement avec `gemini-2.5-flash-lite` (annoncé 500 par jour, plutôt 20 en vrai), et ce modèle peut être refusé à une clé neuve. Conditions du 23/03/2026 : 18 ans, offre payante obligatoire pour une application proposée en Europe, et interdiction d'apprendre, d'entraîner ou de choisir des pages à lire à partir des résultats.
**Pronote** (pronotepy 2.15.7) : contrôles = `Lesson.test` ; changement = `Lesson.canceled` et `Lesson.status` ; pas de notifications, on compare deux lectures.
**Windows** : inactivité `GetLastInputInfo` ; vidéo `CallNtPowerInformation(SystemExecutionState)` avec `ES_DISPLAY_REQUIRED` ; plein écran `SHQueryUserNotificationState` (ne distingue pas un jeu d'un film : liste réglable).
