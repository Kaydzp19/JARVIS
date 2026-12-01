"""
Le rêve du coffre de révisions (jumeau : demo/projets/revisions/moteur/reve_revisions.js), pendant la nuit :
points faibles et chapitres à renforcer, liens manquants entre chapitres existants, doublons et contradictions
entre cours, séances du lendemain à préparer (notes prêtes avant le réveil). Code seul, aucune IA.
"""

import re

from projets.revisions.seances.seance import TITRE_CHAPITRE, chapitres_existants, est_conflit, norm

DEF = re.compile(r"^([^:\n]{2,40}?) : (.+)$")


def points_faibles(historique, notes, matieres):
    """Chapitres « difficiles » ou « pas faits », et matières sous la moyenne de la classe (calcul LOCAL)."""
    res = {}
    for h in historique:
        if not h["fait"] or h.get("ressenti") == "difficile":
            k = (h["matiere"], h["chapitre"])
            res.setdefault(k, []).append("séance pas faite" if not h["fait"] else "ressenti difficile")
    faibles = [{"matiere": m, "chapitre": c, "raisons": sorted(set(r))} for (m, c), r in sorted(res.items())]
    for pronote, dossier in sorted(matieres.items()):
        ns = [n for n in notes if n["matiere"] == pronote]
        if ns:
            el = sum(n["note"] * 20.0 / n["sur"] for n in ns) / len(ns)
            cl = sum(n["moyenne_classe"] * 20.0 / n["sur"] for n in ns) / len(ns)
            if el < cl:
                faibles.append({"matiere": dossier, "chapitre": None, "raisons": ["résultats sous la moyenne de la classe"]})
    return faibles


def _definitions(texte):
    res = {}
    for l in texte.splitlines():
        m = DEF.match(re.sub(r"\s\^[pt][\w-]+$", "", l.strip().lstrip("> ")))
        if m and len(m.group(1).split()) <= 4 and not m.group(1).lower().startswith(("exemple", "attention", "méthode", "règle", "formule", "données")):
            res[norm(m.group(1))] = (m.group(1), m.group(2).strip())
    return res


def doublons_contradictions(fichiers, matiere):
    """Même terme défini dans deux cours du même dossier : identique = doublon, différent = contradiction à vérifier."""
    chemins = {f["chemin"] for f in fichiers}
    cours = [f for f in sorted(fichiers, key=lambda f: f["chemin"]) if f["chemin"].startswith(matiere + "/") and not f.get("marqueur_icloud")
             and not est_conflit(f["chemin"], chemins) and not TITRE_CHAPITRE.match(f["chemin"].rsplit("/", 1)[-1][:-3])]
    vus, res = {}, []
    for f in cours:
        for k, (terme, d) in sorted(_definitions(f["texte"]).items()):
            if k in vus and vus[k][0] != f["chemin"]:
                autre, d0 = vus[k]
                a, b = set(norm(d).split()), set(norm(d0).split())
                proche = len(a & b) / max(1, len(a | b)) >= 0.6
                res.append({"terme": terme, "fichiers": [autre, f["chemin"]],
                            "genre": "doublon" if proche else "contradiction (à vérifier)"})
            else:
                vus[k] = (f["chemin"], d)
    return res


def _corps(texte):
    if texte.startswith("---\n"):
        fin = texte.find("\n---", 4)
        if fin > 0:
            return texte[fin + 4:]
    return texte


def liens_manquants(fichiers, matiere, min_communs=2):
    """Chapitres existants qui parlent des mêmes notions sans se citer."""
    ex = chapitres_existants(fichiers, matiere)
    par_titre = {f["chemin"].rsplit("/", 1)[-1][:-3]: f for f in fichiers if f["chemin"].startswith(matiere + "/")}
    mots = {t: set(w for w in norm(_corps(par_titre[t]["texte"])).split() if len(w) >= 6) for t in ex if t in par_titre}
    if len(mots) >= 3:                                   # un mot présent dans TOUS les chapitres ne dit rien
        partout = set.intersection(*mots.values())
        mots = {t: m - partout for t, m in mots.items()}
    res = []
    for i, a in enumerate(ex):
        for b in ex[i + 1:]:
            if a not in mots or b not in mots:
                continue
            communs = sorted(mots[a] & mots[b])
            lie = f"[[{b}]]" in par_titre[a]["texte"] or f"[[{a}]]" in par_titre[b]["texte"]
            if len(communs) >= min_communs and not lie:
                res.append({"a": a, "b": b, "communs": communs[:5]})
    return res


def rever(plan, historique, fichiers, pronote, matieres, demain):
    """Le compte rendu de la nuit pour le coffre de révisions."""
    dossiers = sorted(set(matieres.values()))
    return {"points_faibles": points_faibles(historique, pronote.get("notes", []), matieres),
            "liens_manquants": [x for d in dossiers for x in liens_manquants(fichiers, d)],
            "doublons_contradictions": [dict(x, matiere=d) for d in dossiers for x in doublons_contradictions(fichiers, d)],
            "a_preparer": [s["id"] for s in plan.get("seances", []) if s["debut"].startswith(demain) and s["statut"] == "prevue"]}
