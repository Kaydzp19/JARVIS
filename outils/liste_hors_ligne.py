"""Régénère la liste des fichiers gardés hors ligne par demo/sw.js : python3 outils/liste_hors_ligne.py"""

import hashlib
import json
import re
from pathlib import Path

DEMO = Path(__file__).resolve().parent.parent / "demo"
EXCLUS = {"sw.js", "vercel.json", "catalogue.html"}


def fichiers():
    l = []
    for f in sorted(DEMO.rglob("*")):
        r = f.relative_to(DEMO).as_posix()
        if f.is_file() and not r.startswith(("tests/", ".", "docs/")) and "/tests/" not in r and f.name not in EXCLUS and not f.name.startswith("LICENCE") \
                and not f.suffix == ".txt":
            l.append(r)
    return l


def version(liste):
    h = hashlib.sha256()
    for r in liste:
        h.update(r.encode() + (DEMO / r).read_bytes())
    return h.hexdigest()[:12]


def ecrire():
    liste = fichiers()
    sw = DEMO / "sw.js"
    s = sw.read_text(encoding="utf-8")
    s = re.sub(r"const VERSION = '[^']*';", f"const VERSION = '{version(liste)}';", s)
    s = re.sub(r"const FICHIERS = \[[^\]]*\];", "const FICHIERS = " + json.dumps(["./"] + liste, ensure_ascii=False) + ";", s)
    sw.write_text(s, encoding="utf-8")
    return liste


if __name__ == "__main__":
    print(f"{len(ecrire())} fichiers gardés hors ligne")
