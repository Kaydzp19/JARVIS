"""Module « revisions » : branche les événements revisions_cycle et revisions_preparer sur l'orchestre."""

from datetime import datetime

from projets.revisions.planification import orchestre


def recevoir(evenement, donnees, contexte):
    if evenement not in ("revisions_cycle", "revisions_preparer"):
        return None
    r = orchestre.depuis_reglages((contexte or {}).get("racine"))
    t = (donnees or {}).get("maintenant") or datetime.now().strftime("%Y-%m-%dT%H:%M")
    if evenement == "revisions_cycle":
        c = r.cycle(t, (donnees or {}).get("raison", "rythme"))
        return {"pronote": c["pronote"], "seances": len(c["plan"]["seances"]), "alertes": c["alertes"]}
    return {"preparees": r.preparer_les_seances(t)}
