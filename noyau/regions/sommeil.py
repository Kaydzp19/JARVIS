"""
Sommeil et bus iCloud (jumeau : demo/moteur/sommeil.js).

L'iPhone (Raccourcis, déclencheurs du mode Sommeil) dépose de petits fichiers JSON dans un dossier iCloud « bus » :
    {"type": "coucher" | "reveil" | "sortie_sommeil", "quand": "AAAA-MM-JJTHH:MM"}
Le PC les lit (même s'il dormait) et en déduit : en sommeil ou non, l'heure de coucher et de réveil habituelles,
la fenêtre du rêve (00 h 00 → au plus tard 05 h 45 et jamais après le réveil probable), l'heure de réveil du PC,
les créneaux de sommeil interdits au planificateur, et le silence des notifications.
"""

TYPES = ("coucher", "reveil", "sortie_sommeil")
SOMMEIL = {"jours_historique": 14, "fin_reve_max": "05:45", "marge_reveil_min": 15, "reveil_pc_avant_min": 5,
           "coucher_defaut": "23:00", "reveil_defaut": "07:00"}


def _r(s):
    return dict(SOMMEIL, **(s or {}))


def lire_marqueur(d):
    if not isinstance(d, dict) or d.get("type") not in TYPES or not isinstance(d.get("quand"), str) or len(d["quand"]) < 16:
        return None
    return {"type": d["type"], "quand": d["quand"][:16]}


def en_sommeil(marqueurs):
    """Vrai si le dernier marqueur est un « coucher »."""
    m = sorted((x for x in marqueurs if x), key=lambda x: x["quand"])
    return bool(m) and m[-1]["type"] == "coucher"


def _minutes(hhmm):
    return int(hhmm[0:2]) * 60 + int(hhmm[3:5])


def _hhmm(m):
    m %= 1440
    return f"{m // 60:02d}:{m % 60:02d}"


def _mediane(valeurs):
    v = sorted(valeurs)
    return v[len(v) // 2] if v else None


def habitudes(marqueurs, r=None):
    """Heure de coucher et de réveil habituelles (médianes des derniers jours)."""
    r = _r(r)
    m = sorted((x for x in marqueurs if x), key=lambda x: x["quand"])
    couchers = [_minutes(x["quand"][11:16]) for x in m if x["type"] == "coucher"][-r["jours_historique"]:]
    reveils = [_minutes(x["quand"][11:16]) for x in m if x["type"] in ("reveil", "sortie_sommeil")][-r["jours_historique"]:]
    # un coucher après minuit compte comme « tard » : on décale avant la médiane
    c = _mediane([x if x >= 12 * 60 else x + 1440 for x in couchers])
    return {"coucher": _hhmm(c) if c is not None else r["coucher_defaut"],
            "reveil": _hhmm(_mediane(reveils)) if reveils else r["reveil_defaut"]}


def fenetre_reve(marqueurs, r=None):
    """La fenêtre du rêve et l'heure de réveil du PC (RTC), recalculées chaque jour."""
    r = _r(r)
    h = habitudes(marqueurs, r)
    c = _minutes(h["coucher"])
    debut = 0 if c >= 12 * 60 else c + 30                         # minuit, ou 30 min après un coucher tardif
    fin = min(_minutes(r["fin_reve_max"]), _minutes(h["reveil"]) - r["marge_reveil_min"])
    return {"debut": _hhmm(debut), "fin": _hhmm(max(debut + 30, fin)), "reveil_pc": _hhmm(debut - r["reveil_pc_avant_min"]),
            "coucher_habituel": h["coucher"], "reveil_habituel": h["reveil"]}


def creneaux_sommeil(marqueurs, jours, r=None):
    """Les nuits à venir, bloquées pour le planificateur : [[début, fin]] (coucher habituel → réveil habituel)."""
    from noyau.regions.planif import iso_jour, jour_num
    h = habitudes(marqueurs, r)
    res = []
    for j in jours:
        n = jour_num(j)
        c = _minutes(h["coucher"])
        debut = f"{iso_jour(n if c >= 12 * 60 else n + 1)}T{h['coucher']}"
        res.append([debut, f"{iso_jour(n + 1)}T{h['reveil']}"])
    return res


def notifier_maintenant(niveau, marqueurs):
    """Pendant le mode Sommeil : rien n'est envoyé (tout attend le réveil), même « urgent »."""
    return not en_sommeil(marqueurs)
