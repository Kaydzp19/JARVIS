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
| D1 démo avec données fictives | fait, hors de ce dossier (`generique-demo/`) |
| D2 fluidité PC et iPhone | fait (voir plus bas) |
| D3 tests, docs, livraison | fait |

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

## D1 — Démo avec données fictives : à part, dans `generique-demo/`

Précision du propriétaire du dépôt : les données fictives sont une **démo** ; elles ne vont pas dans `generique/`, qui
reste vide au départ (aucune donnée de démonstration ni faux, vérifié par `tests/test_publication.py`). La démo vit dans
`generique-demo/` à la racine (voir son README) : l'interface d'ici copiée telle quelle par `construire.py`, plus les
données fictives, l'étiquette « Données fictives » et un lanceur. Deuxième projet Vercel, Root Directory
`generique-demo`.

## D2 — Fluidité

Changements : la page d'un widget s'ouvre par un zoom uniforme et un fondu (`transform`, `opacity`) au lieu des View
Transitions (qui photographiaient toute la page) ; le contenu suit la sphère par une translation au lieu de changer de
« top » à chaque image ; la toile de la sphère n'est plus réallouée pendant une animation ; plus aucune mesure de mise en
page pendant le défilement (observateur) ; sections loin de l'écran ni mises en page ni dessinées (`content-visibility`).

Toile de la sphère : réallouée seulement si sa taille change de plus de 20 % pendant une animation (2 ou 3 fois au
lieu de chaque image), puis à sa taille exacte une fois immobile. (La garder toujours à sa taille de départ était pire :
trop grande à dessiner pendant que la sphère rétrécit.)

Mesure : page remplie des données de la démo (plus exigeant qu'une page vide), les mêmes des deux côtés, processeur ralenti ×4 « iPhone » 390×844 et ×2 « PC » 1440×900 ;
nombre d'images de plus de 20 ms / de plus de 34 ms pendant le geste (une image normale : 17 ms). Avant : commit
21ee46d. Après : deux passages (les mesures « avec la sphère » varient d'un passage à l'autre).

| Geste | Page seule, avant | Page seule, après | Avec la sphère, avant | Avec la sphère, après |
| --- | --- | --- | --- | --- |
| iPhone, défilement | 11 / 0 | 3 / 1 | 14 / 0 | 10 et 11 / 0 |
| iPhone, ouvrir un widget puis revenir | 1 / 1 | 2 / 0 | 12 / 2 | 1 et 2 / 0 |
| iPhone, exploration puis retour | 0 / 0 | 0 / 0 | 6 / 1 | 1 et 1 / 0 |
| PC, défilement | 0 / 0 | 0 / 0 | 4 / 1 | 3 et 3 / 0 |
| PC, ouvrir un widget puis revenir | 19 / 14 | **0 / 0** | 27 / 8 | **0 et 0 / 0** |
| PC, exploration puis retour | 1 / 0 | 2 / 0 | 15 / 0 | 7 et 4 / 0 |

Lighthouse (mêmes conditions que I7, page remplie des données de la démo) : mobile **80** (83 avant, page vide ; ce
score variait déjà de 79 à 86), PC **99** ; CLS 0 des deux côtés.

Honnêteté : sans vrai GPU ici, la sphère est dessinée par le processeur, ce qui exagère son coût. **Non mesuré : un vrai
iPhone, un vrai PC.**

## Aperçu en ligne

- Version générique (vide au départ) : branche `generique-iron`, projet Vercel avec **Root Directory** `generique`
  (voir `docs/METTRE_EN_LIGNE.md`). Adresse de la branche : `https://<projet>-git-generique-iron-<compte>.vercel.app`
- Démo (données fictives) : **le même projet Vercel**, à l'adresse `/demo/` :
  `https://<projet>-git-generique-iron-<compte>.vercel.app/demo/`. Ses fichiers restent hors de ce dossier
  (`generique-demo/site/`) : `publier.sh` (lancé par Vercel) les copie dans `/demo/`, en les téléchargeant du dépôt si besoin.
  Les deux versions restent séparées : stockage du navigateur à part (`jarvis-demo…`), cache hors ligne à part (chaque
  `sw.js` ne touche que ses propres fichiers et son propre cache) ; vérifié dans un vrai navigateur
  (`generique-demo/tests/navigateur.mjs`).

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
