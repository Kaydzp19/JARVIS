"""Textes affichés : tous dans i18n/<langue>.json (aucun texte en dur). Ajouter une langue = ajouter un fichier."""

import json
import re
from functools import lru_cache

from .schemas import RACINE

DOSSIER = RACINE / "interface" / "i18n"


def langues():
    return sorted(p.stem for p in DOSSIER.glob("*.json"))


@lru_cache(maxsize=8)
def charger(langue):
    return json.loads((DOSSIER / f"{langue}.json").read_text(encoding="utf-8"))


def traducteur(langue="fr"):
    """Renvoie t(cle, **vars). Une clé absente renvoie la clé (repérée par le test de complétude)."""
    d = charger(langue)

    def t(cle, **v):
        s = d.get(cle, cle)
        return re.sub(r"\{(\w+)\}", lambda m: str(v.get(m.group(1), m.group(0))), s)
    return t
