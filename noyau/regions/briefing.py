"""
Le briefing du matin (jumeau : demo/moteur/briefing.js), préparé pendant la nuit et envoyé à la sortie du mode
Sommeil de l'iPhone (bus iCloud). Contenu : agenda du jour, séances prévues, 2 ou 3 points d'attention, idées du
rêve (une par projet), forme du jour, veille du jour. Les PROJETS (paquets) ajoutent leurs sections, leurs points
d'attention et leurs compteurs : le briefing reste général et ne connaît pas leur contenu.

Confidentialité : la NOTE complète reste locale (coffre, interface) ; la NOTIFICATION (qui peut passer par ntfy)
ne contient que des nombres, jamais un titre d'agenda, une note scolaire, une donnée de santé ou une idée.
"""

from noyau.regions import ton as T

AVIS_MEDICAL = "Ceci n'est pas un avis médical."


def points_attention(e):
    """2 ou 3 points, du plus urgent au moins urgent (les points des projets arrivent avec leur priorité)."""
    pts = [tuple(x) for p in e.get("projets", []) for x in p.get("points", [])]
    for a in e.get("alertes", []):
        pts.append((1, a))
    if e.get("a_valider"):
        pts.append((2, f"{e['a_valider']} proposition(s) attendent votre validation."))
    if e.get("a_relire"):
        pts.append((3, f"{e['a_relire']} passage(s) ⚠ à relire."))
    return [t for _, t in sorted(pts, key=lambda x: x[0])][:3]


def construire(e, ton="monsieur"):
    """e : {date, agenda:[{debut, titre}], alertes:[texte], a_valider:n, a_relire:n, idees:[{projet, idee}],
    forme:{texte}|None, veille:[{theme, titre}],
    projets:[{sections:[{titre, lignes, vide}], points:[[priorite, texte]], resume:[{n, mot}], urgent}]}"""
    jour = e["date"]
    lignes = [f"# Briefing du {jour[8:10]}/{jour[5:7]}", "", T.phrase("briefing", ton, jour), ""]
    agenda = sorted(e.get("agenda", []), key=lambda x: x["debut"])
    projets = e.get("projets", [])
    lignes += ["## Agenda", ""] + ([f"- {x['debut'][11:16]} · {x['titre']}" for x in agenda] or ["- Rien de prévu."]) + [""]
    for sec in (s for p in projets for s in p.get("sections", [])):
        lignes += [f"## {sec['titre']}", ""] + ([f"- {x}" for x in sec["lignes"]] or [f"- {sec['vide']}"]) + [""]
    pts = points_attention(e)
    lignes += ["## Points d'attention", ""] + ([f"- {p}" for p in pts] or ["- " + T.phrase("rien", ton, jour)]) + [""]
    idees = e.get("idees", [])
    lignes += ["## Idées de la nuit", ""] + ([f"- {i['projet']} : {i['idee']}" for i in idees] or ["- Pas d'idée gardée cette nuit."]) + [""]
    if e.get("forme"):
        lignes += ["## Forme du jour", "", e["forme"]["texte"], "", f"*{AVIS_MEDICAL}*", ""]
    if e.get("veille"):
        lignes += ["## Veille", ""] + [f"- {v['theme']} : {v['titre']}" for v in e["veille"][:5]] + [""]
    n_ag = len(agenda)
    comptes = "".join(f"{r['n']} {r['mot']}{'s' if r['n'] > 1 else ''}, " for p in projets for r in p.get("resume", []))
    fin = f"{n_ag} rendez-vous, {comptes}{len(pts)} point{'s' if len(pts) > 1 else ''} d'attention."
    texte = f"Votre briefing est prêt, Monsieur : {fin}" if T.ton_valide(ton) == "monsieur" else f"Briefing prêt : {fin}"
    urgent = any(p.get("urgent") for p in projets)
    return {"titre": f"Briefing {jour}", "note": "\n".join(lignes).rstrip() + "\n",
            "notification": {"niveau": "a_voir" if urgent else "info", "texte": texte}, "points": pts}
