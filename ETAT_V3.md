# ÉTAT de JARVIS V3 (prompt du 30/11/2026)

> Reprise : lire `docs/SPEC_V3.md` puis ce fichier, et continuer au premier lot non terminé.
> Branche `prototype-v3` (depuis `prototype-max`). PR finale vers `prototype-max`.

| Lot | État | Détails |
|---|---|---|
| 0 · Diagnostic | ✅ | Mesures automatiques (`outils/diagnostic_v3.mjs`, `demo/tests/lisibilite.mjs`), captures « avant » dans `docs/captures/v3/avant-*`, 2 tests instables corrigés (voir ci-dessous). |
| 1 · Refonte visuelle | à faire | |
| 2 · Vocabulaire simple | à faire | |
| 3 · Cours restructurés | à faire | |
| 4 · Planning et agenda existant | à faire | |
| 5 · Ma progression | à faire | |
| 6 · Profil fictif complet | à faire | |
| 7 · Qualité et fin | à faire | |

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
