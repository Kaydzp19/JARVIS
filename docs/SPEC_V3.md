# JARVIS V3 (30/11/2026) : refonte visuelle, simplification, révisions plus intelligentes

Complète `docs/SPEC.md` (toutes ses règles restent valables : dépôt PUBLIC, données fictives, aucune fusion dans `main`,
autonomie totale, reprise par fichier d'état). Réponses en français simple.

## Mode d'exécution
- Branche `prototype-v3` créée depuis `prototype-max` ; jamais d'écriture sur `main` ; PR finale vers `prototype-max`.
- Reprise : lire ce fichier et `ETAT_V3.md` ; « TERMINÉ » en première ligne d'`ETAT_V3.md` à la fin. `ETAT.md` intact
  (une ligne qui renvoie à `ETAT_V3.md`).
- Fin de chaque lot : tests verts (Python, JS, navigateur), CI verte (Linux et Windows), commit en français, push.
- Ne rien casser : moteurs, tests croisés Python/JS, données fictives.

## Lot 0 — Diagnostic
1. Captures (1440 px et 390 px) de chaque page de `demo/`, problèmes réels listés (taille, contraste, densité, jargon).
2. Deux tests `noyau/test_coffre_revisions.py` (`Maximum`) instables selon l'environnement : cause trouvée et corrigée
   sans affaiblir la protection des modifications de l'utilisateur.
3. Compte du jargon visible.

## Lot 1 — Refonte visuelle « HUD holographique lumineux »
- Système de design unique dans `demo/css/` (variables, carte verre, jauge, bouton, étiquette, tableau, onglet).
  Polices et Three.js locaux.
- Règles testées automatiquement : corps ≥ 16 px, titres ≥ 20 px, contraste ≥ 4,5:1 (y compris sur verre), zones
  tactiles ≥ 44 px, aucun débordement à 390 px, au plus 7 éléments principaux visibles par écran sans clic.
- Moins d'éléments, plus gros ; le secondaire dans des volets repliables. iPhone et grand écran.
- Cerveau 3D conservé, plus lumineux, mais l'accueil devient « Aujourd'hui ». Bascule DÉMO/RÉEL et badge « fictif » gardés.
- Captures avant/après `docs/captures/v3/`, `docs/CHANGEMENTS_V3.md`.

## Lot 2 — Vocabulaire simple
- Accueil « Aujourd'hui » : séance du jour, briefing, forme, « Parler à JARVIS » ; le reste dans un menu simple.
- Glossaire central `demo/donnees/vocabulaire.json` (mot technique → mot simple → explication) ; test qui échoue si un mot
  de la liste noire apparaît dans un texte visible. Noms techniques gardés dans le code, les docs techniques et un mode
  « Expert » masqué du Laboratoire. Même simplification pour messages, notifications, briefing, assistant.
- Pas de visite guidée : intitulés clairs + aperçu court sous chaque titre.

## Lot 3 — Cours restructurés pour une personne visuelle
Pour chaque cours déposé, en plus de « Transcription » et « Restructuré » : explication simple (exemples, analogie),
fiche d'une page (PDF imprimable), code couleur unique (définition, formule, exemple, méthode, erreur fréquente,
à retenir) avec légende, schémas (Mermaid / SVG) rattachés aux passages, carte mentale cliquable, questions de
compréhension avec correction cachée. Rien d'inventé (identifiants de segments cités), ⚠ si incertain, modifiable,
versions, validateur. Python + JS + tests croisés ; démo avec une matière scientifique, une littéraire, une langue.

## Lot 4 — Planning par matière et agenda existant
- Entrées : notes et moyennes (faiblesse = plus de temps), dates des évaluations (montée en charge, repos après),
  emploi du temps, sommeil, forme. Coefficients en réglage (désactivé). Profil par matière (poids, rythme, durée, difficulté).
- Calendrier de révisions EXISTANT de l'utilisateur : détecté (nom réglable, choisi au premier lancement), ses créneaux
  lus et remplis (« Révision : <Matière> », chapitre et lien), heure gardée, écriture uniquement dans ces événements,
  titre et description d'origine conservés pour annuler. Factice + CalDAV. Ancien calendrier dédié en repli (désactivé).
- Réorganisation automatique + une ligne d'explication + « Annuler ». Limites 1 h / 3 h, jamais pendant le sommeil.
- Séances : objectif, 3 parties max (explication, rappel actif, exercices), durée réaliste ; « ce qui rapporte le plus ».

## Lot 5 — Ma progression
Maîtrise par matière et chapitre (à revoir / en cours / maîtrisé), courbes de notes (moyenne, tendance), prédiction
« prêt à X % » présentée comme estimation avec méthode, une ligne dans le briefing. Notes sensibles : jamais dans une
notification ni un événement.

## Lot 6 — Profil fictif complet
Élève inventé : 7-8 matières, notes sur plusieurs mois, 4-6 contrôles, agenda chargé avec calendrier de révisions rempli,
cours restructurés, progression. Scénarios « un contrôle est avancé » et « un cours déposé devient fiche + carte + questions ».
Statique, sans réseau.

## Lot 7 — Qualité et fin
Tests visuels, vocabulaire, cours, planning, progression, non-fuite étendue. Mise à jour de `docs/VERCEL.md`, du guide
PDF, de `JOUR1_CHECKLIST.md`, de `docs/AUTORISATIONS_UNIQUES.md`. Revue de sécurité finale.

## Priorités
Lot 0, puis 1 et 2, puis 4 et 3, puis 5 et 6, puis 7.

## STOP
Secret ou donnée perso vers le dépôt public ; action irréversible ; dépense hors plafond.
