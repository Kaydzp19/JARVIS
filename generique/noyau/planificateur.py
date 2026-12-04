"""
Planificateur générique (jumeau JS : interface/js/noyau/planificateur.js).

Il remplit SEULEMENT les blocs du calendrier choisi (calendrier « cible »), lit les autres calendriers en lecture
seule (ce sont des moments occupés), respecte les séances déplacées à la main (« manuel ») et prévient en une ligne
quand il réorganise. Règles : durée, fréquence par semaine, jours permis, priorité, charge maximale par jour.
Heures écrites « AAAA-MM-JJTHH:MM » ; aucun fuseau (heure locale).
"""

import re
from datetime import date, datetime, timedelta

JOURS = ["lun", "mar", "mer", "jeu", "ven", "sam", "dim"]
PAS = 15


def _dt(s):
    return datetime.strptime(s, "%Y-%m-%dT%H:%M")


def _txt(d):
    return d.strftime("%Y-%m-%dT%H:%M")


def lire_ics(texte):
    """Événements [{debut, fin, titre}] d'un fichier calendrier (ICS). Les journées entières occupent 00:00 → 24:00."""
    evs, cur = [], None
    lignes = re.sub(r"\r?\n[ \t]", "", texte or "").splitlines()
    for l in lignes:
        l = l.strip()
        if l == "BEGIN:VEVENT":
            cur = {"titre": ""}
        elif l == "END:VEVENT" and cur is not None:
            if "debut" in cur:
                cur.setdefault("fin", _txt(_dt(cur["debut"]) + timedelta(hours=1)))
                evs.append(cur)
            cur = None
        elif cur is not None and ":" in l:
            cle, val = l.split(":", 1)
            nom = cle.split(";")[0].upper()
            if nom in ("DTSTART", "DTEND"):
                m = re.match(r"(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?", val)
                if not m:
                    continue
                y, mo, d, h, mi = m.groups()
                s = f"{y}-{mo}-{d}T{h or '00'}:{mi or '00'}"
                if nom == "DTEND" and h is None:
                    s = _txt(_dt(f"{y}-{mo}-{d}T00:00"))
                cur["debut" if nom == "DTSTART" else "fin"] = s
            elif nom == "SUMMARY":
                cur["titre"] = val.replace("\\,", ",").replace("\\n", " ")
    return sorted(evs, key=lambda e: (e["debut"], e["fin"]))


def _chevauche(a0, a1, b0, b1):
    return a0 < b1 and b0 < a1


def planifier(regles, blocs, occupes, semaine, manuels=()):
    """
    Séances de la semaine qui commence le jour « semaine » (AAAA-MM-JJ, un lundi de préférence).
    regles : [{id, nom, duree, frequence, jours, priorite, charge_max}] ; blocs : événements du calendrier cible ;
    occupes : événements des autres calendriers (lecture seule) ; manuels : séances déplacées à la main (gardées).
    Renvoie la liste triée des séances [{regle, titre, debut, fin, manuel}].
    """
    d0 = datetime.strptime(semaine, "%Y-%m-%d")
    d1 = d0 + timedelta(days=7)
    blocs = [b for b in blocs if d0 <= _dt(b["debut"]) < d1]
    plan = [dict(m, manuel=True) for m in manuels]
    pris = [(m["debut"], m["fin"]) for m in plan] + [(o["debut"], o["fin"]) for o in occupes]
    for r in sorted(regles, key=lambda r: (r.get("priorite", 2), r["nom"], r["id"])):
        deja = [s for s in plan if s["regle"] == r["id"]]
        reste = r["frequence"] - len(deja)
        jours_utilises = {s["debut"][:10] for s in deja}
        for b in blocs:
            if reste <= 0:
                break
            jour = b["debut"][:10]
            if JOURS[_dt(b["debut"]).weekday()] not in r["jours"] or jour in jours_utilises:
                continue
            charge = sum((_dt(s["fin"]) - _dt(s["debut"])).seconds // 60 for s in plan if s["debut"][:10] == jour)
            if charge + r["duree"] > r.get("charge_max", 10_000):
                continue
            t, fin_bloc = _dt(b["debut"]), _dt(b["fin"])
            while t + timedelta(minutes=r["duree"]) <= fin_bloc:
                a0, a1 = _txt(t), _txt(t + timedelta(minutes=r["duree"]))
                if not any(_chevauche(a0, a1, p0, p1) for p0, p1 in pris):
                    plan.append({"regle": r["id"], "titre": r["nom"], "debut": a0, "fin": a1, "manuel": False})
                    pris.append((a0, a1))
                    jours_utilises.add(jour)
                    reste -= 1
                    break
                t += timedelta(minutes=PAS)
    return sorted(plan, key=lambda s: (s["debut"], s["regle"]))


def comparer(ancien, nouveau):
    """Ce qui a changé entre deux plans : {deplacees, ajoutees, retirees} (pour prévenir en une ligne)."""
    def cle(s):
        return (s["regle"], s["debut"])
    a, n = {cle(s) for s in ancien}, {cle(s) for s in nouveau}
    par_regle_a, par_regle_n = {}, {}
    for s in ancien:
        par_regle_a[s["regle"]] = par_regle_a.get(s["regle"], 0) + 1
    for s in nouveau:
        par_regle_n[s["regle"]] = par_regle_n.get(s["regle"], 0) + 1
    disparues, apparues = len(a - n), len(n - a)
    deplacees = sum(min(par_regle_a.get(r, 0), par_regle_n.get(r, 0)) for r in set(par_regle_a) | set(par_regle_n))
    deplacees = min(deplacees, disparues, apparues)
    return {"deplacees": deplacees, "ajoutees": apparues - deplacees, "retirees": disparues - deplacees}


def lundi(jour):
    d = date.fromisoformat(jour)
    return (d - timedelta(days=d.weekday())).isoformat()
