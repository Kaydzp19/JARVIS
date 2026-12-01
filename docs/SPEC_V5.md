# JARVIS V5 (30/11/2026) : interface sobre « sphère + colonnes », projet Révisions à part, agent Réviseur

Remplace les prompts V3 et V4. Complète `docs/SPEC.md` (dépôt PUBLIC, données fictives, aucun secret, aucune fusion dans
`main`, autonomie totale, reprise par fichier d'état). Réponses en français simple.

## Mode d'exécution
- Branche `prototype-v5` depuis `prototype-max`. Jamais d'écriture sur `main` ni `prototype-max`. PR finale vers `prototype-max`.
  `prototype-v3` reste intacte (lecture seule : on peut y reprendre du code utile).
- Reprise : lire ce fichier et `ETAT_V5.md` ; continuer au premier lot non terminé ; « TERMINÉ » en première ligne à la fin.
- Fin de chaque lot : tests verts (Python, JS, navigateur, croisés), CI verte (Linux et Windows), commit en français, push.
- Ne rien casser. Lot 2 = déplacement PUR (un test ne change que ses chemins ou imports).
- Corriger la cause des 2 tests fragiles `Maximum` de `noyau/test_coffre_revisions.py` sans affaiblir la protection.

## Décisions de l'utilisateur
**Interface** : (1) disposition « sphère + colonnes » (en-tête nom / état / heure, conversation à gauche avec sortie des
outils, sphère de neurones et synapses au centre, widgets à droite, onde audio en bas ; iPhone : sphère, conversation,
widgets). (2) Style sobre d'avant : fond très sombre, bleu-cyan discret au repos, orange pour l'activité, jaune pour les
alertes ; pas de lueur, pas de cadres brillants, pas d'effet de verre ; texte plus grand et plus contrasté. (3) AUCUN emoji
ni pictogramme en couleur ; icônes SVG fines monochromes embarquées ; « ⚠ » reste dans le Markdown mais l'interface
affiche une icône monochrome + « à vérifier ». (4) Vocabulaire simple (glossaire, liste noire testée). (5) La sphère reste
visible quand le projet Révisions est ouvert (sa zone s'allume, pages en panneau ; iPhone : sphère réduite en haut).
(6) Widgets à droite : Système, Dépense IA, À valider, Journal, Planification, Santé « forme du jour », et « Notes et
prochains contrôles » (fourni par le projet Révisions, désactivable). Rien d'autre de scolaire sur l'écran principal.

**Projets** : (7) un seul projet séparé, Révisions, étanche (coffre, base, secrets, aucune synapse vers un autre projet) ;
Pronote, planificateur, agenda de révisions, séances DANS ce projet ; santé, sommeil, briefing, agenda général, courrier,
veille, notifications, voix restent génériques. (8) Les extracteurs partagés (écriture, audio, vision, PDF, Word,
PowerPoint) restent dans le noyau ; la logique scolaire est dans le projet. (9) Briefing général ; chaque projet y ajoute
une ligne par événement ; Révisions ajoute la séance du jour.

**Réviseur** : (10) photos manuscrites, PDF texte et scannés, audio, captures, diaporamas, Word, texte. (11) Trois voies de
dépôt : `<Matière>/00_Depot/`, un dossier de dépôt général, la page « Déposer un cours ». (12) Traitement la nuit (un gros
modèle à la fois, 12 Go de VRAM) ; « Traiter maintenant » seulement sur demande. (13) Illisible : transcrire au mieux,
« à vérifier » + confiance, original à côté ; tout en local. (14) Restructuration : plan + définitions, formules, exemples,
dates ; explication simple avec analogies ; fiche d'une page + glossaire ; schémas + carte mentale ; code couleur ;
questions. (15) Plusieurs fichiers d'un chapitre : une transcription par fichier, UNE note restructurée par chapitre.
(16) Transcription dans la langue d'origine ; explications en français ; exemples avec traduction. (17) Doute : « À
classer » sans bloquer. (18) Validation automatique « moyen » : aucun passage à vérifier, confiance moyenne ≥ 0,80, aucun
passage < 0,60 (réglable). (19) Originaux intacts puis compressés 30 jours après validation (vérification, annulable
jusque-là ; jamais s'il reste un passage à vérifier ; PDF non compressés par défaut). (20) La note de séance regénère
depuis les sources ; les deux coexistent. (21) Nommage des notes : décision repoussée, entièrement réglable (B8).

**Planning et séances** : (22) séance de 60 min = 10 min quiz + 50 min exercices (un sixième / cinq sixièmes, quiz ≥ 5 min),
gabarit existant conservé. (23) Calendrier de révisions EXISTANT : JARVIS lit les blocs et y met le contenu ; ne crée rien
hors des blocs ; manque de temps = une ligne ; autres calendriers en lecture seule ; respecte déplacements et suppressions.
(24) Planning par matière (notes, contrôles, devoirs, emploi du temps, énergie) ; coefficients désactivés par défaut ;
1 h / 3 h ; jamais pendant le Sommeil. (25) Réorganisation seule dans les blocs + une ligne + « Annuler ». (26) Progression
en trois vues (maîtrise, courbes, prédiction « prêt à X % », estimation + méthode). (27) Prédiction des contrôles AVANT leur
annonce (fin de chapitre, appuis du prof dans les cours enregistrés, annonces Pronote, rythme des notes) ; frise de 4
semaines par matière ; séances préparées (charge 75 %) au-dessus d'un seuil (0,5) dans les 14 jours, une ligne +
« Annuler » ; apprentissage des habitudes des profs ; vérification avec Pronote.

## Lots
0. Audit (garder / jeter / déplacer, captures, emojis, jargon, références scolaires).
1. Interface sobre « sphère + colonnes » + règles mesurées (≥ 16 px, titres ≥ 20 px, contraste ≥ 4,5, ≥ 44 px, pas de
   débordement à 390 px, ≤ 7 éléments principaux par colonne, pas de lueur ni verre, aucun emoji, SVG monochromes,
   vocabulaire simple) ; navigation générale sans rien de scolaire ; captures `docs/captures/v5/`, `docs/CHANGEMENTS_V5.md`.
2. Séparation : `docs/SEPARATION_REVISIONS.md` (inventaire + dépendances), `projets/revisions/` (reviseur, pronote, agenda,
   planification, seances, progression, atelier, cours_visuel, copies, gabarits, demo, tests, docs), données dans
   `~/.jarvis/projets/revisions/`, prise générique « paquet de projet » (`projets/<nom>/projet.json`), déplacement en 6
   étapes, garde-fous (aucun import `noyau/`→`projets/`, liste noire scolaire hors `projets/revisions/`, interfaces
   publiques seulement), `docs/PROJETS.md`.
3. Agent Réviseur (B1 dépôt/file, B2 nuit, B3 transcription fidèle, B4 classement, B5 restructuration, B6 relecture,
   B7 compression, B8 nommage réglable, B9 séance depuis les sources).
4. Pronote, planificateur, agenda de révisions, correction de copies, Atelier, prédiction des contrôles, progression, rêve.
   Pages du projet : Aujourd'hui, Traitement, Cours, Planification, Progression.
5. Démo statique, élève fictif, fixtures à vérité connue, scénarios, mesures (couverture, erreurs de transcription,
   compression, non-fuite), tests croisés « reviseur » et « predictions », docs, revue de sécurité.

## Priorités
Lot 0, lot 1, lot 2, B1 à B6, pages du projet, lot 4, B7 à B9, lot 5.

## STOP
Secret ou donnée perso vers le dépôt ; séparation exigeant un changement de comportement ou une suppression non déplacée ;
action irréversible sur les vrais fichiers ; dépense hors plafond.
