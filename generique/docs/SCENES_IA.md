# Scènes d'hologramme : le contrat pour une IA

JARVIS affiche des **hologrammes** : des scènes en points et filaments lumineux.
Une scène est une **donnée JSON**, jamais du code. Elle est validée par
`interface/donnees/scene.schema.json`, puis dessinée par l'interface.

Aujourd'hui, **aucune IA n'est branchée**. Les scènes viennent :

- de la conversation, à partir des **vraies données** (« montre mes notes », « affiche mes objectifs », « montre <nom d'un widget> ») ;
- d'un fichier ou d'un texte importé (page Hologramme, « Importer une scène »).

Le jour où une IA est branchée, elle devra produire **exactement** ce format. Rien d'autre n'est accepté.

## Règles

1. Une scène = un objet JSON. Pas de HTML, pas de script, pas de lien, pas d'image : tout texte est affiché tel quel.
2. Catalogue **fermé** : 7 briques, listées plus bas. Une brique inconnue ou une clé en trop : la scène est refusée.
3. Limites : 1 à 6 briques, 365 valeurs par courbe, 24 barres, 300 nœuds, 1 000 liens, textes courts.
4. Données **réelles** seulement. Une IA ne doit jamais inventer un chiffre. Sans donnée : pas de scène, une phrase qui le dit.
5. Une scène épinglée devient un widget de l'accueil (type `hologramme`). Elle est gardée dans la configuration et exportée avec elle (60 000 caractères au plus).

## Forme générale

```json
{
  "format": "jarvis-scene",
  "version": 1,
  "titre": "Titre court",
  "legende": "Une phrase, facultative.",
  "briques": [ ]
}
```

## Les 7 briques

| Brique | Champs obligatoires | Facultatif | Dessin |
|---|---|---|---|
| `courbe3d` | `titre`, `valeurs` (2 à 365 nombres) | `unite` | courbe lumineuse au-dessus d'un sol de points |
| `barres3d` | `titre`, `barres` (1 à 24 × `{nom, valeur}`) | `unite` | colonnes de points |
| `jauge` | `titre`, `valeur`, `max` | `unite` | arc de points (jaune si dépassé) |
| `anneaux` | `titre`, `anneaux` (1 à 5 × `{nom, valeur, max}`) | | anneaux concentriques |
| `reseau` | `titre`, `noeuds` (1 à 300 × `{id, nom}`), `liens` (paires d'`id`) | `groupe` par nœud | nœuds sur une sphère, filaments courbes |
| `tableau` | `titre`, `colonnes` (1 à 6), `lignes` (20 au plus) | | tableau lumineux |
| `titre` | `texte` | `legende` | grand titre |

Contrôles en plus du schéma : nombres finis, identifiants de nœuds uniques, chaque lien relie deux nœuds présents.

## Ce que l'interface fait d'une scène

1. Elle la **valide** (`interface/js/noyau/scenes.js`). Refusée : la liste des erreurs, en mots simples.
2. La sphère **rapetisse** en bande en haut. Elle n'est jamais recouverte.
3. La scène **apparaît** avec un balayage. Elle tourne lentement (rien ne bouge en mouvement réduit).
4. Chaque dessin a un **texte équivalent** pour les lecteurs d'écran.
5. Boutons : **Épingler à l'accueil**, **Exporter la scène**.

## Pour brancher une IA plus tard

- Lui donner ce fichier et `scene.schema.json`, et seulement les données nécessaires à la question.
- Faire passer sa réponse par `validerScene` : jamais d'affichage sans validation.
- Ne jamais exécuter ce qu'elle renvoie. Une scène est affichée, rien de plus.
- Aucune clé d'API dans ce dépôt public.
