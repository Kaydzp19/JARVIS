# Create a connector

*Français : [CREER_UN_CONNECTEUR.md](CREER_UN_CONNECTEUR.md)*

A connector brings data into JARVIS (a file, a calendar, an online service).
**One connector = one folder** in `connecteurs/`. Nothing to change in the core.

```
connecteurs/
  index.json              list of the connectors present
  my-service/
    connecteur.json       what it does, what it reads, whether it uses the network
    lecteur.py            the lire() function
```

## 1. Copy the example

Copy `connecteurs/exemple-api/` under a new name (lower-case letters, digits, dashes), for example `my-service/`.

## 2. Describe the connector (`connecteur.json`)

| Key | Role |
| --- | --- |
| `id` | the folder name |
| `nom`, `description` | **language keys** (`connecteur.my-service.nom`…) to add to `interface/i18n/fr.json` and `interface/i18n/en.json` |
| `demo` | `true` while it returns fictional data |
| `local` | `true` if it never uses the network |
| `reseau` | the addresses contacted (empty if local): shown before activation |
| `entree` | `fichier` (file) or `service` |
| `extensions` | for a file: `.csv`, `.ics`… |
| `champs_sensibles` | secret fields (an access key): **never exported** |
| `sortie` | the fields returned, for example `date`, `valeur` |

## 3. Write the reader (`lecteur.py`)

```python
def lire(contenu=None, reglages=None):
    """Returns a list of rows, for example [{"date": "2026-01-05", "valeur": 3}]."""
```

Rules:

- **No key in any repository file.** The key arrives in `reglages["cle"]`, typed in the app and kept in the computer's
  keychain; export always removes it.
- No network in demo. The tests cut the network and check that `lire()` still works.
- Dates as `YYYY-MM-DD`, times as `YYYY-MM-DDTHH:MM`.
- Python standard library only; paths with `pathlib` (Mac and Windows).

## 4. Register it

Add its name to `connecteurs/index.json`. A module that uses it lists it in its `module.json` (`"connecteurs": ["my-service"]`).

## 5. Check

```bash
python -m unittest tests.test_connecteurs tests.test_genericite
```
