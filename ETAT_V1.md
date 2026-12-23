# JARVIS V1 · où on en est

**Règle** : « Vu marcher » = vu, pas supposé. Trois niveaux de preuve :
**W** = sur l'application installée, sur un vrai Windows (machine de GitHub, sans carte graphique) · **IA** = avec une vraie IA locale, hors Windows · **T** = tests automatiques seulement.
Rien n'a encore été essayé sur le PC de Kayd.

## Lots
| Lot | État |
|---|---|
| 0 · le PC | **Pas fait.** Il faut ouvrir Claude Code sur le PC de Kayd |
| 1 · le socle | Construit (voir les preuves ci-dessous) |
| 2 · le cerveau vivant | **Partiel** |
| 3 à 9 | Pas commencés |

## Vu marcher
| Quoi | Preuve |
|---|---|
| Installateur, ouverture, assistant de premier lancement | W |
| Les 4 verrous : vraie fenêtre Windows, oui / non / plus tard | W |
| Ctrl+Alt+J ferme la question, rien n'est exécuté ; une demande inventée est refusée | W |
| Mesures du PC (mémoire, disques) | W (carte NVIDIA : T) |
| Réponse d'après les notes, avec sources : 4 sur 4 citent la bonne note | IA |
| Recherche par le sens : la bonne note trouvée 15 fois sur 15 (43 ms par question) | IA |
| Nuit : tri, étude, résumé du matin | IA (petit modèle) |
| Document texte et photo de texte imprimé : transcrits, mis au propre, 100 % de couverture | IA |
| Coffre : jamais d'écrasement, versions, propositions sur les notes de Kayd | T |
| Projets scellés, serveur MCP à 4 messages, boîte de réception filtrée | T |
| Import des conversations Claude, Gemini, Claude Code | T |

## Partiel ou jamais vu marcher
- **Idée du matin** : le rêve tourne, mais avec le petit modèle d'essai aucune idée n'a passé la note de 5 sur 10. À revoir avec le modèle choisi sur le PC.
- **Résumés de nuit** : le petit modèle a déformé un fait. Depuis, le code vérifie les mots et les nombres et jette ce qui s'écarte. Une petite erreur de sens peut encore passer.
- **Réveil à 23 h 55 et remise en veille à 6 h** : jamais essayés sur un vrai PC.
- **Photos manuscrites** : jamais essayées. PDF : lecture testée sur un fichier abîmé seulement.
- **Claude en renfort** (`claude -p`), **branchement à Claude Desktop et Claude Code** : jamais essayés avec un vrai compte.
- **iCloud** : attente des fichiers et conflits, jamais vus avec le vrai iCloud.

## Pas fait dans le lot 2
Audio et YouTube · digestion en 7 étapes complète et sa mesure · réflexion de jour · routines proposées après 3 réussites · Évaluateur et « Ce que j'ai appris » · contexte par projet · contradictions entre notes · Laboratoire · vue Régions du cerveau · pulsation quand JARVIS parle (avec la voix, lot 5).

## Ne peut pas être automatique
- **Conversations Claude (site, téléphone) et Gemini** : aucun export automatique n'existe. Kayd dépose un export quand il veut. Seules les séances de Claude Code arrivent seules.
- **PC éteint** : aucun programme ne peut le réveiller. Il doit être en veille.

## À FAIRE PAR KAYD
1. Garder la demande complète dans `%APPDATA%\JARVIS\SPEC_V1.md` (elle n'est pas dans ce dépôt, qui est public).
2. Ouvrir Claude Code **sur le PC**, dans ce dépôt, et dire « continue la V1 » : cela lance le lot 0.
3. Installer `JARVIS-Setup.exe`, puis suivre « Premier lancement » (Ollama, modèles, examen, coffre).
4. Vérifier dans les réglages de son compte Claude que l'usage payant supplémentaire est coupé.

## Choix faits (les plus prudents, réglables quand c'est écrit)
- Une réponse tirée des notes ne part **jamais** chez Claude, même si la note n'est pas sensible.
- Claude est coupé tant que Kayd ne l'active pas (réglable). MCP : aucun dossier partagé par défaut (réglable).
- Un texte collé retire tous les outils à l'IA : dans l'examen, le petit modèle obéissait à un ordre caché.
- JARVIS change le texte d'une note, jamais son nom ni son dossier : cela se fait dans Obsidian.
- Réveil du PC : une minuterie dans JARVIS, pas une tâche planifiée. Rien n'est modifié dans Windows ; JARVIS doit rester ouvert près de l'horloge.
- La nuit est coupée par défaut (réglable). Elle attend 10 minutes sans souris ni clavier et s'arrête dès que Kayd revient ou qu'un plein écran s'ouvre.
- La copie des documents reçus est gardée hors du coffre, donc hors d'iCloud.
- « Semaine de forfait » : Anthropic ne publie pas ce chiffre. Estimation de 20, réglable.

## Widgets de la V4 bis masqués, et pourquoi
Ils montraient des données inventées. Chacun reviendra quand il sera réel.

| Widget | Lot |
|---|---|
| Ce que j'ai appris, Laboratoire | 2 |
| Écrans, énergie, PC | 3 |
| Révisions | 4 |
| Équipe, Entreprise, Développeur, images | 6 |
| Carnet, brief, forme, sport, objectifs, mails, météo, carte, X, réflexion, mon dossier, dépenses, idées | 7 |
| Trading | 8 |

## Mesures
| Quoi | Chiffre | Où |
|---|---|---|
| Installateur | 3,1 Mo (lot 1) | GitHub |
| STOP | 471 ms, dont le lancement du script d'essai | Windows de GitHub |
| Ouverture | voir la section suivante | |
| Recherche dans les notes | 43 ms | conteneur Linux, processeur seul |
| Examen en français | qwen3.5:4b 13/14 · qwen3.5:0.8b 7/14 | conteneur Linux |

## Outils externes vérifiés
| Outil | Version | Licence |
|---|---|---|
| Tauri | 2 | MIT / Apache-2.0 |
| pdf-extract, quick-xml, zip | 0.12, 0.43, 9 | MIT |
| Ollama | 0.40 | MIT (à relire sur le PC avec la licence de chaque modèle) |
