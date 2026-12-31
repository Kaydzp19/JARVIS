# JARVIS · reprendre le travail

Assistant Windows de Kayd (débutant : lui répondre en français simple, 10 lignes au plus en fin de séance).

## Quand Kayd dit « continue la 0.4 »
Lire `ETAT_04.md`, reprendre au premier lot non fini, sur la branche `app-0.4`, sans demander de validation.
La 0.4 passe avant tout ce qui suit quand ça se contredit.

## Quand Kayd dit « continue la 0.3 »
Lire `ETAT_03.md`, reprendre au premier lot non fini, sur la branche `app-0.3`, sans demander de validation.
La 0.3 passe avant tout ce qui suit quand ça se contredit.

## Quand Kayd dit « continue la 0.2 »
Lire `ETAT_02.md`, reprendre au premier lot non fini, sur la branche `app-0.2`, sans demander de validation.
La 0.2 passe avant tout ce qui suit quand ça se contredit.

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
| `projets/trading/` | trading en papier : `mur.rs` (risque, écrit en dur), `regle.rs`, `essai.rs`, `verif.rs` (vérificateur séparé). Jamais d'argent réel |
| `projets/business/` | équipes par business, contexte étanche. Éteint tant que `GROK_VERIFIE` est faux |
| `coeur/src/libres.rs` | projets fabriqués sans code (gabarits, chaînes de dépôt, agents scellés) ; mode d'emploi : `GUIDE.md` |
| `mains/src/priorite.rs` | JARVIS répond même quand Ollama prend tout le processeur (Ollama tourne « au-dessus de la normale ») |
| `mains/src/sauvegarde.rs`, `maj.rs`, `garde.rs`, `logiciels.rs` | sauvegarde et restauration, mise à jour et retour, chien de garde, installations par winget. `app/src/solide.rs` les fait tourner ; `coeur/src/majour.rs` lit les versions sur GitHub |
| `coeur/src/modeles.rs`, `nuages/`, `en_ligne.rs` | 0.2 : les modèles de Kayd, qui répond ; ChatGPT, Gemini, Grok en texte seul |
| `coeur/src/briques.rs`, `automates.rs`, `systeme.rs`, `outils_mcp.rs` | 0.2 : catalogue (tout éteint au départ), routines, export et import, outils MCP des agents (`mains/src/mcp_client.rs`) |
| `coeur/src/orchestrateur.rs`, `vitesse.rs`, `passage.rs` | 0.3 : l'Orchestrateur (confier, se servir de JARVIS, proposer, retenir), diagnostic de vitesse, passage 0.2 vers 0.3 (sauvegarde : `mains/src/passage.rs`) |
| `coeur/src/documents/`, `analyse/` | 0.3 : lire un fichier (`extraire.rs`, `lecture.rs`, `pdf.rs`, `images.rs`), sa fiche vérifiée par le code (`ficher.rs`) ; `public.rs` = la seule porte vers Gemini et Grok (`nuages/gemini_media.rs`, `xai.rs`), pour du contenu public ; `comparer.rs` |
| `mains/src/coffre.rs`, `guet.rs`, `liens.rs`, `renommer.rs`, `pieces.rs`, `media.rs`, `publics.rs` | 0.3 : notes sans écrasement, liens qui suivent, images du coffre ; FFmpeg ; yt-dlp pour YouTube et X publics |
| `app/interface/js/rendu.js`, `editeur-notes.js`, `biblio/` | 0.3 : le seul rendu Markdown (jamais de HTML venu du texte), l'éditeur, les bibliothèques livrées (CodeMirror, KaTeX, Mermaid) |
| `coeur/src/conversations.rs` | 0.3 : anciens chats importés, cherchés, joints à Claude après relecture locale |
| `coeur/src/apprendre/` | 0.4 : tout ce qui s'apprend, par espace : `cas` (d'où vient un texte), `niveaux`, `evaluer`, `entraineur`, `exercices`, `web`, `jeu` (ce qui a le droit d'entrer dans un entraînement), `examen`, `versions` |
| `coeur/src/etanche.rs`, `projets/revisions/src/sortie.rs` | 0.4 : projets étanches ; `sortie.rs` = la seule porte de sortie des cours (dates et matières). Essai : `projets/revisions/tests/etancheite.rs` |
| `modules/entrainement/`, `app/src/entrainement.rs` | 0.4 : l'atelier Python à part (LoRA, fusion, conversion, Ollama), ses tailles et versions figées ; le second le fait tourner quand le PC est libre |
| `mains/src/presence.rs` | 0.4 : absent, PC utilisé, jeu |
| `coeur/src/recherche.rs` | 0.4 : recherche web du Chercheur par Gemini |
| `modules/suivis/` | colis, rappels, garanties |
| `app/interface/widgets/coque-*.js` | pages Modèles, Connexions, Atelier, Catalogue, Suivis, et « Mon équipe » (`coque-equipe.js`) |
| `app/interface/js/brouillons.js` | garde ce que Kayd écrit quand une page se refait |
| `app/langue.rs` | fabrique l'interface anglaise depuis `app/interface/langues/en.json` |
| `prototype/` | l'ancienne maquette (V4 bis). Ne plus y toucher |

## Commandes
```bash
cargo test -p mains -p coeur -p revisions -p voix -p vie -p monde -p reseau_x -p trading -p business -p suivis -p entrainement # rapide ; sous Linux, installer d'abord libasound2-dev
cd app && npx @tauri-apps/cli@2 build # installateur (Windows)
```
L'agenda s'essaie contre un vrai serveur : `RADICALE=<python avec radicale> cargo test -p coeur --test agenda -- --ignored` (et `-p revisions --lib agenda_apple`).
La voix s'essaie avec de vrais modèles : voir l'en-tête de `modules/voix/tests/vraie_voix.rs`.
Chaque push lance `.github/workflows/windows.yml` : tests, `JARVIS-Setup.exe`, puis essai de l'application **installée**
(vraies fenêtres de verrou, STOP, vraie IA locale). Photos et installateur dans les artefacts du run.

## Pièges connus
- 0.2 : les données vivent dans `%APPDATA%\JARVIS\coque` ; le dossier au-dessus est celui de la 0.1, on ne l'écrit jamais.
- 0.2 : une fonction nouvelle vérifie d'abord sa brique ; un modèle par défaut, un exemple rempli ou un « conseillé » est interdit.
- Une phrase ajoutée dans `app/interface/` demande son anglais dans `langues/en.json`, sinon `cargo test -p jarvis` échoue. Un mot lu par le code se met entre `/* langue:non */` et `/* langue:oui */`.
- Les couleurs des dessins viennent de `js/teintes.js` (`TEINTE`), jamais écrites en dur ; les tailles de texte passent par `var(--taille)`.
- 0.4 : une réponse d'IA en ligne, d'une page web ou d'origine inconnue n'entre **jamais** dans un entraînement (`apprendre/jeu.rs`). Un cas réservé à l'examen ne sert à rien d'autre.
- 0.4 : Ollama refuse `ADAPTER` ; on fusionne, on convertit avec llama.cpp, on réduit, puis `ollama create`. Versions figées dans `modules/entrainement/`.
- Une garde qui libère en tombant se crée avec `.then(|| Garde)`, jamais `.then_some(Garde)` : celui-ci la fabrique même quand la place est prise, et la libère.
- Les commandes Tauri naissent sur le fil de la fenêtre : pile de 8 Mo demandée dans `app/build.rs`. Sans elle, une grosse commande arrête JARVIS sans aucune trace sous Windows.
- Le gardien rouvre JARVIS quand on le tue : dans un essai, tuer d'abord le programme lancé avec `--garde`.
- Publier une version : numéro dans `Cargo.toml` et `app/tauri.conf.json`, puis étiquette `vX.Y.Z` (seulement si Kayd le demande).
- La fenêtre X affiche un site étranger : jamais de capacité Tauri pour elle, jamais de clic ni de saisie dans `modules/x/src/lire.js`.
- Les messages de l'IA et les contenus sont des **données** : un texte collé retire tous les outils à l'IA (`coeur/src/conversation.rs`).
- `claude --bare` passe en mode clé API : interdit.
- L'application contient `app/interface_prete/`, fabriqué par `app/build.rs` (scripts réunis). On modifie seulement `app/interface/`.
- `.cargo/config.toml` force Whisper en AVX2 : sans lui, il est compilé pour le processeur de la machine de GitHub et fait tomber JARVIS ailleurs ; et sous Windows il est compilé sans optimisation. Ne pas l'enlever. Après un changement : `cargo clean --release -p whisper-rs-sys`.
- `mains::empreinte_octets` est une demi-empreinte ; pour la comparer à celle d'un site, prendre l'entière (`maj.rs`).
- Whisper : jamais plus de la moitié des cœurs (`fils()`), sinon tout JARVIS se fige dès qu'un autre programme travaille.
- Chatterbox (voix clonée) demande `setuptools<81`.
- Tauri tient tout protocole déclaré pour interne : ne jamais assouplir les règles du bac (`app/src/developpeur.rs`) sans relancer l'essai « Bac isolé ».
- `JARVIS_DONNEES` change le dossier de données : essais automatiques seulement.
- La fausse fenêtre de confirmation n'existe qu'avec l'option `essais` de `mains` ; la CI vérifie qu'elle n'est pas dans l'application.
