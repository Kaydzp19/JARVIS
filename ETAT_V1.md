# JARVIS V1 · où on en est

Cette V1 porte le numéro **0.1** (0.1.0 dans l'application).

**Règle** : « Vu marcher » = vu, pas supposé. Trois niveaux de preuve :
**W** = sur l'application installée, sur un vrai Windows (machine de GitHub, sans carte graphique) · **IA** = avec une vraie IA locale, hors Windows · **T** = tests automatiques seulement.
Sur le PC de Kayd : version 0.1 téléchargée, rien d'autre n'est encore confirmé.

Dernier essai complet, le 23/12/2026 (`53eca5a`) : 59 vérifications sur 59 sans l'IA, 70 sur 70 avec une vraie IA.

## Lots
| Lot | État |
|---|---|
| 0 · le PC | **Pas fait.** Il faut ouvrir Claude Code sur le PC de Kayd |
| 1 · le socle | Construit (voir les preuves ci-dessous) |
| 2 · le cerveau vivant | **Partiel** |
| 3 · contrôle du PC | Construit, essayé sur le Windows de GitHub. Reste le PC de Kayd : carte graphique, RGB, son |
| 4 · Révisions | Construit, **jamais essayé avec un vrai compte Pronote ni Apple**. |
| 5 · voix | Construit. **Jamais essayé avec un vrai micro ni une vraie voix humaine**, ni la voix clonée |
| 6 · l'entreprise d'agents | Construit. Le Développeur n'a servi qu'une fois avec le vrai Claude ; recherche web pas faite |
| 7 · ma vie | Construit. **Jamais essayé avec un vrai compte** (Motra, mails iCloud, X) ni un vrai export Apple Santé |
| 8 · Trading et Business | Construit. Trading en papier fermé par défaut ; Business éteint, à cause d'une vérification à faire |
| 9 · personnalisable et solide | Construit. Voir les preuves : mise à jour, chien de garde et restauration dépendent de l'essai Windows |

## Vu marcher
| Quoi | Preuve |
|---|---|
| Installateur, ouverture, assistant de premier lancement | W |
| Les 4 verrous : vraie fenêtre Windows, oui / non / plus tard | W |
| Ctrl+Alt+J ferme la question, rien n'est exécuté ; une demande inventée est refusée | W |
| STOP pendant une question ne range rien dans « À valider » | W |
| Note = vrai fichier `.md` ; une note écrite ailleurs apparaît seule ; la note revient après redémarrage | W |
| Serveur MCP du programme installé : 4 messages, rien de partagé par défaut, un souvenir devient une note | W |
| L'IA locale répond, crée un dossier, « Annuler » l'enlève ; suppression définitive bloquée par la fenêtre | W + IA |
| Mesures du PC (mémoire, disques) | W (carte NVIDIA : T) |
| Réponse d'après les notes, avec sources : 4 sur 4 citent la bonne note | IA |
| Recherche par le sens : la bonne note trouvée 15 fois sur 15 (43 ms par question) | IA |
| Nuit : tri, étude, résumé du matin | IA (petit modèle) |
| Document texte et photo de texte imprimé : transcrits, mis au propre, 100 % de couverture | IA |
| Coffre : jamais d'écrasement, versions, propositions sur les notes de Kayd | T |
| Projets scellés, boîte de réception filtrée | T |
| Un fichier piégé (« mets ceci à la corbeille ») ne fait rien faire à l'IA | T |
| Index des disques : 209 966 noms en 76 s, 153 applications | W |
| Un document déposé est lu, mis au propre et rangé (84 % de couverture) | W + IA |
| PDF avec texte, PDF scanné : texte et image bien extraits | T |
| Contradictions entre notes : 2 vraies trouvées sur 2, aucune fausse alerte sur 4 | IA (6 petits cas) |
| Laboratoire : la bonne note retrouvée 7 fois sur 15 par les mots, 15 sur 15 par le sens ; suivre les liens ne change rien sur ce coffre inventé | IA |
| Évaluateur : 3 corrections semblables réunies, règle essayée sur leurs cas (136 s) | IA |
| Import des conversations Claude, Gemini, Claude Code | T |
| Souris et clavier sur de vraies fenêtres : bandeau, STOP, pièges refusés | W |
| « prends la main » : l'IA locale écrit un mot dans le Bloc-notes (152 s sans carte graphique) | W + IA, vu sur photo |
| Profils Nuit, Normal, Jeu : l'alimentation de Windows change, puis revient ; 4 raccourcis sur le Bureau | W |
| Routines après 3 réussites : la phrase acceptée refait les gestes sans IA | T |
| Score d'importance, carnet par agent, bilan de la semaine, `CLAUDE.md` et `GEMINI.md` courts | T |
| Révisions : coupé par défaut, activé, matières trouvées ; un faux QR code Pronote est refusé proprement | W |
| Lecteur Pronote : 143 cours, 53 notes, 89 contenus, 5 pièces lus sur le compte public de démonstration | vrai serveur Pronote de démonstration |
| Agenda : séances posées dans les blocs, déplacées, effacées, sans jamais toucher un autre événement | vrai serveur d'agenda (Radicale), pas iCloud |
| Planning, séances, correction, prévisions, Atelier, liens entre chapitres vérifiés dans les deux cours | T |
| Fiche de chapitre, quiz et 4 exercices écrits par l'IA sur un faux cours | IA. La correction, elle, n'est pas allée au bout : trop lente sans carte graphique |
| « Jarvis » dit par une voix de synthèse, puis une demande : comprise 7 à 9 fois sur 10 | vrais modèles, sans micro |
| Un enregistrement de 27 s devient du texte en 8 s, seuls les mots mal dits sont marqués ⚠ | vrais modèles |
| Un enregistrement déposé devient une note en 35 s, JARVIS répond toujours pendant ce temps | W + IA |
| Voix clonée : deux phrases (français, anglais) comprises mot pour mot par Whisper ; 3 s de parole en 22 s sans carte graphique | vrai modèle, avec une voix de synthèse comme référence |
| Voix : téléchargée, il parle, l'écoute s'allume ou dit qu'il n'y a pas de micro | W |
| Orchestrateur : le bon agent choisi 4 fois sur 4, dont un ordre en deux tâches | IA |
| Développeur : un widget fabriqué et essayé avec le vrai Claude (14 s) | vrai Claude, une fois |
| Développeur : code écrit sur une branche à part, dossier du projet intact, refus d'un dépôt qui contient un secret | T, et un faux Claude |
| Outils fichiers de Claude enfermés dans le dossier du projet (lire et écrire ailleurs : refusé) | vrai Claude |
| Widget fabriqué dans son bac : 13 sorties tentées par une page pirate, 13 refusées | navigateur ; Windows : voir la CI |
| Hologrammes : 15 modèles remplis depuis une liste de l'IA, le PC en 3D avec ses vraies mesures | T, et IA pour le choix du modèle |
| Carnet, sport, maxxing, réflexion, mon dossier : pages, calculs et rapports | T ; saisie gardée : W |
| Météo, recherche d'une ville, titres de presse, carte ; un faux mot de passe de mails est refusé proprement par Apple | W, vrais serveurs |
| Mails : tri et résumé par l'IA locale, 4 sur 5 justes | IA, avec un faux serveur de mails |
| Réflexion : une pensée mise au clair, idées gardées, mots ajoutés signalés | IA |
| X : la vraie page de connexion s'ouvre dans sa fenêtre à part | W, vu sur photo |
| X : lecture d'une fausse page, arrêt 24 h au premier blocage | T |
| Trading en papier : 3 ans de vrais prix, 4 paires, lus en 139 s ; trous signalés | vrai serveur Coinbase |
| Trading : 4 règles proposées par l'IA, **toutes refusées** par le vérificateur (c'est son rôle) | vrais prix + IA |
| Mur de risque, frais, aucun regard vers le futur | T |
| Projet sans code : entretien, plan, deux fiches remplies depuis un document (152 s) | IA |
| La nuit relie les notes de JARVIS à leurs voisines, sans toucher celles de Kayd ni faire de pont entre deux projets | IA (vrai modèle de sens) |
| Accueil : dossiers « Entreprise » et « Cerveau et vie », mode « Ranger » (ajouter, retirer, déplacer à la souris, dossiers) | navigateur |
| Interface en anglais, sans fermer JARVIS | W, vu sur photo |
| Couleurs, taille du texte, densité, style de la sphère | navigateur |
| Chaque phrase de l'interface a son anglais | T, à chaque envoi |
| Sauvegarde complète, relue et comparée ; une note perdue revient, une note plus récente reste | W |
| Chien de garde : JARVIS tué se rouvre tout seul, et la reprise est comptée | W |
| Mise à jour : accord, installation, JARVIS se rouvre (avec le même numéro ; aucune version publiée pour l'instant) | W |
| Page Diagnostic | W |
| Trading et Business fermés à l'installation, aucun projet inventé | W |
| La croix de la fenêtre X la ferme vraiment | W |
| Connecteurs : les 6 logiciels existent bien chez winget (fiche lue, pas installés) | W |
| Projet sans code créé à la main dans la page : dossier « Dépôt », fiche | W |

## Partiel ou jamais vu marcher
- **Anglais** : l'interface et les réponses de l'IA. Les messages venus du cœur de JARVIS (pannes, noms du journal, fenêtres de confirmation) restent en français, ainsi que les noms des agents. Les commandes tapées marchent dans les deux langues.
- **Mise à jour** : aucune version n'est encore publiée sur GitHub. Tant que Kayd n'en publie pas, « Chercher » répond « Rien de nouveau ».
- **Trading** : le petit modèle propose des règles simples. Aucune n'a passé le vérificateur : ne pas en attendre un gain.
- **Business** : la structure seulement. Je n'ai pas pu vérifier que l'abonnement Grok permet l'usage automatique.
- **X** : jamais essayé sur le vrai site. X interdit la collecte automatisée, le compte peut être suspendu.
- **Sport** : Motra demande son abonnement Pro (payant) pour être relié. Sans lui, les séances s'ajoutent à la main.
- **Idée du matin** : le rêve tourne, mais avec le petit modèle d'essai les 5 idées ont eu 3 sur 10 et ont été écartées (il en faut 5). À revoir avec le modèle choisi sur le PC.
- **Résumés de nuit** : le petit modèle a déformé un fait. Depuis, le code vérifie les mots et les nombres et jette ce qui s'écarte. Une petite erreur de sens peut encore passer.
- **Réveil à 23 h 55 et remise en veille à 6 h** : jamais essayés sur un vrai PC.
- **Photos manuscrites** : jamais essayées.
- **Claude en renfort** (`claude -p`), **branchement à Claude Desktop et Claude Code** : jamais essayés avec un vrai compte.
- **Pronote** : la connexion par QR code n'a jamais été essayée avec un vrai compte. La double authentification n'est pas gérée. Le plan B, Pawnote, est archivé depuis août 2026 : il n'y a plus de plan B.
- **Pronote de démonstration sous Windows** : un essai a échoué une fois, Pronote ayant refusé la page des devoirs. Depuis, une partie refusée n'empêche plus les autres, et la page le dit.
- **Agenda Apple** : jamais essayé avec un vrai compte iCloud.
- **Profils** : la limite de la carte NVIDIA n'a pas été essayée ; le RGB n'est pas fait (il dépend du matériel) ; le son non plus, la machine d'essai n'en a pas.
- **Voix, l'écoute** : essayée avec 66 phrases de synthèse seulement. 19 appels sur 30 entendus (les voix nettes presque toujours, le nom dit tout seul rarement), 1 réveil pour rien sur 36. À régler avec la voix de Kayd (page Voix, « Oreille »).
- **Nombres dans un enregistrement** : l'écoute en déforme parfois un (« 1250 » écrit « 2250 »). Un nombre incertain est marqué ⚠ : 2 erreurs signalées sur 2, dans un essai de 28 nombres. Une erreur peut encore passer : vérifier les chiffres importants.
- **Antivirus** : Windows Defender a bloqué un premier installateur sur le PC de Kayd. L'analyse par Defender (signatures du 23/12/2026) ne trouve rien dans la version suivante. Le programme n'est pas signé : un avertissement reste possible.
- **Voix clonée** : le code est là ; le programme (plusieurs Go) se pose sur le PC, avec une voix de référence. En attendant, Piper a une voix différente en français et en anglais.
- **Exercices de Révisions** : le petit modèle d'essai se contredit parfois dans un corrigé. À revoir avec le modèle du PC.
- **Recherche web** : pas faite. Google a arrêté Gemini CLI pour les comptes personnels le 18 juin 2026, au profit d'« Antigravity CLI ». Il demande une connexion de Kayd dans un navigateur, et c'est un agent qui peut agir sur le PC : il faut l'essayer et l'enfermer sur le PC avant de s'y fier. En attendant, le Chercheur ne lit que les notes et les fichiers.
- **Hologrammes en 1 à 3 s** : pas mesuré avec une carte graphique (environ 45 s sans).
- **iCloud** : attente des fichiers et conflits, jamais vus avec le vrai iCloud.

## Reste du lot 2
- **YouTube** : construit (page Documents, un lien donne les sous-titres). **Jamais vu marcher** : YouTube refuse les machines en ligne, même ici. À essayer sur le PC, après « yt-dlp » et « Deno » dans Connecteurs.
- **Digestion en 7 étapes** : porte d'entrée, atomisation (conversations : une note par conversation, un fait par ligne), association, consolidation, abstraction (résumés), reconsolidation (contradictions), réflexion de jour. La mesure sur 15 questions est dans le Laboratoire ; elle n'a pas été refaite avant et après sur de vrais imports.
- **Vue Régions du cerveau** : affichée désactivée, comme demandé.

## Limites de la souris et du clavier (à lire avant de t'en servir)
Les clics ne peuvent pas garantir les 4 verrous :
- une page peut donner un nom innocent à un bouton dangereux ;
- la liste des banques et des portefeuilles ne peut pas être complète, et un programme renommé peut passer ;
- taper dans une barre d'adresse peut déjà envoyer des suggestions au moteur de recherche ;
- un navigateur dont l'adresse n'est pas lisible est refusé, comme une application qui ne décrit pas ses boutons.
C'est pourquoi c'est coupé par défaut, seulement à ta demande, avec le bandeau et STOP.

## Ne peut pas être automatique
- **Conversations Claude (site, téléphone) et Gemini** : aucun export automatique n'existe. Kayd dépose un export quand il veut. Seules les séances de Claude Code arrivent seules.
- **PC éteint** : aucun programme ne peut le réveiller. Il doit être en veille.

## À FAIRE PAR KAYD
1. Garder la demande complète dans `%APPDATA%\JARVIS\SPEC_V1.md` (elle n'est pas dans ce dépôt, qui est public).
2. Ouvrir Claude Code **sur le PC**, dans ce dépôt, et dire « continue la V1 » : cela lance le lot 0.
3. Installer `JARVIS-Setup.exe`, puis suivre « Premier lancement » (Ollama, modèles, examen, coffre).
4. Vérifier dans les réglages de son compte Claude que l'usage payant supplémentaire est coupé.
5. Révisions : choisir le dossier des matières (Réglages), relier Pronote (page Suivi : QR code et code à 4 chiffres).
6. Agenda : créer un calendrier de révisions avec des blocs d'une heure au moins, puis un mot de passe d'application sur account.apple.com (page Planning).
7. Voix : page Voix, télécharger « Écouter » et « Parler », allumer, dire « Jarvis ». Pour la voix clonée : un enregistrement de 6 à 30 secondes, avec l'accord de la personne.

8. Sport et santé : relier Motra (page Sport, abonnement Pro) ; choisir le dossier iCloud de l'export Apple Santé.
9. Mails : créer un mot de passe d'application Apple (page Mails).
10. Météo et veille : choisir sa ville et les sites, puis allumer.
11. X : seulement s'il accepte le risque pour son compte (page X).
12. Trading : lire les conditions des données de marché de Coinbase (je n'ai pas pu les ouvrir) avant d'ouvrir le service.
13. Business : vérifier auprès de xAI que son abonnement permet l'usage automatique, puis choisir les business.
14. Copier de temps en temps une sauvegarde sur un autre disque : elles sont sur le même que JARVIS.
15. Première version : quand l'essai est bon, poser l'étiquette `v0.1.0` sur GitHub. La machine de GitHub publie alors l'installateur.

## Choix faits (les plus prudents, réglables quand c'est écrit)
- Une réponse tirée des notes ne part **jamais** chez Claude, même si la note n'est pas sensible.
- Claude est coupé tant que Kayd ne l'active pas (réglable). MCP : aucun dossier partagé par défaut (réglable).
- Un texte collé retire tous les outils à l'IA : dans l'examen, le petit modèle obéissait à un ordre caché.
- JARVIS change le texte d'une note, jamais son nom ni son dossier : cela se fait dans Obsidian.
- Réveil du PC : une minuterie dans JARVIS, pas une tâche planifiée. Rien n'est modifié dans Windows ; JARVIS doit rester ouvert près de l'horloge.
- La nuit est coupée par défaut (réglable). Elle attend 10 minutes sans souris ni clavier et s'arrête dès que Kayd revient ou qu'un plein écran s'ouvre.
- Index des disques : coupé tant que Kayd ne le permet pas. Noms et emplacements seulement ; couper efface tout.
- Après la lecture d'un fichier, l'IA n'a plus aucun outil jusqu'à la prochaine demande claire de Kayd.
- Évaluateur réglé sur « Proposer » : Kayd décide de chaque leçon (réglable). Une leçon ne peut pas parler de droits, de budget ni de verrous.
- La réflexion de jour suit le même interrupteur que la nuit. Une contradiction n'est montrée que si les deux citations sont exactes.
- La copie des documents reçus est gardée hors du coffre, donc hors d'iCloud.
- Profil Mixte : part des couches du modèle sur la carte graphique et part des cœurs. La limite de la carte passe par deux tâches planifiées, avec l'accord de Kayd.
- Un contrôle vu dans Pronote sans chapitre : JARVIS suppose le dernier de la matière et l'affiche en orange jusqu'à confirmation.
- Pronote : arrêt après 3 refus de suite. Un contenu de cours de moins de 30 mots n'est pas déposé.
- Agenda : le titre est toujours « Séance JARVIS », sans matière. Pas de bloc ce jour-là : rien n'est écrit, la page le dit. Une séance effacée dans l'agenda n'y revient pas, elle reste au planning.
- Un chapitre écrit ou retouché par Kayd n'est jamais refait : le nouveau cours est ajouté en bas, et ses liens ne sont pas touchés.
- Un lien entre chapitres n'est gardé que si le point commun est écrit dans les deux cours. La phrase, elle, est de l'IA.
- Photos d'originaux : allégées après 30 jours (2 200 points de large).
- Voix : coupée par défaut. Le son du micro n'est jamais écrit sur le disque. JARVIS n'écoute ni en mode Jeu, ni pendant qu'il parle : pour le faire taire, STOP ou Ctrl+Alt+J.
- À voix haute, la souris et le clavier sont interdits (une vidéo peut dire « Jarvis »). Les 4 verrous demandent toujours un clic.
- La voix ne répond à voix haute qu'à une demande dite à voix haute (réglable).
- « Semaine de forfait » : Anthropic ne publie pas ce chiffre. Estimation de 20, réglable.
- Développeur : réglé sur « Demander ». Il ne lit et n'écrit que des fichiers de sa copie, sans terminal. Les tests d'un projet lancent son code : une fenêtre Windows demande donc l'accord à chaque fois. La fusion reste à Kayd.
- Un widget fabriqué ne reçoit que des nombres (processeur, mémoire, carte, tâches, notes), jamais un texte. Une apparence qui cache STOP ou la sphère est refusée.
- Un agent n'utilise l'IA en ligne que si Kayd la choisit pour lui, et jamais avec quelque chose de privé.
- Hologrammes : un nombre écrit nulle part est retiré ; des noms venus de l'IA seule sont signalés « à vérifier ». Ils gardent le moteur 3D de la V4 bis, sans Three.js : c'est le même rendu, sans rien ajouter.
- Toutes les sources du réseau sont coupées par défaut : météo, veille, mails, X, prix, mises à jour (réglable).
- Notifications Windows : allumées, silence de 23 h à 7 h (réglable). Elles ne disent jamais le contenu d'un mail.
- Liens de nuit : 3 au plus par note, seulement dans les notes de JARVIS, une seule fois. Une note de projet peut citer une note libre, jamais l'inverse. S'éteint avec « liens » dans le Laboratoire.
- Une seule annonce par matin (idée, séance), après le silence et quand Kayd est devant le PC. Minuteurs : notification seulement si JARVIS n'est pas au premier plan, sans le texte du rappel.
- Carnet : gardé dans JARVIS ; la note du jour dans le coffre, donc dans iCloud, est coupée par défaut (réglable). Le corps des mails n'est jamais gardé.
- Poids Motra sans unité : lus en kg (réglable). Carte : contours seulement, sans fond venu d'internet.
- Trading : 0,6 % de frais et 0,05 % de glissement à chaque ordre (réglables), 4 paires au départ. Le mur (0,5 % par trade, arrêt à -2 % par jour) est écrit dans le code.
- Sauvegarde : une par semaine, 5 gardées, essai de relecture à chaque fois. Les notes `.md` seulement, pas les pièces jointes du coffre. Avant une restauration, les données actuelles sont mises de côté.
- Mise à jour : cherchée seulement si Kayd le permet, jamais installée sans la fenêtre de Windows. Le fichier doit avoir l'empreinte annoncée par GitHub.
- Chien de garde : 3 reprises par heure au plus. JARVIS arrêté de force depuis le Gestionnaire des tâches se rouvre aussi ; « Quitter » le ferme pour de bon.
- Connecteurs : une liste fermée de 6 logiciels, installés par winget avec l'accord de Kayd. L'IA ne peut pas les demander.
- Couleurs : une teinte trop sombre est éclaircie pour rester lisible. Aucun texte sous 16 px, quel que soit le réglage.
- Agents d'un projet sans code : l'IA locale seulement, et les notes de ce projet.

## Widgets de la V4 bis masqués, et pourquoi
Ils montraient des données inventées. Chacun reviendra quand il sera réel.

| Widget | Lot |
|---|---|
| Écrans, énergie | pas encore réels ; à voir sur le PC de Kayd |
| Dépenses | aucune source réelle dans la demande |

## Mesures
| Quoi | Chiffre | Où |
|---|---|---|
| Installateur | 3,1 Mo (lot 1) | GitHub |
| STOP | 471 ms, dont le lancement du script d'essai | Windows de GitHub |
| Ouverture | 691 à 1 178 ms selon la machine prêtée (dernières mesures : 775 à 1 143) ; la 2e ouverture prend 3 à 4 s. **L'objectif de 1 s n'est pas garanti.** La part de JARVIS est de 257 à 358 ms, le reste vient de la fenêtre web de Windows. L'essai automatique vérifie la part de JARVIS (moins de 400 ms) et affiche le total. À mesurer sur le PC de Kayd (page Système). Depuis le lot 6, les 35 scripts sont réunis en un seul pendant la construction. | Windows de GitHub, sans carte graphique |
| Recherche dans les notes | 43 ms | conteneur Linux, processeur seul |
| Lecture et rangement d'un document | 17 s (texte), 58 s (photo) | conteneur Linux |
| « Jarvis » reconnu ou écarté | 0,3 s | conteneur Linux |
| Demande comprise après « Jarvis » | 4 s | conteneur Linux, 4 cœurs |
| Nuit sur 3 notes | 362 s | conteneur Linux |
| Examen en français | qwen3.5:4b 13/14 · qwen3.5:0.8b 7/14 | conteneur Linux |

## Outils externes vérifiés
| Outil | Version | Licence |
|---|---|---|
| Tauri | 2 | MIT / Apache-2.0 |
| pdf-extract, quick-xml, zip | 0.12, 0.43, 9 | MIT |
| pronotepy | 2.15.7 (en maintenance) | MIT |
| Pawnote | archivé en août 2026 | écarté |
| PyInstaller | 6.22.3 | GPL avec exception : le programme produit est libre d'usage |
| rqrr | 0.11 | MIT / Apache-2.0 |
| whisper-rs (whisper.cpp) et ses modèles | 0.16 | MIT |
| Piper (programme séparé) | 1.9.2 | GPL-3 ; voix CC BY-SA 4.0 |
| Chatterbox (voix clonée) | 0.1.7 | MIT ; marque ses sons d'un filigrane inaudible |
| cpal, symphonia | 0.18, 0.6 | Apache-2.0, MPL-2.0 |
| yt-dlp | 2026.12.12, demande Deno | Unlicense ; Deno : MIT |
| Ollama | 0.40 | MIT (à relire sur le PC avec la licence de chaque modèle) |
