"""Module « veille » : sélection quotidienne pour le briefing (~/.jarvis/modules/veille/selection.json)."""

import json
import os

from modules.veille.source import VeilleFactice, VeilleRSS, configuration, selection


def recevoir(evenement, donnees, contexte):
    if evenement != "veille_lire":
        return None
    conf = configuration()
    src = VeilleRSS() if contexte.mode == "REEL" else VeilleFactice()
    sel = selection(src.articles(conf), conf)
    tmp = contexte.dossier / ".selection.json.tmp"
    tmp.write_text(json.dumps(sel, ensure_ascii=False, indent=1), encoding="utf-8")
    os.replace(tmp, contexte.dossier / "selection.json")
    return {"themes": {t: len(v) for t, v in sel.items()}, "pannes": getattr(src, "pannes", [])}
