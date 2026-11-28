"""
Mémoire de travail (cortex préfrontal) : le contexte COURT TERME d'une conversation, distinct de la
mémoire longue (les notes). Quelques éléments gardés « en tête » (3, 5 ou 9), qui s'effacent vite :
à chaque tour, leur force est multipliée par le déclin ; sous le seuil, ils sont oubliés ; s'il y a
trop d'éléments, le plus faible sort. Rappeler un élément le ravive.
Identique en JavaScript : demo/moteur/memoire.js.
"""

from noyau.regions.commun import q, reglages


def vide(r=None):
    r = reglages(r)
    return {"capacite": r["memoire_capacite"], "elements": [], "tour": 0}


def tour(etat, r=None):
    """Un tour de conversation passe : tout s'affaiblit, les éléments trop faibles sont oubliés."""
    r = reglages(r)
    elements = [dict(e, force=e["force"] * r["memoire_declin"]) for e in etat["elements"]]
    oublies = [e["cle"] for e in elements if e["force"] < r["memoire_seuil"]]
    return dict(etat, tour=etat["tour"] + 1, elements=[e for e in elements if e["force"] >= r["memoire_seuil"]]), oublies


def retenir(etat, cle, valeur, r=None):
    """Garde un élément en tête (force 1). Déjà là : ravivé. Trop plein : le plus faible sort."""
    elements = [e for e in etat["elements"] if e["cle"] != cle]
    elements.append({"cle": cle, "valeur": valeur, "force": 1.0, "depuis": etat["tour"]})
    sortis = []
    while len(elements) > etat["capacite"]:
        faible = min(elements, key=lambda e: (q(e["force"]), e["depuis"]))
        elements.remove(faible)
        sortis.append(faible["cle"])
    return dict(etat, elements=elements), sortis


def rappeler(etat, cle):
    trouve = next((e for e in etat["elements"] if e["cle"] == cle), None)
    if trouve is None:
        return etat, False
    return retenir(etat, cle, trouve["valeur"])[0], True


def simuler(conversation, capacite, r=None):
    """Laboratoire : sur une conversation [(retenir|rappeler, clé)], part des rappels réussis."""
    r = reglages(dict(r or {}, memoire_capacite=capacite))
    etat, reussis, rappels = vide(r), 0, 0
    for geste, cle in conversation:
        etat, _ = tour(etat, r)
        if geste == "retenir":
            etat, _ = retenir(etat, cle, cle, r)
        else:
            rappels += 1
            etat, ok = rappeler(etat, cle)
            reussis += 1 if ok else 0
    return {"rappels": rappels, "reussis": reussis, "taux": (reussis / rappels) if rappels else 0.0}
