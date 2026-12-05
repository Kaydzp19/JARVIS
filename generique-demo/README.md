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
| `tests/` | les tests de la démo |

## Après un changement de l'interface générique

```bash
python generique-demo/construire.py
```

Un test vérifie que `site/` est à jour : `python generique-demo/construire.py --verifier`.

## En ligne : `/demo/`, dans le même projet Vercel

Rien à créer. Le projet Vercel de la version générique (Root Directory `generique`) publie aussi la démo :
`generique/vercel.json` copie `site/` dans `/demo/` au moment de publier.

- Version générique (vide) : `https://<adresse-du-site>/`
- Démo (données fictives) : `https://<adresse-du-site>/demo/`

Les deux restent **séparées** : la démo a son propre stockage dans le navigateur (`jarvis-demo`,
`jarvis-demo-fichiers`) et son propre cache hors ligne. Effacer l'une ne touche pas l'autre.

## Tests

```bash
python -m unittest discover -s generique-demo/tests -p "test_*.py"
```

```bash
node --test "generique-demo/tests/*.test.mjs"
```

Dans un navigateur (Playwright requis) : `JARVIS_E2E=1 python -m unittest discover -s generique-demo/tests -p "test_demo.py"`.
