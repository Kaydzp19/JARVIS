TERMINÉ

# ÉTAT de JARVIS V7 (prompt du 03/12/2026)

> Reprise : lire `docs/SPEC_V7.md` puis ce fichier, et continuer au premier lot non terminé.
> Branche `prototype-v7` (depuis `prototype-v6`). PR finale vers `prototype-v6` (PR n° 7 et n° 8 non touchées).
> Aperçu attendu (quand Vercel construit la branche) : `https://jarvis-git-prototype-v7-kayd2.vercel.app`.
> Règle : AUCUNE logique métier modifiée, seulement l'interface.
> Version générique (vide, personnalisable depuis l'application) : branche `generique`, dossier `generique/`, état dans `generique/ETAT_GENERIQUE.md`.

| Lot | État | Détails |
|---|---|---|
| 0 · Lire et mesurer | ✅ | mesure étendue (mots à l'écran, défilement 0 / 50 / 100 %, images par seconde), captures `docs/captures/v7/avant/` |
| 1 · Structure de la page | ✅ | une seule page `index.html` : en-tête, A Essentiel, B Système et mémoire, C Projets (widgets du `projet.json` / extension), D Réglages, E Conversation ; anciennes pages supprimées ; chiffres partagés (compteurs de la sphère) |
| 2 · Anatomie, écran d'accueil | ✅ | carte = bouton « Ouvrir X » (titre, un grand chiffre, une ligne, flèche) ; iPhone : sphère en haut 55 %, 2 colonnes ; premier écran 69 mots PC, 31 iPhone |
| 3 · Défilement et animations | ✅ | sphère 1 → 0,75, 0,6 tour, monte de 4 vh (lerp 0,08) ; apparitions une fois (3 à la fois, 60 ms) ; chiffres qui montent ; Système toutes les 5 s ; mouvement réduit respecté |
| 4 · Conversation en bas | ✅ | écrire descend en bas (≤ 600 ms), sections à 12 %, « Revoir les widgets » (range l'hologramme) ; touche « / » et bouton rond ; clavier iPhone (visualViewport) ; hologramme toujours au-dessus du chat |
| 5 · Pages ouvertes par les widgets | ✅ | couche `#/nom` (History API), retour / Échap / flèche, position gardée, sphère à 25 % en pause ; légende des régions supprimée |
| 6 · Style | ✅ | jetons dans `demo/css/jetons.css` (couleurs, tailles 28/18/16/14, grands chiffres, rayon 6) ; sobre (aucune lueur, verre ni emoji) ; budgets de mots tenus |
| 7 · Radar Maxxing | ✅ | 4 axes fictifs, cercles 20/60/100, point orange si mis à jour, page par domaine ; étiquettes ≥ 14 px |
| 8 · Performance | ✅ (partiel) | sphère après le premier affichage + points en fondu ; iPhone ≤ 6 000 points, DPR ≤ 1,5 ; test des budgets ; Lighthouse bureau 96, **mobile 85–86 (objectif 90 non atteint : compilation WebGL en rendu logiciel)** |
| 9 · Tests | ✅ | `demo/tests/v7_playwright.mjs` (181 vérifications, 3 écrans), bout en bout 62, acceptation 63, budgets |
| 10 · Revue visuelle et livraison | ✅ | captures après `docs/captures/v7/apres/` (33, revue faite) ; captures du guide refaites, guide PDF régénéré ; `docs/CHANGEMENTS_V7.md`, `docs/VERCEL.md` ; PR vers `prototype-v6` |

## Lot 0 · mesures « avant » (V6)

Mots : total visible (entre parenthèses : visibles sur le premier écran). « < 14 px » : textes plus petits que la plus
petite taille permise en V7 (étiquette 14 px). Images par seconde : mesurées par le navigateur sans écran pendant un
défilement continu de 2 s (la sphère V6 ne bouge pas au défilement).

| Page | Écran | Mots (1er écran) | Phrase max | Cliquables | Écrans | Coupés | MAJ | Espacés | < 14 px | Interdits | Débord. |
|---|---|---|---|---|---|---|---|---|---|---|---|
| index.html | iphone | 225 (33) | 7 | 27 | 4.2 | 0 | 0 | 0 | 0 | 0 | non |
| index.html | portable | 227 (124) | 7 | 27 | 2.2 | 0 | 0 | 0 | 0 | 0 | non |
| index.html | grand | 227 (138) | 7 | 27 | 2 | 0 | 0 | 0 | 0 | 0 | non |
| conversation.html | iphone | 320 (31) | 18 | 41 | 3.1 | 0 | 0 | 0 | 0 | 0 | non |
| conversation.html | portable | 322 (214) | 18 | 41 | 1 | 0 | 0 | 0 | 0 | 0 | non |
| conversation.html | grand | 322 (266) | 18 | 41 | 1 | 0 | 0 | 0 | 0 | 0 | non |
| projets.html | iphone | 42 (42) | 6 | 10 | 1 | 0 | 0 | 0 | 0 | 0 | non |
| projets.html | portable | 44 (44) | 6 | 10 | 1 | 0 | 0 | 0 | 0 | 0 | non |
| projets.html | grand | 44 (44) | 6 | 10 | 1 | 0 | 0 | 0 | 0 | 0 | non |
| memoire.html | iphone | 32 (32) | 6 | 7 | 1.2 | 0 | 0 | 0 | 0 | 0 | non |
| memoire.html | portable | 34 (34) | 6 | 7 | 1 | 0 | 0 | 0 | 0 | 0 | non |
| memoire.html | grand | 34 (34) | 6 | 7 | 1 | 0 | 0 | 0 | 0 | 0 | non |
| reve.html | iphone | 85 (85) | 14 | 6 | 1.2 | 0 | 0 | 0 | 0 | 0 | non |
| reve.html | portable | 87 (87) | 14 | 6 | 1 | 0 | 0 | 0 | 0 | 0 | non |
| reve.html | grand | 87 (87) | 14 | 6 | 1 | 0 | 0 | 0 | 0 | 0 | non |
| journal.html | iphone | 186 (107) | 8 | 29 | 1.7 | 0 | 0 | 0 | 0 | 0 | non |
| journal.html | portable | 188 (132) | 8 | 29 | 1.5 | 0 | 0 | 0 | 0 | 0 | non |
| journal.html | grand | 188 (154) | 8 | 29 | 1.2 | 0 | 0 | 0 | 0 | 0 | non |
| reglages.html | iphone | 108 (108) | 10 | 28 | 1.1 | 0 | 0 | 0 | 0 | 0 | non |
| reglages.html | portable | 110 (110) | 10 | 28 | 1 | 0 | 0 | 0 | 0 | 0 | non |
| reglages.html | grand | 110 (110) | 10 | 28 | 1 | 0 | 0 | 0 | 0 | 0 | non |
| laboratoire.html | iphone | 1209 (94) | 16 | 57 | 13.9 | 0 | 0 | 0 | 0 | 0 | non |
| laboratoire.html | portable | 1211 (290) | 16 | 57 | 5.8 | 0 | 0 | 0 | 0 | 0 | non |
| laboratoire.html | grand | 1211 (305) | 16 | 57 | 4.8 | 0 | 0 | 0 | 0 | 0 | non |
| catalogue.html | iphone | 174 (29) | 9 | 33 | 2.8 | 0 | 0 | 0 | 0 | 0 | non |
| catalogue.html | portable | 176 (152) | 9 | 33 | 1.4 | 0 | 0 | 0 | 0 | 0 | non |
| catalogue.html | grand | 176 (168) | 9 | 33 | 1.1 | 0 | 0 | 0 | 0 | 0 | non |
| projets/revisions/index.html | iphone | 236 (82) | 12 | 10 | 2 | 0 | 0 | 0 | 0 | 0 | non |
| projets/revisions/index.html | portable | 236 (134) | 12 | 10 | 1.3 | 0 | 0 | 0 | 0 | 0 | non |
| projets/revisions/index.html | grand | 236 (200) | 12 | 10 | 1.1 | 0 | 0 | 0 | 0 | 0 | non |

Page centrale au défilement : mots à l'écran à 0 / 50 / 100 %, images par seconde pendant un défilement continu.

| Écran | 0 % | 50 % | 100 % | Images/s |
|---|---|---|---|---|
| iphone | 33 | 66 | 77 | 61 |
| portable | 124 | 113 | 105 | 60 |
| grand | 138 | 140 | 101 | 61 |

Constats (captures `docs/captures/v7/avant/`) : barre d'icônes à gauche (PC) et en bas (iPhone) ; champ de
conversation sur le premier écran ; premier écran PC à 124-138 mots (objectif V7 : 70) ; pages « Conversation » et
« Projets » séparées ; les widgets ne s'ouvrent pas (sauf liens) ; la sphère ne réagit pas au défilement.
