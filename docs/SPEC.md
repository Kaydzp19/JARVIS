# JARVIS : spécification complète (méga-prompt du 29/11/2026)

> Réécriture fidèle du cahier des charges, **sans aucune donnée personnelle ni identifiant** (dépôt public).
> « L'utilisateur » désigne le propriétaire de JARVIS. Fichier de reprise : à chaque reprise de session, lire
> `ETAT.md` puis ce fichier, et continuer là où le travail s'est arrêté. Quand tout est fini, `ETAT.md` commence par « TERMINÉ ».

## 0. Objectif et mode d'exécution

- Construire le maximum de JARVIS **sans le PC de l'utilisateur**, avec de faux services et des données fictives, et
  préparer un branchement réel **automatique** sur le PC cible : Windows, processeur 8 cœurs, carte graphique 12 Go de VRAM, 32 Go de RAM.
- JARVIS est un second cerveau : il ingère un maximum de contexte (conversations et mémoires des IA, notes, cours, PDF,
  voix, photos de cahiers, mails, agenda, Pronote, santé), le trie, le restructure, le restitue, agit dans un cadre
  strict, et travaille la nuit. Langue : français simple.
- Autonomie totale ; seuls arrêts : cas STOP (§ 20). Idée ambiguë → réglage activable + note dans ETAT.md.
- À chaque fin de phase : tests verts, un commit par sous-partie (message en français), push, démo déployable.
- Priorités si tout ne tient pas : socle et noyau > démo et interface > ingestion Claude/Gemini > révisions et Pronote
  > santé et sommeil > automatisation du PC > reste.

## 1. Règle d'or : optimisation et automatisation

- Aucun geste manuel récurrent. Avant d'accepter un geste manuel : bus iCloud, hook, tâche planifiée, observateur de
  dossier, Raccourcis iPhone, connecteur MCP.
- Seules restent manuelles les **autorisations uniques** (Santé, mot de passe d'application Apple, QR Pronote, Drive,
  connecteurs Claude et Gemini, BIOS, activation de Windows, automatisation du mode Sommeil de l'iPhone) :
  listées dans `docs/AUTORISATIONS_UNIQUES.md` et dans un **assistant de premier lancement** (interface) qui les
  présente dans l'ordre, avec case à cocher et test automatique de chacune.
- Chaque brique : auto-diagnostic + alerte (notification) en cas de panne.

## 2. Règles non négociables

- Dépôt **public** : aucune donnée perso, aucun secret, aucune note réelle, aucun identifiant, aucun chemin du coffre,
  aucun vrai cours, aucune donnée de santé, aucune image d'écriture. Données de démo et de test **fictives**.
  Scan de secrets avant chaque commit (hook local) et à chaque push (GitHub Actions).
- Branche de travail `prototype-max` ; jamais de fusion dans `main` sans validation : ouvrir une PR avec un résumé simple.
- Code portable Mac/Windows (pathlib, un « adaptateur machine » par système). Données réelles hors dépôt dans
  `~/.jarvis` (jamais dans iCloud). Secrets dans le gestionnaire d'identifiants du système (keyring), jamais dans un
  fichier du dépôt ni dans un journal.
- Ni GPU, ni Ollama, ni coffre, ni comptes ici : tout appel de modèle passe par un **adaptateur de modèle** avec un
  faux modèle déterministe sans réseau ; tout service externe (Pronote, agenda, Drive, Santé, mail, veille,
  notifications, tunnel) et tout extracteur (PDF, OCR, audio, vision) a une interface standard, une implémentation
  FACTICE (démo, tests) et une RÉELLE (PC).
- Dépendance lourde : signalée dans ETAT.md. Three.js et les polices (Rajdhani, JetBrains Mono) embarqués, pas de CDN.
- Chaque projet (dont le coffre de révisions) est **scellé** : aucune synapse ni lien [[ ]] entre projets.
- **Sensible par défaut** (100 % local, jamais cloud) : Pronote (notes, moyennes, appréciations, absences), e-mails,
  conversations Gemini, agenda, documents et cours personnels, santé. Test automatique : aucune donnée sensible vers un
  service cloud, un événement de calendrier, un journal ou le dépôt.
- **Garde d'écriture : autonomie MAXIMALE par défaut.** Les agents écrivent partout dans les coffres, y compris sur les
  notes de l'utilisateur, avec ces garde-fous obligatoires : sauvegarde vérifiée avant toute écriture, version
  précédente conservée et restaurable en un clic, journal (qui, quoi, pourquoi), bouton « annuler » partout, revue du
  matin, écriture sûre (temporaire puis renommage), aucune suppression sans archivage. Niveaux 1 à 4 + « maximum »
  (défaut), interrupteur `jarvis: ne-pas-toucher` (front matter d'une note ou d'un dossier).
- Ton de JARVIS : vouvoiement façon majordome d'Iron Man (« Monsieur »), pince-sans-rire léger, court ; réglable
  (tutoiement sobre). Voix et texte en français.

## 3. Décisions déjà prises (toutes réglables)

- Une seule IA locale au départ pour tous les agents (niveaux 2 à 4 du routeur = même modèle configurable), choisie
  par un auto-test parmi des candidats.
- PC fixe jamais éteint : veille, réveil programmé, rêve de minuit à ~6 h (arrêt strict 05 h 45), retour en veille. Pas de VPS.
- Budget : API ≤ 10 €/mois, grosses tâches seulement, compteur bloquant ; 15 % de l'abonnement Claude réservés à
  JARVIS, coupures à 50/80/100 %. Mesure du quota configurable (limite d'usage OU crédit), sans présumer.
- Messagerie : iCloud Mail en lecture seule. ChatGPT exclu du circuit.
- Notifications : PWA installée sur l'écran d'accueil de l'iPhone + ntfy en secours.
- Briefing matinal déclenché à la sortie du mode Sommeil de l'iPhone.
- Charge de révision max : 1 h en semaine, 3 h le week-end ; créneaux : blocs de travail dédiés de l'agenda d'abord, puis temps libre.
- Veille web : crypto et vie privée, IA, entrepreneuriat et projets.
- Coffre réel de départ : le coffre de révisions seulement ; les autres un à un.
- Sauvegarde : dossier local (destination = réglage), autres destinations ajoutables plus tard.
- Démo publique non listée, données 100 % fictives. Licence : plus tard (fichier à choisir). Plugin Obsidian : plus tard (interface prévue).
- Déclenchement vocal : bouton + mot d'éveil « Jarvis » (local).

## 4. Architecture de référence

- Deux hémisphères (passif = mémoire, actif = action) reliés par le **corps calleux** = serveur MCP à 4 messages :
  `se_souvenir` (lecture), `proposer` (dépôt d'une proposition ou note), `activer` (renforce les synapses des notes
  utilisées), `journal` (trace).
- **Neurone** = note Markdown (la vérité vit dans les .md ; SQLite = index, poids, embeddings, journal, reconstructible).
  **Synapse** = lien pondéré : nouveau = (1 − oubli) × ancien + apprentissage × 1 si utilisés ensemble ; départ 0,1 ;
  apprentissage 0,10 ; oubli 0,02/nuit ; plafond 1,0 ; archivage sous 0,05. Les liens [[ ]] manuels = synapses de départ.
- Projet = coffre scellé ; vue transversale en lecture seule pour l'utilisateur et l'orchestrateur seulement.
- Parcours d'une sollicitation : notation de tous les neurones (code + similarité de sens par embeddings locaux),
  propagation par les synapses, sélection des mieux notés. Un modèle ne lit jamais toutes les notes. Trace = ids,
  scores, liens, jamais le contenu.
- **Orchestrateur** = agent IA + squelette de code : fiche de tâche, puis modèle le moins coûteux suffisant sur 6
  niveaux (1 code, 2 petit local, 3 local plus gros, 4 gros local de nuit, 5 abonnement Claude, 6 API plafonnée) ;
  une seule escalade ; contexte à la bonne taille ; apprentissage par résultat ; sensible = jamais cloud.
- **Agents** : planifier, proposer, comparer, vérifier ; extensibles (chercheur, développeur, secrétaire, archiviste,
  rêveur, réviseur, santé) ; chacun a fiche de poste et mémoire. Contrat d'action (Quoi, Pourquoi, Où, Comment, Fin,
  Après), quotas par nuit et par agent, journal, revue du matin. Quarantaine pour l'importé/non validé (cherchable à
  poids réduit, sans effet sur synapses ni actions).
- **Rêve** 00 h 00 → 05 h 45 (arrêt strict), veille à 06 h 00 ; phases tri, analyse, rêve (5 idées candidates),
  réveil (une idée gardée par projet et par matin, en jaune avec ses sources ; raison des rejets mémorisée).
  Révisions : points faibles, liens manquants, doublons et contradictions, notes de séance du lendemain prêtes avant le
  réveil. Reprise après coupure, mode accéléré, `jarvis dormir`. Heure de nuit recalculée chaque jour d'après le coucher habituel.

## 5. Régions du cerveau (module testé + vue dans la démo)

Préfrontal (orchestrateur, mémoire de travail, frein) · Hippocampe (ingestion récente, consolidation) · Néocortex
(coffre et graphe) · Amygdale (importance 0–1 : urgence, échéance, enjeu, répétition, marquage, surprise ; ralentit
l'oubli) · Thalamus (filtre : ignorer, archiver, quarantaine, transmettre + raison) · Cortex sensoriels (modules
d'entrée, interface standard, le noyau ne dépend d'aucun module) · Ganglions de la base (routeur appris) · Cervelet
(une action réussie 3 fois → routine proposée) · Aires du langage (adaptateur de modèle, voix) · Corps calleux (MCP).
Vue régions de la démo désactivée par défaut.

## 6. Digestion du contexte (7 étapes, chacune : Python + JS + scénario + interrupteur)

Brut jamais modifié ; notes dérivées liées à la source et réversibles ; chaque étape mesurée (sinon « inutile pour
l'instant »). 1 porte d'entrée (doublons exacts/quasi, provenance, sensible) · 2 atomisation (épisodique,
sémantique, procédurale ; entités) · 3 association et surprise (contradiction → « à vérifier ») · 4 consolidation de
nuit (fusion, contradictions, distillation, oubli en courbe avec stabilité) · 5 abstraction (faits → concepts →
thèmes → projet) · 6 reconsolidation · 7 réflexion de jour (inactif 10 min, code seul, seuil). Mesure : 15 questions
à réponse connue avant/après ; démo : 200 conversations fictives.

## 7. Dépôt de documents (agent Réviseur / Archiviste)

Boîte `00_Depot/` surveillée (révisions : `<Matière>/00_Depot/`). Pour chaque document : original archivé dans
`Sources/` (jamais modifié) ; note **Transcription** complète et fidèle (segments à identifiant stable `^p3-l12`,
`^t00:12:30`, ratures, marges, schémas) ; note **Restructuré** (plan, définitions, formules, exemples, dates,
synthèse ≤ 10 lignes, glossaire, liens, identifiants cités). Contrôle de couverture (100 % ou « Éléments non
intégrés »). Les deux notes sont modifiables ; empreinte → `modifiee_par_kayd: oui`, modifications de l'utilisateur
prioritaires ; versions dans `.versions/`. Statut « à relire » → « validée » ; validation automatique (option,
désactivée). Rien d'inventé ; ⚠ + confiance.

## 8. Lecture du manuscrit (objectif central : jamais d'erreur silencieuse)

7 leviers (chacun un interrupteur mesuré) : préparation de l'image, contexte de la matière, recoupement des sources,
deux passes, lectures multiples, dictionnaire personnel (corrections mémorisées hors dépôt, export des paires
image/texte), cloud pour petites zones incertaines seulement (jamais sensible, accord par matière). ⚠ avec jusqu'à 3
options ; widget Relecture ; correction de copies photographiées (confiance, jamais certain).

## 9. Extracteurs et pipeline

`extraire(fichier) → segments identifiés, confiance, zones d'image, métadonnées`. Réels : PyMuPDF, Tesseract
français, vision locale (Ollama), faster-whisper, docx/pptx/txt/md. Faux extracteurs sur fixtures. Un seul modèle
chargé à la fois (12 Go). Pipeline : dépôt → extraction → préparation → transcription → restructuration →
couverture → relecture → digestion. Révisions actives (option). Mesures : 10 questions, ⚠, couverture, erreurs de lecture.

## 10. Révisions (coffre, Pronote, agenda, séances)

- Coffre de révisions scellé, dans iCloud Drive ; script d'amorçage : `<Matière>/00_Depot/`, `Cours/`, `Seances/`,
  `Sources/`, `_jarvis/` (quarantaine, journal, versions, conflits). Écriture directe dans les dossiers de matière.
- Gabarit `gabarits/seance_revision.md` (« Je veux réviser » : objectif, à savoir, rappel actif, exercices,
  auto-évaluation, suites) + validateur : refus si section manquante, si aucune source du cours citée, si couverture incomplète.
- **iCloud** : une seule machine écrit (le PC) ; l'iPhone dépose et lit ; SQLite hors iCloud ; placeholders
  détectés, téléchargement déclenché, attente, jamais de lecture d'un fichier vide ; copies en conflit gardées toutes
  deux dans `_jarvis/conflits/`, signalées, jamais écrasées ; écriture atomique relue ; dépôt traité après taille stable.
- **SourcePronote** : `devoirs()`, `controles()`, `notes()`, `emploi_du_temps()`, `contenu_des_cours()` ; FACTICE,
  RÉELLE (pronotepy, QR code, jeton dans keyring, renouvelé), REJEU (enregistrements anonymisés). Plan B : pont
  Pawnote (JavaScript) derrière la même interface, choisi automatiquement après 2 échecs de suite. Auto-diagnostic
  quotidien, alerte, jamais de tentatives agressives. Données sensibles.
- **Planificateur** : score de besoin (contrôle proche, coefficient, résultats, stabilité, points faibles) ; 1 h
  semaine / 3 h week-end, adapté au sommeil et à la forme (module Santé) ; jamais pendant le mode Sommeil ; blocs de
  travail de l'agenda d'abord ; autres calendriers en lecture seule.
- **Agenda** : CalDAV + mot de passe d'application (keyring) ; calendrier dédié « JARVIS Révisions » ; titre neutre
  « Révision : <Matière> », lien vers la note, rien de sensible.
- Séance : note écrite pendant le rêve de la veille ; ressenti en un geste (facile / correct / difficile) ou copie
  photographiée ; score mis à jour. **Atelier** (remplace NotebookLM) : questions, résumé, flashcards, quiz, carte
  mentale, uniquement sur les sources, avec citations.
- Démo : faux Pronote, faux agenda, faux coffre, jeu complet (dépôt, ⚠, relecture, séance, note, score).

## 11. Ingestion de la mémoire des IA (Claude, Gemini)

1. MCP local : configuration automatique de Claude Desktop et Claude Code ; hook de fin de session → `proposer` ;
   observateurs de `~/.claude/projects/<projet>/memory` et des CLAUDE.md → quarantaine `_jarvis/claude/`.
2. MCP distant en HTTP « streamable » (HTTPS, tunnel) : seulement `se_souvenir` et `proposer`, jamais de sensible,
   authentification, jetons séparés et révocables (Claude, Gemini), limitation de débit, journal, arrêt d'urgence.
3. Gemini : adresse MCP (à tester), plan B : export Takeout JSON sur Drive (OAuth unique) ; conversations sensibles.
4. Import unique de l'export Claude → quarantaine. 5. À tester le jour 1 : tâche planifiée Claude, action planifiée Gemini.
6. Tout passe par le thalamus, la quarantaine, la digestion. 7. Tests : faux clients, non-fuite, jeton révoqué, débit.

## 12. Santé (Apple Santé + appli d'entraînement)

`SourceSante` : FACTICE, RÉELLE (JSON quotidiens d'une appli d'export dans iCloud Drive), REST via tunnel (option,
désactivée). Métriques : sommeil, FC au repos, HRV, activité, poids, entraînements. Récupération musculaire estimée
par JARVIS (par groupe, décroissances réglables, présentée comme estimation) ; lecture de captures (option, désactivée).
Usages : séance de sport du jour, progression, « forme du jour » au briefing, charge de révision adaptée au sommeil.
« Ceci n'est pas un avis médical. » Local seulement ; test de non-fuite.

## 13. Sommeil, Apple Watch, bus iCloud

Le PC dort : l'iPhone écrit de petits fichiers JSON dans un dossier « bus » iCloud (Raccourcis : coucher, réveil,
sortie du mode Sommeil) ; `docs/IPHONE_RACCOURCIS.md` donne les pas à pas et les formats. Briefing préparé à l'avance,
envoyé à la détection du réveil (PWA, ntfy, lien `obsidian://`) : agenda, séances, points d'attention, idées du rêve,
forme du jour, veille. Rien pendant le mode Sommeil. Réveil du PC (RTC) recalculé chaque jour d'après le coucher ;
le rêve ne dépasse jamais 05 h 45 ni le réveil probable. Dépôts depuis l'iPhone : Fichiers, « Numériser des
documents », raccourci « Enregistrer un cours ».

## 14. Autres modules

Messagerie (IMAP iCloud, lecture seule, tri, résumé, urgences ; sensible ; jamais d'envoi) · Veille web (RSS/pages
configurables ; résumé ; quarantaine ; jamais de contenu protégé recopié) · Dépôts de code et fichiers (faux en démo)
· Actions sur le PC : seulement une garde (validation humaine obligatoire), aucune action d'écran automatique ·
Télémétrie (température, usage, VRAM).

## 15. Notifications et voix

`Notifieur` : FACTICE (journal), RÉELLE (PWA Web Push, ntfy) ; niveaux info / à voir / urgent ; silence pendant le
mode Sommeil ; interface joignable depuis l'iPhone via le tunnel (même authentification que le MCP distant).
`Voix` : navigateur en démo ; sur le PC faster-whisper (comprendre), Piper (parler), mot d'éveil local « Jarvis ».

## 16. Automatisation du PC (`pc/`, PowerShell idempotent, `-DryRun`, tests de syntaxe)

1. `installer.ps1` (winget, identifiants vérifiés, environnement Python, journal, reprise). 2. `modeles.ps1` +
module `benchmark` (candidats configurables, un modèle à la fois, 30 scénarios, choix automatique écrit dans la
configuration, refait chaque mois, garde l'ancien si pas mieux). 3. Démarrage automatique, chien de garde, mise à
jour depuis GitHub avec test et retour arrière, auto-contrôle hebdomadaire. 4. Nuit : veille S3, réveil RTC recalculé,
checklist BIOS. 5. RGB éteint en veille (OpenRGB), à tester. 6. Sauvegarde locale vérifiée, essai de restauration
hebdomadaire, avertissement unique « tout sur un seul disque ». 7. Rotation des jetons du MCP distant. 8. Assistant de premier lancement.

## 17. Qualité, sécurité, open source

Tests pour chaque module (Python + JS) ; CI à chaque push (tests, style, secrets, non-fuite, aucune donnée perso) ;
PR avec résumé simple. LISEZ-MOI (français puis anglais), guide de contribution, licence à choisir, scan de
l'historique, `docs/CONFIDENTIALITE.md`. Guide PDF débutant `docs/JARVIS_guide.pdf`, `JOUR1_CHECKLIST.md`,
`JOUR1_RISQUES.md` (RGB en veille, Pronote, Gemini en France, réveil RTC, 12 Go de VRAM).

## 18. Interface et démo

Tableau de bord sobre façon Iron Man (cerveau 3D Three.js, polices embarquées) ; vues : briefing, mémoire, rêve,
dépôt et relecture, révisions, atelier, santé, ingestion, laboratoire, journal, garde d'écriture, assistant de premier
lancement, régions. Démo publique non listée, 100 % fictive, 3 scénarios rejouables : « une journée », « une nuit de
rêve », « un document déposé ». Utilisable sur iPhone (PWA).

## 19. Phases

0 audit, SPEC, ETAT, branche, CI · 1 noyau · 2 orchestrateur, routeur, adaptateur, benchmark · 3 régions, digestion
· 4 dépôt, extracteurs, manuscrit · 5 rêve, briefing · 6 révisions · 7 ingestion Claude/Gemini · 8 santé, sommeil,
bus, notifications, voix · 9 interface et démo · 10 scripts PC, assistant, sauvegarde, chien de garde, mise à jour ·
11 documentation, open source, PR, revue de sécurité, « TERMINÉ ».

## 20. Cas STOP (seuls arrêts permis)

Un secret ou une donnée perso risque de partir dans le dépôt public (corriger d'abord, puis noter) · une action
irréversible sur la machine ou les comptes serait nécessaire · une dépense payante hors plafonds. Dans tous les cas :
état exact dans ETAT.md, arrêt propre ; reprise automatique ensuite.

## 21. Réponse finale

En français simple, 10 lignes maximum : ce qui est fait, ce qui reste factice, lien de la démo et de la PR, liste des
autorisations uniques à donner.
