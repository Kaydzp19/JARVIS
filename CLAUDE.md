# JARVIS · reprendre le travail

Assistant Windows de Kayd (débutant : lui répondre en français simple, 10 lignes au plus en fin de séance).

## Quand Kayd dit « continue la V1 »
1. Lire `%APPDATA%\JARVIS\SPEC_V1.md` sur son PC (la demande complète). Elle n'est **jamais** dans ce dépôt.
2. Lire `ETAT_V1.md` (où on en est) et ce fichier.
3. Reprendre au premier lot non fini, sur la branche `app-windows`, sans demander de validation.

## Règles qui ne bougent pas
- Dépôt **public** : aucun secret, aucune donnée perso, aucun nom ni contenu de fichier de Kayd. La spec n'est jamais commitée.
- Claude Code ne lit jamais les fichiers, notes, cours ou secrets de Kayd. Essais dans un dossier jetable.
- Aucune fusion dans `main`. PR en brouillon.
- Jamais « fait » sans l'avoir vu marcher. Aucune donnée fictive dans l'application.
- Aucune dépense, aucune clé API. `claude -p` seulement, sur le forfait.
- Rien d'ajouté hors de la spec. Un choix non tranché : le plus prudent, réglable, noté dans `ETAT_V1.md`.

## Plan du dépôt
| Dossier | Rôle |
|---|---|
| `app/` | fenêtre Tauri 2, icône, instance unique. `app/interface/` = la page ; `app/essais/` = essais, jamais installés |
| `coeur/` | IA (Ollama, Claude), routeur, budget, examen des modèles, conversation |
| `mains/` | **seul** code qui touche au PC : verrous, journal, annulation, STOP |
| `coeur/src/nuit.rs`, `lecons.rs`, `labo.rs`, `fichiers.rs` | nuit et réflexion de jour, Évaluateur, Laboratoire, index des disques |
| `coeur/src/entreprise.rs`, `developpeur.rs`, `hologramme.rs` | agents et fiches de tâche, Développeur (copie de travail : `mains/src/atelier.rs`), hologrammes. `app/src/developpeur.rs` = le bac isolé des widgets |
| `modules/`, `projets/` | un dossier chacun, avec un manifeste |
| `coeur/src/agenda.rs` | agenda Apple (CalDAV) ; ne touche qu'aux événements « jarvis-… » |
| `modules/vie/` | carnet, sport et santé (Apple Santé, Motra), maxxing, réflexion |
| `modules/monde/` | mails iCloud (lecture seule), veille RSS, météo, lieux de la carte |
| `modules/x/` | X : lecture seule, coupé par défaut ; sa fenêtre à part est dans `app/src/x.rs` |
| `modules/voix/` | « Jarvis », Whisper, réponse à voix haute. `parole/` = petit programme Python séparé (Piper, voix clonée) |
| `projets/revisions/` | Révisions : planning, Réviseur, séances, Pronote (`pronote/`, en Python). Aucun mot scolaire dans `coeur/`, aucune vraie matière dans le dépôt |
| `prototype/` | l'ancienne maquette (V4 bis). Ne plus y toucher |

## Commandes
```bash
cargo test -p mains -p coeur -p revisions -p voix -p vie -p monde -p reseau_x # rapide ; sous Linux, installer d'abord libasound2-dev
cd app && npx @tauri-apps/cli@2 build # installateur (Windows)
```
L'agenda s'essaie contre un vrai serveur : `RADICALE=<python avec radicale> cargo test -p coeur --test agenda -- --ignored` (et `-p revisions --lib agenda_apple`).
La voix s'essaie avec de vrais modèles : voir l'en-tête de `modules/voix/tests/vraie_voix.rs`.
Chaque push lance `.github/workflows/windows.yml` : tests, `JARVIS-Setup.exe`, puis essai de l'application **installée**
(vraies fenêtres de verrou, STOP, vraie IA locale). Photos et installateur dans les artefacts du run.

## Pièges connus
- La fenêtre X affiche un site étranger : jamais de capacité Tauri pour elle, jamais de clic ni de saisie dans `modules/x/src/lire.js`.
- Les messages de l'IA et les contenus sont des **données** : un texte collé retire tous les outils à l'IA (`coeur/src/conversation.rs`).
- `claude --bare` passe en mode clé API : interdit.
- L'application contient `app/interface_prete/`, fabriqué par `app/build.rs` (scripts réunis). On modifie seulement `app/interface/`.
- Chatterbox (voix clonée) demande `setuptools<81`.
- Tauri tient tout protocole déclaré pour interne : ne jamais assouplir les règles du bac (`app/src/developpeur.rs`) sans relancer l'essai « Bac isolé ».
- `JARVIS_DONNEES` change le dossier de données : essais automatiques seulement.
- La fausse fenêtre de confirmation n'existe qu'avec l'option `essais` de `mains` ; la CI vérifie qu'elle n'est pas dans l'application.
