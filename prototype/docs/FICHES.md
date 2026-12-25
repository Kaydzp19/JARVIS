# Les fiches : comment un widget et sa mini-app sont décrits

Un widget et sa mini-app sont **une seule fiche**. Une fiche ne contient que des **données**, jamais de code.
Aujourd'hui, du code la remplit (`js/entretien.js`, à partir de ta phrase). Plus tard, une vraie IA remplira
exactement la même chose, et passera par les mêmes étapes : aperçu, accord, « annule ».

## Une fiche complète

```json
{
  "id": "potager",
  "nom": "Potager du balcon",
  "projet": true,
  "question": "Où ça en est ?",
  "zone": "Projets",
  "widget": {
    "chiffre": "projet.avancement",
    "moyen": { "type": "anneau", "source": "projet.avancement" },
    "grand": [
      { "type": "anneau", "source": "projet.avancement", "part": 1 },
      { "type": "cases", "source": "projet.taches", "part": 1, "attente": true }
    ]
  },
  "app": {
    "onglets": [
      { "id": "projet", "nom": "Projet", "briques": [
        { "id": "potager-etat", "type": "anneau", "titre": "Où ça en est", "source": "projet.avancement" },
        { "id": "potager-depenses", "type": "barres", "titre": "Dépenses", "suivi": true, "unite": "€" }
      ] }
    ]
  }
}
```

| Champ | Rôle |
|---|---|
| `id` | Identifiant en minuscules, sans espace. Ne change jamais. |
| `nom` | Le nom affiché (28 caractères au plus). |
| `question` | LA question à laquelle le widget répond. |
| `zone` | La zone de la sphère qui s'allume (un dossier de la Mémoire). Facultatif. |
| `projet` | `true` pour un projet : il est étanche. |
| `widget.chiffre` | La source du chiffre principal (les trois tailles). |
| `widget.petit` | Une autre source pour la petite taille. Facultatif. |
| `widget.moyen` | **Un** dessin, à côté du chiffre. |
| `widget.grand` | Un ou deux dessins, sous le chiffre. `part` = la place prise. |
| `app.onglets` | Les onglets de la mini-app, l'essentiel en premier. Un seul onglet : pas de barre d'onglets. |

Un onglet contient **une** de ces trois choses :

- `briques` : une liste de briques (ci-dessous) ;
- `module` : une page déjà écrite (`widgets/*.js`), pour ce qu'une brique ne sait pas faire ;
- `sous` : plusieurs modules rares, avec un petit choix en haut (exemple : Machine, Détails).

## Les 10 briques

| `type` | Montre | Forme de la donnée |
|---|---|---|
| `chiffre` | Un nombre et son unité | `{ valeur, unite, texte }` |
| `jauge` | Un cadran | `{ valeur, max, unite, texte }` |
| `anneau` | Un cercle qui se remplit | `{ valeur, max, unite, texte }` |
| `courbe` | Une évolution | `{ points: [{ nom, v }], unite }` |
| `barres` | Une comparaison | `{ points: [{ nom, v }], unite, actuel, cible }` |
| `liste` | Des lignes, cliquables | `{ lignes: [{ texte, detail, valeur, aller }], vide }` |
| `cases` | Des lignes à cocher | `{ lignes: [{ id, texte, faite }] }` |
| `calendrier` | Cinq semaines | `{ jours: { "2026-12-25": "texte" }, vers: "avant" ou "apres" }` |
| `notes` | Des notes de la Mémoire, et un champ pour écrire | `{ lignes }` |
| `bouton` | Une phrase envoyée à JARVIS | `{ texte, phrase }`, ou `{ texte, aller }` pour ouvrir une page |

Réglages possibles : `titre`, `largeur` (1 à 3 colonnes), `hauteur`, `unite`, `max`.

## D'où vient la donnée

Une brique prend sa donnée à **un seul** endroit :

- `source` : le nom d'une source de `js/sources.js` (exemples : `revisions.controle`, `forme.score`, `mails.urgent`,
  `journee.meteo`, `projet.taches`). C'est la même source que dans la mini-app d'origine : les chiffres concordent toujours.
- `suivi: true` : des valeurs que tu saisis à la main (dépenses, récoltes). La brique ajoute son propre champ.
- `donnees` : une donnée écrite dans la fiche.

Ajouter une source, c'est une ligne dans `js/sources.js` :
`S('id', 'nom en français', ['mots', 'reconnus'], ['chiffre', 'barres'], function (api, fiche) { return { … }; });`

## L'accueil

`d.v5.accueil` est une simple liste, dans l'ordre des places : `{ "id": "forme", "taille": "grand", "cote": "d" }`.
Tailles : `petit` (1 case), `moyen` (2 cases), `grand` (4 cases). `cote` (`g` ou `d`) est facultatif.
Un widget sans données devient petit tout seul.

## Ce qu'une IA devra faire

1. Lire la phrase, la liste des fiches, des briques et des sources.
2. Rendre une fiche (ou une modification) en JSON, avec **seulement** les champs ci-dessus.
3. Le code vérifie : type de brique connu, source connue, `id` libre, nom court. Sinon, refus.
4. Aperçu, accord, enregistrement. `J.entretien` fait déjà ces trois étapes, et « annule ».

L'agent ne sait écrire que dans : `v5`, `projets`, `suivis`, `compteurs`, `style`, `notes`, `branches`.
Les verrous, les permissions, les interrupteurs réseau, Stop et la sphère n'y sont pas : il ne peut pas les atteindre.
S'il manque une brique, il le dit : ce serait à Claude Code de l'écrire, et il propose la plus proche.
