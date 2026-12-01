"""
PRÉDICTION DES CONTRÔLES avant leur annonce (décision 27) — pur ; jumeau : demo/projets/revisions/moteur/prediction.js.

Quatre signaux par matière :
  1. fin de chapitre : un chapitre fini (ou qui finit bientôt) et pas encore interrogé → contrôle « délai habituel » après ;
  2. appuis du prof dans les cours enregistrés (« ça tombera », « à savoir ») : renforcent le signal 1 ;
  3. annonces Pronote : quasi certain ;
  4. rythme des notes : un contrôle toutes les N semaines → le suivant N semaines après le dernier.
Les HABITUDES de chaque prof (délai après une fin de chapitre, part des chapitres interrogés, rythme et régularité)
sont apprises sur les contrôles passés, puis ajustées par la vérification avec Pronote (apprendre).
Sortie : une frise de 4 semaines par matière (probabilité par semaine) ; au-dessus du seuil (0,5) dans les 14 jours,
des séances préparées à 75 % de charge, annoncées en UNE ligne avec « Annuler ». C'est une ESTIMATION, jamais une promesse.
"""

import math
from noyau.regions.dates import iso_jour, jour_num

PREDICTION = {"horizon_semaines": 4, "seuil": 0.5, "fenetre_preparation": 14, "charge": 0.75, "p_annonce": 0.97,
              "poids_fin": 0.75, "poids_rythme": 0.75, "bonus_appuis": 0.2, "seuil_appuis": 2, "voisins": 0.25,
              "delai_defaut": 7, "intervalle_defaut": 21, "taux_defaut": 0.5, "delai_max": 14}
METHODE = ("Estimation à partir de quatre indices : fin de chapitre, insistance du prof dans tes cours, annonces Pronote et rythme "
           "des contrôles passés ; les habitudes de chaque prof sont apprises et vérifiées avec Pronote. Ce n'est pas une promesse.")


def reglages(r=None):
    return dict(PREDICTION, **(r or {}))


def r4(x):
    return math.floor(x * 10000 + 0.5) / 10000


def mediane(xs):
    s = sorted(xs)
    return s[(len(s) - 1) // 2] if s else None


def ou(a, b):
    """Deux indices indépendants : 1 − (1 − a)(1 − b)."""
    return 1 - (1 - a) * (1 - b)


def habitudes(m, jour, r=None):
    """Ce que fait CE prof : délai après une fin de chapitre, part des chapitres interrogés, rythme et régularité."""
    r = reglages(r)
    j = jour_num(jour)
    tests = sorted(jour_num(c["date"]) for c in m["controles"] if jour_num(c["date"]) < j)
    finis = [c for c in m["chapitres"] if c.get("fin") and jour_num(c["fin"]) <= j - r["delai_max"]]
    delais, suivis = [], 0
    for c in finis:
        apres = [t - jour_num(c["fin"]) for t in tests if 0 <= t - jour_num(c["fin"]) <= r["delai_max"]]
        if apres:
            suivis += 1
            delais.append(min(apres))
    ecarts = [b - a for a, b in zip(tests, tests[1:])]
    med = mediane(ecarts)
    regularite = 0.0 if not ecarts else 0.3 if len(ecarts) == 1 else max(0.0, 1 - (max(ecarts) - min(ecarts)) / med)
    return {"delai": mediane(delais) if delais else r["delai_defaut"], "taux_fin": r4(suivis / len(finis)) if finis else r["taux_defaut"],
            "intervalle": med or r["intervalle_defaut"], "regularite": r4(regularite), "dernier": iso_jour(tests[-1]) if tests else None,
            "poids_fin": r["poids_fin"], "poids_rythme": r["poids_rythme"]}


def _semaine(j0, j):
    k = (j - j0) // 7
    return k


def predire(nom, m, jour, hab=None, r=None):
    """La frise de 4 semaines d'une matière : probabilité d'un contrôle chaque semaine, avec la part de chaque indice."""
    r = reglages(r)
    hab = hab or habitudes(m, jour, r)
    j0, n = jour_num(jour), r["horizon_semaines"]
    pa, pf, pr = [0.0] * n, [0.0] * n, [0.0] * n
    attendus = []

    def poser(tab, jx, force):
        k = _semaine(j0, jx)
        for kk, part in ((k, 1.0), (k - 1, r["voisins"]), (k + 1, r["voisins"])):
            if 0 <= kk < n:
                tab[kk] = ou(tab[kk], force * part)

    for a in m.get("annonces", []):
        ja = jour_num(a["date"])
        if 0 <= ja - j0 < 7 * n:
            pa[_semaine(j0, ja)] = ou(pa[_semaine(j0, ja)], r["p_annonce"])
            attendus.append((r["p_annonce"], a["date"], "annonce Pronote"))
    interroges = {ch for c in m["controles"] for ch in c["chapitres"]}
    for c in m["chapitres"]:
        fin = c.get("fin") or c.get("fin_prevue")
        if not fin or c["nom"] in interroges:
            continue
        jx = jour_num(fin) + hab["delai"]
        if jx < j0:
            continue
        force = hab["taux_fin"] * hab["poids_fin"] * (1 + (r["bonus_appuis"] if m.get("appuis", {}).get(c["nom"], 0) >= r["seuil_appuis"] else 0))
        force = min(force, 0.95)
        poser(pf, jx, force)
        attendus.append((force, iso_jour(jx), f"fin du chapitre « {c['nom']} »"))
    if hab["dernier"]:
        jx = jour_num(hab["dernier"]) + hab["intervalle"]
        while jx < j0:
            jx += hab["intervalle"]
        force = hab["regularite"] * hab["poids_rythme"]
        while jx - j0 < 7 * n and force > 0:
            poser(pr, jx, force)
            attendus.append((force, iso_jour(jx), f"rythme : un contrôle toutes les {hab['intervalle'] // 7} semaines"))
            jx += hab["intervalle"]
    semaines = [{"debut": iso_jour(j0 + 7 * k), "p": r4(ou(ou(pa[k], pf[k]), pr[k])),
                 "indices": {"annonce": r4(pa[k]), "fin_de_chapitre": r4(pf[k]), "rythme": r4(pr[k])}} for k in range(n)]
    meilleur = max(attendus, key=lambda x: (x[0], -jour_num(x[1]))) if attendus else None
    return {"matiere": nom, "semaines": semaines, "habitudes": hab, "probabilite": max(s["p"] for s in semaines),
            "date_probable": meilleur[1] if meilleur else None, "raison": meilleur[2] if meilleur else "aucun indice"}


def predire_tout(donnees, jour=None, habitudes_apprises=None, r=None):
    jour = jour or donnees["aujourd_hui"]
    hab = habitudes_apprises or {}
    res = []
    for nom in sorted(donnees["matieres"]):
        m = donnees["matieres"][nom]
        h = dict(habitudes(m, jour, r), **{k: v for k, v in hab.get(nom, {}).items() if k in ("poids_fin", "poids_rythme")})
        res.append(predire(nom, m, jour, h, r))
    return res


def jj(iso):
    return f"{iso[8:10]}/{iso[5:7]}"


def seances_a_preparer(predictions, jour, r=None):
    """Au-dessus du seuil dans les 14 jours : séances préparées (charge 75 %), en UNE ligne, avec « Annuler »."""
    r = reglages(r)
    res = []
    for p in predictions:
        for s in p["semaines"]:
            if s["p"] >= r["seuil"] and jour_num(s["debut"]) - jour_num(jour) < r["fenetre_preparation"]:
                res.append({"matiere": p["matiere"], "semaine": s["debut"], "p": s["p"], "charge": r["charge"], "annulable": True,
                            "ligne": f"Contrôle probable en {p['matiere']} la semaine du {jj(s['debut'])} ({int(s['p'] * 100 + 0.5)} %) : "
                                     f"séances préparées à {int(r['charge'] * 100)} %. Annuler ?"})
                break
    return res


def verite_semaines(donnees, jour=None, r=None):
    """La vérité (contrôles réels) par semaine : 1 s'il y a eu un contrôle, sinon 0. Ne sert qu'à mesurer."""
    r = reglages(r)
    j0 = jour_num(jour or donnees["aujourd_hui"])
    res = {}
    for nom, m in sorted(donnees["matieres"].items()):
        v = [0] * r["horizon_semaines"]
        for d in m.get("verite", []):
            k = (jour_num(d) - j0) // 7
            if 0 <= k < r["horizon_semaines"]:
                v[k] = 1
        res[nom] = v
    return res


def brier(predictions, verite):
    """Score de Brier (0 = parfait ; plus petit = mieux) sur toutes les semaines de toutes les matières."""
    paires = [(s["p"], verite[p["matiere"]][k]) for p in predictions for k, s in enumerate(p["semaines"])]
    return r4(sum((a - b) ** 2 for a, b in paires) / len(paires)) if paires else 0.0


def brier_reference(verite):
    """Le score d'une prédiction « naïve » qui donne à chaque semaine la fréquence moyenne des contrôles."""
    v = [x for l in verite.values() for x in l]
    f = sum(v) / len(v) if v else 0.0
    return r4(sum((f - x) ** 2 for x in v) / len(v)) if v else 0.0


def verifier(predictions, verite, r=None):
    """Vérification avec Pronote : par matière, les semaines prévues (≥ seuil) et les contrôles réels."""
    r = reglages(r)
    res = []
    for p in predictions:
        v = verite[p["matiere"]]
        prevues = [k for k, s in enumerate(p["semaines"]) if s["p"] >= r["seuil"]]
        reels = [k for k, x in enumerate(v) if x]
        res.append({"matiere": p["matiere"], "justes": len(set(prevues) & set(reels)), "fausses_alertes": len(set(prevues) - set(reels)),
                    "manques": len(set(reels) - set(prevues))})
    return res


def apprendre(habitudes_apprises, predictions, verite, r=None):
    """Apprentissage des habitudes : un indice qui avait raison gagne du poids, un indice qui a sonné à tort en perd."""
    r = reglages(r)
    res = {k: dict(v) for k, v in (habitudes_apprises or {}).items()}
    for p in predictions:
        h = res.setdefault(p["matiere"], {"poids_fin": p["habitudes"]["poids_fin"], "poids_rythme": p["habitudes"]["poids_rythme"]})
        for k, s in enumerate(p["semaines"]):
            y = verite[p["matiere"]][k]
            for indice, cle in (("fin_de_chapitre", "poids_fin"), ("rythme", "poids_rythme")):
                if s["indices"][indice] >= r["seuil"] / 2:
                    h[cle] = r4(min(0.95, h[cle] * 1.1) if y else max(0.05, h[cle] * 0.8))
    return res
