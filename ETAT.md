TERMINÉ

> Suite : chantier V5 (30/11) → voir `ETAT_V5.md` (branche `prototype-v5`). Les prompts V3/V4 sont abandonnés.

> Méga-prompt du 29/11/2026 : phases 0 à 11 faites, CI verte (Linux + Windows), demande de fusion https://github.com/Kaydzp19/JARVIS/pull/5 (non fusionnée : à vous). Reste en factice jusqu'aux autorisations uniques (docs/AUTORISATIONS_UNIQUES.md). Décision à prendre : historique 20c973f (docs/CONFIDENTIALITE.md).

# ÉTAT de JARVIS (branche `prototype-max`)

> **Reprise** : lire ce fichier puis `docs/SPEC.md` (méga-prompt du 29/11, sans donnée perso), et continuer à la
> première ligne non ✅ du tableau ci-dessous. Légende : ✅ fait et testé · 🧪 factice · 🔌 à brancher sur le PC ·
> ⏳ en cours · ⛔ bloqué. Quand tout est fini, la première ligne de ce fichier devient « TERMINÉ ».

## Méga-prompt du 29/11/2026 : phases

| Phase | État | Contenu (détail plus bas) |
|---|---|---|
| 0 · Audit, SPEC, ETAT, CI, scan | ✅ | `docs/SPEC.md` ; CI `.github/workflows/ci.yml` (secrets, style, tests Python et JS) ; `historique.yml` (scan de tout l’historique, hebdo) : il signale un ancien chemin d’exemple avec un prénom (commit du 22/11, déjà corrigé) → décision à prendre |
| 1 · Noyau | ✅ | existant (coffre, neurones, synapses, quarantaine, journal, MCP 4 messages, faux clients) + **garde « maximum » par défaut** (niveau 5 dans `prefrontal.garde` ↔ JS : écrit partout, notes humaines comprises, sans quota ; suppression → archivage ; `ne-pas-toucher` → refus à tous les niveaux ; niveau lu dans `reglages.local` : `autonomie=maximum`) ; écrivain du coffre : note régénérée **remplacée** avec version + annulation (réglage `respecter_mes_modifs` : une note que vous avez modifiée reste protégée, proposition à côté) ; **secrets dans keyring** (repli fichier 600 si keyring absent, `secrets_backend`) ; `noyau/test_non_fuite.py` (routeur, calendrier, flux, journal, dépôt) |
| 2 · Orchestrateur, routeur, adaptateur, benchmark | ✅ | existant (orchestrateur, routeur 6 niveaux appris, une escalade, budget bloquant, faux modèle) + `noyau/benchmark_modeles.py` : 30 scénarios / 6 catégories, candidats `config/modeles_candidats.json` filtrés par la VRAM (12 Go), un seul modèle chargé à la fois, meilleur score (puis le plus rapide) écrit dans `~/.jarvis/modeles.json` pour les niveaux 2 à 4, ancien choix gardé s'il reste aussi bon, à refaire tous les 30 jours ; `jarvis modeles benchmark` (🔌 Ollama sur le PC) ; part d'abonnement Claude mesurée selon `claude_quota_mode` = limite (défaut) ou credit (`claude_credit_eur`, sans crédit déclaré → bloqué) |
| 3 · Régions, digestion | ✅ | existant (10 régions + vue régions, digestion en 7 étapes mesurées, 200 conversations fictives) + **ton de JARVIS** : `noyau/regions/ton.py` ↔ `demo/moteur/ton.js` (famille croisée « ton ») : vouvoiement « Monsieur » par défaut, tutoiement sobre en réglage (`ton=` dans les réglages, carte « Ton » du Laboratoire) ; appliqué aux réponses de la conversation (serveur et démo) |
| 4 · Dépôt, extracteurs, manuscrit | ✅ | existant (00_Depot → Sources / Transcription / Restructuré, couverture, versions, 7 leviers mesurés, Relecture, dictionnaire, extracteurs faux et réels) + **correction de copies** : `noyau/regions/copies.py` ↔ `demo/moteur/copies.js` (famille « copies ») : corrigés tirés de la note de séance (résultats après « = » ou « ≈ », mots-clés), verdict juste / partiel / faux / incertain avec confiance (jamais certain), estimation sur 20, ressenti déduit |
| 5 · Rêve et briefing | ✅ | rêve existant (4 phases, 00 h–05 h 45) + **rêve des révisions** `noyau/regions/reve_revisions.py` ↔ JS (points faibles, liens manquants entre chapitres, doublons / contradictions à vérifier, séances du lendemain) + **briefing** `noyau/regions/briefing.py` ↔ JS (agenda, séances, 3 points d'attention, idées, forme du jour + « pas un avis médical », veille ; notification = des nombres seulement) ; orchestre : `nuit()` prépare les notes de demain, `briefing()` écrit `_jarvis/briefings/<date>.md` ; `jarvis revisions nuit|briefing` ; famille croisée « nuit_revisions » |
| 6 · Révisions | ✅ | existant (Pronote faux/réel/rejeu, planificateur, calendrier dédié, séances, Atelier) + **6a** gabarit complet (objectif, auto-évaluation, suites, sources citées ; refus si section manquante, aucune source, couverture incomplète), cours dans `<Matière>/Cours/`, notes dans `<Matière>/Seances/` · **6b** 1 h semaine / 3 h week-end, blocs de travail de l'agenda d'abord (motif `blocs_travail`), jamais pendant le mode Sommeil (`sommeil`), forme du jour (`forme`), « dernière ligne droite » prioritaire, calendrier « JARVIS Révisions », titre neutre « Révision : <Matière> », ressenti facile / correct / difficile · **6c** `noyau/machine_adaptateur.py` (Windows / Mac / Linux), fichiers iCloud à la demande téléchargés puis attendus (jamais lus vides), copies en conflit gardées dans `_jarvis/conflits/`, `jarvis revisions amorcer --matieres`, Pronote : `devoirs() controles() notes() emploi_du_temps() contenu_des_cours()`, plan B Pawnote (`modules/pronote/pawnote.py` + `scripts/pronote/pont_pawnote.mjs`, 🔌 non testé sans compte) choisi après 2 échecs, diagnostic quotidien |
| 7 · Ingestion Claude/Gemini | ✅ | MCP local existant (4 messages) + `noyau/memoire_ia.py` : `configurer()` (Claude Desktop Windows/Mac, Claude Code `~/.claude.json` + hook `SessionEnd` dans `~/.claude/settings.json`, sauvegarde avant modification, idempotent ; `jarvis memoire-ia configurer --appliquer`), hook de fin de session (`jarvis claude-hook`, résumé en code seul → quarantaine du projet « Mémoire IA »), observateur de `~/.claude/projects/*/memory` et des CLAUDE.md, import Takeout Gemini (sensible par défaut) ; **MCP distant** `interface/mcp_distant.py` (HTTP sur 127.0.0.1 derrière le tunnel ; `se_souvenir` + `proposer` seulement ; aucune note sensible ; aucun projet exposé sans le réglage `mcp_distant_projets` ; jetons Claude/Gemini séparés, empreinte seulement, révocables, rotation ; débit limité ; journal sans contenu ; arrêt d'urgence ; origine contrôlée) testé avec un faux client ; `modules/drive/` (Takeout programmé sur Drive → quarantaine automatique ; 🔌 OAuth à brancher) |
| 8 · Santé, sommeil, bus, notifications, voix | ✅ | **Santé** `noyau/regions/sante.py` ↔ `demo/moteur/sante.js` (récupération par groupe musculaire avec décroissance réglable, forme du jour vs votre moyenne 7 j → facteur de charge des révisions 1/0,75/0,5, séance du jour ou repos actif, progression ; « Ceci n'est pas un avis médical ») ; `modules/sante/` (factice + export JSON Health Auto Export dans `bus/sante`, REST désactivé) ; **Sommeil** `noyau/regions/sommeil.py` ↔ `sommeil.js` (marqueurs, habitudes, fenêtre du rêve 00 h → 05 h 45 max et jamais après le réveil probable, heure de réveil du PC, nuits bloquées pour le planificateur) ; **bus iCloud** `modules/bus/` (fichiers lus → `traites/`, illisibles → `rejetes/`, jamais supprimés ; alerte si rien depuis 36 h) ; **matin** `modules/revisions/matin.py` (sortie du mode Sommeil → résumé de la nuit puis briefing, une notification, des nombres seulement) ; **Notifieur** `modules/notifications/notifieur.py` (factice / PWA / ntfy, niveaux info · à voir · urgent, silence total pendant le sommeil, texte sensible remplacé, relais si panne, diagnostic, journal sans contenu) ; **mail** `modules/messagerie/` (iCloud IMAP lecture seule EXAMINE + BODY.PEEK, tri local) ; **veille** `modules/veille/` (RSS publics, 3 thèmes, 3 articles/thème) ; **voix** `interface/voix.py` (factice + 🔌 openWakeWord « hey_jarvis », faster-whisper, Piper) ; `jarvis diagnostic|sante|bus|notifier` ; `docs/IPHONE_RACCOURCIS.md` ; tests croisés famille 23 ; non-fuite étendue (santé, mails, notifications). Dépendances lourdes notées : faster-whisper, openwakeword, piper-tts (PC seulement, importées à la demande). |
| 9 · Interface, démo, PWA | ✅ | Nouvelle page **Ma journée** `demo/journee.html` (calculs purs `demo/js/journee_calculs.js`, testés dans Node) : briefing (ton « Monsieur » / tutoiement), santé (jauges par groupe musculaire, séance, progression, « pas un avis médical »), sommeil et rêve (fenêtre, réveil du PC, la nuit dernière), notifications (silence la nuit, un résumé au réveil, sensible masqué), garde d’écriture (niveaux 1 à 5, journal, bouton Annuler, revue du matin, ne-pas-toucher), **premier lancement** (13 autorisations uniques dans l’ordre, case + test automatique ; liste partagée `demo/donnees/autorisations.json`), **3 scénarios rejouables** (une journée, une nuit de rêve, un document déposé) ; PWA : `manifest.webmanifest` + icône SVG + service worker hors ligne ; liens depuis l’interface et Révisions ; test navigateur `interface.test_journee_page` (13 vérifications, iPhone sans débordement) ; tests d’acceptation mis à jour (A3 casse du ton « Monsieur », A10 garde maximum = écrite + revue du matin, R3 jour suivant à cause du plafond 1 h) ; captures `docs/captures/journee-*.jpg`. Vues déjà existantes conservées : mémoire, rêve, dépôt/relecture, régions (index), révisions/atelier/journal (revisions.html), laboratoire. |
| 10 · Automatisation du PC | ✅ | Dossier `pc/` (PowerShell, UTF-8 avec BOM, `-DryRun` partout, toute action dans `Invoke-Etape`) : `installer.ps1` (winget : Python, Git, Node, Ollama, Tesseract, cloudflared, OpenRGB ; pip dont dépendances lourdes faster-whisper / openwakeword / piper-tts / playwright ; puis tout le reste), `modeles.ps1` (ollama pull des candidats + banc mensuel), `service.ps1` (service `jarvis service --reel` à l’ouverture de session, veilleur toutes les 5 min, mise à jour quotidienne de main avec retour arrière), `nuit.ps1` (réveil programmé à l’heure calculée par la fenêtre du rêve, recalée chaque soir ; lumières OpenRGB ; `-Verifier` = liste BIOS + essai de réveil), `sauvegarde.ps1` (chaque matin + test de restauration le dimanche), `jetons.ps1` (rotation hebdo, jeton dans le gestionnaire d’identifiants), `premier_lancement.ps1` (autorisations uniques en console). Python testé ici : `interface/service.py` (boucle, rythmes, panne isolée, alerte au 3e échec), `outils/sauvegarde.py`, `outils/mise_a_jour.py` (fast-forward seulement, retour arrière si tests rouges), `outils/veilleur.py` (3 relances/heure puis alerte), `outils/rotation_jetons.py`. CI : nouvelle tâche **windows** (analyse de syntaxe PowerShell + chaque script en `-DryRun` + tests de portabilité). ⚠ Non exécuté sur un vrai PC ici : à vérifier jour 1 (JOUR1_RISQUES.md). |
| 11 · Docs, open source, PR | ✅ | `docs/AUTORISATIONS_UNIQUES.md` (généré depuis la même liste que l’assistant, test de fraîcheur), `docs/CONFIDENTIALITE.md` (données sensibles, secrets, garde, ⚠ décision sur l’historique `20c973f`), `docs/GUIDE.md` → `docs/JARVIS_guide.pdf` (`python3 outils/guide.py pdf`, 8 pages), `JOUR1_CHECKLIST.md` (12 points), `JOUR1_RISQUES.md`, LISEZ-MOI (résumé + tableau) + `README.en.md`, `CONTRIBUER.md`, `LICENCE_A_CHOISIR.md` (aucune licence posée : décision reportée), `noyau/test_docs.py` (commandes et chemins cités existent). Revue de sécurité finale : tous les tests verts, scan de secrets propre ; scan d’historique : seul `20c973f` (connu, décision à vous). Demande de fusion vers `main` ouverte (non fusionnée). |

## Historique (prompts précédents)

### Prototype maximal

> Fichier de reprise : si une session s'arrête, la suivante repart d'ici.
> Légende : ✅ fait et testé · 🧪 factice (faux modèle / fausses données) · 🔌 à brancher sur le PC ·
> ⏳ en cours · ⛔ bloqué

## Phases

| Phase | État | Contenu |
|---|---|---|
| 0 · Audit, branche, archive | ✅ | `prototype-max` créée depuis `marche-a1-coffre` ; cockpit du 25/11 archivé dans `archive/` ; l'interface vit dans `demo/` |
| 1 · Moteur pur + régions + tests croisés | ✅ | `noyau/regions/` (11 régions) ↔ `demo/moteur/` (JS) ; `tests_croises/` : 13 familles identiques à 1e-9 |
| 2 · Noyau A2/A4/A5/A6, banc, machine, événements | ✅ | voir le détail ci-dessous |
| 3 · Données de démo fictives | ✅ | `exemples/demo_max/` : Atelier 30, Veille 27, Coach 27 notes + 42 imports ; coffres Obsidian générés ; `demo/donnees/demo.json` (86 Ko) ; 6 mois rejoués (547 demandes, nuits, dépenses) ; 3 propositions, 2 idées refusées |
| 4 · Démo web | ✅ | vrai moteur JS + données fictives dans le navigateur ; 9 scénarios ; 6 nouveaux hologrammes ; vue régions ; Laboratoire (13 expériences + banc) ; hors ligne ; bascule DÉMO/RÉEL |
| 5 · Windows jour 1, docs, acceptation, Vercel | ✅ (déploiement : à faire par Kayd) | `scripts/windows/`, `JOUR1.md`, 7 tests d'acceptation + captures Mac/iPhone, `docs/VERCEL.md` |

## Prompt maître v2 (29/11) : ce qui reste à faire

Le v2 reprend tout ce qui précède (phases 0 à 5 ci-dessus = socle, démo, noyau actif, Windows) et ajoute :

| Étape v2 | État | Contenu |
|---|---|---|
| V1 · Digestion du contexte (7 étapes) | ✅ | `noyau/regions/digestion.py` ↔ `demo/moteur/digestion.js`, 200 conversations fictives, 15 questions à réponse connue, scénario, Laboratoire |
| V2 · Dépôt de documents + manuscrit | ✅ | pipeline `00_Depot/` → original / Transcription / Restructuré, couverture 100 %, versions, 7 leviers, Relecture, dictionnaire personnel, coffre de révisions fictif, scénarios 10 et 11 |
| V3 · Jour 1 v2 | ✅ | installation Windows complète (winget, Tesseract, faster-whisper, vision), `JOUR1_REVISIONS.md` |
| V4 · Tests, captures, PDF | ✅ | acceptation élargie, captures, `docs/JARVIS_documentation.pdf` (+ copie dans `demo/docs/`) |

### V1 en détail (digestion du contexte)

- Moteur pur `noyau/regions/digestion.py` ↔ `demo/moteur/digestion.js` (tests croisés : famille « digestion »).
- Lot fictif : `exemples/demo_max/conversations.py` → `demo/donnees/conversations.json` (200 conversations, doublons,
  quasi-doublons, contradictions, épisodes, publicités ; 15 questions à réponse connue).
- Score mesuré (bonnes réponses / 15) : brut 5 → porte 5 (inutile pour l'instant) → atomisation 11 → association 12 →
  consolidation 12 (inutile pour l'instant, mais 216 → 65 notes) → abstraction 12 (inutile pour l'instant).
  Les 3 échecs restants : les notes humaines très chiffrées passent devant les notes dérivées, à poids réduit (0,8)
  tant qu'elles ne sont pas validées. À rediscuter (réglage `poids_non_valide`).
- Sur un vrai projet : `jarvis digerer <projet> claude|chatgpt <export.json>` → `_jarvis/digestion/` (quarantaine).
- Démo : scénario « Digestion de 200 conversations » + hologramme ; Laboratoire : 7 interrupteurs + « oubli en courbe ».
- Réglages ajoutés : `dig_*` (7 étapes), `poids_non_valide` 0,8, `oubli_en_courbe` (non), `espacement_min` 2,
  `facteur_surprise` 1, seuils (quasi-doublon 0,92, fusion 0,9, contradiction 0,5, concept 3, péremption 120 j,
  réflexion après 10 min, seuil 0,35).
- Décisions prudentes : une contradiction avec une note de Kayd ne l'archive jamais (proposition « à vérifier ») ;
  l'abstraction regroupe par mots partagés (la co-activation réelle viendra avec l'usage sur le PC).

### V2 en cours (dépôt de documents + manuscrit)

- ✅ Moteur pur `noyau/regions/depot.py` ↔ `demo/moteur/depot.js` (tests croisés « depot ») : lecture simulée avec
  les 7 leviers, Transcription complète (^p1-l3, ^t00-01-00 : Obsidian refuse « : » dans un identifiant),
  Restructuré qui cite chaque segment, couverture, différences, dictionnaire, cartes de révision.
- ✅ 4 documents FICTIFS à vérité connue : `demo/donnees/depot/` (PDF, enregistrement, capture, photo de cahier) + 10 questions.
- ✅ `noyau/extracteurs.py` (faux + txt/md/docx/pptx réels en bibliothèque standard ; PDF, OCR, audio, vision facultatifs)
  et `noyau/depot.py` (boîte 00_Depot, Sources, notes, versions, modifications de Kayd, dictionnaire, accord, export) ;
  commandes `jarvis depot …` et `jarvis manuscrit …`.
- ✅ Coffre de révisions fictif « Révisions » (25 notes, biologie et économie inventées) dans `demo/donnees/demo.json`.
- ✅ Démo : scénario 10 « Dépôt de 4 fichiers » (hologramme Dépôt : 3 éléments par document, couverture, ⚠, statut),
  hologramme Relecture (morceau d'image dessiné par le programme ou extrait audio, options en un clic, « autre… »),
  scénario 11 « Je corrige la transcription » (hologramme Correction, version gardée, Restructuré proposé en jaune),
  « Qu'est-ce que je révise aujourd'hui ? » si les révisions actives sont activées. Les réglages du Laboratoire
  s'appliquent à la démo (même navigateur).
- ✅ Laboratoire : 7 leviers (avec, sans chacun, seulement chacun), étapes du dépôt, validation auto, révisions actives,
  accord « modèle plus fort » pour la Biologie.
- Mesures (lecteurs FAUX calibrés à la main, page manuscrite fictive de 45 mots) :
  7 leviers + accord : 2 erreurs, toutes signalées ⚠, 0 silencieuse ; 7 leviers sans accord : 4 (9 %), 0 silencieuse ;
  aucun levier : 14 (31 %), dont 4 SILENCIEUSES. Seules les lectures multiples suppriment à elles seules les erreurs
  silencieuses. Couverture : 100 % sur les 4 documents. Questions sur le cours : 1/10 avant, 8/10 après.
- Décisions prudentes : l'original est COPIÉ dans `_jarvis/Sources/` (et reste dans `00_Depot/`) car JARVIS n'écrit
  que dans `_jarvis/` ; marquer `modifiee_par_kayd: oui` ne change que cette ligne (les deux versions sont gardées).

### V3 en détail (jour 1, v2)

- `scripts/windows/installer_outils.ps1` (winget : Python, Git, application NVIDIA, Ollama, Tesseract + français ;
  pip : PyMuPDF, pytesseract, faster-whisper, psutil, nvidia-ml-py ; modèles 7 B, 14 B, sens, vision ; rapport en cas
  d'échec ; rien sans `-Appliquer`), `rgb_nuit.ps1` (OpenRGB, 23:50 / 06:05), `JOUR1_REVISIONS.md` (5 pages, 10 min
  d'audio, 1 PDF scanné, tableau avec / sans chaque levier), `jarvis manuscrit mesurer` (taux d'erreur réel).
- Agents : 6 fiches de poste d'extension (`noyau/agents_extensions/`) et mémoire par agent (`~/.jarvis/agents/`).
- Ingestion : CLAUDE.md (`jarvis importer <projet> claude-md CLAUDE.md`).
- Non exécuté ici (pas de Windows) : les .ps1 sont vérifiés par test (contenu, BOM, rien sans -Appliquer).

## Module Pronote et révisions (prompt du 29/11)

Choix prudents du planificateur (réglables dans le Laboratoire) :
- « Couverture des sources » = le chapitre a-t-il déjà une note de révision dans son dossier (oui : 0,3 ; non : 1). Autre lecture possible : part du cours retrouvée dans les sources ; réglage `poids_couverture`.
- Oubli estimé = j / (j + 7), j = jours depuis la dernière séance faite (+7 si « difficile », −3 si « facile ») ; jamais révisé = 1.
- 1 à 3 séances par chapitre selon le besoin (≥ 0,5 : 2 ; ≥ 0,7 : 3) ; la dernière avant un contrôle tombe la veille (« dernière ligne droite », 30 min : quiz + fiche).
- Pas de révision avant le premier cours du jour (réglage `pas_avant_cours`) ; les heures de permanence entre deux cours servent aux séances courtes.
- Fin de séance au plus tard 30 min avant le coucher (garde de sommeil) ; 2 séances et 120 min par jour au plus ; 1 seule les jours avec un événement « journée entière » (réglage : souple, bloquant, ignorer).
- Pronote ne donne pas les contrôles à venir tels quels : je les déduis des cours marqués « devoir » dans le cahier de textes et des devoirs qui annoncent un contrôle (DS, interro…, ⚠ incertain). Coefficient 1 et type d'épreuve vide (jamais inventé) tant que tu ne les as pas donnés.
- Notes « Abs », « Disp »… ignorées ; appréciations : non lues sur le vrai Pronote (pas nécessaires au planning).
- Seule retouche d'un fichier existant hors ajout : `noyau/test_evenements.py` attend désormais 11 types d'événements (les 9 d'avant + « pronote » et « revisions »).
- Placement : une séance déjà prévue reprend sa place si elle est encore valable ; une nouvelle demande (rattrapage, nouveau contrôle) cherche d'abord un créneau que personne n'occupait, et ne prend un créneau réservé qu'à défaut (un « Pas fait » déplaçait 6 séances, maintenant 2).
- Autonomie 2 (défaut) : un ajout qui chevaucherait une séance dont le déplacement attend ta validation attend lui aussi (jamais deux séances à la même heure).
- Stabilité : sur les scénarios fictifs, le réglage `stabilite` ne change pas le nombre de séances déplacées (2 avec ou sans) : le placement retombe déjà sur les mêmes créneaux. Gardé en réglage, carte du Laboratoire honnête.
- Atelier : les notes de séance générées par JARVIS sont des sources DÉRIVÉES (poids 0,85, quiz et exercices ignorés) : on cite d'abord le cours d'origine.
- Quota calendrier : 20 opérations par passage (une semaine pleine tient en un passage) ; le reste attend le passage suivant.

| Étape | État | Contenu |
|---|---|---|
| P1 · Gabarit + moteur de séance | ✅ | `gabarits/seance_revision.md` (annexe, à l'identique), demande « Je veux réviser », sources du chapitre, génération par sections, validateur, couverture (Python ↔ JS) ; famille croisée « seance » identique octet pour octet (7 notes, 7 défauts injectés) |
| P2 · Données fictives | ✅ | `exemples/revisions_demo/` → `demo/donnees/revisions/` : faux Pronote (6 matières, 3 contrôles dont un sans type, 2 mois de notes, devoirs, 3 pièces jointes dont une au chapitre déduit, cours annulé), faux coffre (31 fichiers : dossiers de matière, notes en vrac, notes de chapitre, 2 transcriptions dans `<Matière>/Sources/`, un marqueur iCloud, une copie en conflit), faux agenda (Révisions, Sport, Famille ; événement « libre », journée entière, événement perso dans Révisions) |
| P3 · Planificateur + calendrier | ✅ | `noyau/regions/planif.py` ↔ `demo/moteur/planif.js` (famille croisée « planif ») : score de besoin à 6 facteurs pondérés, créneaux libres (cours Pronote, calendriers, repas, sommeil, jours off), types de séance (complète 10+10+40, exercices, quiz, lecture, rattrapage, dernière ligne droite), jamais deux fois la même matière d'affilée, garde de charge, stabilité, différence avant/après avec raisons, autonomie 1–4, Fait/Pas fait + ressenti, verrous ; calendrier dédié : identifiant stable `jarvis-…`, rejeu sans doublon, déplacé par toi → verrouillé, supprimé par toi → pas recréé + une seule proposition, < 1 h et passé intouchables, quota, garde propriétaire, contrôle des fuites (30 tests) |
| P4 · Connecteur Pronote | ✅ | `modules/pronote/` : `SourcePronote` (8 méthodes `lire_…`) avec `FauxPronote` (FICTIF, panne simulable), `PronoteEnregistre` (rejoue une lecture), `PronoteReel` (pronotepy 2.15, signatures lues dans son code ; QR code puis jeton, nouveau jeton ré-enregistré à chaque connexion dans `~/.jarvis/secrets/pronote.json` en 600) ; base SQLite `~/.jarvis/pronote/pronote.db` (origine, première vue, dernière synchro, historique, rien d'effacé) ; changements → événement « pronote » + replanification ; rythme 3 h / avant séance 15 min / limite 10 min / recul 5→360 min ; mode dégradé (dernières données + ⚠ daté) ; pièces jointes et contenus → boîte de dépôt `<matière>/<chapitre>/` (« À trier » + ⚠ si déduit) ; partie pure `noyau/regions/pronote.py` ↔ `demo/moteur/pronote.js` (famille croisée « pronote ») ; connecteur réel testé avec un faux pronotepy (14 tests) |
| P5 · Coffre iCloud + agenda réel | ✅ | P5a ✅ `noyau/coffre_revisions.py` : machine d'écriture unique, marqueurs iCloud (Mac `.X.md.icloud`, Windows attributs « à la demande ») jamais lus comme une note vide, copies en conflit comptées et jamais touchées, temporaires et tailles instables ignorés, sauvegarde zip VÉRIFIÉE avant toute écriture (sinon arrêt) + nuit (7 emplacements), écriture atomique, note de chapitre dans `<Matière>/` (Laboratoire : `_jarvis/`), jamais d'écrasement (proposition « · proposition JJ-MM » à côté), tes modifications gagnent, historique et restauration à l'octet près, `jarvis: ne-pas-toucher` (note ou `_dossier.md`), quotas, journal, revue du matin, annulation vers `~/.jarvis/corbeille`, réécriture sur place (désactivée) avec 7 garde-fous, dépôt Pronote → `00_Depot/` (26 tests) ; P5b ✅ `modules/agenda/source.py` : `SourceAgenda` avec `AgendaFactice`, `AgendaMac` (AppleScript : lit tout, écrit seulement dans « Révisions », marqueur `[jarvis-id:…]` ; AppleScript ne donne pas « libre/occupé » → tout compté occupé) et `AgendaCalDAV` (iCloud, mot de passe d'application dans `~/.jarvis/secrets/icloud.json`, ICS avec alerte 15 min, PUT `If-None-Match` / DELETE seulement sous le calendrier dédié) ; garde propriétaire avant chaque écriture, machine d'écriture ; **testé contre un faux serveur CalDAV local, jamais contre le vrai iCloud** ; `noyau/reglages_matieres.py` (`~/.jarvis/matieres/` : type d'épreuve demandé une seule fois, jamais inventé) (10 tests) ; P5c ✅ `modules/revisions/orchestre.py` (module : le noyau ne dépend d'aucun module) : orchestration Pronote → plan → calendrier dédié → note de séance (veille 19 h et/ou 30 min avant), lien de l'événement mis à jour, cartes de révision espacée et ⚠ dans `~/.jarvis/revisions/` (jamais dans la note), commande `jarvis revisions cycle|preparer|revue|etat` (bout en bout : 3 tests) |
| P6 · Atelier | ✅ | `noyau/regions/atelier.py` ↔ `demo/moteur/atelier.js` (famille croisée « atelier ») : questions-réponses extraites et CITÉES (fichier + ligne, page `^p`, minute `^t`), refus « pas dans tes sources » (règle d'or), recherche limitée au coffre (ou à une matière), notes « à relire » à poids 0,8 et signalées ; résumé, plan, frise, glossaire, fiche, quiz/cartes, carte mentale (Mermaid), « comme si j'avais 10 ans » (mots du cours seulement), comparaison de deux chapitres, résumé audio local (désactivé) ; tableau NotebookLM vs JARVIS (`atelier.COMPARAISON`). Mesure : après 10/10 réponses justes et 5/5 refus ; avant (recherche naïve) 9/10 et 3/5. ⚠ Ces deux jeux de questions ont servi à régler l'Atelier : ce n'est pas une mesure indépendante (9 tests) |
| P7 · Démo + Laboratoire + mesures | ✅ | `demo/revisions.html` (+ `js/revisions.js`, `js/revisions_calculs.js` pur, `css/revisions.css`), liens depuis l'interface et le Laboratoire : onglets Aujourd'hui (Fait / Pas fait + ressenti, note de séance), Cette semaine (glisser-déposer → verrou, garde de charge, différences expliquées), À valider (autonomie 1–4), Pronote (simulations : nouveau contrôle, cours annulé, panne), Agenda (exclure un calendrier, « je déplace / je supprime » dans Apple, contrôle des fuites, journal), Coffre (marqueur iCloud, conflit), Gabarits (défauts injectés), Atelier (questions citées, 9 outils, tableau NotebookLM), Laboratoire (10 cartes : interrupteur + graphique avant/après), 28 scénarios, Mesures, Journal (événements du contrat). Mode RÉEL : `?reel=1` lit `/api/revisions/etat` (lecture seule). Tests : `demo/tests/revisions.test.mjs` (5), `interface/test_revisions_page.py` (16 vérifications navigateur Mac + iPhone, `JARVIS_E2E=1`), captures `docs/captures/revisions-*.jpg`, `outils/mesures_revisions.py` (mesures Python) |
| P8 · Jour 1 + guides | ✅ | `scripts/windows/pronote/` (`installer.ps1` : pronotepy 2.15.7 dans `~/.jarvis/venv-pronote` ; `tester.ps1` + `test_lecture.py` : vrai test de lecture, rapport en nombres seulement, cause + remède pour chaque ✗, options `-Synchro` et `-Enregistrer`), `scripts/pronote/connexion_qr.md`, `scripts/agenda/connexion_icloud.md` (plan B : export `.ics` ou Mac), `modules/agenda/connexion_icloud.py` (enregistrer, lire, test-ecriture testé contre le faux serveur, exporter), `scripts/windows/tache_revisions.ps1` (toutes les 15 min, à blanc par défaut), `JOUR1_COFFRE.md`, `JOUR1_PRONOTE.md`, `JOUR1_AGENDA.md`, `JOUR1_SEANCES.md`, réglages dans `reglages.exemple`, section « Révisions » du PDF (44 pages) |

### Bilan du module (fait · factice · à brancher · testé · bloqué)

- **Testé** : 471 tests Python OK (3 sautés : navigateur, avec `JARVIS_E2E=1`), dont 111 pour ce module ; 73 tests JS ;
  19 familles croisées Python ↔ JS (dont seance, planif, pronote, atelier : mêmes résultats, octet pour octet pour les notes) ;
  navigateur : 63 vérifications de l'interface + 16 de la page Révisions (Mac et iPhone), aucune erreur console ; 28/28 scénarios.
- **Factice** : Pronote, coffre, calendriers (données de démo) ; pronotepy simulé (faux module aux signatures de la 2.15.7) ;
  iCloud simulé (faux serveur CalDAV local) ; Calendrier.app simulé (sortie AppleScript) ; faux modèle (aucun appel de modèle :
  le moteur de séance et l'Atelier sont extractifs, rien ne part vers un cloud).
- **À brancher sur le PC** : `JOUR1_COFFRE.md` → `JOUR1_PRONOTE.md` → `JOUR1_AGENDA.md` → `JOUR1_SEANCES.md`.
  Jamais testé contre le vrai Pronote ni le vrai iCloud (Claude Code sur le web n'a accès ni à ton compte, ni à ton coffre, ni à ton calendrier).
- **Bloqué** : rien pour ce module (Vercel : toujours ton clic, voir plus haut).
- **Ce qui n'est pas fait** : appréciations du vrai Pronote non lues ; résumé audio : texte prêt, voix locale non branchée ;
  stabilité sans effet mesurable sur les scénarios fictifs ; la synchro iCloud d'une note avant la séance n'est pas vérifiable
  directement (la note est écrite au plus tard 30 min avant, avec un drapeau « trop tard » sinon).

### Décisions à prendre (module Révisions)

1. Autonomie du planificateur : rester à 2 (j'ajoute, tu valides les déplacements) ou passer à 3 ?
2. Charge : 2 séances et 120 min par jour, fin 30 min avant le coucher (22 h 30) — tes vrais horaires ?
3. Préparer la note la veille à 19 h, 30 min avant, ou les deux (défaut : les deux) ?
4. Laboratoire `_jarvis/` d'abord, puis `<Matière>/` quand les notes te plaisent : combien de jours d'essai ?
5. Journée entière (anniversaire…) : souple (1 séance), bloquante ou ignorée ?
6. Atelier : seuil de réponse 0,75 (prudent : il refuse plus souvent) ou 0,5 (il répond plus, avec plus de risques) ?
7. Échéances des contrôles dans le calendrier (désactivé) : les ajouter en journée entière « libre » ?

## Audit (phase 0)

- `main` : marches 0 à 2 fusionnées (projets étanches, synapses).
- `marche-6-reve`, `prototype-1`, `vercel-demo`, `marche-7-interface` : étapes successives, toutes
  contenues dans `marche-a1-coffre` (la plus avancée, 64 commits, jamais poussée avant).
- `prototype-max` part de `marche-a1-coffre`.

## Phase 2 en détail

| Morceau | Fichiers | Tests |
|---|---|---|
| Contrat d'événements unique (9 types) | `demo/contrat/evenements.json`, `noyau/evenements.py`, `demo/moteur/evenements.js` | `noyau/test_evenements.py`, `demo/tests/evenements.test.mjs` (mêmes exemples) |
| A2 routeur à 6 niveaux | `noyau/routeur_modeles.py` (budget du mois bloquant à 100 %, quotas par jour `quota_niveau_N`, une escalade, scores appris) | `noyau/test_routeur_modeles.py` |
| A4 ingestion → quarantaine | `noyau/ingestion.py`, `jarvis importer`, `exemples/imports/` (fictifs) | `noyau/test_ingestion.py` |
| A5 orchestrateur | `noyau/regions/orchestrateur.py` ↔ `demo/moteur/orchestrateur.js` (pur) ; `noyau/cerveau.py` (sur disque) | tests croisés « orchestrateur », `noyau/test_cerveau.py` |
| A6 nuit complète | `noyau/nuit_complete.py`, `jarvis dormir --nuit` / `--accelere 30` | `noyau/test_nuit_complete.py` |
| Banc de 30 scénarios | `demo/banc/scenarios.json`, `noyau/banc.py` ↔ `demo/moteur/banc.js` | `noyau/test_banc.py`, `demo/tests/banc.test.mjs` |
| Module machine | `modules/machine/` (psutil / pynvml facultatifs) | `noyau/test_module_machine.py` |
| Mode RÉEL | `/api/flux`, `/api/cerveau`, `/api/machine`, `/api/routeur` | `interface/test_serveur_flux.py` |

Suite complète : 321 tests Python OK (1 sauté : E2E, avec JARVIS_E2E=1) ; 8 fichiers de tests JS OK.

## Phase 3 en détail

- Source écrite à la main : `exemples/demo_max/{atelier,veille,coach}.txt` + `imports.py` (tout FICTIF).
- `python3 exemples/demo_max/generer.py` (6 s, déterministe) écrit `exemples/demo_max/coffres/<Projet>/`
  (front matter id/projet/origine/importance/sensible ; imports dans `_jarvis/quarantaine/`, synthèses
  d'agents dans `_jarvis/notes/`, propositions et idées refusées dans `_jarvis/`) et `demo/donnees/demo.json`.
- Historique : chaque jour du 1er juin au 27 novembre, 0 à 2 questions par projet + une grosse tâche par
  mois, jouées par l'orchestrateur pur ; la nuit applique la plasticité. Budget de novembre : 3,08 €
  (sous 50 %). Les chiffres de tous les écrans viennent de ce seul fichier.
- Test : `noyau/test_donnees_demo.py` (tailles, liens, étanchéité, historique, aucun secret, déterminisme).

## Phase 4 en détail

- `demo/js/monde.js` : les données fictives + l'orchestrateur JS (le même qu'en Python). Testé (`demo/tests/monde.test.mjs`).
- `demo/js/source_moteur.js` : la source de démo branchée sur le moteur (même interface que la source réelle).
  L'ancienne démo (`donnees_demo.js`) reste intacte : `?demo=ancien` et la page catalogue l'utilisent.
- `demo/js/scenarios.js` : 9 scénarios (question simple, escalade, sensible, budget bloqué, proposition,
  import en quarantaine, nuit complète, agent sur une note de Kayd, vue croisée), panneau à gauche.
- Hologrammes ajoutés : `systeme` (CPU/GPU/VRAM/RAM/températures), `depense` (paliers 50/80/100 %),
  `progression`, `memoire_travail`, `regions`, `comparateur`.
- « Vue régions » (désactivée par défaut) : calque coloré sur la sphère + légende ; une région → sa fiche.
- `demo/laboratoire.html` : épinglage, sens du renforcement, oubli 1/2/3 %, idées du matin et candidates,
  amygdale et facteurs, sévérité du thalamus, mémoire de travail 3/5/9 + déclin, routeur (apprentissage,
  seuil, coût sur 30 jours), 4 niveaux d'autonomie, preuve d'étanchéité, seuil de routine, « jour 30 »,
  banc de 30 scénarios ; export JSON des réglages ; « Dites-moi ce qui vous manque » (localStorage → Markdown).
- Hors ligne : `demo/sw.js` (liste régénérée par `python3 outils/liste_hors_ligne.py`, vérifiée par un test).
- Mode RÉEL : bouton MODE (en ligne : explique que le réel tourne sur le PC) ; l'interface lit `/api/flux`.
- Vérifié : 13 fichiers de tests JS OK ; E2E du mode réel (62 étapes) OK ; démo et laboratoire rechargés hors ligne OK.

## Phase 5 en détail

- `scripts/windows/` : `installer.ps1` (rapport, tests), `verifier_pc.py` (rapport d'installation, lecture
  seule, testé), `tache_reveil.ps1` (23:55, `-Appliquer`, `-MiseEnVeille`, `-Retirer`), `minuteurs_reveil.ps1`
  (powercfg /a, /waketimers, RTCWAKE), `temperatures_gpu.ps1`, `PLAN_B_BIOS.md`, `CONSEILS.md` (RGB, températures).
  Les .ps1 sont en UTF-8 avec BOM (PowerShell 5) ; non exécutés ici (pas de Windows) : contenu vérifié par test.
- `jarvis dormir --attendre` : lancé à 23:55, attend minuit puis fait la nuit complète.
- `JOUR1.md` : 13 points. `LISEZ-MOI.md` : section « prototype maximal ». `docs/VERCEL.md` : les clics exacts.
- Acceptation (`JARVIS_E2E=1 python3 -m unittest interface.test_acceptation`) : 7 tests + 9 scénarios sur Mac et
  iPhone, 46 vérifications, aucune erreur console, aucun débordement. Captures : `docs/captures/`.

## Tests (état final, 29/11)

| Suite | Résultat |
|---|---|
| Python (`python3 jarvis.py tests`) | 359 tests OK ; 2 sautés par défaut (les deux tests navigateur, lancés à part) |
| Navigateur, mode réel (`JARVIS_E2E=1 … interface.test_e2e_sphere`) | 62 étapes OK |
| Navigateur, démo en ligne (`JARVIS_E2E=1 … interface.test_acceptation`) | 12 tests d'acceptation + 12 scénarios sur Mac et iPhone : 63 vérifications OK, 0 erreur console, 0 débordement |
| JavaScript (`node --test demo/tests/*.test.mjs`) | 12 fichiers, 64 tests OK |
| Tests croisés Python ↔ JS | 15 familles identiques à 1e-9 (dont orchestrateur, digestion, dépôt) |
| Banc d'essai | 30 / 30 en Python et en JS |
| Digestion (15 questions) | brut 6 → porte 6 → atomisation 12 → association 12 → consolidation 12 → abstraction 12 |
| Dépôt (10 questions, couverture) | 1/10 → 8/10 ; couverture 100 % sur les 4 documents |
| Lecture (page manuscrite fictive) | aucun levier 31 % (4 silencieuses) ; 7 leviers sans accord 9 % (0) ; avec accord 4 % (0) |

Documentation : `docs/JARVIS_documentation.pdf` (copie téléchargeable : `demo/docs/`), régénérée par
`python3 outils/documentation.py` d'après l'état réel du dépôt.

## Décisions du Laboratoire qui méritent l'avis de Kayd

1. **Mémoire de travail** : avec le déclin de 0,7 par tour, une capacité de 9 n'apporte rien (18/54 rappels
   comme à 5). À 0,85, la capacité 9 réussit 54/54. Garder 5 et 0,7, ou passer à 0,85 ?
2. **Oubli** : à 2 %, il reste 54 synapses actives sur 73 après 90 nuits sans usage ; à 1 %, 65. Plus de
   mémoire, ou plus de tri ?
3. **Routeur** : sans apprentissage, 45 escalades en 30 jours ; avec, 2 (même coût, l'abonnement fait le
   travail). Garder l'apprentissage et le seuil de 60 % ?
4. **Idées du matin** : une par projet (3 le matin) ou une seule au total ? Et 5 candidates par projet ?
5. **Autonomie** : niveau 1 (tout proposé) par défaut. Passer au 2 (synthèses écrites seules dans `_jarvis/`) ?
6. **Sphère au repos** : les 3 propositions en attente ne sont pas jaunes au démarrage (sphère propre). D'accord ?

## Décisions prudentes prises seul

- Le cockpit déployé le 25/11 (`interface/sphere` + `vercel-demo`) est copié dans
  `archive/cockpit-25-11/` ; le tout premier cockpit à 4 écrans est récupéré de l'historique dans
  `archive/cockpit-4-ecrans/`. Le code vivant de l'interface est déplacé dans `demo/` : UN SEUL
  code sert la démo Vercel (hors ligne) et le mode réel (servi par `python3 jarvis.py cockpit`).
- Three.js 0.160.0 et les polices Rajdhani / JetBrains Mono sont embarqués (`demo/vendor`,
  `demo/polices`, licences MIT et SIL OFL jointes). Aucun CDN.
- Hors de `127.0.0.1` (Vercel, fichier ouvert directement), le cockpit passe seul en mode démo.
- Moteur pur : toutes les règles (synapses, notation, propagation, amygdale, thalamus, garde,
  routeur, rêve…) sont des fonctions sans base de données, écrites deux fois (Python et JS) et
  vérifiées identiques par les tests croisés (`python3 -m noyau.regions.croises` régénère les attendus).
- Faux modèle unique `faux-fnv-v2` (hachage FNV-1a, 256 dimensions) : le hachage BLAKE2 de la
  marche A1 n'existe pas dans les navigateurs ; changé dans mon propre code (marche A1, non fusionnée).
- Le rêve n'utilise jamais une note sensible ni une note en quarantaine (prudence).
- Une tâche sensible trop difficile pour la journée est bloquée (« le gros modèle local ne tourne
  que la nuit ») plutôt qu'envoyée au cloud.
- Routeur : quand aucun niveau n'a encore fait ses preuves, il essaie le MOINS cher qui n'a pas
  échoué (avant : le plus cher permis, trop coûteux).
- Le nouveau routeur (`routeur_modeles.py`) et le nouvel orchestrateur s'AJOUTENT : l'ancien
  `routeur_ia.py`, `orchestrateur.py` et `sommeil.py` restent en place, inchangés (règle : ne pas
  réécrire l'existant). La nuit complète appelle `sommeil.dormir` projet par projet.
- Imports : rangés dans `_jarvis/quarantaine/` (paramètre `sous_dossier` ajouté à `creer_note`) ;
  les secrets sont masqués et la note marquée sensible ; mots de santé, banque… → sensible.
- Le 5e outil MCP `recevoir` est derrière le réglage `mcp_recevoir` (désactivé) : par défaut le
  corps calleux garde ses 4 messages.
- Une note sans origine connue est traitée comme écrite par Kayd (la plus protégée).
- Sauvegardes : 7 emplacements tournants réécrits (`~/.jarvis/sauvegardes/emplacement-N/`) plutôt
  que supprimer les anciennes : le garde-fou « le noyau ne supprime jamais » reste intact.
- Données de démo : les propositions produites pendant les 6 mois rejoués sont comptées comme
  « traitées par Kayd » (51) ; seules 3 propositions choisies restent en attente.
- Démo : au démarrage, les 3 propositions en attente sont listées dans « À valider » mais PAS en jaune
  sur la sphère (sphère propre au repos) ; seules celles nées pendant la session sont jaunes.
- Démo en ligne : la date de la démo est figée au 28/11/2026 (date des données fictives).
- « Vue régions » : un calque coloré (mélange de couleurs CSS) plutôt qu'un recalcul 3D de la sphère.
- Proposition d'un agent sur une note de Kayd : devient une NOTE proposée (« Modifier « X » »),
  jamais un remplacement automatique du texte.

## Factice (🧪) et à brancher sur le PC (🔌)

- 🧪 Modèle : faux modèle déterministe (aucun réseau). 🔌 Ollama + modèle local sur le PC.
- 🧪 Exécutants des niveaux 2 à 6 : faux, déterministes (`FauxExecutant`). 🔌 Ollama 7-8 B / 14 B /
  ~30 B, abonnement Claude, API Claude (clé dans `~/.jarvis/reglages.local`).
- 🧪 Machine en mode DÉMO : valeurs fictives du PC cible. 🔌 `pip install psutil nvidia-ml-py` sur le PC.
- 🔌 Imports réels : déposer ses exports Claude / ChatGPT, puis `jarvis importer <projet> <source> <fichier>`.
- 🔌 Nuit réelle : tâche Windows de réveil à 23:55 + `jarvis dormir --nuit` (phase 5).

## Réglages activables (feature flags) ajoutés

Tous dans `noyau/regions/commun.py` (REGLAGES) et `demo/moteur/commun.js`, testables dans le Laboratoire :
`epinglage`, `deux_sens`, `oubli` (0,02 / 0,01), `amygdale` + poids des facteurs, `severite_thalamus`,
`memoire_capacite` (3/5/9), `apprentissage_routeur`, `seuil_escalade`, `autonomie` (1 à 4),
`quota_ecritures`, `seuil_routine`, `nb_candidates` (3/5/10), `une_idee_par_projet`, `rejeu_renforce`,
`propositions_visibles_au_demarrage` (faux : sphère propre au repos).
Dans `~/.jarvis/reglages.local` : `mcp_recevoir` (faux), `quota_niveau_1` … `quota_niveau_6` (0 = illimité).

## Bloqué

- **Déploiement Vercel** : pas d'accès à ton compte Vercel depuis cette session (vérifié de nouveau le 29/11). Les clics exacts
  sont dans `docs/VERCEL.md` (Root Directory = `demo`, aucun réglage de construction).
- Rien d'autre. Aucune fusion dans `main` (elle attend ta validation).
