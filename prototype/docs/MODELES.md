# Les modèles de visuels (V4)

Un **modèle** est une façon de dessiner des données en hologramme (canvas 2D, sans bibliothèque).
Il y en a **14**, un fichier chacun dans `js/modeles/`. Le registre est `js/modeles.js`.
Ils se voient tous dans la **Galerie** (commande « galerie », ou Personnaliser → Galerie des modèles).

## Décrire un hologramme

Un hologramme se décrit avec 4 champs :

```json
{
  "modele": "barres",
  "titre": "Dépenses",
  "donnees": { "categories": ["Courses", "Sorties"], "periodes": ["Lun", "Mar"], "unite": "€", "valeurs": [[12, 8], [0, 15]] },
  "options": { "hauteur": 420, "lacet": 0.5, "tangage": 0.4, "echelle": 0.3, "auto": true }
}
```

- `modele` : l'identifiant d'un des 16 modèles (tableau ci-dessous). Obligatoire.
- `titre` : le titre de la scène (3 mots au plus). Facultatif.
- `donnees` : les données, au format du modèle. Sans données : celles d'exemple du modèle.
- `options` : facultatives. `hauteur` (px), `lacet` et `tangage` (angle de départ, en radians),
  `echelle` (taille), `auto` (rotation lente quand on ne touche à rien).

Dans le code : `JARVIS.afficherDescription(conteneur, description)` (renvoie une promesse).

## Les mêmes gestes partout

- **Glisser** : tourner. **Molette** ou **+ / −** : zoom. **Flèches** : tourner au clavier.
- **Clic** sur un élément : sa fiche. Sur le Schéma assemblable : glisser une pièce la déplace.
- Barre du bas (4 boutons au plus) : **Filtre**, **Temps** (curseur), **Éclater / Assembler**, **Réinitialiser**.
- Une seule scène animée à la fois. Elle s'arrête quand elle sort de l'écran.

## Les 16 modèles

| N° | `modele` | Titre | Pour | Mot qui le choisit | Données |
|----|----------|-------|------|--------------------|---------|
| 1 | `anneau` | Anneau de jauges | Plusieurs jauges, une alerte en orange | diagnostic | `{ jauges: [[nom, pct, texte, alerte]], serie }` |
| 2 | `cadran` | Demi-cadran | Une valeur, son seuil, son passé | température | `{ nom, unite, max, seuil, valeurs: [], etiquettes: [] }` |
| 3 | `filament` | Courbe en filament | Une évolution dans le temps | électricité | `{ series: [{ nom, valeurs, unite }], etiquettes: [] }` |
| 4 | `barres` | Barres 3D | Comparer des catégories par période | dépenses | `{ categories, periodes, unite, valeurs: [[…]] }` |
| 5 | `radar` | Radar | Plusieurs domaines d'un coup d'œil | objectifs | `{ axes, valeurs, cible }` |
| 6 | `grappes` | Réseau en grappes | Des thèmes et leurs liens | thèmes | `{ grappes: [{ nom, noeuds: [{ nom, valeur }] }], liens: [[a, b]] }` |
| 7 | `organigramme` | Organigramme | Qui fait quoi, groupe par groupe | équipe | `{ racine, groupes: [{ nom, ouvert, enfants: [{ nom, role }] }] }` |
| 8 | `assemblable` | Schéma assemblable | Un objet en pièces | carte graphique | `{ objets: ['carte-graphique', 'ordinateur'], valeurs: { piece: texte } }` |
| 9 | `ville` | Ville de nuit | Des lieux sur une ville imaginaire, de haut ou de près | carte | `{ graine, lieux: [{ nom, type, x, y }] }` |
| 10 | `galaxie` | Galaxie à orbites | Des éléments autour d'un centre | mémoire | `{ centre, corps: [{ nom, valeur, orbite }] }` |
| 11 | `silhouette` | Tête filaire | Une tête en points, calculée par le code | mon dossier | `{ zones: [{ nom, texte }] }` |
| 12 | `chaleur` | Calendrier de chaleur | Trente jours d'un coup d'œil | carnet | `{ jours: [{ jour: 'AAAA-MM-JJ', valeur: 0…1, texte }] }` |
| 13 | `frise` | Frise d'étapes | Des étapes dans l'ordre | journée | `{ etapes: [{ nom, quand, etat: 'fait'|'encours'|'afaire' }], maintenant }` |
| 14 | `flux` | Flux de rangement | Des éléments rangés dans des dossiers | images | `{ source, dossiers: [{ nom, n }] }` |
| 15 | `nuit` | Cycle de nuit | Ce que la machine fait pendant ton sommeil | rêve | `{ heures: [], charge: [0…1], phases: [{ nom, de, a }] }` |
| 16 | `repartition` | Répartition empilée | Qui prend quelle part d'une ressource | répartition | `{ groupes: [{ nom, parts: [{ nom, pct }] }] }` |

La tête filaire (11) est un nuage de points calculé par le code : jamais une photo, jamais la caméra.

## Comment JARVIS choisit un modèle

`js/assembleur.js` lit « hologramme : texte libre » :

1. le texte est mis en minuscules, sans accents ;
2. chaque modèle a une liste de mots ; un mot exact vaut 2 points, les 5 mêmes premières lettres 1 point ;
3. le meilleur score gagne (moins de 100 ms) ; l'en-tête de la scène affiche « Modèle : … » ;
4. aucun mot connu : le modèle le plus proche (Réseau en grappes) et une demande
   « Modèle manquant : <sujet> » part à l'Atelier, étape « Demande ».

## Ajouter un modèle (15e)

1. Créer `js/modeles/mon-modele.js` sur le modèle d'un autre :
   ```js
   JARVIS.modele({
     id: 'mon-modele', titre: 'Mon modèle', aide: 'À quoi il sert, 8 mots au plus.',
     exemple: 'un mot', interactions: ['rotation', 'zoom', 'detail'],
     donneesDemo: function () { return { /* inventées */ }; },
     mini: function (canvas, donnees, api) { /* petit dessin, 64 px de haut au plus */ },
     scene: function (conteneur, donnees, api) { JARVIS.modeleCommun.scene(conteneur, { /* … */ }); }
   });
   ```
2. Ajouter `'mon-modele'` à `LISTE` dans `js/modeles.js` (ordre de la galerie).
3. Ajouter ses mots dans la table de `js/assembleur.js`.
4. Lancer les tests (`node tests/tests.js`) : le contrat de chaque modèle est vérifié.

## Mini-visuels des cartes

`api.mini(idModele, donnees, { cle, direct })` renvoie un petit canvas (112 × 56 px) pour une carte de l'accueil.
Il est dessiné une seule fois (redessiné seulement si les données changent).
Une carte « en direct » (Système, Machine, Minuteurs) le redessine 10 fois par seconde au plus,
seulement s'il est visible et sur l'accueil. Minis simples sans fichier : `points`, `ecrans`, `lumiere`.
