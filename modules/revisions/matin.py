"""
Le MATIN : quand l'iPhone sort du mode Sommeil (bus iCloud), JARVIS assemble le briefing et l'envoie.

    contexte_planif(marqueurs, sante, jours)  → réglages du planificateur : nuits bloquées + forme du jour
    au_reveil(revisions, notifieur, ...)      → résumé des notifications de la nuit, puis le briefing (une notification)

La notification ne contient que des nombres (briefing.py) ; le détail (santé, notes) reste dans le coffre, en local.
"""

from noyau.regions import sante, sommeil


def contexte_planif(marqueurs, donnees_sante, jours):
    forme = sante.forme_du_jour(donnees_sante["jours"]) if donnees_sante else None
    rp = {"sommeil": sommeil.creneaux_sommeil(marqueurs, jours)}
    if forme and forme["score"] is not None and jours:
        rp["forme"] = {jours[0]: forme["facteur"]}
    return rp


def au_reveil(revisions, notifieur, jour, donnees_sante=None, veille=None, ton="monsieur"):
    extras = {}
    if donnees_sante:
        extras["forme"] = sante.forme_du_jour([j for j in donnees_sante["jours"] if j["date"] <= jour])
    if veille:
        extras["veille"] = [{"theme": t, "titre": a["titre"]} for t, l in sorted(veille.items()) for a in l[:1]]
    notifieur.reveil()
    b = revisions.briefing(jour, ton, extras)
    n = b["notification"]
    envoi = notifieur.notifier("JARVIS · briefing", n["texte"], n["niveau"])
    return {"briefing": b, "envoi": envoi}
