"""Connecteur « calendrier (.ics) » : lit un fichier de calendrier exporté. 100 % local, aucun réseau."""
from noyau.planificateur import lire_ics


def lire(contenu, reglages=None):
    """Renvoie la liste des évènements {debut, fin, titre} (heures « AAAA-MM-JJTHH:MM »)."""
    return lire_ics(contenu or "")
