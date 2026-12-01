"""
Correction de copies (jumeau : demo/projets/revisions/moteur/copies.js). Vous faites les exercices sur papier, vous photographiez la
copie dans <Matière>/00_Depot/ ; le Réviseur la lit (lecteur d'écriture), puis CE module la compare aux corrigés
de la note de séance. Jamais présenté comme certain : chaque verdict a une confiance, « incertain » quand la
lecture est douteuse. Le résultat met à jour le ressenti (facile / correct / difficile) donc le besoin.
"""

import re

from projets.revisions.seances.seance import norm

ENTETE = re.compile(r"^### Exercice (\d+) \((\d+) pts\) · (.+)$")
NOMBRE = re.compile(r"-?\d+(?:[.,]\d+)?")
RESULTAT = re.compile(r"[=≈]\s*\$?\s*(-?\d+(?:[.,]\d+)?)")      # les valeurs juste après « = » ou « ≈ » : les résultats
SEUIL_LECTURE = 0.7
MOTS_GABARIT = {"attendus", "elements", "appliquer", "exemple", "remplace", "resultat", "erreur", "frequente", "solution", "applique"}


def corriges(note):
    """Les corrigés d'une note de séance : {numéro: {points, titre, attendus (nombres et mots-clés)}}."""
    res, cur = {}, None
    for l in note.splitlines():
        m = ENTETE.match(l)
        if m:
            cur = int(m.group(1))
            res[cur] = {"points": int(m.group(2)), "titre": m.group(3), "lignes": []}
            continue
        if cur and l.startswith("> - "):
            res[cur]["lignes"].append(l[4:])
    for c in res.values():
        texte = " ".join(x for x in c["lignes"] if not x.startswith("Erreur fréquente"))
        nombres = sorted({n.replace(",", ".") for n in RESULTAT.findall(texte)})
        mots = sorted({w for w in norm(texte).split() if len(w) >= 7 and w not in MOTS_GABARIT})[:6]
        c["attendus"] = {"nombres": nombres, "mots": mots}
    return res


def lire_copie(lignes):
    """Les réponses de la copie lue : {numéro: {texte, confiance}} (lignes « Ex 2 : … » ou « Exercice 2 : … »)."""
    res, cur = {}, None
    for l in lignes:
        m = re.match(r"^\s*(?:ex(?:ercice)?\.?)\s*(\d+)\s*[:)]\s*(.*)$", l["texte"], re.I)
        if m:
            cur = int(m.group(1))
            res[cur] = {"texte": m.group(2), "confiance": l.get("confiance", 1.0)}
        elif cur:
            res[cur]["texte"] += " " + l["texte"]
            res[cur]["confiance"] = min(res[cur]["confiance"], l.get("confiance", 1.0))
    return res


def corriger(note, lignes):
    """Verdict par exercice + note estimée sur 20 + ressenti déduit. Jamais certain."""
    cs, copie = corriges(note), lire_copie(lignes)
    details, total, obtenu = [], 0, 0.0
    for n in sorted(cs):
        c, rep = cs[n], copie.get(n)
        total += c["points"]
        if rep is None:
            details.append({"exercice": n, "verdict": "absent", "confiance": 1.0, "points": 0, "sur": c["points"],
                            "explication": "pas de réponse trouvée sur la copie"})
            continue
        nombres = {x.replace(",", ".") for x in NOMBRE.findall(rep["texte"])}
        mots = set(norm(rep["texte"]).split())
        attendus = c["attendus"]["nombres"] + c["attendus"]["mots"]
        trouves = [a for a in c["attendus"]["nombres"] if a in nombres] + [a for a in c["attendus"]["mots"] if a in mots]
        taux = len(trouves) / len(attendus) if attendus else 0.5
        conf = round(min(rep["confiance"], 0.95) * (0.6 + 0.4 * (1 if attendus else 0)), 2)
        if rep["confiance"] < SEUIL_LECTURE:
            verdict, conf = "incertain", round(rep["confiance"], 2)
        else:
            verdict = "juste" if taux >= 0.75 else "partiel" if taux >= 0.34 else "faux"
        pts = round(c["points"] * (1.0 if verdict == "juste" else 0.5 if verdict in ("partiel", "incertain") else 0.0), 1)
        obtenu += pts
        manque = [a for a in attendus if a not in trouves]
        details.append({"exercice": n, "verdict": verdict, "confiance": conf, "points": pts, "sur": c["points"],
                        "explication": ("lecture douteuse : à vérifier vous-même" if verdict == "incertain"
                                        else "éléments attendus trouvés" if not manque else "manque : " + ", ".join(manque[:4]))})
    part = obtenu / total if total else 0.0
    return {"details": details, "estimation_sur_20": round(20 * part, 1), "sur": 20,
            "ressenti": "facile" if part >= 0.8 else "correct" if part >= 0.5 else "difficile",
            "avertissement": "Correction proposée avec un niveau de confiance : ce n'est jamais une note certaine.",
            "a_verifier": [d["exercice"] for d in details if d["verdict"] == "incertain"]}
