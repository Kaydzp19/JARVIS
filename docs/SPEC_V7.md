# SPEC V7 (03/12/2026) : page unique à défilement, widgets-pages, conversation en bas

Résumé fidèle du prompt V7 (sans donnée personnelle). Il remplace tout prompt d'interface précédent.
Règle d'or : **aucune logique métier modifiée** ; seulement l'interface (HTML, CSS, JavaScript d'affichage, textes
affichés, données de démo d'affichage).

## Règles
- Dépôt public : données fictives, aucun secret, aucune donnée perso. Aucune fusion dans main.
- Branche `prototype-v7` depuis `prototype-v6`. Jamais d'écriture sur main, prototype-max, prototype-v5, prototype-v6.
  PR finale vers `prototype-v6` (PR n° 7 et n° 8 non touchées).
- Reprise : ce fichier + `ETAT_V7.md` (« TERMINÉ » en première ligne à la fin).
- Fin de lot : tests verts (Python, JS, navigateur, croisés), CI Linux et Windows verte, commit en français, push.
- Séparation Révisions intacte (`noyau/test_separation.py`) ; les widgets d'un projet viennent de son `projet.json`.
- Aperçu attendu : `https://jarvis-git-prototype-v7-kayd2.vercel.app` (pas de déploiement possible d'ici).

## Vision
Une seule page centrale. Sphère grande et FIXE en fond ; tout le reste défile par-dessus avec des animations.
Invite de conversation tout en bas (pas sur le premier écran). Aucune barre (latérale, bas, menu) : les autres pages
s'ouvrent en touchant un widget. Iron Man sobre : fond très sombre, traits 1 px, grands chiffres, espace vide, aucune
lueur forte, aucun verre, aucun emoji. Rejetés : HUD lumineux (V3), trop de texte (V5), barres et invite en haut (V6).

## Lots
0. Lire la V6, supprimer barres, pages Conversation et Projets, CSS/JS mort ; adapter les tests. Captures « avant »
   (390×844, 1440×900, 1920×1080 ; 0/50/100 % de défilement) dans `docs/captures/v7/avant/` ; étendre
   `outils/mesure_interface.py` (mots par écran, phrase max, cliquables, coupés, majuscules, emojis, images/s au
   défilement) ; tableau « avant » dans ETAT_V7.
1. Structure : en-tête fin fixe (JARVIS, point d'état, heure, Démo). A Essentiel (premier écran PC) : sphère, compteurs
   + « i », Système, Dépense IA, Santé à gauche ; À valider, Planification (3), Idée du matin, Radar à droite.
   B Système et mémoire : Mémoire (3 chiffres), Notes récentes (3), Dernière nuit, Journal récent (3).
   C Projets : une section par projet (en-tête + 4 widgets max fournis par le projet ; Révisions désactivable).
   D Réglages : carte fine. E Conversation tout en bas. Chiffres cohérents entre page centrale et pages ouvertes.
2. Widget : titre, UN grand chiffre ou jauge, UNE ligne ≤ 8 mots, flèche SVG en coin ; carte entière cliquable
   (≥ 44 px, rôle bouton, « Ouvrir X », survol 150 ms, focus visible). iPhone : sphère ~55 % en haut, widgets compacts
   en 2 colonnes, larges en pleine largeur ; balayage vertical = défilement ; sphère tourne au glissement horizontal.
   PC : la sphère reste interactive hors des cartes.
3. Défilement : sphère fixe, réagit à p (échelle 1 → 0,75, ~0,6 tour, montée 4 vh, lerp 0,08, rAF, écouteur passif),
   toujours visible. Cartes : IntersectionObserver, fondu + 16 px en 450 ms, décalage 60 ms, 3 max, une fois. Chiffres
   et jauges montent en 500 ms ; Système rafraîchi toutes les 5 s. Traits de section qui se dessinent.
   reduced-motion : rien ne bouge. Cartes opacité 0,88 sans flou, contraste ≥ 4,5 mesuré sur la sphère.
4. Conversation en bas : 3 suggestions max, champ « Écrire à JARVIS », micro, envoi, bulles (JARVIS à gauche, moi à
   droite), 2 phrases + « Voir plus ». Envoi : défilement doux ≤ 600 ms, sections A-D à 12 %, bouton « Revoir les
   widgets » ; restauration aussi en remontant. Touche `/` et bouton rond 44 px (fixe en bas à droite). iPhone :
   champ jamais caché par le clavier (visualViewport), testé.
5. Pages ouvertes par les widgets : couche plein écran (montée 16 px, 220 ms), route `#/nom` (History API, retour
   navigateur, Échap), flèche retour + nom ; position de défilement gardée ; sphère à 25 % et en pause. Pages : Système,
   Dépense IA, Santé, À valider, Planification, Idée du matin, Radar + domaines, Mémoire, Notes récentes, Dernière
   nuit / Rêve, Journal (filtres, jours, 8 puis « Voir tout », ×2), chaque projet (onglets compacts), Réglages (sections
   repliées : Apparence, Voix, Mode, Vue régions, Notifications, Autorisations, Rêve, Laboratoire, Scénarios, Expert).
   Titre 28 px, colonne 720 px, phrases ≤ 10 mots. Hologrammes sur la sphère ; légende des régions supprimée.
6. Style : jetons dans un fichier (#010409, carte #08121f, trait #16314a, accent #4CC9FF, activité #FF8A3D, alerte
   #FFD84A, texte #F1F8FF, secondaire #8FA9C2 ajusté si contraste < 4,5). Rajdhani + JetBrains Mono locales, casse
   normale, interligne 1,5. Tailles 28 / 18 / 16 / 14 ; chiffres 32-44 ; rayons 6 px. Rien de coupé, valeur + unité
   sur une ligne, pluriel unique. Budgets : premier écran PC ≤ 70 mots, iPhone ≤ 45, carte ≤ 15, ligne ≤ 8.
   Dès 900 px de large.
7. Radar Maxxing (démo) : polygone rgba(127,180,255,0.28), trait #7FB4FF 2,5 px, axes Physique 43 %, Études 67 %,
   Argent et crypto 25 %, Business et projets 33 % ; cercles 20/60/100 % ; point orange si mis à jour ; un point ouvre
   la page du domaine (court, moyen, long terme). Texte alternatif. Lit un événement d'affichage fictif.
8. Performance : Lighthouse mobile ≥ 90 ; sphère construite après le premier affichage, montée progressive ; iPhone
   ≤ 6 000 points, résolution ≤ 1,5, ≥ 30 im/s (60 PC) ; rendu arrêté si page cachée ou couverte. Test de budgets
   (poids, requêtes, premier contenu). Hors-ligne + installation conservés. Aucun saut. Tabulation logique, annonces.
9. Tests (3 tailles) : pas de barre, pas de champ au premier écran ; champ en bas atteint par `/` et bouton ; sphère
   fixe, réactive, visible en bas ; chaque widget ouvre sa page, retour à la même position ; chat → 12 % + « Revoir » ;
   rien de coupé, pas d'uppercase, pas de « (s) » / undefined / [[ / emoji / doublon ; contraste sur la sphère ;
   cibles ≥ 44 ; pas de débordement ; pas de ressource externe ; budgets de mots ; séparation ; im/s.
10. Captures « après » (3 tailles × 0/25/50/75/100 % + page Système, chat, hologramme) relues une par une (4 tours
    max). `docs/CHANGEMENTS_V7.md`, `docs/VERCEL.md`, guide PDF, PR vers `prototype-v6`.

Priorités : 0-5, puis 6, 8, 9, 10, puis 7. STOP : secret / donnée perso, logique métier à changer, dépense hors plafond.
