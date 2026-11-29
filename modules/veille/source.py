"""
Veille web : flux RSS / Atom PUBLICS (config/veille.json), sans compte, sans donnée personnelle.

- VeilleFactice : demo/donnees/veille.json (articles FICTIFS) ;
- VeilleRSS     : télécharge les flux (urllib, délai court) et les lit (xml.etree), sans dépendance.
selection() garde les meilleurs articles par thème (mots-clés du thème, plus récents d'abord, sans doublon).
"""

import json
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

DEPOT = Path(__file__).resolve().parents[2]


def configuration(fichier=None):
    return json.loads(Path(fichier or DEPOT / "config/veille.json").read_text(encoding="utf-8"))


class SourceVeille:
    def articles(self, conf):
        """[{theme, titre, lien, date, resume}]"""
        raise NotImplementedError


class VeilleFactice(SourceVeille):
    def __init__(self, fichier=None):
        self.fichier = Path(fichier or DEPOT / "demo/donnees/veille.json")

    def articles(self, conf):
        return json.loads(self.fichier.read_text(encoding="utf-8"))["articles"]


def _texte(el, *noms):
    for n in noms:
        x = el.find(n)
        if x is not None:
            return (x.text or x.get("href") or "").strip()
    return ""


def lire_flux(xml_brut, theme):
    """RSS 2.0 ou Atom → articles."""
    racine = ET.fromstring(xml_brut)
    atom = "{http://www.w3.org/2005/Atom}"
    items = racine.findall(".//item") or racine.findall(f".//{atom}entry")
    res = []
    for it in items:
        res.append({"theme": theme, "titre": _texte(it, "title", f"{atom}title"), "lien": _texte(it, "link", f"{atom}link"),
                    "date": _texte(it, "pubDate", f"{atom}updated", f"{atom}published"),
                    "resume": " ".join(_texte(it, "description", f"{atom}summary").split())[:300]})
    return res


class VeilleRSS(SourceVeille):
    def __init__(self, ouvrir=urllib.request.urlopen):
        self.ouvrir = ouvrir
        self.pannes = []

    def articles(self, conf):
        res = []
        for theme, t in conf["themes"].items():
            for url in t["flux"]:
                try:
                    req = urllib.request.Request(url, headers={"User-Agent": "jarvis-veille/0.1"})
                    with self.ouvrir(req, timeout=15) as r:
                        res += lire_flux(r.read(), theme)
                except Exception as e:                                # un flux en panne n'arrête pas la veille
                    self.pannes.append({"flux": url, "erreur": type(e).__name__})
        return res


def selection(articles, conf):
    vus, par_theme = set(), {}
    for a in articles:
        mots = conf["themes"].get(a["theme"], {}).get("mots", [])
        texte = f" {a['titre']} {a.get('resume', '')} ".lower()
        score = sum(1 for m in mots if f" {m.lower()}" in texte or m.lower() in texte.split())
        cle = a.get("lien") or a["titre"]
        if cle in vus or not a["titre"]:
            continue
        vus.add(cle)
        par_theme.setdefault(a["theme"], []).append((score, a))
    n = conf.get("par_theme", 3)
    return {t: [a for s, a in sorted(l, key=lambda x: -x[0])[:n]] for t, l in sorted(par_theme.items())}
