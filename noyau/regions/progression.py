"""
PROGRESSION (jumeau : demo/moteur/progression.js) — V3, lot 5 : les trois vues ensemble.

1. MAÎTRISE par matière et par chapitre : « à revoir » / « en cours » / « maîtrisé », calculée à partir des séances
   (ressenti), des questions (bonnes réponses), des corrections de copies et de la répétition espacée ; les faits récents
   comptent plus (demi-vie de 14 jours).
2. COURBES de notes dans le temps par matière, avec la moyenne et la tendance (points par mois).
3. PRÉDICTION avant chaque contrôle : « prêt à X % pour <date> » — une ESTIMATION, jamais une promesse, avec sa méthode
   en une phrase, ce qui reste à faire et les séances prévues qui y contribuent. Une ligne dans le briefing.
Les notes sont SENSIBLES : la notification ne contient qu'un nombre, sans matière (ligne_notification).
"""

from noyau.regions.planif import jour_num

PROGRESSION = {"demi_vie_jours": 14.0, "seuil_maitrise": 0.8, "seuil_en_cours": 0.5, "maitrise_inconnue": 0.35, "gain_seance": 0.2,
               "plafond": 0.95, "stable": 0.3}
RESSENTI = {"facile": 0.85, "correct": 0.65, "difficile": 0.35}
METHODE = ("Estimation : la maîtrise des chapitres du contrôle (vos séances, questions et copies, les plus récentes comptent plus), "
           "plus ce que les séances déjà prévues devraient apporter. Ce n'est pas une promesse.")


def _r(r):
    return dict(PROGRESSION, **(r or {}))


def arrondi(x, n=2):
    p = 10 ** n
    return int(x * p + (0.5 if x >= 0 else -0.5)) / p


def statut(m, r=None):
    r = _r(r)
    if m is None:
        return "pas commencé"
    return "maîtrisé" if m >= r["seuil_maitrise"] else "en cours" if m >= r["seuil_en_cours"] else "à revoir"


def _faits(historique):
    """Chaque trace devient (matière, chapitre, date, valeur entre 0 et 1)."""
    res = []
    for h in historique or []:
        if not h.get("fait", True):
            continue
        valeurs = []
        if h.get("ressenti") in RESSENTI:
            valeurs.append(RESSENTI[h["ressenti"]])
        if h.get("quiz") and h["quiz"][1]:
            valeurs.append(h["quiz"][0] / h["quiz"][1])
        if h.get("copie_sur_20") is not None:
            valeurs.append(h["copie_sur_20"] / 20.0)
        if h.get("repetition"):                              # répétition espacée réussie : nombre de rappels réussis d'affilée
            valeurs.append(min(1.0, 0.5 + 0.15 * h["repetition"]))
        if valeurs:
            res.append((h["matiere"], h["chapitre"], h["date"], sum(valeurs) / len(valeurs)))
    return sorted(res, key=lambda x: (x[0], x[1], x[2]))


def maitrise(historique, chapitres, jour, r=None):
    """{matière: {"chapitres": {chapitre: {maitrise, statut}}, "maitrise": moyenne, "statut": …}}."""
    r = _r(r)
    n0 = jour_num(jour)
    poids, somme = {}, {}
    for m, c, d, v in _faits(historique):
        age = max(0, n0 - jour_num(d))
        w = 0.5 ** (age / r["demi_vie_jours"])
        poids[(m, c)] = poids.get((m, c), 0.0) + w
        somme[(m, c)] = somme.get((m, c), 0.0) + w * v
    res = {}
    for m in sorted(chapitres):
        cs = {}
        for c in chapitres[m]:
            x = arrondi(somme[(m, c)] / poids[(m, c)]) if (m, c) in poids else None
            cs[c] = {"maitrise": x, "statut": statut(x, r)}
        connus = [v["maitrise"] for v in cs.values() if v["maitrise"] is not None]
        moy = arrondi(sum(connus) / len(connus)) if connus else None
        res[m] = {"chapitres": cs, "maitrise": moy, "statut": statut(moy, r),
                  "compte": {s: sum(1 for v in cs.values() if v["statut"] == s) for s in ("à revoir", "en cours", "maîtrisé", "pas commencé")}}
    return res


def courbes(pronote):
    """Par matière : points (date, note sur 20), moyenne pondérée, tendance en points par mois et en mots."""
    noms = pronote.get("noms_matieres") or {}
    par = {}
    for n in sorted(pronote.get("notes", []), key=lambda x: (x["matiere"], x["date"])):
        par.setdefault(n["matiere"], []).append(n)
    res = {}
    for code in sorted(par):
        pts = [{"date": n["date"], "note": arrondi(n["note"] * 20.0 / n.get("sur", 20)), "coefficient": n.get("coefficient", 1)} for n in par[code]]
        moy = arrondi(sum(p["note"] * p["coefficient"] for p in pts) / sum(p["coefficient"] for p in pts))
        pente = 0.0
        if len(pts) >= 2:
            xs = [(jour_num(p["date"]) - jour_num(pts[0]["date"])) / 30.0 for p in pts]
            ys = [p["note"] for p in pts]
            mx, my = sum(xs) / len(xs), sum(ys) / len(ys)
            den = sum((x - mx) ** 2 for x in xs)
            pente = arrondi(sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / den) if den else 0.0
        res[noms.get(code, code)] = {"points": pts, "moyenne": moy, "pente_par_mois": pente,
                                    "tendance": "stable" if abs(pente) < PROGRESSION["stable"] else "en hausse" if pente > 0 else "en baisse"}
    return res


def predictions(pronote, carte_maitrise, seances_prevues, jour, r=None):
    """Avant chaque contrôle à venir : prêt à X % (estimation), ce qui reste à faire, les séances prévues qui y contribuent."""
    r = _r(r)
    noms = pronote.get("noms_matieres") or {}
    res = []
    for e in sorted(pronote.get("evaluations", []), key=lambda x: (x["date"], x["id"])):
        d = jour_num(e["date"]) - jour_num(jour)
        if d < 0:
            continue
        m = noms.get(e["matiere"], e["matiere"])
        chap = e.get("chapitres") or []
        mc = (carte_maitrise.get(m) or {}).get("chapitres", {})
        valeurs = {c: (mc.get(c) or {}).get("maitrise") for c in chap}
        base = sum(r["maitrise_inconnue"] if v is None else v for v in valeurs.values()) / len(valeurs) if valeurs else r["maitrise_inconnue"]
        contrib = [s for s in seances_prevues if s["matiere"] == m and s.get("chapitre") in chap and s["debut"][:10] < e["date"]]
        pret = min(r["plafond"], 1.0 - (1.0 - base) * (1.0 - r["gain_seance"]) ** len(contrib))   # chaque séance réduit l'écart restant
        manque = sorted((c for c in chap if (valeurs[c] or 0) < r["seuil_maitrise"]), key=lambda c: (valeurs[c] or 0, c))
        a_faire = [f"Revoir « {c} » ({'jamais travaillé' if valeurs[c] is None else statut(valeurs[c], r)})" for c in manque]
        besoin, x = 0, pret
        while x < r["seuil_maitrise"] and besoin < 10:
            besoin += 1
            x = 1.0 - (1.0 - x) * (1.0 - r["gain_seance"])
        if besoin:
            a_faire.append(f"Encore {besoin} séance(s) pour viser {int(r['seuil_maitrise'] * 100)} %")
        res.append({"matiere": m, "date": e["date"], "dans_jours": d, "libelle": e.get("libelle", "Contrôle"), "chapitres": chap,
                    "pret": int(pret * 100 + 0.5), "a_faire": a_faire, "seances": [{"debut": s["debut"], "chapitre": s["chapitre"]} for s in contrib],
                    "methode": METHODE})
    return res


def ligne_briefing(liste):
    """Une ligne pour le briefing du matin (local) : le prochain contrôle."""
    if not liste:
        return None
    p = liste[0]
    quand = "aujourd'hui" if p["dans_jours"] == 0 else "demain" if p["dans_jours"] == 1 else f"dans {p['dans_jours']} jours"
    m = p["matiere"] if p["matiere"].isupper() else p["matiere"][0].lower() + p["matiere"][1:]
    de = "d'" if m[:1].lower() in "aeiouyéèêàâîïôûh" else "de "
    return f"Contrôle {de}{m} {quand} : prêt à {p['pret']} % (estimation)."


def ligne_notification(liste):
    """Notification : un nombre seulement, jamais la matière ni une note (données sensibles)."""
    return None if not liste else f"Préparation du prochain contrôle : {liste[0]['pret']} % (estimation)."
