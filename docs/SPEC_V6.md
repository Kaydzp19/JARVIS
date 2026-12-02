# JARVIS V6 révisé (02/12/2026) : interface lisible, sphère fixe, vue d'ensemble

Remplace le prompt V6 du 01/12 (jamais lancé). Réponses en français simple. Ne change AUCUNE logique métier : seulement
l'interface (HTML, CSS, JavaScript d'affichage, textes affichés, données de démo d'affichage).

## Règles
- Dépôt PUBLIC : données fictives, aucun secret, aucune donnée perso. Aucune fusion dans `main`.
- Branche `prototype-v6` depuis `prototype-v5` ; jamais d'écriture sur `main`, `prototype-max`, `prototype-v5`.
  PR finale vers `prototype-v5` (la PR n° 7 n'est pas touchée).
- Reprise : ce fichier + `ETAT_V6.md` ; « TERMINÉ » en première ligne à la fin ; `ETAT_V5.md` renvoie à `ETAT_V6.md`.
- Fin de lot : tests verts (Python, JS, navigateur, croisés), CI verte Linux et Windows, commit en français, push.
- Séparation du projet Révisions intacte (`noyau/test_separation.py`).
- Aperçu attendu : `https://jarvis-git-prototype-v6-<compte>.vercel.app` (non déployable d'ici).

## Pourquoi
Sur un écran de 1920 px, la V5 coupait des textes, écrivait tout en MAJUSCULES espacées, chargeait l'en-tête et posait
légende et compteurs sur la sphère. Garder l'ambiance (bleu nuit, orange = activité, jaune = alerte), mais sobre, pro,
futuriste et lisible.

## Lots
0. Mesurer avant : captures de chaque page en 390 × 844, 1440 × 900, 1920 × 1080 (`docs/captures/v6/avant/`) ;
   `outils/mesure_interface.py` (mots visibles, plus longue phrase, éléments cliquables, hauteurs d'écran, textes coupés,
   majuscules, emojis) ; tableau « avant » dans `ETAT_V6.md` ; l'outil sert de test à la fin.
1. Style : un seul système (jetons + composants), mêmes couleurs et police, casse normale, interligne 1,5, 4 tailles,
   texte ≥ 16 px, rien de coupé, valeur + unité sur une ligne, cartes plus claires avec trait de 1 px, 16 à 24 px
   d'espace, chiffres du système toutes les 5 s, aucun autre mouvement hors recherche et parole de la sphère,
   transitions 150-250 ms, `prefers-reduced-motion`, règles V5 gardées (contraste, 44 px, pas de débordement, pas
   d'emoji, SVG monochromes, vocabulaire simple, aucune ressource externe), chat en bulles.
2. Accueil : sphère grande, centrée, FIXE en fond ; compteurs discrets en bas, couleurs expliquées par « i » ; entrée de
   conversation sous la sphère ; widgets importants (Système, Santé, Dépense IA sur 10 €, À valider, Planification,
   Idée du matin) autour de la sphère sur PC, en colonne sur iPhone ; en descendant, une section par projet (widgets
   fournis par chaque `projet.json`, désactivables) et le Journal récent (3 lignes) ; écrire ou parler ouvre le chat sous
   la sphère (widgets effacés, bouton de fermeture, réponse courte + « Voir plus »).
3. Navigation : barre d'icônes à gauche (PC), barre du bas (iPhone) ; pages Accueil, Conversation, Projets, Mémoire,
   Journal, Réglages ; en-tête : « JARVIS », point d'état, heure, repère « Démo » ; MODE, VUE RÉGIONS, VOIX dans Réglages ;
   page Conversation avec Scénarios et suggestions.
4. Autres pages : Journal en frise groupée par jour avec puces de filtre (une ligne par événement, détail au clic, 8 par
   jour puis « Voir tout », doublons regroupés, pluriel propre) ; Projets en cartes ; Mémoire (sphère ou graphe + 3
   chiffres + recherche) ; Réglages en sections repliées ; panneau Révisions au même style.
5. Performance : 3D seulement sur l'accueil, moins de points sur iPhone, rendu arrêté page cachée, hors-ligne conservé,
   Lighthouse mobile ≥ 90 si mesurable.

## Tests
Aucun texte coupé ou débordant aux 3 tailles ; pas de majuscules forcées ni d'espacement excessif ; aucun « (s) »,
« undefined », « [[ », emoji ni doublon consécutif ; sphère immobile au défilement ; widgets qui sortent en défilant ;
chat qui efface les widgets ; règles V5 ; séparation ; tous les tests existants verts. Captures « après »,
`docs/CHANGEMENTS_V6.md`, `docs/VERCEL.md`, guide PDF.

## Priorités et STOP
Lots 0, 1, 2, 3, puis 4, 5. STOP : secret ou donnée perso vers le dépôt ; modification de logique métier nécessaire
(la signaler) ; dépense hors plafond.
