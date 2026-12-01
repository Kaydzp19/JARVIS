"""
VOCABULAIRE SIMPLE (jumeau : demo/moteur/vocabulaire.js). Glossaire unique : demo/donnees/vocabulaire.json
(mot technique → mot simple → explication). simplifier() est appliqué à tout ce que JARVIS dit ou affiche
(ton.habiller, briefing, notifications) ; les noms techniques restent dans le code et le mode Expert.
"""

import json
import re
from functools import lru_cache
from pathlib import Path

FICHIER = Path(__file__).resolve().parent.parent / "demo" / "donnees" / "vocabulaire.json"
L = r"[^\W_]"


@lru_cache(maxsize=1)
def entrees():
    mots = json.loads(FICHIER.read_text(encoding="utf-8"))["mots"]
    return [(m, re.compile(rf"(?<!{L})(?:(le |la |l'|l’))?{re.escape(m['technique'])}(?!{L})", re.I))
            for m in sorted(mots, key=lambda m: -len(m["technique"]))]


def _majuscule(modele, mot):
    if modele[:1] and modele[0] != modele[0].lower() and modele != modele.upper():
        return mot[0].upper() + mot[1:]
    if len(modele) > 3 and modele == modele.upper() and any(c.islower() for c in mot):
        return mot.upper()
    return mot


VOYELLE = "aeiouyhâàéèêëîïôûœ"


def _remplacer(x, m):
    article, mot = x.group(1), x.group(0)[len(x.group(1) or ""):]
    simple = _majuscule(mot, m["simple"])
    if article is None:
        return simple
    elision = simple[:1].lower() in VOYELLE
    nouveau = ("l'" if elision else ("la " if m.get("genre") == "f" else "le "))
    if article[:1].isupper():
        nouveau = nouveau[0].upper() + nouveau[1:]
    return nouveau + simple


def simplifier(texte):
    if not texte:
        return texte
    t = str(texte)
    for m, rx in entrees():
        t = rx.sub(lambda x, m=m: _remplacer(x, m), t)
    return t


def mots_techniques(texte):
    return [m["technique"] for m, rx in entrees() if rx.search(texte or "")]
