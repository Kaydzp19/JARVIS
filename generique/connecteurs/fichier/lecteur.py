"""Connecteur « fichier » : tableau (.csv), données (.json) ou notes (.md). 100 % local, aucun réseau.

« correspondance » dit quelle colonne donne la date et laquelle donne la valeur (choisi à l'écran, avec aperçu).
"""
import json

from noyau.widgets import lire_csv


def lignes(contenu, type_fichier):
    """Lignes brutes (liste de dictionnaires) d'un fichier .csv ou .json ; [] si illisible."""
    if type_fichier == "json":
        try:
            d = json.loads(contenu or "")
        except ValueError:
            return []
        if isinstance(d, dict):
            d = next((v for v in d.values() if isinstance(v, list)), [])
        return [x for x in d if isinstance(x, dict)] if isinstance(d, list) else []
    return lire_csv(contenu or "")


def lire(contenu, reglages=None):
    """Renvoie [{date, valeur}] (csv/json) ou [{titre, contenu}] (notes .md, une par titre « # »)."""
    r = reglages or {}
    typ = r.get("type", "csv")
    if typ == "markdown":
        parts = [p for p in ("\n" + (contenu or "")).split("\n# ") if p.strip()]
        return [{"titre": p.split("\n")[0].lstrip("# ").strip(), "contenu": "# " + p.strip()} for p in parts]
    m = r.get("correspondance") or {}
    rows = lignes(contenu, typ)
    if not rows:
        return []
    cols = list(rows[0])
    cd, cv = m.get("date", cols[0]), m.get("valeur", cols[-1])
    return [{"date": str(x.get(cd, "")), "valeur": x.get(cv, "")} for x in rows]
