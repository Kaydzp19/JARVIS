# JARVIS 0.2 · la coque : où on en est

Kayd dit « continue la 0.2 » : lire ce fichier, reprendre au premier lot non fini, sur la branche `app-0.2`.
La demande complète n'est pas dans ce dépôt (il est public).

**But** : une coque complète et vide. L'interface, le moteur, les sécurités et les briques sont là ; rien n'est installé, branché, choisi ni rempli.
Kayd construit son système depuis l'application, sans code.

**Preuves** : W = vu sur l'application installée, sur le Windows de GitHub · F = vu contre un faux serveur ou un faux programme · T = essai automatique seulement · N = navigateur.

## Lots
| Lot | Contenu | État |
|---|---|---|
| 0 | Plan, inventaire, branche, PR en brouillon | fini |
| A | L'interface V5.5 sur le vrai moteur, vide au départ, dès 900 × 600 | fini (W, N) |
| B | Pages Modèles, Connexions, Atelier, Catalogue de briques, Suivis | fini (W, N) |
| C | IA en ligne (ChatGPT, Gemini, Grok) en texte seul ; outils extérieurs MCP sous les verrous | fini (T, F) |
| D | Suivis, playlist YouTube, « stop » à la voix, dictée partout, synchro Motra retirée | fini (T, F) ; dictée et souris W |
| E | Moteur : modèles, qui répond, briques, agents, routines, export, connexions, reprise de la 0.1 | fini (T, F) |
| F | Deux essais Windows, relecture par un agent neuf, corrections, `GUIDE.md`, rapport, installateur | fini (W) |

## Inventaire : ce que la 0.1 sait faire, et où ça va dans la 0.2
Tout reste disponible. « Brique » = éteint au départ, à allumer dans l'Atelier.

| 0.1 | Dans la 0.2 |
|---|---|
| 4 verrous (fenêtre Windows), À valider, journal, annuler, STOP, Ctrl+Alt+J | Toujours là, dans `mains/`, jamais une brique |
| IA locale par Ollama, réponse en flux, outils sur les fichiers | Moteur ; modèle choisi par Kayd dans « Modèles » |
| Choix automatique d'un modèle, 3 modèles proposés, assistant de premier lancement | **Retirés** : aucun modèle conseillé, aucune fenêtre imposée |
| Claude par le forfait (`claude -p`), part de la semaine | Connexion « Claude », coupée au départ |
| Examen de 14 questions | Examen avec les questions de Kayd |
| Notes `.md`, coffre Obsidian, sources citées, recherche par le sens, versions, propositions | Briques « Mémoire » et « Coffre Obsidian » |
| Nuit (tri, étude, rêve), idée du matin, bilan, réflexion de jour, contradictions | Briques « Rêve de nuit », « Résumé du matin » |
| Documents déposés, sous-titres d'une vidéo, conversations Claude et Gemini | Briques « Documents », « Vidéos YouTube », « Import des conversations » |
| Leçons, routines apprises, Laboratoire | Briques « Ce que j'ai appris », « Laboratoire » |
| Souris et clavier, ouvrir, ranger, chercher un fichier | Brique « Contrôle du PC » ; « Index des disques » à part |
| Profils Nuit, Jeu, Mixte ; raccourcis du Bureau | Briques « Profils », « Raccourcis » |
| Révisions, Pronote, agenda Apple | Brique « Révisions », connexions « Pronote » et « Agenda Apple » |
| Voix, éveil « Jarvis », voix clonée | Brique « Voix », connexion « Micro » |
| Agents, fiches de tâche, Orchestrateur | Atelier : aucun agent au départ ; ceux de la 0.1 deviennent des exemples à copier |
| Développeur, widgets écrits par Claude dans leur bac | Brique « Développeur » |
| Hologrammes | Brique |
| Projets sans code, gabarits, chaînes, projets scellés | Atelier, « Projets » |
| Carnet, sport et santé, maxxing, réflexion, mon dossier | Briques ; la synchro Motra est retirée, l'import de fichier reste |
| Mails iCloud, météo, veille, carte, posts X | Briques et connexions |
| Trading en papier, Business | Briques ; mêmes limites écrites en dur |
| Sauvegarde, restauration, mise à jour, chien de garde, diagnostic | Briques « Sauvegarde », « Mise à jour » ; chien de garde et diagnostic toujours là |
| MCP pour Claude Desktop et Claude Code | Connexion « Claude Desktop (MCP) » |
| Anglais, couleurs, taille du texte | Réglages |

## Inventaire : ce que la V5.5 apporte
| V5.5 (démo) | Dans la 0.2 |
|---|---|
| Une page : sphère, widgets en 3 tailles, conversation ; « / », petite sphère, Échap | Repris tel quel, avec de vraies données |
| Fluidité sans limite d'images, qualité automatique, « fps » | Repris |
| Écrans de 900 × 600 à 3840 × 2160 | Repris ; taille minimale de la fenêtre changée |
| Mini-apps à onglets décrites par des fiches (données, pas du code) | Repris ; une mini-app n'existe que si sa brique est allumée |
| Agent d'entretien : une phrase, un aperçu, un accord, « annule » | Repris ; ce qu'il ne peut pas toucher est aussi refusé par le programme |
| Choix du modèle, Auto et sa raison, effort, projet, historique | Branché au vrai moteur et aux seuls modèles de Kayd |
| Règle du local à l'écran | Refaite dans le programme (`coeur/src/sensible.rs`) |
| Données inventées, faux modèles, scénarios de démonstration | **Retirés** |

## Choix faits (les plus prudents)
- Les données de la 0.2 sont dans `%APPDATA%\JARVIS\coque`. Celles de la 0.1 restent où elles sont, jamais modifiées ; le bouton les copie.
- « Local » veut dire : sur ce PC (127.0.0.1). Un serveur ailleurs sur le réseau est refusé.
- Gemini en clé gratuite : Google peut relire ce qu'il reçoit. Il n'a donc jamais tes notes, ni une phrase qui parle de toi.
- Une brique éteinte ne fait rien : ni page, ni widget, ni activité.
- Ce qu'on importe arrive éteint, à rallumer soi-même.
- Les outils extérieurs servent aux agents seulement, jamais à la conversation générale. Après leur réponse, plus aucun geste sur le PC : leur texte est une donnée.
- Un agent né d'un import demande tout ; ses droits se rallument à la main.
- Une routine qui part plus de 30 fois en une heure est coupée.
- La conversation générale ne lit pas les notes rangées dans un projet : on choisit le projet sous le champ.
- L'Atelier montre des exemples d'agents ; un clic remplit le formulaire, rien n'est créé sans Kayd.
- Sous Windows, la fenêtre, les commandes et la page montent au niveau de priorité du moteur d'Ollama, pour que STOP réponde toujours. Les longs travaux n'en profitent pas.

## Essais sur Windows (`app/essais/`)
| Fichier | Quoi |
|---|---|
| `vide.js` | la coque vide : chaque page, chaque bouton, STOP, repos, vitesse d'ouverture, reprise de la 0.1 |
| `construire.js` | « je construis de zéro » avec une vraie petite IA |
| `installee.js` | les fonctions de la 0.1, toutes briques allumées |
| `coque.js`, `coque-gestes.js` | la page seule, avec un faux moteur (rapide, sous Linux aussi) |

Dernier passage complet, le 27/12/2026 (run 52108210003, traces autour de la sphère corrigées) : coque vide 25/25, « je construis de zéro » 19/19 avec qwen3.5:4b, fonctions de la 0.1 58/58 sans IA et 70/70 avec.

## Reste à voir (rien n'est en cours)
- Sur le PC de Kayd : vrais comptes, vrai micro, carte graphique (« tient sur ma carte ? », fluidité, profil Jeu).
- En anglais, les messages du moteur restent en français.
- STOP n'arrête pas une installation Windows déjà lancée.
- Business reste bloqué tant que `GROK_VERIFIE` est faux.
