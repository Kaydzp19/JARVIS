"""
Génère demo/css/lisible.css : la COUCHE DE LISIBILITÉ V3 posée sur les feuilles existantes (jarvis, laboratoire,
revisions, journee). Pour chaque règle qui fixe un texte trop petit, la même règle est réécrite avec :
- au moins 16 px pour le texte courant, 20 px pour les titres (h1…h6) ;
- un espacement des lettres raisonnable (les petites capitales très espacées deviennent lisibles).
Les tailles déjà grandes ne bougent pas. Relancer après tout changement de ces feuilles :
    python3 outils/css_lisible.py
(un test vérifie que le fichier est à jour).
"""

import re
from pathlib import Path

DEMO = Path(__file__).resolve().parent.parent / "demo"
SOURCES = ["css/jarvis.css", "css/laboratoire.css", "css/journee.css"]
SORTIE = DEMO / "css" / "lisible.css"
# Les projets séparés ont leur propre couche (leurs feuilles vivent dans demo/projets/<nom>/css/).
PROJETS = {DEMO / "projets" / "revisions" / "css" / "lisible.css": ["projets/revisions/css/revisions.css"]}
TITRE = re.compile(r"(^|[\s>+~(,])h[1-6]\b")


def _regles(css):
    """[(prefixe @media ou '', selecteur, declarations)] — analyse simple, suffisante pour nos feuilles."""
    css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    res, i, pile = [], 0, []
    while i < len(css):
        o = css.find("{", i)
        f = css.find("}", i)
        if o == -1 and f == -1:
            break
        if f != -1 and (o == -1 or f < o):
            if pile:
                pile.pop()
            i = f + 1
            continue
        tete = css[i:o].strip()
        if tete.startswith("@"):
            pile.append(tete)
            i = o + 1
            continue
        fin = css.find("}", o)
        res.append((pile[-1] if pile and pile[-1].startswith("@media") else "", tete, css[o + 1:fin]))
        i = fin + 1
    return res


def _taille(decls):
    m = (re.search(r"(?:^|;)\s*font-size\s*:\s*([\d.]+)(px|rem)", decls)
         or re.search(r"(?:^|;)\s*font\s*:[^;]*?\s([\d.]+)(px|rem)", decls))
    return float(m.group(1)) * (16 if m.group(2) == "rem" else 1) if m else None


def generer(sources=None):
    blocs = {}
    for src in sources or SOURCES:
        for media, sel, decls in _regles((DEMO / src).read_text(encoding="utf-8")):
            t = _taille(decls)
            if t is None:
                continue
            for s in (x.strip() for x in sel.split(",")):
                if not s or s.startswith("@") or "::" in s or s.startswith("from") or s.startswith("to"):
                    continue
                mini = 20 if TITRE.search(" " + s) else 16
                if t >= mini:
                    continue
                regle = f"html {s}{{font-size:{mini}px;letter-spacing:min(.06em,.9px);line-height:1.35}}"
                blocs.setdefault(media, []).append(regle)
    lignes = ["/* GÉNÉRÉ par outils/css_lisible.py — ne pas modifier à la main.",
              "   Couche de lisibilité V3 : texte ≥ 16 px, titres ≥ 20 px, sur les règles des anciennes feuilles. */"]
    for media, regles in blocs.items():
        corps = "\n".join(dict.fromkeys(regles))
        lignes.append(f"{media}{{\n{corps}\n}}" if media else corps)
    return "\n".join(lignes) + "\n"


if __name__ == "__main__":
    for sortie, sources in [(SORTIE, SOURCES)] + list(PROJETS.items()):
        sortie.write_text(generer(sources), encoding="utf-8")
        print(f"{sortie.relative_to(DEMO.parent)} : {generer(sources).count('{')} règles")
