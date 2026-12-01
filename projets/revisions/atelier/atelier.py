"""
L'Atelier de cours (remplace NotebookLM), 100 % sur le coffre de révisions — jumeau de demo/projets/revisions/moteur/atelier.js.

Règle d'or : si la réponse n'est pas dans tes sources, l'Atelier le DIT ; jamais de réponse sans citation
(fichier + ligne, page « ^p2-l1 » ou minute « ^t00-01-30 »). Tout est extrait des sources, rien n'est inventé.
Recherche limitée au coffre (et à une matière si on veut) ; les notes « à relire » pèsent moins (réglage).

Fonctions : passages, repondre, resume, plan, frise, glossaire, fiche, quiz (et cartes), carte_mentale,
dix_ans (« comme si j'avais 10 ans »), comparer (deux chapitres), script_audio (désactivé par défaut).
"""

import re

from noyau.regions import langage as L
from noyau.regions.commun import q
from projets.revisions.seances.seance import TITRE_CHAPITRE, couper, est_conflit, extrait, norm

ATELIER = {"atelier_idf": True, "atelier_seuil": 0.75, "atelier_voisins": True, "atelier_poids_non_valide": True, "poids_non_valide": 0.8,
           "atelier_max_passages": 3, "atelier_audio": False, "atelier_classement": True, "atelier_derive_reduit": True, "poids_derive": 0.85}
AVANT = {"atelier_idf": False, "atelier_seuil": 0.0, "atelier_poids_non_valide": False, "atelier_classement": False, "atelier_voisins": False}   # recherche naïve
BLOC = re.compile(r"\s\^([pt])(\d+)-(?:l(\d+)|(\d+)-(\d+))$")
QUESTION = set(L.mots("quoi quel quelle quels quelles comment pourquoi quand combien où qui que qu est ce c définition définis "
                      "donne explique dis rappelle signifie veut dire cela vaut valent fait font utilise utiliser sert faut dit disent ete etait etaient"))
ANNEE = re.compile(r"\b(1[5-9]\d\d|20\d\d)\b")


def reglages_atelier(s=None):
    r = dict(ATELIER)
    r.update(s or {})
    return r


def _front(texte):
    if texte.startswith("---\n"):
        fin = texte.find("\n---", 4)
        if fin > 0:
            return texte[4:fin], texte[fin + 4:]
    return "", texte


def citation(p):
    if p.get("page"):
        return f"{p['fichier']}, page {p['page']}"
    if p.get("minute"):
        return f"{p['fichier']}, à {p['minute']}"
    return f"{p['fichier']}, ligne {p['ligne']}"


def passages(fichiers, matiere=None, r=None):
    """Les passages citables du coffre (une ligne de contenu = un passage)."""
    r = reglages_atelier(r)
    chemins = {f["chemin"] for f in fichiers}
    res = []
    for f in sorted(fichiers, key=lambda f: f["chemin"]):
        ch = f["chemin"]
        if f.get("marqueur_icloud") or f.get("conflit") or est_conflit(ch, chemins) or not ch.endswith(".md"):
            continue
        if matiere and not ch.startswith(matiere + "/"):
            continue
        tete, corps = _front(f["texte"])
        decal = f["texte"][:len(f["texte"]) - len(corps)].count("\n")
        a_relire = "statut: à relire" in tete or bool(f.get("quarantaine"))
        poids = r["poids_non_valide"] if (a_relire and r["atelier_poids_non_valide"]) else 1.0
        # une note de séance générée par JARVIS est DÉRIVÉE du cours : on cite d'abord l'original
        derive = "statut:" in tete and bool(TITRE_CHAPITRE.match(ch.rsplit("/", 1)[-1][:-3]))
        if derive and r["atelier_derive_reduit"]:
            poids *= r["poids_derive"]
        titre, partie, code, consignes = None, None, False, False
        for k, brut in enumerate(corps.split("\n")):
            ligne = brut.rstrip()
            if ligne.startswith("```"):
                code = not code
                continue
            t = ligne.strip()
            if not t or code or t.startswith("|") or t == "---":
                continue
            if t.startswith("# "):
                titre = titre or re.sub(r"\s*\(cours du \d{2}/\d{2}\)", "", t[2:]).strip()
                partie = re.sub(r"\s*\(cours du \d{2}/\d{2}\)", "", t[2:]).strip()
                continue
            if t.startswith("## ") and derive:
                consignes = t.startswith(("## 1. Quiz", "## 3. Exercices"))      # consignes, pas des faits du cours
            if t.startswith("#"):
                partie = t.lstrip("# ").strip()
                continue
            if consignes:
                continue
            p = {"fichier": ch, "ligne": decal + k + 1, "matiere": ch.split("/")[0], "titre": titre or ch.rsplit("/", 1)[-1][:-3],
                 "partie": partie or titre or ch.rsplit("/", 1)[-1][:-3], "poids": poids, "a_relire": a_relire, "derive": derive}
            m = BLOC.search(t)
            if m:
                t = t[:m.start()].rstrip()
                if m.group(1) == "p":
                    p["page"] = int(m.group(2))
                else:
                    p["minute"] = f"{int(m.group(2)):02d}:{int(m.group(4)):02d}:{int(m.group(5)):02d}"
            p["texte"] = t.lstrip("> ").strip()
            if p["texte"].startswith("[!"):
                continue
            p["mots"] = sorted(set(L.mots(p["texte"])))
            p["mots_titre"] = sorted(set(L.mots(p["titre"] + " " + p["partie"])))
            res.append(p)
    return res


def _df(ps):
    df = {}
    for p in ps:
        for w in set(p["mots"]) | set(p["mots_titre"]):
            df[w] = df.get(w, 0) + 1
    return df


def _variante(w, df):
    """« repeter » absent mais « repet » présent : même mot (verbe à l'infinitif, pluriel, e muet)."""
    if w in df:
        return w
    for v in ([w[:-2]] if w.endswith(("er", "ir", "re")) and len(w) > 5 else []) + ([w[:-1]] if w.endswith(("e", "s")) and len(w) > 4 else []):
        if v in df:
            return v
    return w


def _voisins(ps):
    """Les mots des lignes voisines (même fichier, même partie) : une réponse tient parfois sur deux lignes."""
    res = []
    for i, p in enumerate(ps):
        v = set()
        for j in (i - 1, i + 1):
            if 0 <= j < len(ps) and ps[j]["fichier"] == p["fichier"] and ps[j]["partie"] == p["partie"]:
                v |= set(ps[j]["mots"])
        res.append(v)
    return res


def chercher(question, ps, r=None):
    """Les passages classés pour une question (score entre 0 et 1, pondéré par la validation)."""
    r = reglages_atelier(r)
    qm = [w for w in dict.fromkeys(L.mots(question)) if w not in QUESTION]
    if not qm or not ps:
        return [], qm
    df, n = _df(ps), len(ps)
    qm = list(dict.fromkeys(_variante(w, df) for w in qm))
    voisins = _voisins(ps) if r["atelier_voisins"] else [set() for _ in ps]
    # un mot rare pèse lourd ; un mot absent de tout le coffre pèse le plus lourd (la réponse n'y est sans doute pas)
    poids = {w: ((n + 1) / (df.get(w, 0) + 1) if r["atelier_idf"] else 1.0) for w in qm}
    total = sum(poids.values())
    res = []
    for p, vo in zip(ps, voisins):
        m, t = set(p["mots"]), set(p["mots_titre"])
        s = (sum(poids[w] for w in qm if w in m) + 0.75 * sum(poids[w] for w in qm if w in t and w not in m)
             + 0.5 * sum(poids[w] for w in qm if w in vo and w not in m and w not in t))
        if s > 0:
            res.append(dict(p, score=min(1.0, s / total) * p["poids"]))
    if r["atelier_classement"]:
        res.sort(key=lambda p: (-q(p["score"]), p["fichier"], p["ligne"]))
    else:                                     # naïf : dans l'ordre des fichiers, le premier qui contient un mot
        res.sort(key=lambda p: (p["fichier"], p["ligne"]))
    return res, qm


def repondre(question, ps, r=None):
    """Réponse extraite des sources, chaque phrase avec sa citation ; sinon « pas dans tes sources »."""
    r = reglages_atelier(r)
    trouves, qm = chercher(question, ps, r)
    if not trouves or trouves[0]["score"] < r["atelier_seuil"]:
        proche = trouves[0] if trouves else None
        return {"statut": "hors_sources", "message": "Ce n'est pas dans tes sources de révision : je ne réponds pas sans citation.",
                "proche": {"texte": couper(proche["texte"], 20), "citation": citation(proche), "score": proche["score"]} if proche else None,
                "mots": qm}
    meilleurs = ([p for p in trouves if p["score"] >= 0.75 * trouves[0]["score"]] if r["atelier_classement"] else trouves)[:r["atelier_max_passages"]]
    return {"statut": "reponse", "reponse": [{"texte": p["texte"], "citation": citation(p), "score": p["score"], "a_relire": p["a_relire"]}
                                              for p in meilleurs],
            "avertissement": "Une source est encore « à relire » : vérifie-la." if any(p["a_relire"] for p in meilleurs) else None, "mots": qm}


# ---------------------------------------------------------------- un chapitre

def chapitre(nom, ps, matiere=None, seuil=0.34):
    """Les passages d'un chapitre : fichiers dont le titre ou le contenu parle du chapitre (comme trouver_sources)."""
    cle = set(L.mots(nom))
    if not cle:
        return []
    par_fichier = {}
    for p in ps:
        if matiere and p["matiere"] != matiere:
            continue
        par_fichier.setdefault(p["fichier"], []).append(p)
    garde = []
    for f in sorted(par_fichier):
        tete = set(L.mots(par_fichier[f][0]["titre"] + " " + f.rsplit("/", 1)[-1][:-3]))
        tout = set(w for p in par_fichier[f] for w in p["mots"])
        s = (2 * len(cle & tete) + len(cle & tout)) / (3 * len(cle))
        if s >= seuil:
            garde.extend(par_fichier[f])
    return garde


def _genre(p):
    n = L.normaliser(p["texte"])
    gauche, sep, droite = p["texte"].partition(" : ")
    for prefixe, g in (("exemple", "exemple"), ("attention", "piege"), ("piege", "piege"), ("methode", "methode"), ("regle", "regle"),
                       ("formule", "formule"), ("donnees", "donnees"), ("vocabulaire", "vocabulaire")):
        if n.startswith(prefixe):
            return g, None, droite or p["texte"]
    if sep and len(gauche.split()) <= 4:
        return "definition", gauche.strip(",.;:!?«»()\"' "), droite
    if ANNEE.search(p["texte"]):
        return "date", None, p["texte"]
    return "point", None, p["texte"]


def elements(ps):
    res = []
    for p in ps:
        g, terme, texte = _genre(p)
        res.append({"genre": g, "terme": terme, "texte": texte, "citation": citation(p), "partie": p["partie"], "titre": p["titre"]})
    return res


def resume(nom, ps, matiere=None):
    """Par partie : définitions, règles, dates et formules (3 au plus), chacune citée."""
    els = elements(chapitre(nom, ps, matiere))
    parties, res = [], []
    for e in els:
        if e["partie"] not in parties:
            parties.append(e["partie"])
    for pa in parties:
        cles = [e for e in els if e["partie"] == pa and e["genre"] in ("definition", "regle", "date", "formule")][:3]
        if not cles:
            cles = [e for e in els if e["partie"] == pa][:1]
        res.append({"partie": pa, "phrases": [{"texte": (f"{e['terme']} : " if e["terme"] else "") + extrait(e["texte"], 22), "citation": e["citation"]}
                                              for e in cles]})
    return {"chapitre": nom, "parties": res, "vide": not res}


def plan(nom, ps, matiere=None):
    res = []
    for p in chapitre(nom, ps, matiere):
        if not res or res[-1]["titre"] != p["titre"]:
            res.append({"titre": p["titre"], "fichier": p["fichier"], "parties": []})
        if p["partie"] != p["titre"] and p["partie"] not in res[-1]["parties"]:
            res[-1]["parties"].append(p["partie"])
    return res


def frise(nom, ps, matiere=None):
    res = []
    for e in elements(chapitre(nom, ps, matiere)):
        for a in ANNEE.findall(e["texte"]):
            res.append({"annee": int(a), "texte": extrait(e["texte"], 16), "citation": e["citation"]})
    res.sort(key=lambda x: (x["annee"], x["citation"]))
    vus, propre = set(), []
    for x in res:
        if (x["annee"], x["texte"]) not in vus:
            vus.add((x["annee"], x["texte"]))
            propre.append(x)
    return propre


def glossaire(nom, ps, matiere=None):
    res = []
    for e in elements(chapitre(nom, ps, matiere)):
        if e["genre"] == "definition" and e["terme"]:
            res.append({"terme": e["terme"], "definition": e["texte"], "citation": e["citation"]})
        elif e["genre"] == "vocabulaire":
            mot, _, trad = e["texte"].partition(" = ")
            res.append({"terme": mot.strip(), "definition": trad.strip(), "citation": e["citation"]})
    res.sort(key=lambda x: (norm(x["terme"]), x["citation"]))
    return res


def fiche(nom, ps, matiere=None):
    els = elements(chapitre(nom, ps, matiere))
    pick = lambda g, n: [{"texte": (f"{e['terme']} : " if e["terme"] else "") + e["texte"], "citation": e["citation"]} for e in els if e["genre"] == g][:n]
    return {"definitions": pick("definition", 8), "formules": pick("formule", 5), "regles": pick("regle", 5), "methodes": pick("methode", 5),
            "pieges": pick("piege", 5), "exemples": pick("exemple", 3)}


def quiz(nom, ps, matiere=None, n=8):
    """Questions-réponses (aussi des cartes de révision), chaque réponse citée."""
    res = []
    for e in elements(chapitre(nom, ps, matiere)):
        if e["genre"] == "definition" and e["terme"]:
            res.append({"question": f"Que désigne « {couper(e['terme'], 6)} » ?", "reponse": couper(e["texte"], 25), "citation": e["citation"]})
        elif e["genre"] == "vocabulaire":
            mot, _, trad = e["texte"].partition(" = ")
            res.append({"question": f"Traduis : « {trad.strip()} »", "reponse": mot.strip(), "citation": e["citation"]})
        elif e["genre"] in ("regle", "piege", "date", "formule"):
            debut = " ".join(e["texte"].split()[:6])
            res.append({"question": f"Complète : « {debut} … »", "reponse": couper(e["texte"], 25), "citation": e["citation"]})
    return res[:n]


def carte_mentale(nom, ps, matiere=None):
    els = elements(chapitre(nom, ps, matiere))
    branches = []
    for e in els:
        if not branches or branches[-1]["partie"] != e["partie"]:
            if any(b["partie"] == e["partie"] for b in branches):
                b = next(b for b in branches if b["partie"] == e["partie"])
            else:
                b = {"partie": e["partie"], "feuilles": []}
                branches.append(b)
        else:
            b = branches[-1]
        feuille = e["terme"] or extrait(e["texte"], 5)
        if feuille not in b["feuilles"]:
            b["feuilles"].append(feuille)
    lignes = ["mindmap", f"  root(({nom}))"]
    for b in branches:
        lignes.append(f"    {b['partie']}")
        lignes += [f"      {f}" for f in b["feuilles"][:6]]
    return {"racine": nom, "branches": branches, "mermaid": "\n".join(lignes)}


def dix_ans(nom, ps, matiere=None):
    """« Comme si j'avais 10 ans » : phrases courtes, UNIQUEMENT avec les mots du cours (rien d'inventé), citées."""
    res = []
    for e in elements(chapitre(nom, ps, matiere)):
        if e["genre"] == "definition" and e["terme"]:
            res.append({"texte": f"« {e['terme']} », c'est {extrait(e['texte'], 12)}", "citation": e["citation"]})
        elif e["genre"] == "exemple":
            res.append({"texte": f"Par exemple : {extrait(e['texte'], 14)}", "citation": e["citation"]})
        elif e["genre"] == "piege":
            res.append({"texte": f"Attention : {extrait(e['texte'], 12)}", "citation": e["citation"]})
    return {"avertissement": "Version simplifiée : phrases raccourcies, mots du cours seulement.", "phrases": res[:8]}


def comparer(a, b, ps, matiere=None):
    """Deux chapitres côte à côte : notions communes et propres à chacun, définitions citées."""
    ga = {norm(x["terme"]): x for x in glossaire(a, ps, matiere)}
    gb = {norm(x["terme"]): x for x in glossaire(b, ps, matiere)}
    communs = sorted(set(ga) & set(gb))
    lignes = [{"terme": ga[k]["terme"], "a": ga[k]["definition"], "citation_a": ga[k]["citation"], "b": gb[k]["definition"],
               "citation_b": gb[k]["citation"]} for k in communs]
    mots_a = set(w for p in chapitre(a, ps, matiere) for w in p["mots"])
    mots_b = set(w for p in chapitre(b, ps, matiere) for w in p["mots"])
    return {"a": a, "b": b, "communs": lignes, "propres_a": [ga[k]["terme"] for k in sorted(set(ga) - set(gb))],
            "propres_b": [gb[k]["terme"] for k in sorted(set(gb) - set(ga))], "mots_communs": sorted(mots_a & mots_b)[:20],
            "vide": not mots_a or not mots_b}


def script_audio(nom, ps, matiere=None, r=None):
    """Le texte d'un résumé audio LOCAL (lu par la voix de l'ordinateur) ; désactivé par défaut."""
    r = reglages_atelier(r)
    if not r["atelier_audio"]:
        return {"actif": False, "raison": "résumé audio désactivé (réglage atelier_audio)"}
    rs = resume(nom, ps, matiere)
    lignes = [f"Résumé de {nom}."] + [f"{x['partie']}. " + " ".join(p["texte"] for p in x["phrases"]) for x in rs["parties"]]
    return {"actif": True, "texte": "\n".join(lignes), "local": True}


COMPARAISON = [
    ("Sources", "Fichiers téléversés dans un carnet", "Ton coffre Obsidian entier (par matière), rien à téléverser"),
    ("Où vivent tes cours", "Serveurs de Google", "Sur ton PC ; rien ne part sans ton accord"),
    ("Citations", "Oui (passage)", "Oui : fichier + ligne, page (PDF transcrit) ou minute (audio)"),
    ("Hors sources", "Peut compléter avec ses connaissances", "Refuse et le dit (règle d'or), toujours cité"),
    ("Notes non validées", "—", "Pèsent moins (réglage) et sont signalées « à relire »"),
    ("Résumé, plan, frise, glossaire, fiche", "Oui", "Oui, extraits et cités"),
    ("Quiz et cartes", "Oui", "Oui, et les cartes entrent dans la révision espacée du planificateur"),
    ("Carte mentale", "Oui", "Oui (arbre + Mermaid, s'affiche dans Obsidian)"),
    ("Comme si j'avais 10 ans", "Reformulation libre", "Phrases raccourcies avec les mots du cours seulement"),
    ("Comparer deux chapitres", "À la demande", "Tableau notions communes / propres, cité"),
    ("Résumé audio", "Podcast généré dans le cloud", "Voix locale de l'ordinateur, désactivé par défaut"),
    ("Lien avec tes séances", "Aucun", "Planificateur, calendrier et note « Je veux réviser »"),
    ("Hors connexion", "Non", "Oui"),
]


# ---------------------------------------------------------------- mesure (avant / après)

QUESTIONS_CONNUES = [
    ("Qu'est-ce que le discriminant ?", "Mathématiques/"), ("Quand a été prise la Bastille ?", "Histoire-Géographie/revolution.md"),
    ("Que vaut l'albédo de la Terre ?", "Enseignement scientifique/bilan radiatif.md"), ("Quand utilise-t-on since ?", "Anglais/"),
    ("Comment répéter un bloc en Python ?", "NSI/listes python.md"), ("Quelle est la formule de la puissance reçue ?", "Enseignement scientifique/bilan radiatif.md"),
    ("Que dit l'article 1 de la Déclaration ?", "Histoire-Géographie/revolution.md"), ("Qu'est-ce qu'une analepse ?", "Français/roman recit.md"),
    ("Comment forme-t-on le present perfect ?", "Anglais/"), ("Quand la République est-elle proclamée ?", "Histoire-Géographie/revolution.md"),
]
HORS_COURS = ["Qui a gagné la coupe du monde 2018 ?", "Quelle est la masse de la Terre ?", "Qui a écrit la Déclaration des droits de l'homme ?",
              "Qu'est-ce qu'une intégrale ?", "Quand a eu lieu la bataille de Waterloo ?"]   # 2 pièges partagent des mots avec le cours


def mesurer(ps, r=None):
    """Réponses justes (la 1re citation vient du bon fichier) et refus corrects hors cours."""
    justes, refus = 0, 0
    detail = []
    for question, attendu in QUESTIONS_CONNUES:
        x = repondre(question, ps, r)
        ok = x["statut"] == "reponse" and x["reponse"][0]["citation"].startswith(attendu)
        justes += ok
        detail.append({"question": question, "ok": ok, "citation": x["reponse"][0]["citation"] if x["statut"] == "reponse" else None})
    for question in HORS_COURS:
        x = repondre(question, ps, r)
        refus += x["statut"] == "hors_sources"
        detail.append({"question": question, "ok": x["statut"] == "hors_sources", "citation": None})
    return {"justes": justes, "sur": len(QUESTIONS_CONNUES), "refus": refus, "hors_cours": len(HORS_COURS), "detail": detail}
