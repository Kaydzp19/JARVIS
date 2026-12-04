"""
Objectifs (module Suivi perso). Jumeau JS : interface/js/noyau/objectifs.js.
Score = chemin parcouru entre le départ et la cible (0 à 100). UN seul scénario réaliste : une fourchette de durée
au rythme donné, et trois jalons (court, moyen, long terme) réglables. Le radar se construit tout seul par domaine.
"""

from . import arrondi
import math


def score(o):
    d, a, c = o["depart"], o["actuel"], o["cible"]
    if c == d:
        return 100
    return arrondi((max(0.0, min(1.0, (a - d) / (c - d))) * 100))


def scenario(o, court=3, moyen=3, long=6):
    """court : semaines (2 à 4) ; moyen et long : mois (2 à 3, 4 à 6). Un mois compte 4 semaines."""
    restant = abs(o["cible"] - o["actuel"])
    sens = 1 if o["cible"] >= o["actuel"] else -1
    semaines = restant / o["rythme"] if o["rythme"] > 0 else 0
    fourchette = [math.floor(semaines * 0.8), math.ceil(semaines * 1.25)]
    jalons = []
    for nom, sem in (("court", court), ("moyen", moyen * 4), ("long", long * 4)):
        v = o["actuel"] + sens * min(o["rythme"] * sem, restant)
        jalons.append({"horizon": nom, "semaines": sem, "valeur": arrondi(v, 2)})
    return {"fourchette_semaines": fourchette, "jalons": jalons, "score": score(o)}


def radar(objectifs):
    """[{domaine, score}] : moyenne des scores par domaine (8 domaines au plus, triés par nom)."""
    par = {}
    for o in objectifs:
        par.setdefault(o["domaine"], []).append(score(o))
    return [{"domaine": d, "score": arrondi((sum(v) / len(v)))} for d, v in sorted(par.items())][:8]
