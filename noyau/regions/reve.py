"""
Le rêve de nuit : 4 phases, de 00 h 00 à 05 h 45 (arrêt strict), retour en veille à 06 h 00.
  1 TRI      oubli et archivage des synapses (plasticité), rejeu des notes récentes, doublons
  2 ANALYSE  relecture de chaque note : orphelines (sans lien), à revoir (vieilles)
  3 RÊVE     rapprochement de notes ÉLOIGNÉES d'un même projet : N idées candidates (5 par défaut)
  4 RÉVEIL   notation des idées ; une seule gardée par projet (ou une au total), proposée en jaune
             avec ses notes sources ; une idée trop proche d'une idée rejetée est pénalisée
             (la raison du rejet est mémorisée pour ne pas la répéter).
Identique en JavaScript : demo/moteur/reve.js.
"""

from noyau.regions import amygdale, hippocampe, langage, neocortex
from noyau.regions.commun import Hasard, graine, jours_entre, q, reglages, trier


def minutes(hhmm):
    h, m = hhmm.split(":")
    return int(h) * 60 + int(m)


def moment(hhmm, r=None):
    """« nuit » entre debut_nuit et fin_nuit, « reveil » jusqu'à la veille, sinon « veille »."""
    r = reglages(r)
    t = minutes(hhmm)
    if minutes(r["debut_nuit"]) <= t < minutes(r["fin_nuit"]):
        return "nuit"
    if minutes(r["fin_nuit"]) <= t < minutes(r["veille"]):
        return "reveil"
    return "veille"


def doublons(notes, vecs, seuil=0.9):
    res = []
    for i, a in enumerate(notes):
        for b in notes[i + 1:]:
            if a["projet"] == b["projet"] and langage.cosinus(vecs[a["id"]], vecs[b["id"]]) >= seuil:
                res.append([a["id"], b["id"]])
    return res


def analyse(notes, synapses, aujourd_hui):
    liees = {s["a"] for s in synapses if not s["archivee"]} | {s["b"] for s in synapses if not s["archivee"]}
    return {"relues": len(notes),
            "orphelines": sorted(n["id"] for n in notes if n["id"] not in liees and not n.get("quarantaine")),
            "a_revoir": sorted(n["id"] for n in notes if jours_entre(n["date"], aujourd_hui) > 90)}


def _distances(ids, synapses):
    voisins = {i: set() for i in ids}
    for s in synapses:
        if not s["archivee"] and s["a"] in voisins and s["b"] in voisins:
            voisins[s["a"]].add(s["b"])
            voisins[s["b"]].add(s["a"])
    return voisins


def candidates(notes, synapses, vecs, importances, projet, aujourd_hui, rejetees=(), r=None):
    """Idées candidates : deux notes éloignées (ni liées, ni voisines communes) mais un peu proches par le sens."""
    r = reglages(r)
    # Ni quarantaine, ni note sensible : le rêve ne rapproche que des notes sûres.
    du = [n for n in notes if n["projet"] == projet and not n.get("quarantaine") and not n.get("sensible")]
    voisins = _distances([n["id"] for n in du], synapses)
    paires = []
    for i, a in enumerate(du):
        for b in du[i + 1:]:
            if b["id"] in voisins[a["id"]] or voisins[a["id"]] & voisins[b["id"]]:
                continue
            sens = langage.cosinus(vecs[a["id"]], vecs[b["id"]])
            if 0.05 <= sens <= 0.7:
                paires.append({"a": a["id"], "b": b["id"], "sens": sens})
    paires = sorted(paires, key=lambda p: (-q(p["sens"]), p["a"], p["b"]))[: 4 * r["nb_candidates"]]
    h = Hasard(graine(projet, aujourd_hui))
    for k in range(len(paires) - 1, 0, -1):          # mélange déterministe (Fisher-Yates)
        j = int(h.suivant() * (k + 1))
        paires[k], paires[j] = paires[j], paires[k]
    titres = {n["id"]: n["titre"] for n in du}
    res = []
    for p in paires[: r["nb_candidates"]]:
        commun = sorted(set(langage.mots(titres[p["a"]])) & set(langage.mots(titres[p["b"]])))
        idee = f"Rapprocher « {titres[p['a']]} » et « {titres[p['b']]} »" + (f" (piste : {commun[0]})" if commun else "")
        imp = max(importances.get(p["a"], 0.0), importances.get(p["b"], 0.0))
        penalite, raison_penalite = 0.0, None
        for rej in rejetees:
            if {rej["a"], rej["b"]} == {p["a"], p["b"]} or rej["a"] in (p["a"], p["b"]) and rej["b"] in (p["a"], p["b"]):
                penalite, raison_penalite = 0.5, rej["raison"]
            elif rej["projet"] == projet and {rej["a"], rej["b"]} & {p["a"], p["b"]}:
                penalite, raison_penalite = max(penalite, 0.2), rej["raison"]
        score = 0.4 * (1 - p["sens"]) + 0.4 * p["sens"] * 2 + 0.2 * imp - penalite
        res.append({"projet": projet, "a": p["a"], "b": p["b"], "idee": idee, "sens": p["sens"],
                    "importance": imp, "score": score, "penalite": penalite, "raison_penalite": raison_penalite})
    for k, c in enumerate(res):
        c["id"] = k + 1
    return res


def reveil(toutes, r=None):
    """Une idée gardée par projet (ou une seule au total, réglage une_idee_par_projet)."""
    r = reglages(r)
    if not r["une_idee_par_projet"]:
        meilleures = trier(toutes, "score")
        return meilleures[:1]
    gardees = []
    for projet in sorted({c["projet"] for c in toutes}):
        du = trier([c for c in toutes if c["projet"] == projet], "score")
        if du:
            gardees.append(du[0])
    return gardees


def nuit_complete(notes, synapses, modele, aujourd_hui, servies=(), rejetees=(), r=None, vecs=None):
    """Une nuit entière, pure. Renvoie {"synapses", "compte_rendu"} (rien n'est écrit sans validation)."""
    r = reglages(r)
    vecs = vecs or neocortex.vecteurs(notes, modele)
    imp = amygdale.importances(notes, aujourd_hui, r=r)
    groupes = list(servies) + hippocampe.rejeu(notes, synapses, aujourd_hui, r)
    nouvelles, bilan = neocortex.nuit(synapses, groupes, imp, r)
    projets = sorted({n["projet"] for n in notes})
    toutes = []
    for p in projets:
        toutes += candidates(notes, nouvelles, vecs, imp, p, aujourd_hui, rejetees, r)
    gardees = reveil(toutes, r)
    return {"synapses": nouvelles, "compte_rendu": {
        "tri": {"renforcees": len(bilan["renforcees"]), "archivees": len(bilan["archivees"]),
                "rejouees": len(groupes) - len(servies), "doublons": doublons(notes, vecs)},
        "analyse": analyse(notes, nouvelles, aujourd_hui),
        "reve": {"candidates": len(toutes)},
        "reveil": {"idees": [{"projet": c["projet"], "idee": c["idee"], "sources": [c["a"], c["b"]],
                              "score": c["score"]} for c in gardees]},
        "ids_renforcees": bilan["renforcees"], "ids_archivees": bilan["archivees"]}}
