# Créer un connecteur

*English: [CREER_UN_CONNECTEUR.en.md](CREER_UN_CONNECTEUR.en.md)*

Un connecteur fait entrer des données dans JARVIS (un fichier, un calendrier, un service en ligne).
**Un connecteur = un dossier** dans `connecteurs/`. Rien à changer dans le noyau.

```
connecteurs/
  index.json              la liste des connecteurs présents
  mon-service/
    connecteur.json       ce qu'il fait, ce qu'il lit, s'il touche le réseau
    lecteur.py            la fonction lire()
```

## 1. Copier l'exemple

Copie `connecteurs/exemple-api/` sous un nouveau nom (lettres minuscules, chiffres, tirets), par exemple `mon-service/`.

## 2. Décrire le connecteur (`connecteur.json`)

| Clé | Rôle |
| --- | --- |
| `id` | le nom du dossier |
| `nom`, `description` | des **clés de langue** (`connecteur.mon-service.nom`…) à ajouter dans `interface/i18n/fr.json` et `interface/i18n/en.json` |
| `demo` | `true` tant qu'il renvoie des données fictives |
| `local` | `true` s'il ne touche jamais le réseau |
| `reseau` | les adresses contactées (vide si local) : affichées avant activation |
| `entree` | `fichier` ou `service` |
| `extensions` | pour un fichier : `.csv`, `.ics`… |
| `champs_sensibles` | les champs secrets (une clé d'accès) : **jamais exportés** |
| `sortie` | les champs renvoyés, par exemple `date`, `valeur` |

## 3. Écrire la lecture (`lecteur.py`)

```python
def lire(contenu=None, reglages=None):
    """Renvoie une liste de lignes, par exemple [{"date": "2026-01-05", "valeur": 3}]."""
```

Règles :

- **Aucune clé dans un fichier du dépôt.** La clé arrive dans `reglages["cle"]`, saisie dans l'application et rangée
  dans le coffre de l'ordinateur ; l'export la retire toujours.
- Pas de réseau en démo. Les tests coupent le réseau et vérifient que `lire()` marche quand même.
- Dates au format `AAAA-MM-JJ`, heures `AAAA-MM-JJTHH:MM`.
- Bibliothèque standard Python seulement ; chemins avec `pathlib` (Mac et Windows).

## 4. L'annoncer

Ajoute son nom dans `connecteurs/index.json`. Un module qui l'utilise le cite dans son `module.json` (`"connecteurs": ["mon-service"]`).

## 5. Vérifier

```bash
python -m unittest tests.test_connecteurs tests.test_genericite
```

`test_connecteurs` vérifie la description, les textes dans les deux langues et la lecture sans réseau ;
`test_genericite` vérifie qu'aucun secret ni nom réel n'est entré dans le dépôt.
