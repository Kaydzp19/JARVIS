# Ce qui change avec la V7 (une seule page, des widgets qui s'ouvrent, la conversation en bas)

Seule l'**interface** change (HTML, CSS, JavaScript d'affichage, textes affichés, données de démo d'affichage).
Le moteur, les calculs, la mémoire, la garde d'écriture, le budget et le projet Révisions gardent la même logique.

## En bref

- **Une seule page.** La sphère est grande et **fixe** au fond ; tout le reste défile par-dessus.
  De haut en bas : l'en-tête (JARVIS, point d'état, heure, Démo), **l'Essentiel** (Système, Dépense IA, Santé à gauche ;
  À valider, Planification, Idée du matin, Radar à droite), **Système et mémoire** (Mémoire, Notes récentes,
  Dernière nuit, Journal récent), **Projets** (une section par projet, ses widgets viennent du projet), **Réglages**,
  puis la **Conversation tout en bas**.
- **Plus aucune barre.** Les autres pages s'ouvrent en touchant un widget. Elles s'ouvrent par-dessus la page
  (adresse `#/nom`) ; « Retour », la touche Échap ou la flèche reviennent au même endroit. La sphère passe à 25 %
  et s'arrête pendant ce temps.
- **Widgets.** Chaque carte est un bouton « Ouvrir … » : un titre, un grand chiffre, une ligne courte, une flèche.
  Sur iPhone : la sphère occupe le haut, les cartes sont sur deux colonnes. Les chiffres sont les mêmes partout
  (sous la sphère, dans la carte et dans la page Mémoire).
- **Défilement.** La sphère rapetisse (1 → 0,75), tourne un peu et monte légèrement. Les cartes apparaissent une
  seule fois (fondu court), les chiffres montent, le trait des sections se dessine. « Réduire les animations » :
  rien ne bouge.
- **Conversation.** 3 suggestions, le champ, le micro, Envoyer. Écrire descend tout en bas, les cartes passent à 12 %,
  et « Revoir les widgets » les ramène (l'hologramme se range). Remonter à la main les ramène aussi. Touche « / »
  et bouton rond pour aller au champ. Clavier de l'iPhone géré. L'hologramme reste toujours au-dessus du chat.
- **Radar Maxxing** (données fictives) : 4 domaines (Physique 43, Études 67, Argent et crypto 25, Business et
  projets 33), cercles 20/60/100, point orange si mis à jour, une page par domaine.
- **Style** : jetons dans `demo/css/jetons.css` (couleurs, tailles 28/18/16/14, grands chiffres, rayon 6).
  Sobre : traits fins, aucune lueur, aucun verre, aucun emoji.
- **Hologrammes** : lignes de 44 px (faciles à toucher), contrôles sur une ligne qui ne recouvrent plus le dessin.
- **Anciennes adresses** (`/conversation`, `/projets`, `/memoire`, `/reve`, `/journal`) : redirigées vers la page
  centrale (Vercel).

## Avant / après (mesures `outils/mesure_interface.py`)

Mots visibles sur le premier écran de la page centrale :

| Écran | V6 (avant) | V7 (après) | Objectif |
|---|---|---|---|
| iPhone 390 × 844 | 33 | 33 | ≤ 45 |
| Portable 1440 × 900 | 124 | 69 (test V7) · 74 (outil de mesure) | ≤ 70 |
| Grand écran 1920 × 1080 | 138 | 69 (test V7) · 74 (outil de mesure) | ≤ 70 |

L'outil de mesure compte aussi les petits signes (« % CPU », « / 100 ») comme des mots ; le test V7 ne les compte pas.

| | V6 | V7 |
|---|---|---|
| Barres de navigation | 2 (gauche PC, bas iPhone) | 0 |
| Champ « Écrire » au premier écran | oui | non (tout en bas) |
| Pages séparées | 6 | 1 (+ Réglages, Laboratoire, Catalogue en mode Expert) |
| Widgets qui s'ouvrent | quelques liens | tous |
| Sphère au défilement | immobile | réagit (taille, rotation, hauteur) |
| Textes < 14 px, coupés, MAJUSCULES, débordement | 0 | 0 |
| Images par seconde au défilement (navigateur sans écran) | 60 | 59–60 |

## Performance (lot 8)

- La sphère se construit **après** le premier affichage (`requestIdleCallback`) ; ses points arrivent en 0,7 s.
- iPhone : 6 000 points au plus, résolution ≤ 1,5. Aucun rendu quand la page est cachée ou couverte.
- La simplification du vocabulaire garde en mémoire les textes déjà vus et ignore les chiffres (−75 % de temps).
- La « Dernière nuit » ne se calcule que quand sa carte approche de l'écran.
- Test des budgets : `demo/tests/budgets.test.mjs` (poids compressé, points, résolution, hors ligne).
- **Lighthouse** (machine de test, sans carte graphique) : **bureau 96**, **mobile 85–86**. L'objectif mobile de 90
  n'est **pas atteint** : la tâche restante (~0,5 s) est la compilation des shaders WebGL **en rendu logiciel**.
  Sur un vrai téléphone, la carte graphique s'en charge ; ce n'a pas pu être mesuré ici.

## Ce qui n'a pas pu être mesuré

- Les images par seconde sur un vrai iPhone (≥ 30 attendu) : mesuré seulement en émulation (60).
- Le clavier d'un vrai iPhone : testé en émulation (`visualViewport`), pas sur l'appareil.
- L'aperçu Vercel : je ne peux pas publier ; adresse attendue `https://jarvis-git-prototype-v7-kayd2.vercel.app`.

## Captures

Avant : `docs/captures/v7/avant/`. Après : `docs/captures/v7/apres/` (3 écrans × défilement 0/25/50/75/100 %,
page Système, conversation, hologramme).
