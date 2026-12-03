TERMINÉ — V6 livrée le 02/12/2026 : lots 0 à 5 faits, tests verts (Linux, Windows, navigateur), PR vers `prototype-v5`.

> Suite : la V7 (page unique, widgets-pages, conversation en bas) est suivie dans [ETAT_V7.md](ETAT_V7.md).

# ÉTAT de JARVIS V6 (prompt révisé du 02/12/2026)

> Reprise : lire `docs/SPEC_V6.md` puis ce fichier, et continuer au premier lot non terminé.
> Branche `prototype-v6` (depuis `prototype-v5`). PR finale vers `prototype-v5` (la PR n° 7 n'est pas touchée).
> Aperçu attendu (quand Vercel construit la branche) : `https://jarvis-git-prototype-v6-kayd2.vercel.app`.
> Règle : AUCUNE logique métier modifiée, seulement l'interface.

| Lot | État | Détails |
|---|---|---|
| 0 · Mesurer avant | ✅ | `outils/mesure_interface.py` (+ `.mjs`), captures `docs/captures/v6/avant/` (10 pages × 3 écrans quand elles existent), tableau ci-dessous |
| 1 · Style unique | ✅ | une seule feuille `demo/css/interface.css` (jetons + composants), 5 anciennes feuilles supprimées, casse normale, 4 tailles, ≥ 16 px, « (s) » retirés |
| 2 · Accueil vue d'ensemble | ✅ | sphère fixe, compteurs + légende « i », champ sous la sphère, 6 widgets importants, sections par projet au défilement (`widgetsAccueil()` des extensions), chat 2 phrases + « Voir plus » |
| 3 · Navigation et en-tête | ✅ | barre d'icônes à gauche (PC) / en bas (iPhone), 6 pages, en-tête JARVIS · état · heure · Démo ; mode, vue régions, voix dans Réglages |
| 4 · Autres pages | ✅ | Conversation (générée par `outils/pages_v6.py`), Journal (filtres, jours, ×2, « Voir tout »), Projets (cartes), Mémoire (disques, 3 chiffres, recherche), Réglages (sections repliables), Révisions au même style |
| 5 · Performance et finition | ✅ | moitié moins de points sur téléphone, aucun rendu quand la page est cachée, colonnes affichées une fois remplies (aucun saut) ; Lighthouse ci-dessous |

## Tests V6

- `interface/test_v6_page.py` → `demo/tests/v6_playwright.mjs` (9 pages × 390 / 1440 / 1920 px : lisibilité, sobriété, mots
  simples, navigation à 6 pages sans mot scolaire ; accueil : sphère immobile au défilement, widgets qui s'effacent,
  chat qui efface les widgets et les ramène) + `outils/mesure_interface.py --verifier`.
- Mis à jour pour la nouvelle interface : `journee_playwright.mjs` (sections de Réglages), `acceptation_playwright.mjs`
  (page Conversation, vue régions et mode dans Réglages).

## Lighthouse (accueil, mesuré ici avec un serveur compressé comme Vercel)

| Profil | Performance | Accessibilité | Bonnes pratiques |
|---|---|---|---|
| Ordinateur | **95** (LCP 1,4 s, CLS 0,001, TBT 110 ms) | 100 | 96 |
| Mobile (simulé : processeur 4× plus lent) | 80 (LCP 1,4 s, CLS 0, TBT 820 ms) | 100 | 96 |

Sur ordinateur, l'objectif 90 est atteint (79 avant : le saut de mise en page au chargement est corrigé). Sur mobile
simulé, 80 : le temps bloqué vient de la construction de la sphère 3D au démarrage ; aller plus loin demanderait de
changer la sphère elle-même (calcul hors du fil principal) — laissé tel quel.

La sphère reste aussi sur la page Conversation (c'est l'accueil en mode chat : la recherche s'y voit). Les autres pages
n'ont aucune 3D.

## Lot 0 · mesures « avant » (V5)

Colonnes : mots visibles, plus longue phrase (mots), éléments cliquables, hauteur (écrans), textes coupés, éléments en
MAJUSCULES forcées, éléments aux lettres espacées, textes < 16 px, « (s) » / « undefined » / « [[ » / emoji / doublon,
débordement horizontal. Les pages `conversation.html` et `projets.html` n'existent pas encore.

| Page | Écran | Mots | Phrase max | Cliquables | Écrans | Coupés | MAJ | Espacés | < 16 px | Interdits | Débord. |
|---|---|---|---|---|---|---|---|---|---|---|---|
| index.html | iphone | 490 | 31 | 53 | 6.1 | 3 | 26 | 66 | 0 | 1 | non |
| index.html | portable | 512 | 31 | 53 | 1 | 3 | 26 | 71 | 0 | 1 | non |
| index.html | grand | 512 | 31 | 53 | 1 | 3 | 26 | 71 | 0 | 1 | non |
| memoire.html | iphone | 172 | 41 | 11 | 1.5 | 0 | 0 | 1 | 0 | 0 | non |
| memoire.html | portable | 172 | 41 | 11 | 1 | 0 | 0 | 1 | 0 | 0 | non |
| memoire.html | grand | 172 | 41 | 11 | 1 | 0 | 0 | 1 | 0 | 0 | non |
| reve.html | iphone | 117 | 33 | 11 | 1.1 | 0 | 0 | 1 | 0 | 2 | non |
| reve.html | portable | 117 | 33 | 11 | 1 | 0 | 0 | 1 | 0 | 2 | non |
| reve.html | grand | 117 | 33 | 11 | 1 | 0 | 0 | 1 | 0 | 2 | non |
| journal.html | iphone | 390 | 20 | 11 | 2.3 | 0 | 0 | 1 | 0 | 7 | non |
| journal.html | portable | 390 | 20 | 11 | 1.3 | 0 | 0 | 1 | 0 | 7 | non |
| journal.html | grand | 390 | 20 | 11 | 1.1 | 0 | 0 | 1 | 0 | 7 | non |
| reglages.html | iphone | 291 | 35 | 21 | 2.7 | 0 | 12 | 15 | 0 | 2 | non |
| reglages.html | portable | 291 | 35 | 21 | 1.3 | 0 | 12 | 15 | 0 | 2 | non |
| reglages.html | grand | 291 | 35 | 21 | 1.1 | 0 | 12 | 15 | 0 | 2 | non |
| laboratoire.html | iphone | 1219 | 67 | 63 | 13.9 | 0 | 21 | 77 | 0 | 1 | non |
| laboratoire.html | portable | 1219 | 67 | 63 | 6 | 0 | 21 | 77 | 0 | 1 | non |
| laboratoire.html | grand | 1219 | 67 | 63 | 4.7 | 0 | 21 | 77 | 0 | 1 | non |
| catalogue.html | iphone | 285 | 67 | 42 | 4.3 | 1 | 18 | 61 | 0 | 0 | non |
| catalogue.html | portable | 307 | 67 | 42 | 1.1 | 3 | 18 | 66 | 0 | 0 | non |
| catalogue.html | grand | 307 | 67 | 42 | 1.1 | 3 | 18 | 66 | 0 | 0 | non |
| projets/revisions/index.html | iphone | 237 | 15 | 11 | 2.4 | 0 | 9 | 17 | 0 | 0 | non |
| projets/revisions/index.html | portable | 237 | 15 | 11 | 1.1 | 0 | 9 | 17 | 0 | 0 | non |
| projets/revisions/index.html | grand | 237 | 15 | 11 | 1 | 0 | 9 | 17 | 0 | 0 | non |

Constats (capture 1920 px) : textes coupés dans Planification (« R… », « E… », « Photos d… ») et dans le champ
(« Pose une quest ») ; « 1,1 / 12 Go » et « 10,6 / 32 Go » sur deux lignes ; titres de cartes en MAJUSCULES espacées ;
en-tête chargé (MODE, VUE RÉGIONS, VOIX, badge démo) ; légende et compteurs posés sur la sphère ; « (s) » visibles
(journal, rêve, réglages).
