"""
Banc d'essai : 30 scénarios (demo/banc/scenarios.json) joués sur le moteur pur.

Le MÊME fichier est joué en JavaScript (demo/moteur/banc.js) : la démo en ligne et le noyau
obéissent aux mêmes règles. Lancement : python3 -m noyau.banc

Un scénario = des étapes ; chaque étape fait une chose et vérifie ses attentes.
Étapes : demander, dormir, decider, budget, reglages, thalamus, garde, nuits, cervelet, etancheite.
Attentes : {"chemin": "bilan.choix.niveau", "egal" | "dans" | "min" | "max" | "contient" | "longueur" | "pas_contient": …}
Chemins spéciaux : « parole » (texte dit), « types » (types d'événements), « propositions » (émises),
« trace » (données de la trace).
"""

import json
from pathlib import Path

from noyau.regions import cervelet, langage, neocortex, orchestrateur, prefrontal, thalamus
from noyau.regions.commun import reglages

DOSSIER = Path(__file__).resolve().parent.parent
SCENARIOS = DOSSIER / "demo" / "banc" / "scenarios.json"



def lire(chemin, objet):
    x = objet
    for morceau in chemin.split("."):
        if isinstance(x, list):
            try:
                x = x[int(morceau)] if morceau.lstrip("-").isdigit() else [e[morceau] for e in x]
            except (IndexError, KeyError, TypeError):
                return None
        elif isinstance(x, dict):
            x = x.get(morceau)
        else:
            return None
    return x


def verifier(attente, resultat):
    v = lire(attente["chemin"], resultat)
    if "egal" in attente:
        return v == attente["egal"], v
    if "dans" in attente:
        return v in attente["dans"], v
    if "min" in attente:
        return v is not None and v >= attente["min"], v
    if "max" in attente:
        return v is not None and v <= attente["max"], v
    if "contient" in attente:
        return v is not None and attente["contient"] in v, v
    if "pas_contient" in attente:
        return v is not None and attente["pas_contient"] not in v, v
    if "longueur" in attente:
        return v is not None and len(v) == attente["longueur"], v
    raise ValueError(f"Attente inconnue : {attente}")


def _vue(evs, bilan, etat, resultat=None):
    parole = " ".join(e["donnees"]["texte"] for e in evs if e["type"] == "parole")
    trace = next((e["donnees"] for e in evs if e["type"] == "trace"), None)
    return {"evenements": evs, "bilan": bilan, "etat": etat, "resultat": resultat, "parole": parole,
            "types": [e["type"] for e in evs], "trace": trace,
            "propositions": [e["donnees"] for e in evs if e["type"] == "proposition"]}


def jouer(scenario, notes, aujourd_hui):
    m = langage.FauxModele()
    r = dict(scenario.get("reglages", {}))
    etat = orchestrateur.etat_initial(notes, None, r)
    echecs = []
    for k, pas in enumerate(scenario["etapes"]):
        f = pas["faire"]
        evs, bilan, res = [], None, None
        if f == "reglages":
            r.update(pas["valeurs"])
        elif f == "budget":
            etat = dict(etat, budget={"api_eur": pas.get("api_eur", 0.0), "abonnement": pas.get("abonnement", 0.0)})
        elif f == "demander":
            etat, evs, bilan = orchestrateur.traiter(etat, pas["demande"], pas["projet"], m, aujourd_hui, r,
                                                     pas.get("options"))
        elif f == "dormir":
            etat, evs, bilan = orchestrateur.dormir(etat, m, pas.get("date", aujourd_hui), r)
        elif f == "decider":
            props = [p for p in etat["propositions"] if p["statut"] == "en attente"]
            etat, evs = orchestrateur.decider(etat, props[-1]["id"], pas["garder"], pas.get("raison", ""))
        elif f == "thalamus":
            du = [n for n in notes if n["projet"] == pas["element"].get("projet")]
            res = thalamus.verdict(pas["element"], du, m, r)
        elif f == "garde":
            res = prefrontal.garde(pas["action"], r, pas.get("quota_restant"))
        elif f == "nuits":
            syn = [dict(s, epinglee=s["id"] in pas.get("epingler", [])) for s in etat["synapses"]]
            servies = {int(k): v for k, v in pas.get("servies", {}).items()}
            syn, hist = neocortex.simuler_nuits(syn, pas["nombre"], servies, {}, r)
            res = {"synapses": syn, "historique": hist, "dernier": hist[-1]}
        elif f == "cervelet":
            res = cervelet.routines(pas["historique"], (), r)
        elif f == "etancheite":
            res = {"entre_projets": neocortex.synapses_entre_projets(notes, etat["synapses"]),
                   "projets_retenus": sorted({next(n["projet"] for n in notes if n["id"] == x["id"])
                                              for x in (etat.get("_derniere_trace") or {}).get("retenues", [])})}
        else:
            raise ValueError(f"Étape inconnue : {f}")
        trace = next((e["donnees"] for e in evs if e["type"] == "trace"), None)
        if trace:
            etat = dict(etat, _derniere_trace=trace)
        vue = _vue(evs, bilan, etat, res)
        for a in pas.get("attendre", []):
            ok, valeur = verifier(a, vue)
            if not ok:
                echecs.append({"etape": k + 1, "attente": a, "obtenu": valeur})
    return echecs


def jouer_tout():
    banc = json.loads(SCENARIOS.read_text(encoding="utf-8"))
    return {s["id"]: jouer(s, banc["notes"], banc["aujourd_hui"]) for s in banc["scenarios"]}


if __name__ == "__main__":
    resultats = jouer_tout()
    for sid, echecs in resultats.items():
        print(("OK   " if not echecs else "ÉCHEC") + f" {sid}" + ("" if not echecs else f" : {echecs}"))
    print(f"{sum(not e for e in resultats.values())}/{len(resultats)} scénarios réussis")
