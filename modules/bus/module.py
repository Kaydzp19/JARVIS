"""Module « bus » : lit le dossier iCloud partagé avec l'iPhone (voir modules/bus/bus.py)."""

from modules.bus.bus import Bus, dossier_bus


def recevoir(evenement, donnees, contexte):
    if evenement != "bus_lire":
        return None
    dossier = donnees.get("dossier") or (contexte.dossier / "bus_demo" if contexte.mode == "DEMO" else dossier_bus())
    b = Bus(dossier, contexte.dossier / "sommeil")
    res = b.lire(au_reveil=donnees.get("au_reveil"))
    res["fenetre"] = b.fenetre()
    return res
