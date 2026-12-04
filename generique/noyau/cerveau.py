"""
Cerveau (toujours présent) : rêve de nuit et idée du matin. Jumeau JS : interface/js/noyau/cerveau.js.
Le rêve relie des notes qui partagent des mots importants, SEULEMENT à l'intérieur d'un même projet
(aucune synapse entre projets). Plafond réglable : nombre de notes relues par nuit.
"""

import re

RE_MOT = re.compile(r"[^\W\d_]+")


def mots_importants(texte):
    return {m.lower() for m in RE_MOT.findall(texte or "") if len(m) >= 6}


def rever(notes, plafond=100):
    """{relues, liens: [[id_a, id_b, poids]]} ; les notes les plus récentes d'abord (date puis identifiant)."""
    choisies = sorted(notes, key=lambda n: (n.get("date", ""), n["id"]), reverse=True)[:plafond]
    mots = {n["id"]: mots_importants(n.get("titre", "") + " " + n.get("contenu", "")) for n in choisies}
    liens = []
    for i, a in enumerate(choisies):
        for b in choisies[i + 1:]:
            if a.get("projet") != b.get("projet"):
                continue  # étanchéité : jamais de lien entre deux projets
            communs = len(mots[a["id"]] & mots[b["id"]])
            if communs >= 2:
                x, y = sorted([a["id"], b["id"]])
                liens.append([x, y, communs])
    liens.sort(key=lambda l: (-l[2], l[0], l[1]))
    return {"relues": len(choisies), "liens": liens}


def idee(notes, jour):
    """La note à relire ce matin (choix stable pour une date « AAAA-MM-JJ »), ou None."""
    if not notes:
        return None
    tri = sorted(notes, key=lambda n: n["id"])
    k = sum(int(c) for c in jour if c.isdigit())
    return tri[k % len(tri)]["id"]
