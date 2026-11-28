"""
Trace d'activation (marche A1) : comment JARVIS choisit les notes pour répondre.

Trois étapes, toutes par CODE (aucun appel à une IA payante) :
  1. NOTATION     chaque neurone reçoit un score : sens (modèle de sens, via l'adaptateur),
                  mots en commun (recherche plein texte) et force de ses synapses ;
  2. PROPAGATION  les 3 meilleurs neurones (« graines ») activent leurs voisins le long des
                  synapses, selon leur poids, sur deux pas ;
  3. SÉLECTION    les neurones les mieux activés sont retenus ; ceux qui ont servi de
                  passage sont notés à part.

La trace ne contient QUE des identifiants, des titres, des scores et des synapses :
JAMAIS le contenu des notes. Rien n'est écrit (lecture seule).
"""

import json

from noyau import modeles_sens, projets, synapses
from noyau.outils import mots_cles

POIDS = {"sens": 0.55, "mots": 0.25, "force": 0.20}
AMORTI = 0.8          # ce qu'une activation garde en traversant une synapse (× poids)
PAS = 2               # nombre de pas de propagation
SEUIL = 0.002         # en dessous, l'apport d'une synapse est ignoré
NB_GRAINES = 3


def _vecteurs(projet, notes, modele, racine):
    """Vecteurs de sens des notes : ceux de l'index s'ils viennent du même modèle, sinon calculés."""
    conn = projets._connexion(projet, racine)
    try:
        stockes = {r["note_id"]: json.loads(r["vecteur"]) for r in conn.execute(
            "SELECT note_id, vecteur FROM embeddings WHERE modele = ?", (modele.nom,))}
    finally:
        conn.close()
    resultat = {}
    for n in notes:
        if n["id"] in stockes:
            resultat[n["id"]] = stockes[n["id"]]
        else:
            try:
                resultat[n["id"]] = modele.vecteur(n["titre"] + "\n" + projets.lire_note(projet, n["id"], racine))
            except (OSError, KeyError):
                resultat[n["id"]] = []
    return resultat


def tracer(projet, requete, limite=6, racine=None, modele=None):
    limite = max(1, min(int(limite or 6), 30))
    modele = modele or modeles_sens.choisir()
    notes = projets.lister_notes(projet, racine)
    titres = {n["id"]: n["titre"] for n in notes}
    sensibles = {n["id"] for n in notes if n["sensible"]}
    vide = {"projet": projet, "requete": requete, "modele": modele.nom, "appel_ia": False,
            "etapes": {"notation": [], "propagation": {"graines": [], "synapses_traversees": []},
                       "selection": {"retenues": [], "intermediaires": []}}}
    if not notes:
        return vide

    # ---- 1. notation ----
    qv = modele.vecteur(requete or "")
    vecteurs = _vecteurs(projet, notes, modele, racine)
    fts = (projets.rechercher(projet, requete, 200, racine) or []) if mots_cles(requete or "") else []
    pertinence = {r["id"]: r["score"] for r in fts}
    pmax = max(pertinence.values(), default=0) or 1.0
    liens = [s for s in synapses.lister_synapses(projet, racine, avec_archivees=False)]
    voisins, force = {}, {}
    for s in liens:
        a, b, w = s["note_source"], s["note_cible"], s["poids"]
        voisins.setdefault(a, []).append((b, w, s["id"]))
        voisins.setdefault(b, []).append((a, w, s["id"]))
        force[a] = force.get(a, 0.0) + w
        force[b] = force.get(b, 0.0) + w
    fmax = max(force.values(), default=0) or 1.0
    notation = []
    for n in notes:
        sens = max(0.0, modeles_sens.cosinus(qv, vecteurs.get(n["id"], [])))
        mots = pertinence.get(n["id"], 0.0) / pmax
        fo = force.get(n["id"], 0.0) / fmax
        notation.append({"id": n["id"], "titre": n["titre"],
                         "score": round(POIDS["sens"] * sens + POIDS["mots"] * mots + POIDS["force"] * fo, 4),
                         "sens": round(sens, 4), "mots": round(mots, 4), "force": round(fo, 4)})
    notation.sort(key=lambda x: (-x["score"], x["id"]))
    score = {x["id"]: x["score"] for x in notation}

    # ---- 2. propagation ----
    graines = [x["id"] for x in notation[:NB_GRAINES] if x["score"] > 0]
    activation = {g: score[g] for g in graines}
    parent, traversees = {}, []
    front = list(graines)
    for pas in range(1, PAS + 1):
        suivant = []
        for u in front:
            for v, w, sid in voisins.get(u, []):
                apport = activation[u] * w * AMORTI
                if apport < SEUIL:
                    continue
                traversees.append({"synapse": sid, "de": u, "vers": v, "poids": round(w, 3),
                                   "apport": round(apport, 4), "pas": pas})
                if apport > activation.get(v, 0.0) and v not in graines:
                    activation[v] = apport
                    parent[v] = u
                    suivant.append(v)
        front = suivant

    # ---- 3. sélection ----
    final = {i: score[i] + 0.5 * activation.get(i, 0.0) * (0 if i in graines else 1) for i in titres}
    retenues = [i for i in sorted(final, key=lambda i: (-final[i], i)) if final[i] > 0][:limite]
    intermediaires = set()
    for i in retenues:
        n, garde = i, 0
        while n in parent and garde < 10:
            n, garde = parent[n], garde + 1
            if n not in retenues:
                intermediaires.add(n)
    utiles = set(retenues) | intermediaires
    return {
        "projet": projet, "requete": requete, "modele": modele.nom, "appel_ia": False,
        "etapes": {
            "notation": notation,
            "propagation": {"graines": graines,
                            "synapses_traversees": [t for t in traversees if t["de"] in utiles and t["vers"] in utiles]
                            or traversees[:20]},
            "selection": {
                "retenues": [{"id": i, "titre": titres[i], "score": round(final[i], 4), "rang": r + 1,
                              "sensible": i in sensibles} for r, i in enumerate(retenues)],
                "intermediaires": sorted(intermediaires),
            },
        },
    }


def resume(trace):
    """Une ligne de journal : chiffres seulement."""
    e = trace["etapes"]
    return (f"{len(e['notation'])} neurone(s) noté(s), {len(e['propagation']['synapses_traversees'])} "
            f"synapse(s) traversée(s), {len(e['selection']['retenues'])} note(s) retenue(s) "
            f"(modèle {trace['modele']})")
