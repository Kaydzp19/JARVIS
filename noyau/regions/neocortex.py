"""
Néocortex : le coffre de notes et le graphe neurones / synapses.

Une note (neurone) : {"id", "projet", "titre", "texte", "date", "origine": "humain"|"agent"|"import",
"importance": nombre ou None (marquage humain), "sensible": bool, "quarantaine": bool,
"echeance": date ou None, "liens": [titres]}.
Une synapse : {"id", "a", "b", "poids", "epinglee", "archivee"} (dirigée a -> b).

Trois choses ici :
1. GRAPHE      les liens [[ ]] écrits à la main donnent les synapses de départ (0,1), JAMAIS
               entre deux projets (chaque projet est un coffre scellé).
2. PARCOURS    d'une sollicitation : notation de TOUS les neurones du projet (code + sens),
               propagation par les synapses selon leur poids, sélection des mieux notés.
               Un modèle ne lit jamais toutes les notes. La trace = ids, scores, liens.
3. PLASTICITÉ  la nuit : nouveau poids = (1 - oubli) × ancien + apprentissage × 1 si les deux
               notes ont servi ensemble ; plafond 1,0 ; archivage sous 0,05.
Identique en JavaScript : demo/moteur/neocortex.js.
"""

from noyau.regions import langage
from noyau.regions.commun import q, reglages, trier


# ------------------------------------------------------------------
# 1. Graphe
# ------------------------------------------------------------------

def synapses_de_depart(notes, r=None):
    """Une synapse a -> b par lien [[titre]] écrit dans a, vers une note du MÊME projet."""
    r = reglages(r)
    index = {}
    for n in notes:
        index.setdefault((n["projet"], langage.normaliser(n["titre"])), n["id"])
    resultat, vues = [], set()
    for n in sorted(notes, key=lambda x: x["id"]):
        for titre in n.get("liens", []):
            b = index.get((n["projet"], langage.normaliser(titre)))
            if b is None or b == n["id"] or (n["id"], b) in vues:
                continue
            vues.add((n["id"], b))
            resultat.append({"id": len(resultat) + 1, "a": n["id"], "b": b, "poids": r["poids_initial"],
                             "epinglee": False, "archivee": False, "projet": n["projet"]})
    return resultat


def synapses_entre_projets(notes, synapses):
    """Contrôle : les synapses qui relieraient deux projets (doit toujours être vide)."""
    projet = {n["id"]: n["projet"] for n in notes}
    return [s for s in synapses if projet.get(s["a"]) != projet.get(s["b"])]


def vecteurs(notes, modele):
    return {n["id"]: modele.vecteur(n["titre"] + "\n" + n["texte"]) for n in notes}


# ------------------------------------------------------------------
# 2. Parcours d'une sollicitation
# ------------------------------------------------------------------

def noter(notes, requete, synapses, modele, importances=None, r=None, vecs=None):
    """Étape 1 : chaque neurone reçoit un score (sens, mots, force, importance)."""
    r = reglages(r)
    importances = importances or {}
    vecs = vecs or vecteurs(notes, modele)
    qv = modele.vecteur(requete)
    qm = set(langage.mots(requete))
    mots_bruts = {}
    for n in notes:
        titre, texte = set(langage.mots(n["titre"])), set(langage.mots(n["texte"]))
        mots_bruts[n["id"]] = sum((3 if m in titre else 0) + (1 if m in texte else 0) for m in qm)
    mmax = max(mots_bruts.values(), default=0) or 1
    force = {}
    for s in synapses:
        if s["archivee"]:
            continue
        force[s["a"]] = force.get(s["a"], 0.0) + s["poids"]
        force[s["b"]] = force.get(s["b"], 0.0) + s["poids"]
    fmax = max(force.values(), default=0.0) or 1.0
    poids_imp = r["poids_importance"] if r["amygdale"] else 0.0
    resultat = []
    for n in notes:
        sens = max(0.0, langage.cosinus(qv, vecs[n["id"]]))
        m = mots_bruts[n["id"]] / mmax
        f = force.get(n["id"], 0.0) / fmax
        imp = importances.get(n["id"], 0.0)
        score = r["poids_sens"] * sens + r["poids_mots"] * m + r["poids_force"] * f + poids_imp * imp
        if n.get("quarantaine"):
            score = score * r["poids_non_valide"]    # non validée : cherchable, à poids réduit
        resultat.append({"id": n["id"], "score": score, "sens": sens, "mots": m, "force": f, "importance": imp})
    return trier(resultat, "score")


def propager(notation, synapses, notes, r=None):
    """Étape 2 : les graines activent leurs voisines le long des synapses, selon leur poids.
    Les notes en quarantaine sont cherchables mais n'ont aucun effet sur les synapses."""
    r = reglages(r)
    quarantaine = {n["id"] for n in notes if n.get("quarantaine")}
    score = {x["id"]: x["score"] for x in notation}
    voisins = {}
    for s in synapses:
        if s["archivee"] or s["a"] in quarantaine or s["b"] in quarantaine:
            continue
        voisins.setdefault(s["a"], []).append((s["b"], s["poids"], s["id"]))
        voisins.setdefault(s["b"], []).append((s["a"], s["poids"], s["id"]))
    for v in voisins.values():
        v.sort(key=lambda x: (x[2], x[0]))
    graines = [x["id"] for x in notation[: r["nb_graines"]] if x["score"] > 0 and x["id"] not in quarantaine]
    activation = {g: score[g] for g in graines}
    parent, traversees, front = {}, [], list(graines)
    for pas in range(1, r["pas"] + 1):
        suivant = []
        for u in front:
            for v, w, sid in voisins.get(u, []):
                apport = activation[u] * w * r["amorti"]
                if apport < r["seuil_propagation"]:
                    continue
                traversees.append({"synapse": sid, "de": u, "vers": v, "poids": w, "apport": apport, "pas": pas})
                if v not in graines and q(apport) > q(activation.get(v, 0.0)):
                    activation[v] = apport
                    parent[v] = u
                    suivant.append(v)
        front = suivant
    return {"graines": graines, "activation": activation, "parent": parent, "traversees": traversees}


def selectionner(notation, propagation, r=None):
    """Étape 3 : les mieux activés sont retenus ; ceux qui ont servi de passage sont notés à part."""
    r = reglages(r)
    graines = set(propagation["graines"])
    finals = [{"id": x["id"], "score": x["score"] + (0.0 if x["id"] in graines
                                                     else 0.5 * propagation["activation"].get(x["id"], 0.0))}
              for x in notation]
    retenues = [x for x in trier(finals, "score") if x["score"] > 0][: r["limite"]]
    ids = [x["id"] for x in retenues]
    intermediaires = set()
    for i in ids:
        n, garde = i, 0
        while n in propagation["parent"] and garde < 10:
            n, garde = propagation["parent"][n], garde + 1
            if n not in ids:
                intermediaires.add(n)
    return {"retenues": [dict(x, rang=k + 1) for k, x in enumerate(retenues)],
            "intermediaires": sorted(intermediaires)}


def solliciter(notes, requete, synapses, modele, projet, importances=None, r=None, vecs=None):
    """Le parcours complet, dans UN projet. Renvoie la trace (ids, scores, liens ; jamais de texte)."""
    r = reglages(r)
    du_projet = [n for n in notes if n["projet"] == projet]
    ids = {n["id"] for n in du_projet}
    syn = [s for s in synapses if s["a"] in ids and s["b"] in ids]
    notation = noter(du_projet, requete, syn, modele, importances, r, vecs)
    prop = propager(notation, syn, du_projet, r)
    sel = selectionner(notation, prop, r)
    utiles = {x["id"] for x in sel["retenues"]} | set(sel["intermediaires"])
    traversees = [t for t in prop["traversees"] if t["de"] in utiles and t["vers"] in utiles]
    return {"projet": projet, "requete": requete, "modele": modele.nom, "appel_ia": False,
            "notation": notation, "graines": prop["graines"], "synapses_traversees": traversees,
            "retenues": sel["retenues"], "intermediaires": sel["intermediaires"]}


# ------------------------------------------------------------------
# 3. Plasticité (la nuit)
# ------------------------------------------------------------------

def nuit(synapses, servies, importances=None, r=None):
    """
    Une nuit : oubli de chaque synapse, + apprentissage si ses deux notes ont servi ensemble.
    servies : liste de groupes [ids des notes utilisées ensemble, dans l'ordre de rang].
    Renvoie (nouvelles synapses, {"renforcees", "archivees"}).
    """
    r = reglages(r)
    importances = importances or {}
    couples = set()
    for groupe in servies:
        for i, a in enumerate(groupe):
            for b in groupe[i + 1:]:
                couples.add((a, b))
                if r["deux_sens"]:
                    couples.add((b, a))
    nouvelles, renforcees, archivees = [], [], []
    for s in synapses:
        s = dict(s)
        if s["archivee"]:
            nouvelles.append(s)
            continue
        servie = (s["a"], s["b"]) in couples
        if s.get("epinglee") and r["epinglage"]:
            oubli = 0.0
        else:
            ralenti = r["amygdale_ralentit_oubli"] * max(importances.get(s["a"], 0.0), importances.get(s["b"], 0.0)) \
                if r["amygdale"] else 0.0
            oubli = r["oubli"] * (1 - ralenti)
            if r["oubli_en_courbe"]:
                oubli = oubli / s.get("stabilite", 1)     # oubli en courbe : plus stable, moins d'oubli
        if r["oubli_en_courbe"]:
            if servie:
                # une réactivation ESPACÉE (après au moins N nuits sans usage) rend la synapse plus stable
                if s.get("repos", 0) >= r["espacement_min"]:
                    s["stabilite"] = s.get("stabilite", 1) + 1
                s["repos"] = 0
            else:
                s["repos"] = s.get("repos", 0) + 1
        s["poids"] = min(r["plafond"], (1 - oubli) * s["poids"] + (r["apprentissage"] if servie else 0.0))
        if servie:
            renforcees.append(s["id"])
        elif s["poids"] < r["seuil_archivage"] and not (s.get("epinglee") and r["epinglage"]):
            s["archivee"] = True
            archivees.append(s["id"])
        nouvelles.append(s)
    return nouvelles, {"renforcees": renforcees, "archivees": archivees}


def simuler_nuits(synapses, nb, servies_par_nuit=None, importances=None, r=None):
    """Plusieurs nuits d'affilée (Laboratoire : courbes sur 90 jours, mode « jour 30 »)."""
    historique = []
    for k in range(nb):
        servies = (servies_par_nuit or {}).get(k, [])
        synapses, bilan = nuit(synapses, servies, importances, r)
        actives = [s for s in synapses if not s["archivee"]]
        historique.append({"nuit": k + 1, "actives": len(actives), "archivees": len(synapses) - len(actives),
                           "renforcees": len(bilan["renforcees"]),
                           "poids_moyen": (sum(s["poids"] for s in actives) / len(actives)) if actives else 0.0})
    return synapses, historique
