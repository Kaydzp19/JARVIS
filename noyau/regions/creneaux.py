"""
CRÉNEAUX de révision (jumeau : demo/moteur/creneaux.js) — V3, lot 4.

L'élève a DÉJÀ un calendrier de révisions (son nom est un réglage, choisi au premier lancement). JARVIS :
1. lit ses créneaux (lecture seule pour tous les autres calendriers) ;
2. remplit CHAQUE créneau avec une matière, un chapitre et le lien vers la séance, en GARDANT l'heure du créneau ;
3. n'écrit QUE dans ces événements-là (jamais de création, jamais de suppression), avec un titre neutre
   « Révision : <Matière> » et aucune note ni donnée sensible ; le titre et la description d'origine sont gardés
   pour tout annuler en un clic ;
4. réorganise seul quand quelque chose change (contrôle déplacé, mauvaise note, créneau qui saute) et le dit en UNE ligne.

Entrées : notes et moyennes (faiblesse = plus de temps), dates des contrôles (montée en charge, repos le lendemain),
créneaux libres, sommeil, forme du jour, profil de chaque matière (poids, séances par semaine, durée, difficulté).
Limites : 1 h en semaine, 3 h le week-end (× forme), jamais pendant le sommeil. Coefficients : réglage, désactivé par défaut.
« Ce qui rapporte le plus » = faiblesse du chapitre × proximité du contrôle × faiblesse de la matière × poids.
"""

from noyau.regions.planif import absolu, hhmm, iso_jour, jour_num, jour_semaine, lien_obsidian, minutes_max, mn, reglages_planif

CRENEAUX = {"calendrier_revisions": "Révisions", "repli_calendrier_dedie": False, "cible": 14.0, "duree_min": 20, "horizon_jours": 14,
            "coefficients": False, "base_sans_controle": 0.12, "stabilite": 0.7, "decroissance": 0.45}
MAITRISE = {"facile": 0.8, "correct": 0.6, "difficile": 0.3}
MAITRISE_INCONNUE = 0.45
JOURS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"]


def _r(r):
    return dict(CRENEAUX, **(r or {}))


def borner(x, a=0.0, b=1.0):
    return a if x < a else b if x > b else x


def arrondi(x, n=4):
    p = 10 ** n
    return int(x * p + (0.5 if x >= 0 else -0.5)) / p


def nom_matiere(pronote, code):
    return (pronote.get("noms_matieres") or {}).get(code, code)


def moyennes(pronote):
    """{code: moyenne pondérée sur 20}."""
    s, c = {}, {}
    for n in sorted(pronote.get("notes", []), key=lambda x: (x["matiere"], x["date"])):
        v = n["note"] * 20.0 / n.get("sur", 20)
        s[n["matiere"]] = s.get(n["matiere"], 0.0) + v * n.get("coefficient", 1)
        c[n["matiere"]] = c.get(n["matiere"], 0.0) + n.get("coefficient", 1)
    return {k: arrondi(s[k] / c[k], 2) for k in sorted(s)}


def profils_matieres(pronote, profils, r=None):
    r = _r(r)
    moy = moyennes(pronote)
    coefs = pronote.get("coefficients") or {}
    cmax = max(list(coefs.values()) + [1])
    res = {}
    for code in pronote.get("matieres", []):
        nom = nom_matiere(pronote, code)
        p = dict({"poids": 1.0, "seances_semaine": 2, "duree": 45, "difficulte": "moyenne"}, **((profils or {}).get(nom) or {}))
        m = moy.get(code)
        faiblesse = 0.5 if m is None else 0.15 + 0.85 * borner((r["cible"] - m) / (r["cible"] / 2))
        if p["difficulte"] == "difficile":
            faiblesse = min(1.0, faiblesse + 0.1)
        elif p["difficulte"] == "facile":
            faiblesse = max(0.05, faiblesse - 0.1)
        if r["coefficients"]:
            faiblesse *= 0.5 + 0.5 * coefs.get(code, 1) / cmax
        res[nom] = dict(p, code=code, moyenne=m, faiblesse=arrondi(faiblesse))
    return res


def maitrise_chapitre(historique, matiere, chapitre):
    """La dernière impression connue sur ce chapitre (séances), sinon « inconnue »."""
    h = [x for x in historique or [] if x.get("matiere") == matiere and x.get("chapitre") == chapitre and x.get("fait")]
    if not h:
        return MAITRISE_INCONNUE
    dernier = sorted(h, key=lambda x: x.get("date", ""))[-1]
    return MAITRISE.get(dernier.get("ressenti"), MAITRISE_INCONNUE)


def proximite(dans_jours, r=None):
    r = _r(r)
    if dans_jours is None:
        return r["base_sans_controle"]
    if dans_jours <= 0:                                   # le jour du contrôle et après : la préparation est finie
        return 0.0
    return 1.0 / (1.0 + max(0, dans_jours - 1) / 3.0)


def besoins(pronote, profils, historique, jour, r=None):
    """Ce qui rapporte le plus, du plus utile au moins utile : [{matiere, chapitre, score, controle, raison}]."""
    r = _r(r)
    pm = profils_matieres(pronote, profils, r)
    n0 = jour_num(jour)
    controles = {}
    for e in sorted(pronote.get("evaluations", []), key=lambda x: (x["date"], x["id"])):
        d = jour_num(e["date"]) - n0
        if 0 <= d <= r["horizon_jours"]:
            for c in e.get("chapitres") or []:
                controles.setdefault((nom_matiere(pronote, e["matiere"]), c), (d, e["date"]))
    res = []
    for nom in sorted(pm):
        p = pm[nom]
        chapitres = list((pronote.get("chapitres") or {}).get(nom, []))
        for (m, c) in sorted(controles):
            if m == nom and c not in chapitres:
                chapitres.append(c)
        for c in chapitres:
            ctrl = controles.get((nom, c))
            maitrise = maitrise_chapitre(historique, nom, c)
            prox = proximite(ctrl[0] if ctrl else None, r)
            score = p["faiblesse"] * (1.0 - maitrise) * prox * p["poids"]
            morceaux = []
            if ctrl:
                morceaux.append("contrôle " + ("aujourd'hui" if ctrl[0] == 0 else "demain" if ctrl[0] == 1 else f"dans {ctrl[0]} jours"))
            if p["moyenne"] is not None and p["moyenne"] < r["cible"]:
                morceaux.append(f"moyenne {str(p['moyenne']).replace('.', ',')} à remonter")
            morceaux.append("chapitre jamais révisé" if maitrise == MAITRISE_INCONNUE else f"dernière séance jugée « {_ressenti(maitrise)} »")
            res.append({"matiere": nom, "chapitre": c, "score": arrondi(score), "base": arrondi(p["faiblesse"] * (1.0 - maitrise) * p["poids"]),
                        "controle": ctrl[1] if ctrl else None, "raison": " ; ".join(morceaux)})
    return sorted(res, key=lambda x: (-x["score"], x["matiere"], x["chapitre"]))


def _ressenti(m):
    return next((k for k, v in MAITRISE.items() if v == m), "?")


def creneaux_revision(evenements, nom_calendrier, maintenant, sommeil=(), r=None):
    """Les créneaux à venir du calendrier de révisions de l'élève (hors sommeil, hors journées entières)."""
    r = _r(r)
    t0, fin = absolu(maintenant), (jour_num(maintenant[:10]) + r["horizon_jours"]) * 1440
    res = []
    for e in evenements:
        if e.get("calendrier_nom") != nom_calendrier or e.get("journee") or absolu(e["debut"]) < t0 or absolu(e["debut"]) >= fin:
            continue
        if any(absolu(e["debut"]) < absolu(b) and absolu(a) < absolu(e["fin"]) for a, b in sommeil):
            continue
        res.append(e)
    return sorted(res, key=lambda e: (e["debut"], e["uid"]))


def seance_utile(matiere, chapitre, duree):
    """Objectif clair, 3 parties au plus : explication simple, rappel actif (questions), exercices ; durées réalistes."""
    if duree < 30:
        parts = [("Explication simple", 0.4), ("Rappel actif : questions sans regarder le cours", 0.6)]
    else:
        parts = [("Explication simple", 0.3), ("Rappel actif : questions sans regarder le cours", 0.3), ("Exercices", 0.4)]
    minutes, reste = [], duree
    for i, (nom, part) in enumerate(parts):
        m = reste if i == len(parts) - 1 else max(5, int(duree * part / 5 + 0.5) * 5)
        minutes.append({"nom": nom, "minutes": m})
        reste -= m
    return {"objectif": f"À la fin, je sais expliquer « {chapitre} » sans mon cours et réussir un exercice type.", "parties": minutes,
            "duree": duree, "matiere": matiere, "chapitre": chapitre}


def remplir(creneaux, liste_besoins, profils, pronote, maintenant, r=None, rp=None, precedent=None):
    """Affecte une matière et un chapitre à chaque créneau (dans la limite du jour). Renvoie {affectations, libres}."""
    r, rp = _r(r), reglages_planif(rp)
    pm = profils_matieres(pronote, profils, r)
    info = {(b["matiere"], b["chapitre"]): b for b in liste_besoins}
    usure = {k: 1.0 for k in info}                         # baisse après chaque séance placée (pour varier)

    def score_du_jour(cle, j):
        b = info[cle]
        d = None if not b["controle"] else jour_num(b["controle"]) - j
        return arrondi(b["base"] * proximite(d, r) * usure[cle])
    budget, compte, affectations, libres = {}, {}, [], []
    lendemains = {}
    for e in pronote.get("evaluations", []):               # repos : le jour du contrôle et le lendemain
        for k in (0, 1):
            lendemains.setdefault(iso_jour(jour_num(e["date"]) + k), set()).add(nom_matiere(pronote, e["matiere"]))
    avant = {a["uid"]: a for a in (precedent or {}).get("affectations", [])}
    for c in creneaux:
        j = jour_num(c["debut"][:10])
        if j not in budget:
            budget[j] = minutes_max(j, rp)
        long = absolu(c["fin"]) - absolu(c["debut"])
        utile = min(long, budget[j])
        if utile < r["duree_min"]:
            libres.append({"uid": c["uid"], "raison": "limite du jour atteinte (1 h en semaine, 3 h le week-end)"})
            continue
        semaine = (j - jour_num(maintenant[:10])) // 7
        repos = lendemains.get(c["debut"][:10], set())

        scores = {k: score_du_jour(k, j) for k in info}

        def permis(cle):
            m = cle[0]
            return (m not in repos and compte.get((m, semaine), 0) < pm.get(m, {}).get("seances_semaine", 2)
                    and scores.get(cle, 0) > 0)
        candidats = sorted((k for k in scores if permis(k)), key=lambda k: (-scores[k], k[0], k[1]))
        if not candidats:
            libres.append({"uid": c["uid"], "raison": "rien d'utile à placer ici"})
            continue
        choix = candidats[0]
        p = avant.get(c["uid"])
        if p and (p["matiere"], p["chapitre"]) in scores and permis((p["matiere"], p["chapitre"])) \
                and scores[(p["matiere"], p["chapitre"])] >= r["stabilite"] * scores[choix]:
            choix = (p["matiere"], p["chapitre"])                      # stabilité : on ne bouge pas sans bonne raison
        duree = min(utile, max(r["duree_min"], pm.get(choix[0], {}).get("duree", 45)))
        budget[j] -= duree
        compte[(choix[0], semaine)] = compte.get((choix[0], semaine), 0) + 1
        b = info[choix]
        affectations.append({"uid": c["uid"], "debut": c["debut"], "fin_creneau": c["fin"],
                             "fin": f"{c['debut'][:10]}T{hhmm(mn(c['debut'][11:16]) + duree)}", "matiere": choix[0], "chapitre": choix[1],
                             "duree": duree, "score": scores[choix], "raison": b["raison"], "seance": seance_utile(choix[0], choix[1], duree)})
        usure[choix] = arrondi(usure[choix] * r["decroissance"])
    return {"affectations": affectations, "libres": libres}


def contenu(aff, coffre):
    """Ce qui est écrit dans le créneau : titre neutre, chapitre, déroulé et lien. Jamais de note ni de moyenne."""
    lien = lien_obsidian(coffre, f"{aff['matiere']}/Seances/{aff['chapitre']}")
    lignes = [f"Chapitre : {aff['chapitre']}", aff["seance"]["objectif"]]
    lignes += [f"{i + 1}. {p['nom']} ({p['minutes']} min)" for i, p in enumerate(aff["seance"]["parties"])]
    lignes.append(f"Séance : {lien}")
    return {"titre": f"Révision : {aff['matiere']}", "notes": "\n".join(lignes), "url": lien}


class HorsCalendrierRevisions(Exception):
    """Une écriture visait autre chose qu'un créneau existant du calendrier de révisions."""


def operations(affectations, evenements_calendrier, origines, coffre):
    """Opérations « remplir » / « restaurer » sur les SEULS créneaux existants. Garde le titre et la description d'origine."""
    origines = {k: dict(v) for k, v in (origines or {}).items()}
    par_uid = {a["uid"]: a for a in affectations}
    ops = []
    for e in sorted(evenements_calendrier, key=lambda x: (x["debut"], x["uid"])):
        a = par_uid.get(e["uid"])
        if a:
            c = contenu(a, coffre)
            if e["uid"] not in origines:
                origines[e["uid"]] = {"titre": e.get("titre", ""), "notes": e.get("notes", "")}
            if e.get("titre") != c["titre"] or e.get("notes", "") != c["notes"]:
                ops.append({"op": "remplir", "uid": e["uid"], "calendrier": e["calendrier"], "titre": c["titre"], "notes": c["notes"], "url": c["url"]})
        elif e["uid"] in origines:
            o = origines.pop(e["uid"])
            ops.append({"op": "restaurer", "uid": e["uid"], "calendrier": e["calendrier"], "titre": o["titre"], "notes": o["notes"], "url": ""})
    return {"operations": ops, "origines": origines}


def annuler_tout(origines, evenements_calendrier):
    """Un clic : chaque créneau retrouve son titre et sa description d'origine."""
    return [{"op": "restaurer", "uid": e["uid"], "calendrier": e["calendrier"], "titre": origines[e["uid"]]["titre"],
             "notes": origines[e["uid"]]["notes"], "url": ""} for e in sorted(evenements_calendrier, key=lambda x: (x["debut"], x["uid"]))
            if e["uid"] in origines]


def garde(ops, evenements_calendrier):
    """Refuse toute opération hors des créneaux existants du calendrier de révisions, ou autre que remplir / restaurer."""
    connus = {e["uid"]: e["calendrier"] for e in evenements_calendrier}
    for o in ops:
        if o["op"] not in ("remplir", "restaurer"):
            raise HorsCalendrierRevisions(f"opération interdite : {o['op']} (JARVIS ne crée ni ne supprime aucun événement)")
        if connus.get(o["uid"]) != o["calendrier"]:
            raise HorsCalendrierRevisions(f"« {o['uid']} » n'est pas un créneau du calendrier de révisions")
    return True


def appliquer(evenements, ops):
    """Applique des opérations à une copie des événements (démo, tests)."""
    par = {o["uid"]: o for o in ops}
    res = []
    for e in evenements:
        o = par.get(e["uid"])
        res.append(dict(e, titre=o["titre"], notes=o["notes"]) if o and o["calendrier"] == e["calendrier"] else dict(e))
    return res


def causes(pronote_avant, pronote_apres, creneaux_avant, creneaux_apres):
    """Pourquoi le planning bouge : {matière (ou « * ») : cause en quelques mots}."""
    res = {}
    av = {e["id"]: e for e in pronote_avant.get("evaluations", [])}
    for e in sorted(pronote_apres.get("evaluations", []), key=lambda x: x["id"]):
        a = av.get(e["id"])
        nom = nom_matiere(pronote_apres, e["matiere"])
        if a and a["date"] != e["date"]:
            res.setdefault(nom, "le contrôle est avancé" if e["date"] < a["date"] else "le contrôle est reculé")
        elif not a:
            res.setdefault(nom, "un nouveau contrôle est annoncé")
    moy = moyennes(pronote_avant)
    vus = {(n["matiere"], n["date"], n["note"]) for n in pronote_avant.get("notes", [])}
    for n in sorted(pronote_apres.get("notes", []), key=lambda x: (x["date"], x["matiere"])):
        if (n["matiere"], n["date"], n["note"]) not in vus and n["note"] * 20.0 / n.get("sur", 20) < moy.get(n["matiere"], 20) - 1:
            res.setdefault(nom_matiere(pronote_apres, n["matiere"]), "une note plus basse vient de tomber")
    if {c["uid"] for c in creneaux_avant} - {c["uid"] for c in creneaux_apres}:
        res.setdefault("*", "un créneau a sauté")
    return res


def _quand(iso):
    return f"{JOURS[jour_semaine(jour_num(iso[:10]))]} {int(iso[11:13])} h" + (" " + iso[14:16] if iso[14:16] != "00" else "")


def _min(nom):
    return nom if nom.isupper() else nom[0].lower() + nom[1:]


def expliquer(avant, apres, liste_causes, creneaux_apres=None):
    """Une ligne par changement : « J'ai décalé la séance de maths à jeudi 18 h, car le contrôle est avancé. »"""
    restants = None if creneaux_apres is None else {c["uid"] for c in creneaux_apres}
    pa = {(a["matiere"], a["chapitre"]): a for a in (avant or {}).get("affectations", [])}
    pb = {(a["matiere"], a["chapitre"]): a for a in (apres or {}).get("affectations", [])}
    defaut = liste_causes.get("*", "pour mieux répartir la semaine")
    lignes = []
    for cle in sorted(set(pa) | set(pb), key=lambda k: ((pb.get(k) or pa.get(k))["debut"], k)):
        a, b = pa.get(cle), pb.get(cle)
        cause = liste_causes.get(cle[0], defaut)
        if a and restants is not None and a["uid"] not in restants:
            cause = "son créneau a sauté"
        if a and b and a["debut"] != b["debut"]:
            lignes.append(f"J'ai décalé la séance de {_min(cle[0])} à {_quand(b['debut'])}, car {cause}.")
        elif b and not a:
            lignes.append(f"J'ai ajouté une séance de {_min(cle[0])} ({cle[1]}) {_quand(b['debut'])}, car {cause}.")
        elif a and not b:
            lignes.append(f"J'ai retiré la séance de {_min(cle[0])} ({cle[1]}) prévue {_quand(a['debut'])}, car {cause}.")
    return lignes
