"""Module « drive » : à l'événement drive_takeout, importe les nouveaux exports Gemini (Takeout) en quarantaine."""

from modules.drive import source


def recevoir(evenement, donnees, contexte):
    if evenement != "drive_takeout":
        return None
    contexte = contexte or {}
    d = source.DriveReel(contexte.get("racine")) if contexte.get("mode") == "REEL" else source.DriveFactice(donnees.get("dossier", "."))
    return {"imports": source.importer_nouveaux(d, contexte.get("racine"))}
