# JARVIS 0.3 · sous-patron, équipe, analyseur, notes : où on en est

Kayd dit « continue la 0.3 » : lire ce fichier, reprendre au premier lot non fini, sur la branche `app-0.3`.
La demande complète n'est pas dans ce dépôt (il est public).

**Preuves** : W = vu sur l'application installée, sur le Windows de GitHub · F = vu contre un faux serveur ou un faux programme · T = essai automatique seulement · N = navigateur.

## Lots
| Lot | Contenu | État |
|---|---|---|
| 1 | Garder les données de la 0.2 (sauvegarde avant conversion), exemples d'agents retirés, Claude sous Windows avec des erreurs claires | fini, T, N et W |
| 2 | Vitesse : réflexion coupée, un seul contexte qui tient sur la carte, modèle gardé chargé, « Diagnostic vitesse », tâches longues en arrière-plan, JARVIS se présente comme JARVIS | fini, T, N et W ; **jamais mesuré sur une vraie carte graphique** |
| 3 | Orchestrateur : lit chaque message, trois niveaux, commande les agents, cartes « À valider » pour un agent, apprend des corrections | fini, T, N et W |
| 4 | « Mon équipe » remplace « Qui fait quoi » et « Règles d'Auto » | fini, T, N et W |
| 5 | Analyseur unique : vidéo, YouTube, posts X, images dans Word et PowerPoint, schémas des PDF, Excel, HEIC ; fiches ; Gemini gratuit pour le public ; Grok éteint et plafonné | fini, T, F et N ; W pour le PC, jamais avec un vrai compte |
| 6 | Notes comme Obsidian : un seul rendu, aperçu en direct, captures, synchro sans écrasement, renommer garde les liens | fini, T, F et N ; W (collage simulé, iCloud simulé) |
| 7 | Anciens chats : Claude, ChatGPT, Gemini, Grok, détectés et importés tout seuls ; passages joints à Claude après relecture locale | fini, T, F et N ; faux exports seulement |
| Fin | Essais Windows (vide, 0.2 vers 0.3, Orchestrateur, note, un fichier de chaque format), relecture neuve, `GUIDE.md`, rapport, installateur | fini ; code et installateur : run 52265562344 ; application installée : le même et 52272491146 |

## Choix faits (les plus prudents)
- **Données** : la 0.3 garde le même dossier que la 0.2. Avant la première conversion, une sauvegarde complète est faite et gardée à part ; si elle échoue, rien n'est converti (`mains/src/passage.rs`, `coeur/src/passage.rs`).
- **Agents d'exemple** : ce n'étaient que des modèles de fiche dans l'Atelier ; les agents que Kayd a créés restent.
- **Contexte automatique** : la taille est calculée pour tenir sur la carte, la même pour tous les usages d'un modèle (changer de taille oblige Ollama à recharger). Un réglage fait par Kayd est respecté.
- **Réflexion** : coupée par défaut ; le profil « Approfondi » la rallume. Modèle gardé chargé 2 h.
- **Kayd passe devant** : une tâche de fond s'interrompt quand Kayd écrit, puis reprend.
- **Recherche sur le web** : par l'abonnement Claude (`claude -p`, seul outil : recherche), jamais une question avec un mot personnel.
- **Renfort** : Claude Sonnet, dans la limite réglée, jamais pour du privé ; en panne ou à la limite, le PC répond.
- **Ce que JARVIS sait de Kayd** : une réponse du PC écrite avec sa mémoire ne part jamais en ligne ; la question suivante est jugée pour elle-même (sinon Claude ne servirait plus jamais). Une courte suite (« et le prix ? ») reste sur le PC. Un mot tiré de la mémoire dans une tâche confiée garde la tâche sur le PC.
- **Correction** : la même phrase, au mot près, est rendue par le code au bon agent, sans IA.
- **Agents proposés** : une carte avant / après ne change que le métier et les consignes. Outils, droits et limites : Kayd seul.
- **Travaux de fond** (images, recherche, nuit, relecture) : remplis parmi les modèles installés, sur le PC ; « Aucun » reste possible.
- **Vidéo YouTube** : un seul bouton « Lire ». Publique et clé Gemini branchée : Gemini la regarde. Privée, non répertoriée, ou sans clé : sous-titres, sinon le son écouté sur le PC. Part gratuite finie : elle attend son heure, « Maintenant » la lit sur le PC.
- **Posts X** : seulement les posts enregistrés, une chose toutes les 15 minutes, demandée sans le compte de Kayd. Un compte protégé n'est jamais envoyé. Sans clé Gemini, le PC lit les images et la vidéo lui-même. Un post sans image ni vidéo garde son tri par thème, sans fiche.
- **Fiches** : le code retire ce qui n'est pas dans le contenu (chiffre, nom, minute) ou le met dans « À vérifier ».
- **Grok payant** : le prix le plus haut possible est réservé avant l'appel, puis remplacé par le prix réel. Le plafond et l'interrupteur : Kayd seul.
- **FFmpeg** (vidéos) et **yt-dlp** (YouTube, vidéos de X) : proposés par un bouton, jamais installés tout seuls.
- **Notes** : éditeur CodeMirror, formules KaTeX, schémas Mermaid (licences MIT), livrés dans l'application, chargés au besoin. Deux changements éloignés dans une note sont réunis ; au même endroit, les deux versions sont gardées.
- **Anciens chats** : ils vont dans leur propre index, pas dans le coffre de notes. Quatre passages au plus sont joints à Claude, relus par l'IA du PC ; dans le doute, rien n'est joint.
- **Données non jointes à la sauvegarde d'ouverture** : les originaux des documents (jamais convertis) ; la sauvegarde de la semaine, elle, les prend. Un réglage abîmé est nommé à Kayd et laissé tel quel.
- **Restaurer une vieille sauvegarde** ne remet jamais à zéro ce que Grok a déjà coûté.
- **Limites contre les fichiers piégés** : 300 Mo sortis au plus d'un Word ou PowerPoint, 2 minutes pour le texte d'un PDF, 60 Mo par conversation importée.

## Relecture neuve
Un agent neuf a relu sécurité, secrets, interface et pannes : 19 défauts, tous corrigés avec un essai pour chacun des plus graves (dépense répétée, texte perdu, accents abîmés, fenêtre figée, archive piégée).

## Ce qui reste
- À voir chez Kayd : la vitesse sur sa carte (« Diagnostic vitesse »), Claude, Gemini, Grok et X avec ses vrais comptes, un vrai export de chaque ancien chat.
- La version n'est pas publiée : Kayd ne l'a pas demandé pour la 0.3, et l'étiquette ne peut pas être poussée depuis la séance.
