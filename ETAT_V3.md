TERMINÉ

> Chantier V3 du 30/11/2026 : lots 0 à 7 faits, CI verte (Linux, Windows, navigateur), demande de fusion https://github.com/Kaydzp19/JARVIS/pull/6 vers `prototype-max` (non fusionnée : à vous). Aperçu : https://jarvis-git-prototype-v3-kayd2.vercel.app

# ÉTAT de JARVIS V3 (prompt du 30/11/2026)

> Reprise : lire `docs/SPEC_V3.md` puis ce fichier, et continuer au premier lot non terminé.
> Branche `prototype-v3` (depuis `prototype-max`). PR finale vers `prototype-max`.

| Lot | État | Détails |
|---|---|---|
| 0 · Diagnostic | ✅ | Mesures automatiques (`outils/diagnostic_v3.mjs`, `demo/tests/lisibilite.mjs`), captures « avant » dans `docs/captures/v3/avant-*`, 2 tests instables corrigés (voir ci-dessous). |
| 1 · Refonte visuelle | ✅ | Système de design unique `demo/css/hud.css` (variables, carte verre, jauge, bouton, étiquette, tableau, onglets, volet) + couche `demo/css/lisible.css` générée (`outils/css_lisible.py`) sur les anciennes feuilles ; coquille commune `demo/js/hud.js` (en-tête, badge fictif, bascule DÉMO/RÉEL, menu bas/gauche) ; accueil `index.html` « Aujourd'hui » (4 blocs) ; ancien cockpit → `cerveau.html` (plus lumineux) ; pages `plus.html`, `cours.html`, `progression.html` ; graphiques du Laboratoire agrandis ; test `interface.test_v3_page` (9 pages × 2 écrans + onglets : 55 vérifications) ; captures après dans `docs/captures/v3/` ; `docs/CHANGEMENTS_V3.md`. |
| 2 · Vocabulaire simple | ✅ | Glossaire `demo/donnees/vocabulaire.json` (≈ 40 mots : technique → simple → explication, genre pour l'article) ; jumeaux `noyau/vocabulaire.py` ↔ `demo/moteur/vocabulaire.js` (famille de tests croisés « vocabulaire ») ; appliqué à tout le texte visible (hud.js, y compris le texte ajouté plus tard) et à tout ce que dit JARVIS (`ton.habiller`) ; mode Expert dans le Laboratoire ; test liste noire (navigateur) + `noyau/test_v3_statique.py`. Tests existants adaptés (cerveau.html, « notes examinées », région « Décisions »). |
| 3 · Cours restructurés | ✅ | Jumeaux `noyau/regions/cours_visuel.py` ↔ `demo/moteur/cours_visuel.js` (famille croisée « cours_visuel ») : explication simple (notion, exemple du cours, analogie ⚠ à vérifier), fiche d'une page, code couleur unique (6 types, légende, callouts `jarvis-*` + `gabarits/obsidian/jarvis-couleurs.css`, impression PDF), schémas (processus, comparaison, frise, arbre → Mermaid + SVG), carte mentale cliquable, questions à correction cachée ; tout cite ses passages, ⚠ si incertain, validateur qui refuse une note incomplète ; 3 cours fictifs (SVT, Français, Espagnol) ; page `cours.html` (5 vues, clic → passage) ; note « Comprendre » écrite au dépôt (`noyau/depot.py`, test). Côté réel, l'explication simple reformulée par l'IA locale reste à brancher (le faux modèle cite le cours tel quel). |
| 4 · Planning et agenda existant | ✅ | Jumeaux `noyau/regions/creneaux.py` ↔ `demo/moteur/creneaux.js` (famille croisée « creneaux ») : profils par matière, faiblesse (moyennes), priorité au jour de chaque créneau (contrôle proche, repos le jour J et le lendemain), coefficients en réglage (désactivé), limites 1 h / 3 h × forme, sommeil exclu, séance en 3 parties ; remplissage du calendrier EXISTANT (titre neutre, heure gardée, origine conservée, garde : ni création ni suppression, rien hors du calendrier), réorganisation expliquée en une ligne + Annuler, Tout annuler. Réel : `AgendaFactice` / `AgendaCalDAV.remplir_creneaux` (GET puis PUT If-Match, seul SUMMARY/DESCRIPTION changent), `modules/revisions/creneaux_cycle.py`, commande `jarvis creneaux remplir|annuler|essai`. Page `reviser.html` (prochaine séance, semaine, ce qui rapporte le plus, essais : contrôle avancé / mauvaise note / créneau qui saute). Assistant : étape « choisir votre calendrier de révisions » ; `JOUR1_CHECKLIST.md`, `reglages.exemple` mis à jour. |
| 5 · Ma progression | ✅ | Jumeaux `noyau/regions/progression.py` ↔ `demo/moteur/progression.js` (famille croisée « progression ») : maîtrise par chapitre (séances, quiz, copies, répétition espacée, demi-vie 14 j) → à revoir / en cours / maîtrisé ; courbes de notes (moyenne, tendance par mois) ; « prêt à X % » avant chaque contrôle (gains décroissants des séances prévues, plafond 95 %, méthode en une phrase, ce qui reste à faire, séances qui y contribuent) ; ligne du briefing (twins `briefing.py/js` : champ `preparation`) ; notification = un nombre sans matière. Page `progression.html` (3 vues), ligne dans l'accueil. |
| 6 · Profil fictif complet | ✅ | Élève fictif « Sacha Exemple » (`outils/generer_eleve_fictif.py` → `demo/donnees/eleve/`) : 8 matières, notes sept.–nov. aux tendances variées, 5 contrôles, historique de séances (quiz, copies), agenda chargé + calendrier « Révisions » à 20 créneaux, 3 cours (science, littérature, langue). Scénarios rejouables (Ma journée › Scénarios) : « un contrôle est avancé » (`reviser.html?essai=controle`) et « un cours déposé devient fiche + carte + questions » (`cours.html?essai=depot`). Tout statique, aucun réseau. |
| 7 · Qualité et fin | ✅ | Tests : navigateur V3 (79 vérifications : lisibilité 10 pages × 2 écrans, vocabulaire, Réviser, Cours, Progression, mode Expert), `noyau/test_v3_statique.py`, croisés (28 familles), `reviser.test.mjs`, `modules/revisions/test_creneaux_cycle.py` (factice + CalDAV), dépôt « Comprendre », non-fuite étendue (créneaux, notification de progression, lignes de réorganisation). CI : tâche « navigateur » ajoutée. Docs : `docs/VERCEL.md` (aperçu `prototype-v3`), guide PDF régénéré, `JOUR1_CHECKLIST.md`, `docs/AUTORISATIONS_UNIQUES.md` (étape « votre calendrier de révisions »), `docs/CHANGEMENTS_V3.md`. Revue de sécurité : voir ci-dessous. |

## Lot 0 · diagnostic (notes)

### Mesures « avant » (5 pages × 2 écrans)

| Page | Textes visibles | Texte trop petit (< 16 px, titres < 20 px) | Contraste < 4,5 | Zones tactiles < 44 px | Mots techniques visibles |
|---|---|---|---|---|---|
| Accueil (sphère) | 112 | 107 | 3 | 28 | 8 : synapse, thalamus, quarantaine, neurone, digestion, atomisé, niveau 1, autonomie |
| Ma journée | 29 | 17 | 0 | 11 | 1 : garde d'écriture |
| Révisions | 48 | 46 | 0 | 20 | 1 : autonomie |
| Laboratoire | 314 | 313 | 0 | 52 | 12 : synapse, thalamus, quarantaine, amygdale, cervelet, garde, orchestrateur, routeur, digestion, atomisé, consolidé, autonomie |
| Catalogue | 94 | 88 | 14 | 16 | 2 : synapse, neurone |

Problèmes réels constatés sur les captures :
- **Texte trop petit** : presque tout est entre 10 et 14 px (étiquettes en majuscules espacées, 10-11 px) ; illisible sur iPhone.
- **Trop sombre et terne** : fond quasi noir, traits fins, peu de lumière ; la sphère occupe le centre sans rien expliquer.
- **Trop d'éléments à la fois** : l'accueil ordinateur montre ~10 blocs (conversation, 12 boutons d'exemples, scénarios, planification,
  système, dépense, à valider…) ; sur iPhone, 9 boutons d'en-tête puis la sphère, la conversation n'arrive qu'après un défilement.
- **Boutons trop petits** (≈ 28-32 px de haut) : difficiles à toucher.
- **Jargon** : 25 mots techniques distincts au total (cerveau, ingénierie) ; aucun aperçu sous les titres.
- Aucun débordement horizontal à 390 px (bon point à garder).

### Les 2 tests instables (`Maximum`)
Cause : l'horloge du test est fictive (30/11 18 h 00) mais les fichiers portent l'heure réelle de la machine. Quand la machine
est plus tard que 18 h 00, le fichier paraît écrit « dans le futur » → JARVIS le croit **en cours d'édition** et propose au lieu
de remplacer (sur la CI, les tests tournaient avant 18 h). Correction **dans les tests seulement** : les fichiers sont datés selon
l'horloge du test (`il_y_a_une_heure`). La protection (en cours d'édition, modifiée par moi) n'est pas touchée.

## Revue de sécurité finale (V3)
- Scan de secrets de tous les fichiers suivis : rien trouvé. Hook local avant chaque commit + CI à chaque push.
- Scan de l'historique : seule alerte, l'ancien commit `20c973f` déjà connu (décision laissée à l'utilisateur, irréversible).
- Toutes les données de démo V3 sont fictives et le disent (`avertissement` « FICTIF ») : élève « Sacha Exemple », cours, agenda.
- Non-fuite étendue : créneaux remplis sans note ni moyenne, notification de progression = un nombre sans matière.
- Aucun appel réseau externe dans la démo (test `test_aucun_cdn_ni_appel_exterieur`), polices et Three.js locaux.
