"""
La contribution du projet Révisions au briefing général (jumeau : demo/projets/revisions/moteur/briefing_revisions.js).
Le briefing du noyau ne connaît ni les séances ni les contrôles : le projet lui donne une section, ses points
d'attention (priorité 0 : les contrôles à 3 jours ou moins), un compteur pour la notification et l'urgence.
"""


def de(mot):
    """« de Maths », « d'Anglais »."""
    return ("d'" if mot[:1].lower() in "aeiouyéèêàâîïôûh" else "de ") + mot


def contribution(seances, controles):
    """seances : [{debut, matiere, type}] ; controles : [{matiere, dans_jours}] → {sections, points, resume, urgent}."""
    seances = sorted(seances or [], key=lambda x: x["debut"])
    controles = sorted(controles or [], key=lambda c: (c["dans_jours"], c["matiere"]))
    return {"sections": [{"titre": "Séances de révision", "vide": "Aucune aujourd'hui.",
                          "lignes": [f"{x['debut'][11:16]} · {x['matiere']} ({x['type']})" for x in seances]}],
            "points": [[0, f"Contrôle {de(c['matiere'])} dans {c['dans_jours']} jour{'s' if c['dans_jours'] > 1 else ''}."]
                       for c in controles if c["dans_jours"] <= 3],
            "resume": [{"n": len(seances), "mot": "séance"}],
            "urgent": any(c["dans_jours"] <= 1 for c in controles)}


def entree(e):
    """Une entrée « ancienne forme » (seances, controles mêlés au reste) → l'entrée générale avec la contribution du projet."""
    reste = {k: v for k, v in e.items() if k not in ("seances", "controles")}
    return dict(reste, projets=[contribution(e.get("seances"), e.get("controles"))] + reste.get("projets", []))
