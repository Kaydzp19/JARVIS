"""
Planificateur adaptatif des révisions (pur, sans entrée-sortie) — jumeau de demo/moteur/planif.js.

1. Besoin : un score par (matière, chapitre), moyenne pondérée de 6 facteurs entre 0 et 1, chacun
   avec un poids réglable (proximité du contrôle, coefficient, écart à la moyenne de la classe,
   tendance des notes, couverture par des notes de révision, oubli estimé).
2. Créneaux libres : la fenêtre de la journée (lever → coucher − marge de sommeil), moins les cours
   Pronote, les événements des calendriers (sauf « libre » et calendriers exclus), les repas, les
   séances figées (verrouillées, passées, ou à moins d'1 h).
3. Placement : demandes triées par besoin, une séance par jour et par chapitre au plus, jamais
   deux fois la même matière d'affilée, garde de charge (minutes et séances par jour), garde de
   sommeil. Stabilité : une séance déjà prévue garde son créneau s'il est encore valable.
4. Replanification : différence avant/après avec une raison pour chaque changement.
5. Calendrier dédié : opérations créer/déplacer/supprimer UNIQUEMENT sur les événements de JARVIS
   (identifiant stable « jarvis-… »), et aucune donnée scolaire sensible dans un événement.

Toutes les dates sont des chaînes « AAAA-MM-JJ » ou « AAAA-MM-JJTHH:MM » ; aucune horloge n'est lue ici.
"""

import re

from noyau.regions.commun import fnv1a, q
from noyau.regions.seance import norm, rapprocher_matiere

PLANIF = {
    "poids_proximite": 3.0, "poids_coefficient": 1.0, "poids_ecart": 1.5, "poids_tendance": 1.0,
    "poids_couverture": 1.0, "poids_oubli": 1.5,
    "lever": "07:00", "lever_weekend": "09:00", "coucher": "22:30", "marge_sommeil": 30,
    "repas": [["12:00", "13:30"], ["19:30", "20:15"]], "jours_off": [], "pas_avant_cours": True,
    "max_minutes_jour": 0, "max_minutes_semaine": 60, "max_minutes_weekend": 180, "max_seances_jour": 3, "duree_min": 15, "pause": 10,
    "blocs_travail": "travail|étude|etude|devoirs|révision|revision|bloc", "sommeil": [], "forme": {},
    "horizon_jours": 7, "seuil_besoin": 0.25, "seances_max_chapitre": 3,
    "journee_entiere": "souple", "calendriers_exclus": [], "eviter_meme_matiere": True,
    "stabilite": True, "derniere_ligne_droite": True, "autonomie": 2,
    "quota_calendrier": 20, "alerte_min": 15, "delai_intouchable_min": 60, "echeances": False,
}

TYPES = {
    "complete": {"libelle": "séance complète", "deroule": [["quiz", 10], ["lecture", 10], ["exercices", 40]]},
    "exercices": {"libelle": "exercices", "deroule": [["exercices", 40]]},
    "quiz": {"libelle": "quiz", "deroule": [["quiz", 20]]},
    "lecture": {"libelle": "lecture", "deroule": [["lecture", 20]]},
    "rattrapage": {"libelle": "rattrapage", "deroule": [["quiz", 10], ["lecture", 10], ["exercices", 40]]},
    "derniere_ligne_droite": {"libelle": "dernière ligne droite", "deroule": [["quiz", 10], ["fiche", 20]]},
}
FACTEURS = ["proximite", "coefficient", "ecart", "tendance", "couverture", "oubli"]
NIVEAUX = {1: "Je propose, tu valides tout", 2: "J'ajoute ; tu valides les déplacements et suppressions",
           3: "J'ajoute et je déplace ; tu valides les suppressions", 4: "Pilote automatique (dans les quotas)"}


def reglages_planif(surcharge=None):
    r = dict(PLANIF)
    r.update(surcharge or {})
    return r


# ---------------------------------------------------------------- dates (entiers, mêmes calculs en JS)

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


def borner(x, a=0.0, b=1.0):
    return a if x < a else b if x > b else x


def hex8(t):
    return f"{fnv1a(t):08x}"


# ---------------------------------------------------------------- besoin

def moyennes(notes):
    """Moyenne de l'élève et de la classe sur 20, pondérées par les coefficients."""
    s = sc = c = 0.0
    for n in notes:
        s += n["note"] * 20.0 / n["sur"] * n["coefficient"]
        sc += n["moyenne_classe"] * 20.0 / n["sur"] * n["coefficient"]
        c += n["coefficient"]
    return (s / c, sc / c) if c else (None, None)


def _jours_depuis(historique, matiere, chapitre, aujourd_hui):
    """Jours depuis la dernière séance FAITE du chapitre (None si jamais), corrigés par le ressenti."""
    faits = [h for h in historique if h["matiere"] == matiere and norm(h["chapitre"]) == norm(chapitre) and h["fait"]]
    if not faits:
        return None
    dernier = sorted(faits, key=lambda h: h["date"])[-1]
    j = aujourd_hui - jour_num(dernier["date"])
    if dernier.get("ressenti") == "difficile":
        j += 7
    elif dernier.get("ressenti") == "facile":
        j = max(0, j - 3)
    return j


def candidats(pronote, dossiers, existants, historique, aujourd_hui):
    """Les (matière, chapitre) à réviser : chapitres des contrôles à venir, chapitre en cours de chaque matière."""
    res, vus, alertes = [], set(), []
    cours = sorted(pronote.get("contenu_cours", []), key=lambda c: (c["date"], c["titre"]))
    for ev in sorted(pronote.get("evaluations", []), key=lambda e: (e["date"], e["id"])):
        if jour_num(ev["date"]) < aujourd_hui:
            continue
        dossier, _ = rapprocher_matiere(ev["matiere"], dossiers)
        if dossier is None:
            alertes.append(f"⚠ matière « {ev['matiere']} » sans dossier dans le coffre : contrôle non planifié")
            continue
        chapitres, devine = list(ev.get("chapitres") or []), False
        if not chapitres:
            derniers = [c["titre"] for c in cours if c["matiere"] == ev["matiere"]]
            chapitres, devine = derniers[-1:], True
            if chapitres:
                alertes.append(f"⚠ contrôle de {dossier} du {ev['date']} : chapitre non précisé, je suppose « {chapitres[0]} »")
        for ch in chapitres:
            cle = (dossier, norm(ch))
            if cle in vus:
                continue
            vus.add(cle)
            res.append({"matiere": dossier, "pronote": ev["matiere"], "chapitre": ch, "controle": {
                "id": ev["id"], "date": ev["date"], "type": ev.get("type"), "coefficient": ev.get("coefficient", 1)},
                "devine": devine})
    for m in pronote.get("matieres", []):
        derniers = [c["titre"] for c in cours if c["matiere"] == m]
        dossier, _ = rapprocher_matiere(m, dossiers)
        if not derniers or dossier is None or any(d == dossier and (n in norm(derniers[-1]) or norm(derniers[-1]) in n) for d, n in vus):
            continue
        vus.add((dossier, norm(derniers[-1])))
        res.append({"matiere": dossier, "pronote": m, "chapitre": derniers[-1], "controle": None, "devine": False})
    return res, alertes


def besoin(c, pronote, existants, historique, aujourd_hui, r):
    notes = sorted([n for n in pronote.get("notes", []) if n["matiere"] == c["pronote"]], key=lambda n: n["date"])
    eleve, classe = moyennes(notes)
    f = {}
    if c["controle"]:
        d = jour_num(c["controle"]["date"]) - aujourd_hui
        f["proximite"] = borner(1.0 - (d - 1) / 13.0)
        f["coefficient"] = borner(c["controle"]["coefficient"] / 3.0)
    else:
        d = None
        f["proximite"] = 0.0
        f["coefficient"] = borner(1.0 / 3.0)
    f["ecart"] = 0.5 if eleve is None else borner(0.5 + (classe - eleve) / 8.0)
    if len(notes) >= 2:
        prec = [n["note"] * 20.0 / n["sur"] for n in notes[:-1]]
        f["tendance"] = borner(0.5 - (notes[-1]["note"] * 20.0 / notes[-1]["sur"] - sum(prec) / len(prec)) / 8.0)
    else:
        f["tendance"] = 0.5
    couvert = any(norm(c["chapitre"]) in norm(t) for t in existants.get(c["matiere"], []))
    f["couverture"] = 0.3 if couvert else 1.0
    j = _jours_depuis(historique, c["matiere"], c["chapitre"], aujourd_hui)
    f["oubli"] = 1.0 if j is None else j / (j + 7.0)
    total = sum(r["poids_" + k] for k in FACTEURS)
    score = sum(r["poids_" + k] * f[k] for k in FACTEURS) / total if total else 0.0
    contributions = {k: r["poids_" + k] * f[k] / total if total else 0.0 for k in FACTEURS}
    phrases = {
        "proximite": f"contrôle dans {d} jour{'s' if d and d > 1 else ''}" if d is not None else "pas de contrôle prévu",
        "coefficient": f"coefficient {c['controle']['coefficient']}" if c["controle"] else "coefficient habituel",
        "ecart": "moyenne sous celle de la classe" if eleve is not None and eleve < classe else "moyenne au niveau de la classe",
        "tendance": "notes en baisse" if f["tendance"] > 0.5 else "notes stables ou en hausse",
        "couverture": "pas encore de note de révision" if not couvert else "déjà une note de révision",
        "oubli": "jamais révisé" if j is None else f"révisé il y a {j} jour{'s' if j > 1 else ''}",
    }
    top = sorted(FACTEURS, key=lambda k: (-q(contributions[k]), FACTEURS.index(k)))[:2]
    return {"score": score, "facteurs": f, "contributions": contributions, "jours_controle": d,
            "raison": " ; ".join(phrases[k] for k in top), "phrases": phrases}


def besoins(pronote, dossiers, existants, historique, aujourd_hui, r):
    cands, alertes = candidats(pronote, dossiers, existants, historique, aujourd_hui)
    res = []
    for c in cands:
        b = besoin(c, pronote, existants, historique, aujourd_hui, r)
        res.append(dict(c, **b, id=hex8(c["matiere"] + "|" + norm(c["chapitre"]))))
    res.sort(key=lambda x: (-q(x["score"]), x["id"]))
    return res, alertes


# ---------------------------------------------------------------- créneaux

def _soustraire(intervalles, a, b):
    res = []
    for x, y in intervalles:
        if b <= x or a >= y:
            res.append([x, y])
        else:
            if a > x:
                res.append([x, a])
            if b < y:
                res.append([b, y])
    return res


def minutes_max(jour, r):
    """Charge maximale du jour : 1 h en semaine, 3 h le week-end (réglables), × la forme du jour (module Santé)."""
    base = r["max_minutes_jour"] or (r["max_minutes_weekend"] if jour_semaine(jour) >= 5 else r["max_minutes_semaine"])
    return int(base * r["forme"].get(iso_jour(jour), 1.0) + 1e-9)


def est_bloc_travail(e, r):
    return bool(r["blocs_travail"]) and not e.get("jarvis") and re.search(r["blocs_travail"], e.get("titre", ""), re.I) is not None


def blocs_travail(jour, evenements, r):
    """Vos blocs de travail déjà dans l'agenda (« Travail », « Étude »…) : les créneaux à remplir en premier."""
    res = []
    for e in evenements:
        if e["calendrier_nom"] in r["calendriers_exclus"] or e.get("journee") or not est_bloc_travail(e, r):
            continue
        j0, m0 = instant(e["debut"])
        j1, m1 = instant(e["fin"])
        if j0 <= jour <= j1:
            res.append([m0 if j0 == jour else 0, m1 if j1 == jour else 1440])
    return sorted(res)


def occupations(jour, pronote, evenements, r, figees=()):
    """Les blocs occupés d'un jour : [debut, fin, libellé] en minutes, et les contraintes souples."""
    blocs, souples = [], []
    js = jour_semaine(jour)
    semaine = jour_num(pronote["semaine"]) if pronote.get("semaine") else None
    cours = []
    for c in pronote.get("edt", []):
        if c.get("date"):                       # cours daté (vrai Pronote) : ce jour-là seulement
            if jour_num(c["date"]) != jour or c.get("statut") == "annulé":
                continue
        elif c["jour"] != js:                   # semaine type (faux Pronote) : chaque semaine
            continue
        elif semaine is not None and semaine + c["jour"] == jour and c.get("statut") == "annulé":
            continue
        cours.append(c)
        blocs.append([mn(c["debut"]) - r["pause"], mn(c["fin"]) + r["pause"], f"cours de {c['matiere'].lower()}"])
    if cours and r["pas_avant_cours"]:
        blocs.append([0, min(mn(c["debut"]) for c in cours), "avant les cours"])
    for a, b in r["repas"]:
        blocs.append([mn(a), mn(b), "repas"])
    for e in evenements:
        if e["calendrier_nom"] in r["calendriers_exclus"] or e.get("disponibilite") == "libre" or e.get("jarvis") or est_bloc_travail(e, r):
            continue
        j0, m0 = instant(e["debut"])
        j1, m1 = instant(e["fin"])
        if e.get("journee"):
            if j0 <= jour <= j1:
                souples.append(f"journée « {e['calendrier_nom']} »")
            continue
        if j1 < jour or j0 > jour:
            continue
        a = m0 if j0 == jour else 0
        b = m1 if j1 == jour else 1440
        blocs.append([a - r["pause"], b + r["pause"], f"agenda {e['calendrier_nom']}"])
    for d0, d1 in r["sommeil"]:                     # mode Sommeil de l'iPhone (bus iCloud) : jamais de séance
        j0, m0 = instant(d0)
        j1, m1 = instant(d1)
        if j0 <= jour <= j1:
            blocs.append([m0 if j0 == jour else 0, m1 if j1 == jour else 1440, "sommeil"])
    for s in figees:
        j, m = instant(s["debut"])
        if j == jour:
            blocs.append([m, m + s["duree"] + r["pause"], f"séance {'verrouillée' if s.get('verrou') else 'figée'}"])
    return blocs, souples


def fenetre(jour, r, maintenant):
    """[début, fin] de la journée utilisable (None si jour off ou déjà passé)."""
    js = jour_semaine(jour)
    if js in r["jours_off"]:
        return None
    debut = mn(r["lever_weekend"] if js >= 5 else r["lever"])
    fin = mn(r["coucher"]) - r["marge_sommeil"]
    jn, mnow = instant(maintenant)
    if jour < jn:
        return None
    if jour == jn:
        debut = max(debut, ((mnow + r["delai_intouchable_min"] + 4) // 5) * 5)
    return [debut, fin] if fin > debut else None


def creneaux_libres(jour, pronote, evenements, r, maintenant, figees=()):
    f = fenetre(jour, r, maintenant)
    blocs, souples = occupations(jour, pronote, evenements, r, figees)
    if f is None or (souples and r["journee_entiere"] == "bloquant"):
        return [], blocs, souples
    libres = [f]
    for a, b, _ in sorted(blocs, key=lambda x: (x[0], x[1], x[2])):
        libres = _soustraire(libres, a, b)
    return [[((a + 4) // 5) * 5, b] for a, b in libres if b - ((a + 4) // 5) * 5 >= r["duree_min"]], blocs, souples


# ---------------------------------------------------------------- placement

def type_seance(longueur, demande, jour, r):
    """(type, durée) pour un créneau de cette longueur, ou None s'il est trop court."""
    if demande["rattrapage"]:
        return ("rattrapage", 60) if longueur >= 60 else ("rattrapage", 30) if longueur >= 30 else None
    ctrl = demande["controle"]
    if r["derniere_ligne_droite"] and ctrl and jour_num(ctrl["date"]) - jour == 1:
        return ("derniere_ligne_droite", 30) if longueur >= 30 else None
    if longueur >= 60:
        return ("complete", 60)
    if longueur >= 40:
        return ("exercices", 40)
    if longueur >= r["duree_min"]:
        return ("quiz" if demande["revise"] else "lecture", min(20, longueur))
    return None


def deroule(type_, duree):
    if type_ == "rattrapage" and duree < 60:
        return [["quiz", 10], ["lecture", 10], ["exercices", duree - 20]]
    if type_ in ("quiz", "lecture"):
        return [[type_, duree]]
    return [list(x) for x in TYPES[type_]["deroule"]]


def _voisins_ok(jour_seances, debut, fin, matiere, r):
    if not r["eviter_meme_matiere"]:
        return True
    avant = [s for s in jour_seances if s["_fin"] <= debut]
    apres = [s for s in jour_seances if s["_debut"] >= fin]
    if avant and sorted(avant, key=lambda s: s["_debut"])[-1]["matiere"] == matiere:
        return False
    if apres and sorted(apres, key=lambda s: s["_debut"])[0]["matiere"] == matiere:
        return False
    return True


def charge_ok(jour_seances, duree, r, souple=False, jour=None):
    """Garde de charge : minutes et nombre de séances par jour (1 seule les jours à contrainte souple)."""
    cap = minutes_max(jour, r) if jour is not None else (r["max_minutes_jour"] or r["max_minutes_semaine"])
    maxi = 1 if souple and r["journee_entiere"] == "souple" else r["max_seances_jour"]
    if len(jour_seances) >= maxi:
        return False, f"déjà {len(jour_seances)} séance{'s' if len(jour_seances) > 1 else ''} ce jour-là (maximum {maxi})"
    total = sum(s["duree"] for s in jour_seances) + duree
    if total > cap:
        return False, f"{total} min de révision ce jour-là (maximum {cap})"
    return True, ""


def _seance(d, jour, debut, type_, duree, k):
    return {"id": d["id"], "matiere": d["matiere"], "chapitre": d["chapitre"], "debut": f"{iso_jour(jour)}T{hhmm(debut)}",
            "fin": f"{iso_jour(jour)}T{hhmm(debut + duree)}", "duree": duree, "type": type_,
            "deroule": deroule(type_, duree), "score": d["score"], "raison": d["raison"], "verrou": False,
            "statut": "prevue", "controle": d["controle"], "ordre": k, "_debut": debut, "_fin": debut + duree}


def _dld(d, r):
    return bool(r["derniere_ligne_droite"] and d["controle"] and d["n"] > 1 and d["k"] == d["n"] - 1)


def demandes(liste_besoins, historique, aujourd_hui, r):
    """Les séances à placer : 1 à 3 par chapitre selon le besoin, plus les rattrapages."""
    res = []
    for b in liste_besoins:
        if b["score"] < r["seuil_besoin"]:
            continue
        n = min(r["seances_max_chapitre"], 1 + (1 if b["score"] >= 0.5 else 0) + (1 if b["score"] >= 0.7 else 0))
        for k in range(n):
            res.append({"id": f"rev-{hex8(b['matiere'] + '|' + norm(b['chapitre']) + '|' + str(k))}", "matiere": b["matiere"],
                        "chapitre": b["chapitre"], "controle": b["controle"], "score": b["score"], "raison": b["raison"],
                        "k": k, "n": n, "rattrapage": False, "revise": b["facteurs"]["oubli"] < 1.0, "cle": b["id"]})
    for h in sorted(historique, key=lambda h: (h["date"], h["id"])):
        if h["fait"]:
            continue
        rattrape = any(x["fait"] and x["matiere"] == h["matiere"] and norm(x["chapitre"]) == norm(h["chapitre"])
                       and x["date"] > h["date"] for x in historique)
        if rattrape:
            continue
        b = next((x for x in liste_besoins if x["matiere"] == h["matiere"] and norm(x["chapitre"]) == norm(h["chapitre"])), None)
        res.append({"id": f"rev-r-{hex8(h['matiere'] + '|' + norm(h['chapitre']) + '|' + h['date'])}", "matiere": h["matiere"],
                    "chapitre": h["chapitre"], "controle": b["controle"] if b else None, "score": b["score"] if b else 0.5,
                    "raison": f"rattrapage de la séance du {h['date'][8:10]}/{h['date'][5:7]} (pas faite)", "k": 0, "n": 1,
                    "rattrapage": True, "revise": True, "cle": b["id"] if b else h["matiere"]})
    # rattrapages d'abord, puis par priorité : besoin moins 0,2 par séance déjà demandée pour le chapitre
    # (la dernière séance avant un contrôle, « dernière ligne droite », n'est pas pénalisée)
    res.sort(key=lambda d: (0 if d["rattrapage"] else 1, 0 if _dld(d, r) else 1, -q(d["score"] - (0.0 if _dld(d, r) else 0.2 * d["k"])), d["id"]))
    return res


def planifier(pronote, evenements, dossiers, existants, historique, maintenant, r=None, plan_precedent=None):
    """Le plan des 7 prochains jours, avec les refus expliqués et la différence avec le plan précédent."""
    r = reglages_planif(r)
    aujourd_hui, m_now = instant(maintenant)
    t_now = aujourd_hui * 1440 + m_now
    liste_besoins, alertes = besoins(pronote, dossiers, existants, historique, aujourd_hui, r)
    precedentes = (plan_precedent or {}).get("seances", [])
    figees = []
    for s in precedentes:
        if s.get("verrou") or s["statut"] != "prevue" or absolu(s["debut"]) < t_now + r["delai_intouchable_min"]:
            if absolu(s["debut"]) >= (aujourd_hui - 1) * 1440 or s.get("verrou"):
                figees.append(dict(s))
    figees_id = {s["id"] for s in figees}
    a_placer = [d for d in demandes(liste_besoins, historique, aujourd_hui, r) if d["id"] not in figees_id]
    jours = list(range(aujourd_hui, aujourd_hui + r["horizon_jours"]))
    libres, blocs, souples, places, preferes = {}, {}, {}, {}, {}
    for j in jours:
        libres[j], blocs[j], souples[j] = creneaux_libres(j, pronote, evenements, r, maintenant, figees)
        preferes[j] = blocs_travail(j, evenements, r)
        places[j] = []
        for s in figees:
            jj, m = instant(s["debut"])
            if jj == j:
                places[j].append(dict(s, _debut=m, _fin=m + s["duree"]))
    prec = {s["id"]: s for s in precedentes}
    refus, par_cle = [], {}
    for s in figees:
        par_cle.setdefault(s["matiere"] + "|" + norm(s["chapitre"]), []).append(instant(s["debut"])[0])

    # créneaux du plan précédent encore réservés à leur séance (une nouvelle demande les évite si elle peut)
    ids_a_placer = {d["id"] for d in a_placer}
    reserves = {}
    if r["stabilite"]:
        for s in precedentes:
            if s["statut"] == "prevue" and s["id"] in ids_a_placer:
                jr, mr = instant(s["debut"])
                reserves[s["id"]] = (jr, mr, mr + s["duree"] + r["pause"])

    def essayer(d, j, debut_min=None, eviter=False, bloc=False):
        souple = bool(souples[j])
        cands = []
        for i, (a, b) in enumerate(libres[j]):
            morceaux = [[max(a, x), min(b, y)] for x, y in preferes[j] if min(b, y) > max(a, x)] if bloc else [[a, b]]
            if eviter:
                for _, (jr, x, y) in sorted(reserves.items(), key=lambda kv: (kv[1][1], kv[1][2], kv[0])):
                    if jr == j:
                        morceaux = _soustraire(morceaux, x, y)
            cands += [(i, x, y) for x, y in morceaux if y - x >= r["duree_min"]]
        for i, a, b in cands:
            a2 = a if debut_min is None else max(a, debut_min)
            if debut_min is not None and not (a <= debut_min < b):
                continue
            t = type_seance(b - a2, d, j, r)
            if t is None:
                continue
            ok, pourquoi = charge_ok(places[j], t[1], r, souple, j)
            if not ok:
                return None, pourquoi
            if not _voisins_ok(places[j], a2, a2 + t[1], d["matiere"], r):
                continue
            return (i, a2, t), ""
        return None, "aucun créneau libre assez long" if libres[j] else "journée sans créneau libre"

    def placer(d):
        cle = d["matiere"] + "|" + norm(d["chapitre"])
        deja = par_cle.get(cle, [])
        limite = jour_num(d["controle"]["date"]) - 1 if d["controle"] else jours[-1]
        jours_ok = [j for j in jours if j <= limite and j not in deja]
        if _dld(d, r) and limite in jours_ok:
            jours_ok = [limite] + [j for j in jours_ok if j != limite]
        p = prec.get(d["id"])
        ordre = []
        if r["stabilite"] and p and p["statut"] == "prevue":
            jp, mp = instant(p["debut"])
            if jp in jours_ok:
                ordre.append(("garder", jp, mp))
        # d'abord les créneaux libres que personne n'occupait, puis (si besoin) ceux du plan précédent
        if _dld(d, r) and limite in jours_ok:                          # la veille du contrôle passe avant tout
            ordre += [(k, limite) for k in ("bloc", "libre", "tout") if k != "bloc" or preferes[limite]]
        ordre += [("bloc", j) for j in jours_ok if preferes[j]]        # vos blocs de travail d'abord
        ordre += [("libre", j) for j in jours_ok] + [("tout", j) for j in jours_ok]
        raisons, choix = [], None
        for o in ordre:
            if o[0] == "garder":
                res, _ = essayer(d, o[1], o[2])
                if res and res[2][1] == p["duree"] and res[1] == o[2]:
                    choix = (o[1], res)
                    break
                continue
            res, pourquoi = essayer(d, o[1], eviter=o[0] in ("libre", "bloc"), bloc=o[0] == "bloc")
            if res:
                choix = (o[1], res)
                break
            if pourquoi and o[0] == "tout":
                raisons.append(f"{iso_jour(o[1])[8:10]}/{iso_jour(o[1])[5:7]} : {pourquoi}")
        if choix is None:
            if not jours_ok:
                pourquoi = "le contrôle est demain ou aujourd'hui : plus de jour libre avant" if d["controle"] else "plus de jour dans la fenêtre"
            else:
                pourquoi = "garde de charge ou de sommeil : " + ("; ".join(raisons[:3]) if raisons else "aucun créneau libre assez long")
            refus.append({"id": d["id"], "matiere": d["matiere"], "chapitre": d["chapitre"], "raison": pourquoi})
            return
        j, (i, a2, (type_, duree)) = choix
        s = _seance(d, j, a2, type_, duree, d["k"])
        if d["rattrapage"]:
            s["raison"] = d["raison"]
        places[j].append(s)
        a, b = libres[j][i]
        libres[j][i:i + 1] = [x for x in ([a, a2], [a2 + duree + r["pause"], b]) if x[1] - x[0] >= r["duree_min"]]
        par_cle.setdefault(cle, []).append(j)

    for d in a_placer:
        reserves.pop(d["id"], None)
        placer(d)
    seances = []
    for j in jours:
        seances.extend(places[j])
    for s in figees:
        if instant(s["debut"])[0] not in jours:
            seances.append(dict(s, _debut=0, _fin=0))
    seances = sorted([{k: v for k, v in s.items() if not k.startswith("_")} for s in seances], key=lambda s: (s["debut"], s["id"]))
    plan = {"genere_le": maintenant, "seances": seances, "refus": refus, "alertes": alertes,
            "besoins": [{k: b[k] for k in ("id", "matiere", "chapitre", "score", "facteurs", "raison", "controle")} for b in liste_besoins],
            "souples": {iso_jour(j): souples[j] for j in jours if souples[j]}}
    plan["differences"] = comparer(plan_precedent, plan, blocs, liste_besoins, t_now, r)
    return plan


def comparer(ancien, nouveau, blocs, liste_besoins, t_now, r):
    """Avant / après : ajout, déplacement, suppression, chacun avec sa raison."""
    if not ancien:
        return [{"action": "ajout", "id": s["id"], "matiere": s["matiere"], "chapitre": s["chapitre"], "avant": None,
                 "apres": s["debut"], "raison": s["raison"]} for s in nouveau["seances"]]
    av = {s["id"]: s for s in ancien["seances"]}
    ap = {s["id"]: s for s in nouveau["seances"]}
    score = {b["matiere"] + "|" + norm(b["chapitre"]): b["score"] for b in liste_besoins}
    res = []

    def occupe(s):
        j, m = instant(s["debut"])
        for a, b, lib in sorted(blocs.get(j, []), key=lambda x: (x[0], x[1], x[2])):
            if a < m + s["duree"] and b > m and not lib.startswith("séance"):
                return lib
        return None

    for sid in sorted(set(av) | set(ap)):
        a, b = av.get(sid), ap.get(sid)
        if a and b:
            if a["debut"] == b["debut"] and a["duree"] == b["duree"]:
                continue
            lib = occupe(a)
            raison = ("tu as déplacé cette séance : elle est verrouillée" if b.get("verrou") and not a.get("verrou")
                      else f"créneau désormais occupé ({lib})" if lib else "réorganisation selon les nouvelles priorités")
            res.append({"action": "deplacement", "id": sid, "matiere": b["matiere"], "chapitre": b["chapitre"],
                        "avant": a["debut"], "apres": b["debut"], "raison": raison})
        elif b:
            res.append({"action": "ajout", "id": sid, "matiere": b["matiere"], "chapitre": b["chapitre"], "avant": None,
                        "apres": b["debut"], "raison": b["raison"]})
        elif absolu(a["debut"]) >= t_now and a["statut"] == "prevue":
            cle = a["matiere"] + "|" + norm(a["chapitre"])
            if a.get("controle") and jour_num(a["controle"]["date"]) * 1440 <= t_now:
                raison = "le contrôle est passé"
            elif cle not in score:
                raison = "chapitre plus à l'ordre du jour"
            elif score[cle] < a["score"]:
                raison = f"besoin plus faible (score {int(a['score'] * 100 + 0.5)} → {int(score[cle] * 100 + 0.5)})"
            else:
                lib = occupe(a)
                raison = f"créneau désormais occupé ({lib}) et aucun autre créneau valable" if lib else "plus de place dans la semaine"
            res.append({"action": "suppression", "id": sid, "matiere": a["matiere"], "chapitre": a["chapitre"],
                        "avant": a["debut"], "apres": None, "raison": raison})
    return res


def appliquer_autonomie(differences, niveau):
    """Ce qui est appliqué tout de suite et ce qui attend ta validation, selon le niveau (1 à 4)."""
    auto = {1: (), 2: ("ajout",), 3: ("ajout", "deplacement"), 4: ("ajout", "deplacement", "suppression")}[niveau]
    return ([d for d in differences if d["action"] in auto], [d for d in differences if d["action"] not in auto])


def _chevauche(a, b):
    return a["debut"][:10] == b["debut"][:10] and absolu(a["debut"]) < absolu(b["fin"]) and absolu(b["debut"]) < absolu(a["fin"])


def plan_applique(ancien, nouveau, niveau, r=None):
    """Le plan effectivement en vigueur : les changements non autorisés restent comme avant (propositions).

    Une séance gardée à son ancienne place (déplacement ou suppression à valider) garde aussi son créneau :
    tout changement appliqué qui la chevaucherait, ou dépasserait la charge du jour, attend lui aussi ta validation."""
    if not ancien:
        return nouveau if niveau >= 2 else dict(nouveau, seances=[])
    r = reglages_planif(r)
    auto, attente = appliquer_autonomie(nouveau["differences"], niveau)
    garder = {d["id"] for d in attente if d["action"] in ("deplacement", "suppression")}
    retirer = {d["id"] for d in attente if d["action"] == "ajout"}
    av = {s["id"]: s for s in ancien["seances"]}
    changes = {d["id"]: d for d in auto}
    while True:
        seances = [s for s in nouveau["seances"] if s["id"] not in garder and s["id"] not in retirer]
        seances += [av[i] for i in sorted(garder) if i in av]
        gardees = [av[i] for i in sorted(garder) if i in av]
        conflit = None
        for s in sorted(seances, key=lambda s: (s["debut"], s["id"])):
            if s["id"] not in changes:
                continue
            jour = [x for x in seances if x["debut"][:10] == s["debut"][:10]]
            if any(g["id"] != s["id"] and _chevauche(s, g) for g in gardees) or len(jour) > r["max_seances_jour"] \
                    or sum(x["duree"] for x in jour) > minutes_max(jour_num(s["debut"][:10]), r):
                conflit = s["id"]
                break
        if conflit is None:
            break
        d = changes.pop(conflit)
        attente = attente + [dict(d, raison=d["raison"] + " (attend ta validation : une séance à valider occupe encore ce créneau)")]
        (garder if conflit in av else retirer).add(conflit)
    return dict(nouveau, seances=sorted(seances, key=lambda s: (s["debut"], s["id"])), propositions=attente)


def deplacer_par_toi(plan, sid, debut, r=None):
    """Glisser-déposer : la séance va à « debut » et devient verrouillée, si la garde de charge l'accepte."""
    r = reglages_planif(r)
    s = next((x for x in plan["seances"] if x["id"] == sid), None)
    if s is None:
        return None, "séance introuvable"
    j, m = instant(debut)
    autres = [dict(x, _debut=instant(x["debut"])[1], _fin=instant(x["debut"])[1] + x["duree"]) for x in plan["seances"]
              if x["id"] != sid and instant(x["debut"])[0] == j]
    ok, pourquoi = charge_ok(autres, s["duree"], r, jour=j)
    if not ok:
        return None, "refusé (garde de charge) : " + pourquoi
    if m + s["duree"] > mn(r["coucher"]) - r["marge_sommeil"]:
        return None, f"refusé (garde de sommeil) : la séance finirait après {hhmm(mn(r['coucher']) - r['marge_sommeil'])}"
    n = dict(s, debut=debut, fin=f"{debut[:10]}T{hhmm(m + s['duree'])}", verrou=True)
    return dict(plan, seances=sorted([x for x in plan["seances"] if x["id"] != sid] + [n], key=lambda x: (x["debut"], x["id"]))), ""


def enregistrer_retour(plan, historique, sid, fait, ressenti=None):
    """Après la séance : Fait / Pas fait, et un ressenti en un geste (facile, moyen, difficile)."""
    s = next(x for x in plan["seances"] if x["id"] == sid)
    seances = [dict(x, statut="faite" if fait else "pas_faite", ressenti=ressenti) if x["id"] == sid else x for x in plan["seances"]]
    h = list(historique) + [{"id": sid, "matiere": s["matiere"], "chapitre": s["chapitre"], "date": s["debut"][:10],
                             "fait": bool(fait), "ressenti": ressenti if fait else None}]
    return dict(plan, seances=seances), h


# ---------------------------------------------------------------- calendrier dédié

def encoder(t):
    """Encodage d'URL (comme urllib.parse.quote(t, safe='')) : mêmes octets en JS."""
    sur = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_.~"
    return "".join(ch if ch in sur else "".join(f"%{b:02X}" for b in ch.encode("utf-8")) for ch in t)


def lien_obsidian(coffre, chemin):
    return f"obsidian://open?vault={encoder(coffre)}&file={encoder(chemin)}"


def uid_evenement(sid):
    return f"jarvis-{sid}"


def contenu_evenement(s, calendrier, coffre, note=None, r=None):
    """L'événement d'une séance : titre, durée, type, lien. JAMAIS de note, moyenne, appréciation ni cours."""
    r = reglages_planif(r)
    libelle = TYPES[s["type"]]["libelle"]
    lien = lien_obsidian(coffre, note or s["matiere"])
    return {"uid": uid_evenement(s["id"]), "calendrier": calendrier, "debut": s["debut"], "fin": s["fin"],
            "titre": f"Révision : {s['matiere']}", "disponibilite": "occupé", "journee": False,
            "notes": f"{libelle[0].upper() + libelle[1:]} ({s['duree']} min)\n{lien}", "url": lien,
            "alerte_min": r["alerte_min"], "jarvis": True}


CHAMPS_EVENEMENT = {"uid", "calendrier", "debut", "fin", "titre", "disponibilite", "journee", "notes", "url", "alerte_min", "jarvis"}


def controle_sensible(evt, pronote):
    """Les fuites possibles de données scolaires dans un événement (liste vide = rien de sensible)."""
    pb = []
    for k in evt:
        if k not in CHAMPS_EVENEMENT:
            pb.append(f"champ inattendu : {k}")
    texte = " ".join(str(evt.get(k, "")) for k in ("titre", "notes"))
    n = norm(texte)
    if re.search(r"\d+([.,]\d+)?\s*/\s*20\b", texte):
        pb.append("une note sur 20")
    for mot in ("moyenne", "appreciation", "absence", "bulletin", "coefficient", "classe"):
        if re.search(r"\b" + mot + r"\b", n):
            pb.append(f"mot sensible : {mot}")
    for a in (pronote.get("appreciations") or {}).values():
        if norm(a) and norm(a) in n:
            pb.append("une appréciation")
    for c in pronote.get("contenu_cours", []) + pronote.get("pieces_jointes", []):
        if len(norm(c["texte"])) >= 12 and norm(c["texte"])[:40] in n:
            pb.append("du contenu de cours")
    for nt in pronote.get("notes", []):
        if re.search(r"\b" + str(nt["note"]).replace(".", r"[.,]") + r"\s*(/|sur)\s*" + str(nt["sur"]) + r"\b", texte):
            pb.append("une note")
    return sorted(set(pb))


def empreinte(evenements, calendriers):
    """Empreinte des événements de ces calendriers : doit rester identique avant/après JARVIS."""
    lignes = sorted("|".join(str(e.get(k, "")) for k in ("uid", "calendrier", "debut", "fin", "titre", "disponibilite"))
                    for e in evenements if e["calendrier"] in calendriers)
    return hex8("\n".join(lignes))


def changements_utilisateur(index, evenements_dedie):
    """Ce que tu as fait dans le calendrier dédié : séances déplacées (→ verrou) et supprimées (→ pas recréées là)."""
    par_uid = {e["uid"]: e for e in evenements_dedie}
    deplacees, supprimees, nouvel_index = [], [], {}
    for sid in sorted(index):
        ent = index[sid]
        if ent.get("supprime_par_toi"):
            nouvel_index[sid] = ent
            continue
        e = par_uid.get(ent["uid"])
        if e is None:
            supprimees.append(sid)
            nouvel_index[sid] = dict(ent, supprime_par_toi=True, propose=False)
        elif e["debut"] != ent["debut"] or e["fin"] != ent["fin"]:
            deplacees.append({"id": sid, "debut": e["debut"], "fin": e["fin"]})
            nouvel_index[sid] = dict(ent, debut=e["debut"], fin=e["fin"])
        else:
            nouvel_index[sid] = ent
    return {"deplacees": deplacees, "supprimees": supprimees, "index": nouvel_index}


def integrer_changements(plan, changements):
    """Le plan après tes changements dans le calendrier : déplacée = verrouillée à sa nouvelle place."""
    dep = {d["id"]: d for d in changements["deplacees"]}
    seances = []
    for s in plan["seances"]:
        if s["id"] in dep:
            d = dep[s["id"]]
            seances.append(dict(s, debut=d["debut"], fin=d["fin"], duree=absolu(d["fin"]) - absolu(d["debut"]), verrou=True))
        else:
            seances.append(s)
    return dict(plan, seances=sorted(seances, key=lambda s: (s["debut"], s["id"])))


def operations_calendrier(plan, index, evenements_dedie, maintenant, calendrier, coffre, r=None, notes=None, pronote=None):
    """Créer / déplacer / supprimer dans le calendrier dédié, uniquement les événements de JARVIS."""
    r = reglages_planif(r)
    t_now = absolu(maintenant)
    fin_fenetre = (instant(maintenant)[0] + r["horizon_jours"]) * 1440
    par_uid = {e["uid"]: e for e in evenements_dedie}
    ops, propositions, ignores = [], [], []
    vues = set()
    for s in plan["seances"]:
        if s["statut"] != "prevue":
            continue
        t = absolu(s["debut"])
        if t < t_now or t >= fin_fenetre:
            continue
        vues.add(s["id"])
        ent = index.get(s["id"])
        evt = contenu_evenement(s, calendrier, coffre, (notes or {}).get(s["id"]), r)
        if ent and ent.get("supprime_par_toi"):
            if ent["debut"] == s["debut"]:
                ignores.append({"id": s["id"], "raison": "tu l'as supprimée : pas recréée au même endroit"})
            elif not ent.get("propose"):
                propositions.append({"op": "proposer", "id": s["id"], "evenement": evt,
                                     "raison": "tu avais supprimé cette séance : je te propose une seule fois un autre créneau"})
            continue
        if ent is None or ent["uid"] not in par_uid:
            ops.append({"op": "creer", "id": s["id"], "evenement": evt})
        elif ent["debut"] != s["debut"] or ent["fin"] != s["fin"]:
            if absolu(ent["debut"]) < t_now + r["delai_intouchable_min"] or t < t_now + r["delai_intouchable_min"]:
                ignores.append({"id": s["id"], "raison": "commence dans moins d'1 h : je n'y touche pas"})
            else:
                ops.append({"op": "deplacer", "id": s["id"], "evenement": evt})
        elif par_uid[ent["uid"]].get("url") != evt["url"]:
            ops.append({"op": "deplacer", "id": s["id"], "evenement": evt})
    for sid in sorted(index):
        ent = index[sid]
        if sid in vues or ent.get("supprime_par_toi") or ent["uid"] not in par_uid:
            continue
        if any(s["id"] == sid and s["statut"] != "prevue" for s in plan["seances"]):
            continue
        if absolu(ent["debut"]) < t_now + r["delai_intouchable_min"]:
            ignores.append({"id": sid, "raison": "passée ou dans moins d'1 h : je n'y touche pas"})
            continue
        ops.append({"op": "supprimer", "id": sid, "evenement": {"uid": ent["uid"], "calendrier": calendrier}})
    if r["echeances"] and pronote:
        for ev in pronote.get("evaluations", []):
            sid = "ech-" + ev["id"]
            if absolu(ev["date"]) < t_now or absolu(ev["date"]) >= fin_fenetre or sid in index:
                continue
            dossier, _ = rapprocher_matiere(ev["matiere"], sorted({s["matiere"] for s in plan["seances"]}) or [ev["matiere"]])
            ops.append({"op": "creer", "id": sid, "evenement": {
                "uid": uid_evenement(sid), "calendrier": calendrier, "debut": ev["date"] + "T00:00", "fin": ev["date"] + "T23:59",
                "titre": f"Contrôle - {dossier or ev['matiere']}", "disponibilite": "libre", "journee": True, "notes": "", "url": "",
                "alerte_min": r["alerte_min"], "jarvis": True}})
    reportees = ops[r["quota_calendrier"]:]
    return {"operations": ops[:r["quota_calendrier"]], "reportees": reportees, "propositions": propositions, "ignores": ignores}


class HorsCalendrierDedie(Exception):
    """Une opération viserait un autre calendrier ou un événement que JARVIS n'a pas créé : interdit."""


def garde_proprietaire(operations, index, evenements_dedie, calendrier):
    par_uid = {e["uid"]: e for e in evenements_dedie}
    uids = {ent["uid"] for ent in index.values()}
    for o in operations:
        e = o["evenement"]
        if e["calendrier"] != calendrier:
            raise HorsCalendrierDedie(f"opération hors du calendrier dédié : {e['calendrier']}")
        if not e["uid"].startswith("jarvis-"):
            raise HorsCalendrierDedie(f"identifiant qui n'est pas à JARVIS : {e['uid']}")
        if o["op"] in ("deplacer", "supprimer"):
            if e["uid"] not in uids or e["uid"] not in par_uid or not par_uid[e["uid"]].get("jarvis"):
                raise HorsCalendrierDedie(f"événement que JARVIS n'a pas créé : {e['uid']}")
        if o["op"] == "creer" and e["uid"] in par_uid:
            raise HorsCalendrierDedie(f"doublon : {e['uid']} existe déjà")
    return True


def appliquer_operations(evenements_dedie, index, operations, journal_heure):
    """Applique les opérations à une copie (agenda factice, tests) et met à jour l'index ; renvoie aussi le journal."""
    evts = {e["uid"]: dict(e) for e in evenements_dedie}
    idx = {k: dict(v) for k, v in index.items()}
    journal = []
    for o in operations:
        e = o["evenement"]
        if o["op"] == "supprimer":
            evts.pop(e["uid"], None)
            idx.pop(o["id"], None)
        else:
            evts[e["uid"]] = dict(e)
            idx[o["id"]] = {"uid": e["uid"], "debut": e["debut"], "fin": e["fin"]}
        journal.append({"quand": journal_heure, "qui": "JARVIS", "quoi": o["op"], "uid": e["uid"],
                        "pourquoi": {"creer": "nouvelle séance planifiée", "deplacer": "séance replanifiée",
                                     "supprimer": "séance retirée du plan"}[o["op"]]})
    return sorted(evts.values(), key=lambda e: (e["debut"], e["uid"])), idx, journal


def marquer_proposition(index, sid):
    return dict(index, **{sid: dict(index[sid], propose=True)}) if sid in index else index
