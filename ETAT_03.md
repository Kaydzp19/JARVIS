# JARVIS 0.3 · sous-patron, équipe, analyseur, notes : où on en est

Kayd dit « continue la 0.3 » : lire ce fichier, reprendre au premier lot non fini, sur la branche `app-0.3`.
La demande complète n'est pas dans ce dépôt (il est public).

**Preuves** : W = vu sur l'application installée, sur le Windows de GitHub · F = vu contre un faux serveur ou un faux programme · T = essai automatique seulement · N = navigateur.

## Lots
| Lot | Contenu | État |
|---|---|---|
| 1 | Garder les données de la 0.2 (sauvegarde avant conversion), exemples d'agents retirés, Claude sous Windows avec des erreurs claires | codé, T et N ; Windows en cours |
| 2 | Vitesse : réflexion coupée, un seul contexte qui tient sur la carte, modèle gardé chargé, « Diagnostic vitesse », tâches longues en arrière-plan, JARVIS se présente comme JARVIS | codé, T et N ; Windows en cours |
| 3 | Orchestrateur : lit chaque message, trois niveaux, commande les agents, cartes « À valider » pour un agent, apprend des corrections | codé, T et N ; Windows en cours |
| 4 | « Mon équipe » remplace « Qui fait quoi » et « Règles d'Auto » | codé, T et N ; Windows en cours |
| 5 | Analyseur unique : vidéo, YouTube, posts X, images dans Word et PowerPoint, schémas des PDF, Excel, HEIC ; fiches ; Gemini gratuit pour le public ; Grok éteint et plafonné | en cours |
| 6 | Notes comme Obsidian : un seul rendu, aperçu en direct, captures, synchro sans écrasement, renommer garde les liens | en cours |
| 7 | Anciens chats : Claude, ChatGPT, Gemini, Grok, détectés et importés tout seuls ; passages joints à Claude après relecture locale | en cours |
| Fin | Essais Windows (vide, 0.2 vers 0.3, Orchestrateur, note, un fichier de chaque format), relecture neuve, `GUIDE.md`, rapport, installateur | à faire |

## Choix faits (les plus prudents)
- **Données** : la 0.3 garde le même dossier que la 0.2. Avant la première conversion, une sauvegarde complète est faite et gardée à part ; si elle échoue, rien n'est converti (`mains/src/passage.rs`, `coeur/src/passage.rs`).
- **Agents d'exemple** : ce n'étaient que des modèles de fiche dans l'Atelier ; les agents que Kayd a créés restent.
- **Contexte automatique** : la taille est calculée pour tenir sur la carte, la même pour tous les usages d'un modèle (changer de taille oblige Ollama à recharger). Un réglage fait par Kayd est respecté.
- **Réflexion** : coupée par défaut ; le profil « Approfondi » la rallume. Modèle gardé chargé 2 h.
- **Kayd passe devant** : une tâche de fond s'interrompt quand Kayd écrit, puis reprend.
- **Recherche sur le web** : par l'abonnement Claude (`claude -p`, seul outil : recherche), jamais une question avec un mot personnel.
- **Renfort** : Claude Sonnet, dans la limite réglée, jamais pour du privé ; en panne ou à la limite, le PC répond.
- **Correction** : la même phrase, au mot près, est rendue par le code au bon agent, sans IA.
- **Agents proposés** : une carte avant / après ne change que le métier et les consignes. Outils, droits et limites : Kayd seul.
- **Travaux de fond** (images, recherche, nuit, relecture) : remplis parmi les modèles installés, sur le PC ; « Aucun » reste possible.
