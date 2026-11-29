"""
Module « santé » : lit la source (factice en DEMO, export JSON de l'iPhone en REEL), calcule la forme du jour,
la récupération par groupe musculaire et la séance du jour (noyau/regions/sante.py) et range le tout dans
~/.jarvis/sante/aujourdhui.json (LOCAL, sensible). Ceci n'est pas un avis médical.
"""

import json
import os
from datetime import datetime

from modules.sante.source import SanteExportJSON, SanteFactice
from noyau.regions import sante


def source(mode, contexte=None):
    if mode == "REEL":
        from modules.bus.bus import dossier_bus
        from noyau import reglages
        corr = json.loads(reglages.lire("sante_correspondances", "{}") or "{}")
        return SanteExportJSON(dossier_bus() / "sante", corr)
    return SanteFactice()


def calculer(donnees, maintenant):
    jours = [j for j in donnees["jours"] if j["date"] <= maintenant[:10]]
    rec = sante.recuperation(donnees["seances"], jours, maintenant)
    derniers = {}
    for s in donnees["seances"]:
        for g in s["groupes"]:
            derniers[g] = max(derniers.get(g, ""), s["date"])
    return {"forme": sante.forme_du_jour(jours), "recuperation": rec, "seance": sante.seance_du_jour(rec, derniers),
            "progression": sante.progression(donnees["seances"]), "avis": sante.AVIS}


def recevoir(evenement, donnees, contexte):
    if evenement != "sante_lire":
        return None
    res = calculer(source(contexte.mode).lire(), donnees.get("maintenant") or datetime.now().strftime("%Y-%m-%dT%H:%M"))
    tmp = contexte.dossier / ".aujourdhui.json.tmp"
    tmp.write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    os.replace(tmp, contexte.dossier / "aujourdhui.json")
    return {"forme": res["forme"]["score"]}            # rien de détaillé ne sort du module
