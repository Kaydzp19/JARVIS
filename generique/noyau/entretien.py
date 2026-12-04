"""
Création d'un projet par ENTRETIEN : une question à la fois (but, sources, widgets, assistants, rythme), puis une
proposition de configuration complète, affichée dans « À valider » (rien n'est appliqué sans validation).
Démo : entretien scripté et moteur DÉTERMINISTE (jumeau JS : interface/js/noyau/entretien.js).
"""

import re

from .intentions import normaliser

QUESTIONS = ["but", "sources", "widgets", "assistants", "rythme"]
ICONES = [("livre", ["lire", "lecture", "livre", "etud", "apprend", "read", "book", "learn", "study"]),
          ("coeur", ["sante", "forme", "sommeil", "health", "fitness", "sleep"]),
          ("graphe", ["argent", "budget", "depense", "chiffre", "money", "finance"]),
          ("maison", ["maison", "cuisine", "jardin", "recette", "home", "garden", "cooking"]),
          ("outil", ["bricol", "code", "travail", "outil", "work", "tool"])]
SOURCES = ["fichier", "pdf", "photo", "scan", "audio", "depot", "document", "note", "file", "recording", "image"]
WIDGETS = [("courbe", ["progres", "courbe", "evolution", "progress", "trend", "curve"]),
           ("cocher", ["a faire", "liste", "tache", "todo", "task", "list"]),
           ("compteur", ["nombre", "combien", "compte", "count", "how many"])]
ASSISTANTS = [("resumeur", ["resum", "synthes", "summar"], ["lire_notes", "resumer"]),
              ("questionneur", ["quiz", "question", "interroge", "test me"], ["lire_notes", "chercher"]),
              ("trieur", ["class", "trie", "range", "sort", "organi"], ["lire_notes", "lire_depot"])]
NON = ["non", "aucun", "rien", "pas besoin", "no", "none", "nothing"]
REMPLISSAGE = ["je voudrais ", "je veux ", "j'aimerais ", "j aimerais ", "un projet pour ", "un projet de ", "projet pour ",
               "i want to ", "i would like to ", "i'd like to ", "a project to ", "a project for ", "pour ", "to "]


def _a(n, mots):
    return any(m in n for m in mots)


def nom_projet(but):
    texte = but.strip().rstrip(".!?")
    n = normaliser(texte)
    change = True
    while change:
        change = False
        for r in REMPLISSAGE:
            if n.startswith(r):
                texte, n, change = texte[len(r):], n[len(r):], True
    mots = texte.split()[:4]
    s = " ".join(mots)[:40].strip()
    return (s[:1].upper() + s[1:]) if s else ""


def construire(reponses, t, calendrier_cible=None):
    """
    reponses : {but, sources, widgets, assistants, rythme} (texte libre). Renvoie la proposition :
    {projet, widgets, assistants, traitements, regles} (sans identifiants ; ils sont créés à l'application).
    """
    r = {k: (reponses.get(k) or "") for k in QUESTIONS}
    nb = normaliser(r["but"])
    icone = next((i for i, mots in ICONES if _a(nb, mots)), "dossier")
    prop = {"projet": {"nom": nom_projet(r["but"]) or t("entretien.nom_defaut"), "icone": icone, "couleur": "#4cc9ff",
                       "ecriture": False},
            "widgets": [], "assistants": [], "traitements": [], "regles": []}
    nw = normaliser(r["widgets"])
    if not _a(nw, NON):
        for typ, mots in WIDGETS:
            if _a(nw, mots):
                prop["widgets"].append({"titre": t(f"entretien.widget.{typ}"), "type": typ, "source": "manuel"})
        if not prop["widgets"]:
            prop["widgets"].append({"titre": t("entretien.widget.nombre"), "type": "nombre", "source": "manuel"})
    na = normaliser(r["assistants"])
    if not _a(na, NON):
        for cle, mots, outils in ASSISTANTS:
            if _a(na, mots):
                prop["assistants"].append({"nom": t(f"entretien.assistant.{cle}"), "consigne": t(f"entretien.consigne.{cle}"),
                                           "outils": outils, "modele": "local_leger", "ecriture": "proposer"})
    ns = normaliser(r["sources"])
    if _a(ns, SOURCES) and not _a(ns, ["aucun", "rien", "none", "nothing"]):
        etapes = ["extraire", "verifier", "valider", "ranger"]
        prop["traitements"].append({"nom": t("entretien.traitement"), "declencheur": "depot", "etapes": etapes})
    nr = normaliser(r["rythme"])
    f = re.search(r"(\d+)\s*(?:fois|x|times)", nr)
    if f and calendrier_cible:
        duree = 60
        m = re.search(r"(\d+)\s*min", nr)
        h = re.search(r"(\d+)\s*h", nr)
        if m:
            duree = int(m.group(1))
        elif h:
            duree = int(h.group(1)) * 60
        duree = max(15, min(240, duree - duree % 15 if duree % 15 else duree))
        prop["regles"].append({"nom": prop["projet"]["nom"], "calendrier": calendrier_cible,
                               "duree": duree, "frequence": max(1, min(14, int(f.group(1))))})
    return prop
