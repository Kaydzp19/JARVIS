"""
Module « pronote » : lecture seule de Pronote (voir source.py, synchro.py).

Événements écoutés :
    pronote_synchroniser  {"raison": "rythme" | "avant_seance" | "manuel"}
    avant_seance          {"seance": id}  → une synchro « avant_seance » (si la dernière a plus de 15 min)
Modes : DEMO (faux Pronote FICTIF), REEL (pronotepy, connexion par QR code puis jeton).
"""

from datetime import datetime

from projets.revisions.pronote import synchro
from projets.revisions.pronote.source import FauxPronote


def source(contexte):
    if (contexte or {}).get("mode") == "REEL":
        from projets.revisions.pronote.reel import PronoteReel     # jamais importé en démo
        return PronoteReel(contexte.get("racine"))
    return FauxPronote()


def recevoir(evenement, donnees, contexte):
    if evenement not in ("pronote_synchroniser", "avant_seance"):
        return None
    raison = "avant_seance" if evenement == "avant_seance" else (donnees or {}).get("raison", "rythme")
    maintenant = (donnees or {}).get("maintenant") or datetime.now().strftime("%Y-%m-%dT%H:%M")
    r = synchro.synchroniser(source(contexte), maintenant, raison, (contexte or {}).get("racine"),
                             dossiers=(contexte or {}).get("dossiers", ()))
    return {k: r[k] for k in ("statut", "message", "replanifier", "raisons") if k in r}
