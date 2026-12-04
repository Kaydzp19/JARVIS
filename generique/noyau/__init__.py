"""Noyau de JARVIS générique : logique pure, testée, sans texte affiché (tout est dans i18n/)."""

import math


def arrondi(x, n=0):
    """Arrondi « au plus proche, moitié vers le haut », identique en JavaScript (Math.round)."""
    f = 10 ** n
    r = math.floor(x * f + 0.5) / f
    return int(r) if n == 0 else r
