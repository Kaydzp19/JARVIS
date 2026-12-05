# Démo de JARVIS générique (données fictives)

La **même interface** que la version générique (`generique/`), mais **remplie de données fictives** à la première
visite, pour montrer à quoi ressemble JARVIS une fois utilisé. La version générique, elle, reste vide au départ.

- 4 projets inventés : course à pied, espagnol, potager, lectures. 22 notes reliées entre elles, 5 objectifs, des
  courbes, un planning sur deux semaines et un hologramme épinglé. Aucune personne réelle.
- Les dates suivent le jour de la visite : tout a l'air récent.
- « Données fictives » est écrit en haut. Ce lien mène à Réglages → « Tout effacer » : on repart de zéro, et la démo ne
  revient pas.
- Comme la version générique : aucun compte, aucun serveur, rien envoyé ailleurs. Tout reste dans le navigateur.

## Ce que contient ce dossier

| Chemin | Rôle |
| --- | --- |
| `source/fictif.json` | les données fictives (dates relatives au jour de la visite) |
| `source/fictif.js` | les construit avec les vraies fonctions de JARVIS (liens par le rêve, planning par le planificateur) |
| `source/demo.js` | le lanceur : remplit le navigateur à la première visite, démarre l'interface, affiche l'étiquette |
| `source/demo.css` | le style de l'étiquette « Données fictives » |
| `construire.py` | fabrique `site/` : copie `generique/interface/` telle quelle, puis ajoute les fichiers de `source/` |
| `site/` | le site publié (fabriqué, ne pas modifier à la main) |
| `vercel.json` | les réglages de publication (mêmes protections que la version générique) |
| `tests/` | les tests de la démo |

## Après un changement de l'interface générique

```bash
python generique-demo/construire.py
```

Un test vérifie que `site/` est à jour : `python generique-demo/construire.py --verifier`.

## La mettre en ligne sur Vercel (environ 5 minutes)

C'est un **deuxième** projet Vercel, à côté de celui de la version générique.

1. Sur **vercel.com** : **Add New…** → **Project** → choisis le dépôt de JARVIS → **Import**.
2. **Root Directory** : clique sur **Edit** et choisis **`generique-demo`**.
3. **Framework Preset** : **Other**. Ne touche à rien d'autre (les réglages viennent de `vercel.json`).
4. Clique sur **Deploy**.

Chaque envoi sur une branche crée un aperçu. Adresse d'une branche :
`https://<nom-du-projet>-git-<nom-de-la-branche>-<ton-compte>.vercel.app`.

## Tests

```bash
python -m unittest discover -s generique-demo/tests -p "test_*.py"
```

```bash
node --test "generique-demo/tests/*.test.mjs"
```

Dans un navigateur (Playwright requis) : `JARVIS_E2E=1 python -m unittest discover -s generique-demo/tests -p "test_demo.py"`.
