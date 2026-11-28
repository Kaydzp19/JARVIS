"""
Cervelet / cortex moteur : les ROUTINES. Une même action réussie N fois de suite (seuil, 3 par
défaut) est proposée comme routine automatique — proposée seulement : elle passe par la garde.
Identique en JavaScript : demo/moteur/cervelet.js.
"""

from noyau.regions.commun import reglages


def routines(historique, deja=(), r=None):
    """historique : [{"action", "reussi"}] dans l'ordre. Renvoie les routines à proposer."""
    r = reglages(r)
    suite, propositions = {}, []
    for h in historique:
        a = h["action"]
        suite[a] = suite.get(a, 0) + 1 if h["reussi"] else 0
        if suite[a] >= r["seuil_routine"] and a not in deja and a not in [p["action"] for p in propositions]:
            propositions.append({"action": a, "reussites": suite[a],
                                 "raison": f"réussie {suite[a]} fois de suite : routine proposée (à valider)"})
    return propositions
