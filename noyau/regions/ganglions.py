"""
Ganglions de la base : le ROUTEUR DE MODÈLES, avec apprentissage par résultat.

L'échelle des 6 niveaux, du moins cher au plus cher :
  1 code seul · 2 petit modèle local (7-8 milliards de paramètres) · 3 modèle local 14 B ·
  4 gros modèle local de nuit (~30 B) · 5 abonnement Claude (part réservée de 15 %, coupures à
  50 / 80 / 100 %) · 6 API payante, plafonnée à 10 € par mois, grosses tâches seulement.
Règles : une note sensible ne quitte jamais la machine (niveaux 1 à 4) ; le niveau 4 ne tourne que
la nuit ; on choisit le niveau le moins coûteux SUFFISANT ; en cas d'échec, on escalade UNE seule
fois ; chaque résultat met à jour un score par (type de tâche, niveau) pour mieux choisir ensuite.
Identique en JavaScript : demo/moteur/ganglions.js.
"""

from noyau.regions.commun import reglages

NIVEAUX = [
    {"niveau": 1, "nom": "code seul", "local": True, "contexte": 0, "eur_par_1000": 0.0},
    {"niveau": 2, "nom": "petit modèle local (7-8 B)", "local": True, "contexte": 2000, "eur_par_1000": 0.0},
    {"niveau": 3, "nom": "modèle local 14 B", "local": True, "contexte": 6000, "eur_par_1000": 0.0},
    {"niveau": 4, "nom": "gros modèle local de nuit (~30 B)", "local": True, "contexte": 16000, "eur_par_1000": 0.0},
    {"niveau": 5, "nom": "abonnement Claude", "local": False, "contexte": 50000, "eur_par_1000": 0.0},
    {"niveau": 6, "nom": "API payante", "local": False, "contexte": 100000, "eur_par_1000": 0.012},
]
PALIERS = (0.5, 0.8, 1.0)


def palier(part):
    """0, 50, 80 ou 100 : le dernier palier franchi (alerte à 50 et 80 %, blocage à 100 %)."""
    franchi = 0
    for p in PALIERS:
        if part >= p:
            franchi = int(p * 100)
    return franchi


def niveaux_permis(fiche, budget, r=None):
    """Les niveaux autorisés pour cette fiche de tâche, avec la raison des refus."""
    r = reglages(r)
    permis, refus = [], {}
    for n in NIVEAUX:
        k = n["niveau"]
        if k < fiche["difficulte"]:
            refus[k] = "trop faible pour cette tâche"
        elif fiche["sensible"] and not n["local"]:
            refus[k] = "note sensible : jamais hors de la machine"
        elif k == 4 and not budget.get("nuit", False):
            refus[k] = "le gros modèle local ne tourne que la nuit"
        elif k == 5 and palier(budget.get("abonnement", 0.0) / r["part_abonnement"]) >= 100:
            refus[k] = "part réservée de l'abonnement épuisée (100 %)"
        elif k == 5 and palier(budget.get("abonnement", 0.0) / r["part_abonnement"]) >= 80 and fiche["difficulte"] < 5:
            refus[k] = "abonnement au-delà de 80 % : réservé aux tâches difficiles"
        elif k == 6 and palier(budget.get("api_eur", 0.0) / r["budget_api_eur"]) >= 100:
            refus[k] = f"plafond de {r['budget_api_eur']:.0f} € atteint (100 %) : bloqué"
        elif k == 6 and fiche["difficulte"] < 6 and fiche["contexte_jetons"] < 50000:
            refus[k] = "API payante réservée aux grosses tâches"
        else:
            permis.append(k)
    return permis, refus


def reussite_estimee(scores, type_tache, niveau):
    """Probabilité de réussite apprise (lissée : (succès + 1) / (essais + 2))."""
    s = scores.get(f"{type_tache}|{niveau}", {"succes": 0, "echecs": 0})
    return (s["succes"] + 1) / (s["succes"] + s["echecs"] + 2)


def choisir(fiche, budget, scores=None, r=None):
    """Le niveau le moins coûteux suffisant. Renvoie {"niveau", "raison", "refus", "permis"}."""
    r = reglages(r)
    permis, refus = niveaux_permis(fiche, budget, r)
    if not permis:
        return {"niveau": None, "raison": "aucun niveau permis : tâche bloquée", "refus": refus, "permis": []}
    choix = permis[0]
    raison = "le moins coûteux suffisant"
    if r["apprentissage_routeur"] and scores:
        for k in permis:
            if reussite_estimee(scores, fiche["type"], k) >= r["seuil_escalade"]:
                choix, raison = k, f"réussite apprise ≥ {r['seuil_escalade']:.0%}"
                break
        else:
            # aucun niveau prouvé : le moins cher qui n'a pas fait la preuve de son échec (exploration
            # prudente) ; seulement si tous ont échoué, le plus fort permis
            pas_mauvais = [k for k in permis if reussite_estimee(scores, fiche["type"], k) >= 0.5]
            if pas_mauvais:
                choix, raison = pas_mauvais[0], "aucun niveau prouvé : le moins cher pas encore en échec"
            else:
                choix, raison = permis[-1], "tous en échec : le plus fort permis"
    return {"niveau": choix, "raison": raison, "refus": refus, "permis": permis}


def escalader(choix):
    """Après un échec : le niveau permis suivant, UNE seule fois (None s'il n'y en a pas)."""
    suivants = [k for k in choix["permis"] if k > choix["niveau"]]
    return suivants[0] if suivants else None


def apprendre(scores, type_tache, niveau, reussi):
    s = dict(scores)
    cle = f"{type_tache}|{niveau}"
    e = dict(s.get(cle, {"succes": 0, "echecs": 0}))
    e["succes" if reussi else "echecs"] += 1
    s[cle] = e
    return s


def cout(niveau, jetons):
    return NIVEAUX[niveau - 1]["eur_par_1000"] * jetons / 1000


def contexte(notes_retenues, niveau, longueurs):
    """Le contexte à la bonne taille : les notes retenues, dans l'ordre, tant qu'elles tiennent."""
    limite = NIVEAUX[niveau - 1]["contexte"]
    total, ids = 0, []
    for nid in notes_retenues:
        if total + longueurs[nid] > limite:
            break
        total += longueurs[nid]
        ids.append(nid)
    return {"ids": ids, "jetons": total, "limite": limite}


def depense(budget, niveau, jetons, r=None):
    """Ajoute le coût d'un appel. Renvoie (budget, alerte) ; l'alerte vaut 50, 80, 100 ou None."""
    r = reglages(r)
    b = dict(budget)
    avant = palier(b.get("api_eur", 0.0) / r["budget_api_eur"])
    if niveau == 6:
        b["api_eur"] = b.get("api_eur", 0.0) + cout(6, jetons)
    if niveau == 5:
        b["abonnement"] = b.get("abonnement", 0.0) + jetons / 2_000_000
    apres = palier(b.get("api_eur", 0.0) / r["budget_api_eur"])
    return b, (apres if apres > avant else None)
