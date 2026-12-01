"""Dates en nombres entiers (jours depuis 1970, minutes), mêmes calculs en JS (demo/moteur/dates.js). Générique."""


def jour_num(iso):
    """Nombre de jours depuis le 01/01/1970 (calendrier civil, sans fuseau)."""
    y, m, d = int(iso[0:4]), int(iso[5:7]), int(iso[8:10])
    y -= 1 if m <= 2 else 0
    era = (y if y >= 0 else y - 399) // 400
    yoe = y - era * 400
    doy = (153 * (m + (-3 if m > 2 else 9)) + 2) // 5 + d - 1
    doe = yoe * 365 + yoe // 4 - yoe // 100 + doy
    return era * 146097 + doe - 719468


def iso_jour(n):
    z = n + 719468
    era = (z if z >= 0 else z - 146096) // 146097
    doe = z - era * 146097
    yoe = (doe - doe // 1460 + doe // 36524 - doe // 146096) // 365
    y = yoe + era * 400
    doy = doe - (365 * yoe + yoe // 4 - yoe // 100)
    mp = (5 * doy + 2) // 153
    d = doy - (153 * mp + 2) // 5 + 1
    m = mp + (3 if mp < 10 else -9)
    return f"{y + (1 if m <= 2 else 0):04d}-{m:02d}-{d:02d}"


def jour_semaine(n):
    """0 = lundi … 6 = dimanche."""
    return (n + 3) % 7


def mn(hhmm):
    return int(hhmm[0:2]) * 60 + int(hhmm[3:5])


def hhmm(m):
    return f"{m // 60:02d}:{m % 60:02d}"


def instant(iso):
    """(jour, minutes) d'un « AAAA-MM-JJTHH:MM »."""
    return jour_num(iso[:10]), mn(iso[11:16]) if len(iso) > 10 else 0


def absolu(iso):
    j, m = instant(iso)
    return j * 1440 + m
