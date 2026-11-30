"""
Le briefing du matin (jumeau : demo/moteur/briefing.js), préparé pendant la nuit et envoyé à la sortie du mode
Sommeil de l'iPhone (bus iCloud). Contenu : agenda du jour, séances prévues, 2 ou 3 points d'attention, idées du
rêve (une par projet), forme du jour, veille du jour.

Confidentialité : la NOTE complète reste locale (coffre, interface) ; la NOTIFICATION (qui peut passer par ntfy)
ne contient que des nombres, jamais un titre d'agenda, une note scolaire, une donnée de santé ou une idée.
"""

from noyau.regions import ton as T

AVIS_MEDICAL = "Ceci n'est pas un avis médical."


def de(mot):
    """« de Maths », « d'Anglais »."""
    return ("d'" if mot[:1].lower() in "aeiouyéèêàâîïôûh" else "de ") + mot


def points_attention(e):
    """2 ou 3 points, du plus urgent au moins urgent."""
    pts = []
    if e.get("preparation"):                              # V3 : « Contrôle de … : prêt à X % (estimation). » (local seulement)
        pts.append((0, e["preparation"]))
    for c in sorted(e.get("controles", []), key=lambda c: (c["dans_jours"], c["matiere"])):
        if c["dans_jours"] <= 3:
            pts.append((0, f"Contrôle {de(c['matiere'])} dans {c['dans_jours']} jour{'s' if c['dans_jours'] > 1 else ''}."))
    for a in e.get("alertes", []):
        pts.append((1, a))
    if e.get("a_valider"):
        pts.append((2, f"{e['a_valider']} proposition(s) attendent votre validation."))
    if e.get("a_relire"):
        pts.append((3, f"{e['a_relire']} passage(s) ⚠ à relire."))
    return [t for _, t in sorted(pts, key=lambda x: x[0])][:3]


def construire(e, ton="monsieur"):
    """e : {date, agenda:[{debut, titre}], seances:[{debut, matiere, type}], controles:[{matiere, dans_jours}],
    alertes:[texte], a_valider:n, a_relire:n, idees:[{projet, idee}], forme:{texte}|None, veille:[{theme, titre}]}"""
    jour = e["date"]
    lignes = [f"# Briefing du {jour[8:10]}/{jour[5:7]}", "", T.phrase("briefing", ton, jour), ""]
    agenda = sorted(e.get("agenda", []), key=lambda x: x["debut"])
    seances = sorted(e.get("seances", []), key=lambda x: x["debut"])
    lignes += ["## Agenda", ""] + ([f"- {x['debut'][11:16]} · {x['titre']}" for x in agenda] or ["- Rien de prévu."]) + [""]
    lignes += ["## Séances de révision", ""] + ([f"- {x['debut'][11:16]} · {x['matiere']} ({x['type']})" for x in seances]
                                               or ["- Aucune aujourd'hui."]) + [""]
    pts = points_attention(e)
    lignes += ["## Points d'attention", ""] + ([f"- {p}" for p in pts] or ["- " + T.phrase("rien", ton, jour)]) + [""]
    idees = e.get("idees", [])
    lignes += ["## Idées de la nuit", ""] + ([f"- {i['projet']} : {i['idee']}" for i in idees] or ["- Pas d'idée gardée cette nuit."]) + [""]
    if e.get("forme"):
        lignes += ["## Forme du jour", "", e["forme"]["texte"], "", f"*{AVIS_MEDICAL}*", ""]
    if e.get("veille"):
        lignes += ["## Veille", ""] + [f"- {v['theme']} : {v['titre']}" for v in e["veille"][:5]] + [""]
    n_ag, n_se = len(agenda), len(seances)
    texte = (f"Votre briefing est prêt, Monsieur : {n_ag} rendez-vous, {n_se} séance{'s' if n_se > 1 else ''}, "
             f"{len(pts)} point{'s' if len(pts) > 1 else ''} d'attention." if T.ton_valide(ton) == "monsieur"
             else f"Briefing prêt : {n_ag} rendez-vous, {n_se} séance{'s' if n_se > 1 else ''}, {len(pts)} point{'s' if len(pts) > 1 else ''} d'attention.")
    urgent = any(c["dans_jours"] <= 1 for c in e.get("controles", []))
    return {"titre": f"Briefing {jour}", "note": "\n".join(lignes).rstrip() + "\n",
            "notification": {"niveau": "a_voir" if urgent else "info", "texte": texte}, "points": pts}
