TERMINÉ

# État — interface « Iron Man » de la version générique web

Reprise : lire ce fichier, puis `docs/SPEC_IRON.md`. Branche `generique-iron`, créée depuis `generique-web`
(qui existait). Tout le travail est dans `generique/`. PR vers `generique-web`. Ni `main` ni `prototype-*`.

## Lots

| Lot | État |
| --- | --- |
| I0 lire, mesurer, spécifier | fait |
| I1 structure de la page (plateau, voies, défilement) | fait (plateau exclusif, 6 widgets au premier écran, défilement) |
| I3 sphère, moteur visuel | fait (moteur WebGL2 maison, qualité auto, états) |
| I4 naviguer dans la sphère | fait (glisser, zoom, fiche, liens, recherche, liste) |
| I2 widget → page | fait (ouverture animée, valeurs, courbe, historique, réglages, export, « expliquer » indisponible) |
| I5 conversation en bas | fait (dernier échange, page historique, « / », flèche ronde, clavier : sphère petite) |
| I6 hologrammes à la demande | fait (schéma fermé de 7 briques, validation, points et filaments, balayage, épingle, docs/SCENES_IA.md) |
| I8 tests | fait (iron.mjs : règle d’or à 4 tailles, au défilement et pendant les transitions ; 6 widgets ; widget → page → retour ; sphère ; exploration ; hologrammes ; régulateur et scènes dans Node ; captures FR et EN à 4 tailles) |
| I7 performance | fait (CLS 0 ; mobile 83, PC 99 ; voir plus bas) |
| I9 docs et livraison | fait (README FR et EN, docs/INTERFACE.md, docs/SCENES_IA.md, PR) |

## I0 — Mesures de départ (branche `generique-web`, commit ed000b5)

Commande : `LIGHTHOUSE=<chemin du binaire lighthouse> node tests/navigateur/mesures.mjs` (serveur de test avec
compression gzip, comme l'hébergeur).

| Mesure | Valeur |
| --- | --- |
| Poids des fichiers publiés (hors licences) | 1 666 Ko, dont 1 243 Ko pour la bibliothèque 3D (three.js) |
| Transféré au chargement (gzip), PC / iPhone | 410 Ko / 371 Ko |
| Points de la sphère | 4 000 (réglage par défaut, 8 000 au plus) |
| Images par seconde de la sphère (rotation forcée, 3 s) | 60 PC, 60 iPhone émulé |
| Lighthouse mobile | performance 69, accessibilité 100, bonnes pratiques 100 ; FCP 1,65 s, LCP 2,70 s, **CLS 0,331**, TBT 394 ms |
| Lighthouse PC | performance 98, accessibilité 100, bonnes pratiques 100 ; FCP 0,43 s, LCP 0,66 s, CLS 0,072, TBT 69 ms |

Honnêteté : ces mesures viennent d'un Chromium automatique **sans vrai GPU** (rendu logiciel). Les images par seconde
y sont plafonnées par l'écran virtuel et ne valent pas un vrai appareil. Lighthouse simule un téléphone moyen.

## I7 — Mesures finales (même commande, même machine)

| Mesure | Avant (I0) | Après |
| --- | --- | --- |
| Poids des fichiers publiés | 1 666 Ko | 527 Ko (three.js retiré, moteur maison) |
| Transféré au chargement (gzip), PC / iPhone | 410 / 371 Ko | 169 / 205 Ko |
| Points de la sphère | 4 000 | 30 000 / 12 000 / 5 000 selon la qualité automatique |
| Lighthouse mobile | 69 (CLS 0,331) | **83** : accessibilité 100, bonnes pratiques 100 ; FCP 2,1 s, LCP 2,7 s, **CLS 0**, TBT 455 ms |
| Lighthouse PC | 98 (CLS 0,072) | **99** : FCP 0,6 s, LCP 0,8 s, **CLS 0**, TBT 50 ms |

Ce qui a changé : positions de départ du plateau en CSS (rien ne saute), contenu montré une fois dessiné, préchargement
des modules et des données, compilation des shaders sans attente, densité des points selon la taille.

Honnêteté :
- Ces mesures viennent d'un Chromium automatique **sans vrai GPU** (rendu logiciel). Le TBT restant (≈ 450 ms) est
  la création du contexte WebGL en rendu logiciel, pas du JavaScript (profil : moins de 30 ms de script pour la sphère).
- Sans GPU, la sphère passe en qualité légère et ne tourne que quand on la touche : les 60 images par seconde mesurées
  ici sont celles d'un rendu forcé, pas d'un vrai téléphone.
- Objectif 90 sur mobile : **non atteint** dans ce banc (83, de 79 à 86 selon les passages). À mesurer sur un vrai
  téléphone, et avec Lighthouse sur l'aperçu en ligne.
- Images par seconde sur un vrai appareil : **non mesurées** ici.

## Aperçu en ligne

Branche `generique-iron`. Sur Vercel : projet avec **Root Directory** `generique` (voir `docs/METTRE_EN_LIGNE.md`) ;
chaque poussée sur la branche crée un aperçu, dont l'adresse apparaît dans la PR (commentaire de Vercel).

## Ce qui attend une IA

- « Demander à JARVIS d'expliquer » (page d'un widget) : affiché « pas encore disponible ».
- Dépense IA : aucune IA branchée, rien d'inventé.
- Scènes d'hologramme écrites par une IA : le format est prêt (`docs/SCENES_IA.md`), rien n'est branché.

## Ce qui sera réécrit ou réutilisé

| Partie | Décision |
| --- | --- |
| `js/sphere.js` (three.js, rendu à la demande, 4 000 points) | **réécrit** : WebGL écrit à la main, shaders, 3 niveaux de qualité ; three.js retiré (−1,2 Mo) |
| `js/accueil.js` (actions, sections, mode édition) | **adapté** : plateau, voies, sections ; mode édition gardé |
| `js/cartes.js` (carte de widget) | **adapté** : carte compacte, grand chiffre animé, état vide avec action |
| `js/base.js` (calcul des widgets de base) | **réutilisé**, + widget « Réglages » et états vides avec action |
| `js/pages.js` (pages en couche) | **réutilisé** ; la couche s'ouvre sous la sphère au lieu de la recouvrir ; page détail enrichie |
| `js/conversation.js` | **réutilisé** ; dernier échange sous la sphère, historique dans sa page |
| `js/etat.js`, `js/noyau/*`, `sauvegarde.js`, `fichiers.js` | réutilisés (configuration par défaut : widgets de l'accueil) |
| `css/app.css`, `index.html` | **réécrits** pour la nouvelle disposition, mêmes jetons de couleur |
| Tests existants | gardés ; adaptés là où la disposition change |

## Licence

À décider (pas de licence choisie dans ce travail).
