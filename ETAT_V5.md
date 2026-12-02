TERMINÉ

> Suite : chantier V6 (02/12, interface lisible) → voir `ETAT_V6.md` (branche `prototype-v6`).

# ÉTAT de JARVIS V5 (prompt du 30/11/2026)

> Reprise : lire `docs/SPEC_V5.md` puis ce fichier, et continuer au premier lot non terminé.
> Branche `prototype-v5` (depuis `prototype-max`). PR finale vers `prototype-max`. `prototype-v3` : lecture seule.
> PR finale : https://github.com/Kaydzp19/JARVIS/pull/7 (non fusionnée : à toi).
> Aperçu attendu de la démo (quand le projet Vercel relié au dépôt construit la branche) :
> `https://jarvis-git-prototype-v5-<compte-vercel>.vercel.app` (avec le compte actuel : `jarvis-git-prototype-v5-kayd2.vercel.app`).

| Lot | État | Détails |
|---|---|---|
| 0 · Audit | ✅ | voir ci-dessous |
| 1 · Interface sobre « sphère + colonnes » | ✅ | Interface de `prototype-max` conservée, lisibilité améliorée : `demo/css/lisible.css` (généré, `outils/css_lisible.py`), `demo/css/sobre.css` (aucune lueur ni verre, contrastes, zones 46 px), `demo/js/coquille.js` (navigation Sphère/Mémoire/Rêve/Laboratoire/Journal/Réglages/Projets, vocabulaire simple, icônes) et `demo/js/icones.js` (SVG monochromes, jetons `[[!]]`…) ; 53 emojis retirés du code ; pages `memoire.html`, `reve.html`, `journal.html` ; « Ma journée » → `reglages.html` ; widget Forme du jour ; panneau de projet (`js/principal_v5.js`, sphère visible) ; glossaire + `ton.habiller` (famille croisée « vocabulaire ») ; graphiques du Laboratoire agrandis. Tests : `interface.test_v5_page` (70 vérifications), `noyau/test_v5_interface.py` ; CI : tâche « navigateur ». Captures `docs/captures/v5/`, `docs/CHANGEMENTS_V5.md`. |
| 2 · Projet Révisions séparé | ✅ | Étapes A4.1-A4.2 ✅ : prise `noyau/paquets.py` (+ `test_paquets`), `projets/revisions/projet.json`, code Python déplacé (41 fichiers, `git mv`), `projets/revisions/branchements.py` (commandes `revisions`/`depot`/`manuscrit` aux mêmes options, tâche du service, réaction au réveil, route `/api/revisions/etat`, contribution au briefing, widget). A4.3 ✅ : démo du projet dans `demo/projets/revisions/` (page, jumeaux JS, scènes, données, tests) ; `demo/js/extensions.js` charge l'extension du projet (`demo/projets/revisions/extension.js`) d'après `donnees/projets.json`, sans import écrit ; jumeau générique `demo/moteur/dates.js`. A4.4 ✅ : familles croisées du projet (`projets/revisions/tests/croises.py`, mêmes valeurs) et non-fuite scolaire déplacées. A4.5 ✅ : gabarit, outil de mesure, exemples, scripts Pronote/agenda/Windows et guides JOUR1 du projet dans `projets/revisions/{gabarits,outils,demo,scripts,docs}/`. A4.6 ✅ : noyau et démo générale nettoyés (plus aucun mot scolaire), garde-fous `noyau/test_separation.py` (imports, vocabulaire, interfaces publiques, projet.json, données hors dépôt ; vérifiés par mutation), `docs/PROJETS.md`. |
| 3 · Agent Réviseur (B1 à B9) | ✅ | `projets/revisions/reviseur/reviseur.py` (pur) + jumeau `demo/projets/revisions/moteur/reviseur.js` : file à 3 voies et empreinte (B1), nuit un à la fois + « Traiter maintenant » (B2), transcription fidèle + langue d'origine (B3), classement + « À classer » (B4), une note par chapitre citée, fiche, glossaire, carte mentale, questions, code couleur (B5), validation « moyen » 0,80 / 0,60 + file de relecture (B6). `reviseur/agent.py` : file dans `~/.jarvis/projets/revisions/reviseur/`, écriture seulement par l'écriture sûre du coffre, originaux intacts. Tâche de nuit + commande `jarvis reviseur`. Famille croisée « reviseur ». B7 ✅ : compression 30 jours après validation (« annulable » avant, jamais s'il reste un passage à vérifier, PDF non compressés par défaut, « garder »), copie de sécurité vérifiée HORS iCloud avant tout remplacement, fichier temporaire + vérification (plus petit, mêmes dimensions/durée) sinon rien ne change ; compresseur Pillow si installé. B8 ✅ : `nommer()` avec préréglages « simple » et « numerote » + modèles libres (réglage `nommage_notes` / `nommage_modeles`). B9 ✅ : séance regénérée depuis les sources (10 min de quiz + 50 min d'exercices, tout cité), à côté de la séance faite à la main. Commande `jarvis reviseur seance|garder|compression`. |
| 4 · Pronote, planning, agenda, copies, Atelier, prédiction, progression, rêve + pages | ✅ (essentiel) | Page du projet en 5 rubriques (Aujourd'hui, Traitement, Cours, Planification, Progression) avec sous-onglets, style sobre et lisible (`demo/projets/revisions/css/lisible.css` généré), coquille sans navigation générale ; page Traitement = agent Réviseur de démo (déposer, file, nuit, « Traiter maintenant », relecture, note du chapitre) ; tests R17-R19. Lot 4 : remplissage des blocs EXISTANTS du calendrier de révisions (`planification/creneaux.py` + `creneaux_cycle.py`, repris de V3, tâche « creneaux », jamais hors des blocs, une ligne + Annuler), séance 60 min = 10 min quiz + 50 min exercices (décision 22), progression en 3 vues (`progression/progression.py`), cours visuels (`cours_visuel/`), PRÉDICTION des contrôles (`planification/prediction/moteur.py` + jumeau JS : 4 indices, habitudes des profs apprises, frise de 4 semaines, séances à 75 % au-dessus de 0,5 dans les 14 jours, vérification, Brier 0,03 contre 0,21 pour une prédiction naïve sur l'élève FICTIF, test de mutation des 4 indices). Familles croisées creneaux, cours_visuel, progression, predictions. Pages Mes blocs, Contrôles probables, Progression (R20-R22). Pronote, copies, Atelier, rêve : repris tels quels (déjà testés). |
| 5 · Démo, mesures, tests, docs, sécurité, PR | ✅ | Mesures `demo/projets/revisions/donnees/mesures_v5.json` (outil `projets/revisions/outils/mesures_v5.py`, test « à jour ») : transcription 1,8 % d'erreurs toutes signalées, 0 silencieuse ; couverture 100 % ; compression protégée ; Brier 0,03 (naïf 0,21), 0 fausse alerte ; 0 fuite. 12 scénarios V5 rejouables (40 / 40 sur la page Scénarios). Familles croisées « reviseur » et « predictions ». Docs : `docs/VERCEL.md`, guide PDF régénéré (59 pages), `JOUR1_CHECKLIST.md`, `docs/AUTORISATIONS_UNIQUES.md` (+ 2), `projets/revisions/docs/JOUR1_REVISIONS.md` (Réviseur), `docs/SECURITE_V5.md`. |

## Notes du lot 2 (déplacement pur)
- Seuls changements de texte voulus par la séparation : la forme du jour dit « Charge allégée » (au lieu de « Révisions
  allégées ») ; le briefing général ne connaît plus les séances ni les contrôles, le projet les lui ajoute (texte final identique,
  vérifié par la famille croisée `nuit_revisions`).
- Démo : les tests du dépôt de cours passent l'extension du projet au monde (`extensions: [EXT]`), seul changement
  en plus des chemins ; les cartes du Laboratoire du projet arrivent juste avant « Banc d'essai » ; le réglage
  `revisions_actives` est déclaré par le projet (plus par le noyau).
- Les données de démo de la sphère (`exemples/demo_max`, `demo/donnees/demo.json`) gardent « Révisions » comme l'un des
  4 projets FICTIFS de notes : ce sont des données, pas des fonctions (le projet reste scellé comme les autres).
- `pc/installer.ps1` installe encore le pont Pronote (chemin mis à jour) : l'installation déclarée par le projet viendra au lot 4.
- Textes généraux rendus neutres (étape A4.6) : simulation de journée (« Un service change une donnée privée »,
  « Travail du soir »), bouton « sensible (donnée privée) », phrase de ton « Séance de {sujet} », deux phrases du banc
  d'essai des modèles. Le sélecteur du test d'acceptation A9 accepte aussi « Décisions » (nom simple du lot 1).
- `python jarvis.py modules` ne liste plus `pronote` ni `revisions` : ce ne sont plus des modules du noyau mais des parties du projet.
- Les données d'exécution restent pour l'instant dans `~/.jarvis/revisions/` (aucun changement de comportement au lot 2) ;
  le passage à `~/.jarvis/projets/revisions/` (avec reprise automatique de l'ancien dossier) est prévu au lot 3.

## Honnêteté des mesures
- Les données de prédiction (`demo/projets/revisions/donnees/eleve/predictions.json`) ont été écrites pour la démo : le
  score de Brier mesure que le moteur fait ce qu'il doit sur des cas connus, pas sa justesse sur un vrai lycée. La vraie
  mesure se fera sur le PC avec tes contrôles réels (vérification automatique avec Pronote).

## Décision en attente
- **Nommage des trois types de notes** (cours restructuré, transcription, séance) : repoussé par l'utilisateur. En attendant :
  préréglage « simple » (`<Chapitre>.md`, `Transcriptions/<fichier>.md`, `Séances/<date> <Chapitre>.md`) ; autre
  préréglage « numerote » (`03 │ Chapitre — Cours`…) ; ou modèles libres (réglages `nommage_notes`, `nommage_modeles`).

## Lot 0 · audit

### Tests fragiles `Maximum` (corrigé)
Cause : horloge fictive du test (30/11 18 h 00) contre heure réelle des fichiers. Quand la machine est plus tard que 18 h,
le fichier paraît écrit « dans le futur » → JARVIS le croit « en cours d'édition » et propose au lieu de remplacer (la CI
tournait avant 18 h). Correction dans les tests seulement (`il_y_a_une_heure` : fichiers datés selon l'horloge du test),
reprise de `prototype-v3`. La protection n'est pas touchée. Vérifié à 20 h 32 (le cas qui échouait).

### Ce qui existe (prototype-max) et le tri
| Élément | Décision |
|---|---|
| Interface « sphère + colonnes » (`demo/index.html`, `js/main.js`, sphère, vague, nuit, hologrammes, conversation, tableau) | **garder**, améliorer la lisibilité (lot 1) |
| `laboratoire.html`, `catalogue.html` | **garder** (Laboratoire = mode Expert, noms techniques autorisés) |
| `journee.html` (briefing, santé, sommeil, notifications, protection des notes, premier lancement, scénarios) | **garder**, générique (devient « Réglages » + Rêve) |
| `revisions.html`, `js/revisions*.js`, `widgets/scenes/reviser.js`, données `demo/donnees/revisions/` | **déplacer** dans le projet Révisions |
| Bouton « RÉVISIONS » et « MA JOURNÉE » dans l'en-tête | **jeter** de la navigation générale (Révisions → liste « Projets ») |
| `noyau/coffre_revisions.py`, `reglages_matieres.py`, `agents_extensions/reviseur.json`, `regions/{seance,planif,pronote,copies,atelier,reve_revisions}.py`, partie scolaire de `depot.py` / `regions/depot.py` | **déplacer** (lot 2) |
| `modules/revisions/`, `modules/pronote/`, partie révisions de `modules/agenda/` | **déplacer** (lot 2) ; l'agenda général reste |
| Tests et familles croisées correspondants, `gabarits/seance_revision.md`, `outils/mesures_revisions.py`, `exemples/revisions_demo`, `exemples/demo_max/coffres/Révisions`, `scripts/pronote`, `scripts/windows/pronote`, `scripts/windows/tache_revisions.ps1`, `JOUR1_PRONOTE/REVISIONS/SEANCES/AGENDA/COFFRE.md` | **déplacer** (lot 2) |
| Briefing : points « Contrôle de … » écrits en dur dans `regions/briefing.py` | **déplacer** en contribution du projet (événement), le briefing reste général |
| Santé : facteur de charge « révisions » dans `regions/sante.py` | garder la forme du jour (générique) ; le facteur de charge devient une donnée lue par le projet |

### De prototype-v3 (lecture seule) : à reprendre dans le projet
Vocabulaire simple + glossaire (`noyau/vocabulaire.py`, `demo/moteur/vocabulaire.js`, `demo/donnees/vocabulaire.json`),
cours visuels (`regions/cours_visuel.py` + JS), planning par créneaux et réorganisation (`regions/creneaux.py` + JS,
`modules/revisions/creneaux_cycle.py`, `AgendaCalDAV.remplir_creneaux`), progression (`regions/progression.py` + JS),
élève fictif (`outils/generer_eleve_fictif.py`), mesures de lisibilité (`demo/tests/lisibilite.mjs` — déjà repris).
À ne PAS reprendre : style lumineux, effets de verre, accueil « Aujourd'hui », navigation scolaire, emojis.

### Mesures « avant » (`docs/captures/v5/avant-*`, 1440 px et 390 px)
| Page | Textes | < 16 px (titres < 20 px) | Contraste < 4,5 | Zones < 44 px | Jargon |
|---|---|---|---|---|---|
| Sphère (`index.html`) | 112 | 107 | 16 | 28 | synapse, thalamus, quarantaine, neurone, digestion, atomisé, autonomie |
| Ma journée | 29 | 17 | 0 | 11 | garde d'écriture |
| Révisions | 48 | 46 | 0 | 20 | autonomie |
| Laboratoire | 314 | 313 | 0 | 52 | 12 mots (normal : mode Expert) |
| Catalogue | 90 | 85 | 29 | 16 | synapse, neurone |

Emojis et pictogrammes dans le code de l'interface : **53** (surtout « ⚠ », « ✓ », « ✗ », « ＋ ») dans 14 fichiers JS.
Références scolaires : ≈ 45 fichiers du noyau (dont tests), 25 fichiers de `modules/`, 10 d'`interface/`, l'en-tête de
l'écran principal (bouton RÉVISIONS). Inventaire exact : `docs/SEPARATION_REVISIONS.md` (lot 2).
