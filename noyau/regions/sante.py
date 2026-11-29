"""
Santé (jumeau : demo/moteur/sante.js) : indicateurs de FORME et suggestions d'entraînement PRUDENTES.
Ceci n'est pas un avis médical. Données LOCALES seulement (jamais dans le dépôt, un événement, un journal).

- recuperation(...) : estimation PAR GROUPE MUSCULAIRE (volume × intensité des séances récentes, décroissance
  exponentielle réglable, sommeil et VFC). Ce n'est PAS le pourcentage de l'appli d'entraînement (non exportable) ;
- forme_du_jour(...) : sommeil, FC au repos, VFC comparés à VOTRE moyenne des 7 jours → texte + facteur de charge
  des révisions (1 ; 0,75 ; 0,5) ;
- seance_du_jour(...) : les groupes les mieux récupérés, sinon repos actif ;
- progression(...) : volume par semaine (widget).
"""

AVIS = "Ceci n'est pas un avis médical."
SANTE = {"demi_vie_h": 48.0, "seuil_fatigue": 30.0, "sommeil_cible_h": 8.0, "recup_min": 80, "recup_repos": 70}
GROUPES = ["jambes", "pectoraux", "dos", "epaules", "bras", "abdos"]
PROGRAMME = {"jambes": ["squats", "fentes"], "pectoraux": ["pompes"], "dos": ["tractions ou rowing"], "epaules": ["développé épaules"],
             "bras": ["curls", "dips"], "abdos": ["gainage"]}


def _r(s):
    return dict(SANTE, **(s or {}))


def _heures(a, b):
    from noyau.regions.planif import absolu
    return (absolu(b) - absolu(a)) / 60.0


def _moyenne(x):
    return sum(x) / len(x) if x else None


def recuperation(seances, jours, maintenant, r=None):
    """{groupe: pourcentage 0-100 (estimation)} au moment `maintenant`."""
    r = _r(r)
    fatigue = {g: 0.0 for g in GROUPES}
    for s in seances:
        h = _heures(s["date"] + "T18:00" if len(s["date"]) == 10 else s["date"], maintenant)
        if h < 0:
            continue
        for g, volume in sorted(s["groupes"].items()):
            if g in fatigue:
                fatigue[g] += volume * s.get("intensite", 2) * 0.5 ** (h / r["demi_vie_h"])
    malus = 0
    j = sorted(jours, key=lambda x: x["date"])
    if j:
        dernier = j[-1]
        if dernier.get("sommeil_h") is not None and dernier["sommeil_h"] < r["sommeil_cible_h"] - 1.5:
            malus += 10
        base = _moyenne([x["hrv"] for x in j[-8:-1] if x.get("hrv") is not None])
        if base and dernier.get("hrv") is not None and dernier["hrv"] < 0.9 * base:
            malus += 10
    return {g: max(0, min(100, int(100 * (1 - min(1.0, fatigue[g] / r["seuil_fatigue"])) + 0.5) - malus)) for g in GROUPES}


def forme_du_jour(jours, r=None):
    r = _r(r)
    j = sorted(jours, key=lambda x: x["date"])
    if not j:
        return {"score": None, "facteur": 1.0, "texte": "Pas de données de santé aujourd'hui.", "avis": AVIS}
    d, prec = j[-1], j[-8:-1]
    score, remarques = 100, []
    if d.get("sommeil_h") is not None:
        manque = max(0.0, r["sommeil_cible_h"] - d["sommeil_h"])
        score -= int(manque * 12 + 0.5)
        if manque >= 1:
            remarques.append(f"sommeil court ({_hm(d['sommeil_h'])})")
    for cle, sens, nom in (("fc_repos", 1, "fréquence cardiaque au repos un peu haute"), ("hrv", -1, "variabilité cardiaque un peu basse")):
        base = _moyenne([x[cle] for x in prec if x.get(cle) is not None])
        if base and d.get(cle) is not None and sens * (d[cle] - base) > 0.1 * base:
            score -= 15
            remarques.append(nom)
    score = max(0, min(100, score))
    facteur = 1.0 if score >= 60 else 0.75 if score >= 40 else 0.5
    etat = "bonne" if score >= 75 else "correcte" if score >= 60 else "moyenne" if score >= 40 else "basse"
    texte = f"Forme {etat}" + (f" : {', '.join(remarques)}." if remarques else ".")
    if facteur < 1:
        texte += f" Révisions allégées (×{str(facteur).replace('.', ',')})."
    return {"score": score, "facteur": facteur, "texte": texte, "avis": AVIS}


def _hm(h):
    m = int(h * 60 + 0.5)
    return f"{m // 60} h {m % 60:02d}"


def seance_du_jour(recup, derniers, r=None):
    """Les 1 ou 2 groupes les mieux récupérés (et les moins récemment travaillés), sinon repos actif."""
    r = _r(r)
    prets = sorted([g for g in GROUPES if recup[g] >= r["recup_min"]], key=lambda g: (derniers.get(g, ""), -recup[g], g))
    if not prets or max(recup.values()) < r["recup_repos"]:
        return {"type": "repos actif", "groupes": [], "exercices": ["marche de 30 minutes", "étirements doux"],
                "texte": "Repos actif aujourd'hui : marche et étirements.", "avis": AVIS}
    choix = prets[:2]
    ex = [e for g in choix for e in PROGRAMME[g]]
    return {"type": "renforcement", "groupes": choix, "exercices": ex,
            "texte": f"Séance du jour : {' et '.join(choix)} ({', '.join(ex)}), à votre rythme.", "avis": AVIS}


def progression(seances):
    """Volume total (volume × intensité) par semaine, de la plus ancienne à la plus récente."""
    from noyau.regions.planif import iso_jour, jour_num
    sem = {}
    for s in seances:
        n = jour_num(s["date"][:10])
        lundi = iso_jour(n - (n + 3) % 7)
        sem[lundi] = sem.get(lundi, 0) + sum(v * s.get("intensite", 2) for v in s["groupes"].values())
    return [{"semaine": k, "volume": sem[k]} for k in sorted(sem)]
