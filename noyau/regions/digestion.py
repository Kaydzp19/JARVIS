"""
DIGESTION DU CONTEXTE : transformer beaucoup de conversations importées en notes utiles, sans rien
perdre et sans toucher au brut. Pur et déterministe ; identique en JavaScript (demo/moteur/digestion.js).

Les 7 étapes (chacune activable : réglages dig_*) :
1. porte (thalamus)       doublons exacts (empreinte) et quasi-doublons (sens), publicité, sensible,
                          provenance ; tout ce qui entre va en quarantaine
2. atomiser (hippocampe)  une note par idée, fait, décision, tâche ou procédure, avec type_memoire
                          (épisodique / sémantique / procédurale), entités, lien vers la source
3. associer               voisines (sens + entités), synapses de départ à poids réduit, surprise
                          (écart avec les voisines → bonus d'importance), contradictions probables
4. consolider (nuit)      fusion des doublons, la plus récente gagne (l'ancienne est archivée avec
                          trace ; une note de Kayd n'est jamais archivée : proposition « à vérifier »),
                          épisodes distillés en faits
5. abstraire              notes qui partagent un sujet → « concept » ; concepts → « thème » du projet
6. reconsolider           une note rappelée et ancienne, avec des chiffres → mise à jour proposée
7. réflexion de jour      après 10 min d'inactivité, deux notes rapprochées par le code seul
Les notes dérivées vivent dans _jarvis/, liées à leur source ; elles restent en quarantaine.
"""

import re

from noyau.regions import amygdale, langage, neocortex
from noyau.regions.commun import fnv1a, jours_entre, q, reglages, trier

MOTS_PUB = {langage.racine_mot(x) for x in ("promo", "promotion", "gagnez", "offre", "exclusive", "desabonner",
                                             "newsletter", "soldes", "cliquez")}
MOTS_SENSIBLES = ("sante", "medecin", "maladie", "ordonnance", "mot de passe", "iban", "salaire", "diagnostic")
POLITESSES = ("bonjour", "merci", "d'accord", "avec plaisir", "tres bien", "bonne idee", "salut")
NOMBRE = re.compile(r"\d+(?:[.,]\d+)?")
PONCTUATION = ",.;:!?«»()\"'"
BASE_ID = 100000


def phrases(texte):
    """Découpe en phrases (après . ! ? suivis d'un espace), sans expression régulière avancée."""
    res, cour = [], ""
    for i, c in enumerate(texte):
        cour += c
        if c in ".!?" and (i + 1 == len(texte) or texte[i + 1] == " "):
            if cour.strip():
                res.append(cour.strip())
            cour = ""
    if cour.strip():
        res.append(cour.strip())
    return res


def nombres(texte):
    return sorted(set(NOMBRE.findall(texte)))


def entites(phrase):
    """Noms propres (majuscule hors début de phrase), montants, pourcentages, heures et dates."""
    vus, res = set(), []
    for k, brut in enumerate(phrase.split()):
        m = brut.strip(PONCTUATION)
        if k > 0 and m and m[0].isupper() and len(m) > 1 and m not in vus:
            vus.add(m)
            res.append(m)
    for n in NOMBRE.findall(phrase):
        if n not in vus:
            vus.add(n)
            res.append(n)
    return res


def nature(phrase):
    n = langage.normaliser(phrase)
    if n.startswith(("il faut", "a faire", "penser a", "pense a", "n'oublie")) or " il faut " in n:
        return "tache"
    if "d'abord" in n and ("ensuite" in n or "enfin" in n):
        return "procedure"
    if any(x in n for x in ("on a decide", "decision", "finalement", "on garde", "choisi")):
        return "decision"
    if any(x in n for x in ("on pourrait", "idee", "et si ")):
        return "idee"
    return "fait"


def type_memoire(phrase, nat):
    n = langage.normaliser(phrase)
    if nat in ("procedure", "tache"):
        return "procedurale"
    if any(x in n for x in ("hier", "aujourd", "ce matin", "la semaine derniere", "reunion", "ce soir")):
        return "episodique"
    return "semantique"


def est_sensible(texte):
    n = langage.normaliser(texte)
    return any(m in n for m in MOTS_SENSIBLES)


def texte_conv(c):
    return "\n".join(f"{'Kayd' if m['qui'] == 'kayd' else 'IA'} : {m['texte']}" for m in c["messages"])


# ------------------------------------------------------------------
# 1. Porte d'entrée
# ------------------------------------------------------------------

def porte(convs, modele, r=None):
    r = reglages(r)
    gardees, verdicts, empreintes, vecs_gardes = [], [], {}, []
    for c in convs:
        texte = texte_conv(c)
        sensible = est_sensible(texte)
        v = {"id": c["id"], "projet": c["projet"], "provenance": f"{c['source']} · {c['date']}", "sensible": sensible}
        if not r["dig_porte"]:
            gardees.append(c)
            verdicts.append(dict(v, verdict="quarantaine", raison="porte désactivée : tout entre"))
            continue
        e = fnv1a(langage.normaliser(texte))
        pub = len(set(langage.mots(texte)) & MOTS_PUB)
        vec = modele.vecteur(texte)
        proche = max([langage.cosinus(vec, w) for p, w in vecs_gardes if p == c["projet"]], default=0.0)
        if pub >= 2:
            verdicts.append(dict(v, verdict="ignorer", raison="publicité"))
        elif e in empreintes:
            verdicts.append(dict(v, verdict="doublon", raison=f"doublon exact de {empreintes[e]}"))
        elif proche >= r["seuil_quasi_doublon"]:
            verdicts.append(dict(v, verdict="quasi_doublon", raison=f"quasi-doublon (sens {proche:.2f})"))
        else:
            empreintes[e] = c["id"]
            vecs_gardes.append((c["projet"], vec))
            gardees.append(c)
            verdicts.append(dict(v, verdict="quarantaine", raison="import : à valider avant tout effet"))
    return gardees, verdicts


# ------------------------------------------------------------------
# 2. Atomisation
# ------------------------------------------------------------------

def atomiser(convs, r=None, premier_id=BASE_ID):
    """Une note par phrase utile. Sans atomisation : une note par conversation entière."""
    r = reglages(r)
    notes, k = [], premier_id
    for c in convs:
        if not r["dig_atomiser"]:
            texte = texte_conv(c)
            notes.append({"id": k, "projet": c["projet"], "titre": c["titre"], "texte": texte, "date": c["date"],
                          "origine": "import", "importance": None, "sensible": est_sensible(texte), "quarantaine": True,
                          "echeance": None, "liens": [], "source": c["id"], "nature": "conversation",
                          "type_memoire": "episodique", "entites": entites(texte)})
            k += 1
            continue
        for m in c["messages"]:
            for ph in phrases(m["texte"]):
                n = langage.normaliser(ph)
                if n.startswith(POLITESSES) or len(langage.mots(ph)) < 4:
                    continue
                nat = nature(ph)
                notes.append({"id": k, "projet": c["projet"], "titre": ph[:60], "texte": ph, "date": c["date"],
                              "origine": "agent", "importance": None, "sensible": est_sensible(ph), "quarantaine": True,
                              "echeance": None, "liens": [], "source": c["id"], "nature": nat,
                              "type_memoire": type_memoire(ph, nat), "entites": entites(ph)})
                k += 1
    return notes


# ------------------------------------------------------------------
# 3. Association et surprise
# ------------------------------------------------------------------

def associer(atomes, notes, synapses, modele, vecs, r=None):
    r = reglages(r)
    nouvelles, contradictions, sid = [], [], max([s["id"] for s in synapses], default=0)
    if not r["dig_associer"]:
        return atomes, nouvelles, contradictions
    resultat, vus = [], []
    for a in atomes:
        cands = [n for n in notes if n["projet"] == a["projet"]] + [x for x in vus if x["projet"] == a["projet"]]
        ent = set(a["entites"])
        classes = []
        for n in cands:
            sim = langage.cosinus(vecs[a["id"]], vecs[n["id"]])
            commun = len(ent & set(n.get("entites") or []))
            classes.append({"id": n["id"], "sim": sim, "rang": sim + min(0.3, 0.1 * commun), "note": n})
        classes = [x for x in trier(classes, "rang") if x["sim"] >= r["seuil_voisin"]][:3]
        surprise = 1.0 - max([x["sim"] for x in classes], default=0.0)
        a = dict(a, surprise=surprise, voisines=[x["id"] for x in classes])
        for x in classes:
            sid += 1
            nouvelles.append({"id": sid, "a": a["id"], "b": x["id"], "poids": r["poids_initial"] * r["poids_synapse_quarantaine"],
                              "epinglee": False, "archivee": False, "projet": a["projet"]})
            na, nb = nombres(a["texte"]), nombres(x["note"]["texte"])
            if x["sim"] >= r["seuil_contradiction"] and na and nb and na != nb:
                plus_recente = (a["date"], a["id"]) >= (x["note"]["date"], x["id"])
                contradictions.append({"nouvelle": a["id"] if plus_recente else x["id"],
                                       "ancienne": x["id"] if plus_recente else a["id"], "sim": x["sim"],
                                       "raison": f"chiffres différents ({', '.join(na)} / {', '.join(nb)})"})
        resultat.append(a)
        vus.append(a)
    return resultat, nouvelles, contradictions


# ------------------------------------------------------------------
# 4. Consolidation de nuit
# ------------------------------------------------------------------

def consolider(atomes, notes, contradictions, vecs, r=None, premier_id=None):
    r = reglages(r)
    archivees, fusions, propositions, faits = {}, [], [], []
    if not r["dig_consolider"]:
        return atomes, archivees, fusions, propositions, faits
    humaines = {n["id"] for n in notes if n.get("origine") == "humain"}
    # fusion des doublons : la plus récente reste
    ordre = sorted(atomes, key=lambda x: (x["date"], x["id"]), reverse=True)
    for i, a in enumerate(ordre):
        if a["id"] in archivees:
            continue
        for b in ordre[i + 1:]:
            if b["id"] in archivees or b["projet"] != a["projet"]:
                continue
            if langage.cosinus(vecs[a["id"]], vecs[b["id"]]) >= r["seuil_fusion"]:
                archivees[b["id"]] = f"fusionnée dans {a['id']}"
                fusions.append({"garde": a["id"], "fusionnee": b["id"]})
    # contradictions : la plus récente gagne ; une note de Kayd n'est jamais archivée
    for c in contradictions:
        if c["ancienne"] in humaines:
            propositions.append({"type": "a_verifier", "notes": [c["ancienne"], c["nouvelle"]],
                                 "raison": f"note de Kayd peut-être périmée : {c['raison']}"})
        elif c["ancienne"] not in archivees and c["nouvelle"] not in archivees:
            archivees[c["ancienne"]] = f"contredite par {c['nouvelle']} ({c['raison']})"
    # distillation : plusieurs épisodes qui parlent de la même chose → un fait
    k = premier_id if premier_id is not None else max([a["id"] for a in atomes], default=BASE_ID) + 1
    groupes = {}
    for a in atomes:
        if a["id"] in archivees or a["type_memoire"] != "episodique":
            continue
        for e in a["entites"]:
            if not NOMBRE.fullmatch(e):
                groupes.setdefault((a["projet"], e), []).append(a)
    deja = set()
    for (projet, e), membres in sorted(groupes.items()):
        cle = tuple(sorted(m["id"] for m in membres))
        if len(membres) < 2 or cle in deja:          # même groupe déjà distillé (ex. « Colibri » et « Express »)
            continue
        deja.add(cle)
        recent = max(membres, key=lambda x: (x["date"], x["id"]))
        faits.append({"id": k, "projet": projet, "titre": f"Fait : {e}", "texte": f"D'après {len(membres)} échanges : {recent['texte']}",
                      "date": recent["date"], "origine": "agent", "importance": None, "sensible": recent["sensible"],
                      "quarantaine": True, "echeance": None, "liens": [], "source": recent["source"], "nature": "fait",
                      "type_memoire": "semantique", "entites": [e], "membres": [m["id"] for m in membres]})
        k += 1
    actifs = [a for a in atomes if a["id"] not in archivees] + faits
    return actifs, archivees, fusions, propositions, faits


# ------------------------------------------------------------------
# 5. Abstraction
# ------------------------------------------------------------------

def abstraire(atomes, r=None, premier_id=None):
    r = reglages(r)
    if not r["dig_abstraire"]:
        return [], []
    k = premier_id if premier_id is not None else max([a["id"] for a in atomes], default=BASE_ID) + 1
    concepts, themes = [], []
    for projet in sorted({a["projet"] for a in atomes}):
        du = [a for a in atomes if a["projet"] == projet]
        compte = {}
        for a in du:
            for m in sorted(set(langage.mots(a["texte"]))):
                if len(m) >= 5 and not m.isdigit():
                    compte.setdefault(m, []).append(a["id"])
        mots = sorted(((m, ids) for m, ids in compte.items() if len(ids) >= r["seuil_concept"]),
                      key=lambda x: (-len(x[1]), x[0]))[:5]
        noms = []
        for m, ids in mots:
            titres = [x["titre"] for x in du if x["id"] in ids][:6]
            concepts.append({"id": k, "projet": projet, "titre": f"Concept : {m}", "texte": f"Regroupe {len(ids)} notes : "
                             + ", ".join(f"[[{t}]]" for t in titres), "date": max(x["date"] for x in du if x["id"] in ids),
                             "origine": "agent", "importance": None, "sensible": False, "quarantaine": True, "echeance": None,
                             "liens": titres, "nature": "concept", "type_memoire": "semantique", "entites": [], "membres": ids})
            noms.append(f"Concept : {m}")
            k += 1
        if noms:
            themes.append({"id": k, "projet": projet, "titre": f"Thème : {projet}", "texte": "Concepts du projet : "
                           + ", ".join(f"[[{t}]]" for t in noms), "date": max(x["date"] for x in du), "origine": "agent",
                           "importance": None, "sensible": False, "quarantaine": True, "echeance": None, "liens": noms,
                           "nature": "theme", "type_memoire": "semantique", "entites": [], "membres": [c["id"] for c in concepts if c["projet"] == projet]})
            k += 1
    return concepts, themes


# ------------------------------------------------------------------
# 6. Reconsolidation et 7. réflexion de jour
# ------------------------------------------------------------------

MOTS_PERISSABLES = ("prix", "version", "taux", "statistique", "tarif", "abonnes", "date")


def reconsolider(note, aujourd_hui, r=None):
    """À chaque rappel : une note ancienne avec des chiffres ou des mots périssables → mise à jour proposée."""
    r = reglages(r)
    if not r["dig_reconsolider"] or not note.get("date"):
        return None
    age = jours_entre(note["date"], aujourd_hui)
    n = langage.normaliser(note["titre"] + " " + note["texte"])
    if age >= r["peremption_jours"] and (nombres(note["texte"]) or any(m in n for m in MOTS_PERISSABLES)):
        return {"note": note["id"], "age_jours": age, "raison": f"rappelée, écrite il y a {age} jours, contient des données qui vieillissent"}
    return None


def reflexion_jour(notes, synapses, vecs, inactif_minutes, r=None):
    r = reglages(r)
    if not r["dig_reflexion"] or inactif_minutes < r["reflexion_inactivite"]:
        return None
    liees = {(s["a"], s["b"]) for s in synapses if not s["archivee"]} | {(s["b"], s["a"]) for s in synapses if not s["archivee"]}
    meilleure = None
    for projet in sorted({n["projet"] for n in notes}):
        du = sorted([n for n in notes if n["projet"] == projet and not n.get("quarantaine") and not n.get("sensible")],
                    key=lambda n: n["id"])
        for i, a in enumerate(du):
            ma = set(langage.mots(a["titre"] + " " + a["texte"]))
            for b in du[i + 1:]:
                if (a["id"], b["id"]) in liees:
                    continue
                sim = langage.cosinus(vecs[a["id"]], vecs[b["id"]])
                if not 0.25 <= sim <= 0.6:
                    continue
                score = sim + 0.02 * len(ma & set(langage.mots(b["titre"] + " " + b["texte"])))
                if meilleure is None or q(score) > q(meilleure["score"]):
                    meilleure = {"projet": projet, "a": a["id"], "b": b["id"], "score": score,
                                 "idee": f"Rapprocher « {a['titre']} » et « {b['titre']} »"}
    if meilleure is None or meilleure["score"] < r["seuil_reflexion"]:
        return None
    return meilleure


# ------------------------------------------------------------------
# Tout ensemble, et la mesure
# ------------------------------------------------------------------

def digerer(convs, notes, synapses, modele, r=None):
    """Les étapes 1 à 5 (6 et 7 se déclenchent au rappel et à l'inactivité)."""
    r = reglages(r)
    gardees, verdicts = porte(convs, modele, r)
    atomes = atomiser(gardees, r)
    vecs = neocortex.vecteurs(notes + atomes, modele)
    atomes, nouvelles, contradictions = associer(atomes, notes, synapses, modele, vecs, r)
    actifs, archivees, fusions, propositions, faits = consolider(atomes, notes, contradictions, vecs, r)
    concepts, themes = abstraire(actifs, r, max([a["id"] for a in atomes + faits], default=BASE_ID) + 1)
    actives = {x["id"] for x in actifs}
    syn = [s for s in nouvelles if s["a"] in actives and (s["b"] in actives or s["b"] < BASE_ID)]
    derivees = actifs + concepts + themes
    stats = {"conversations": len(convs), "gardees": len(gardees),
             "doublons": sum(v["verdict"] in ("doublon", "quasi_doublon") for v in verdicts),
             "ignorees": sum(v["verdict"] == "ignorer" for v in verdicts), "atomes": len(atomes),
             "contradictions": len(contradictions), "archivees": len(archivees), "fusions": len(fusions),
             "faits": len(faits), "concepts": len(concepts), "themes": len(themes), "notes": len(derivees),
             "synapses": len(syn)}
    return {"derivees": derivees, "synapses": syn, "verdicts": verdicts, "contradictions": contradictions,
            "archivees": archivees, "propositions": propositions, "concepts": concepts, "themes": themes, "stats": stats}


def repondre(question, notes, synapses, modele, aujourd_hui, vecs, imp, r=None, k=3):
    """Les k notes les mieux retenues pour la question (dans son projet)."""
    t = neocortex.solliciter(notes, question["question"], synapses, modele, question["projet"], imp, r, vecs)
    return [x["id"] for x in t["retenues"][:k]]


def juste(question, ids, par_id):
    """Juste si la première note (parmi les k) qui parle du sujet donne la bonne réponse, pas l'ancienne."""
    for i in ids:
        t = par_id[i]["texte"]
        if question["reponse"] in t:
            return True
        if question.get("obsolete") and question["obsolete"] in t:
            return False
    return False


def mesurer(questions, notes, synapses, derivees, nouvelles, modele, aujourd_hui, r=None):
    r = reglages(r)
    tout = notes + [d for d in derivees if d["projet"] in {q_["projet"] for q_ in questions}]
    syn = synapses + nouvelles
    vecs = neocortex.vecteurs(tout, modele)
    imp = amygdale.importances(tout, aujourd_hui, r=r)
    par_id = {n["id"]: n for n in tout}
    detail = [juste(x, repondre(x, tout, syn, modele, aujourd_hui, vecs, imp, r), par_id) for x in questions]
    return {"score": sum(detail) / len(questions) if questions else 0.0, "justes": sum(detail), "detail": detail}


ETAPES = ("dig_porte", "dig_atomiser", "dig_associer", "dig_consolider", "dig_abstraire")
NOMS_ETAPES = {"brut": "brut (avant)", "dig_porte": "+ porte d'entrée", "dig_atomiser": "+ atomisation",
               "dig_associer": "+ association", "dig_consolider": "+ consolidation", "dig_abstraire": "+ abstraction"}


def mesurer_etapes(convs, notes, synapses, questions, modele, aujourd_hui, r=None):
    """Score AVANT puis APRÈS chaque étape ajoutée (dans l'ordre). Une étape sans gain est signalée."""
    r = reglages(r)
    res, avant = [], None
    for k in range(len(ETAPES) + 1):
        actives = ETAPES[:k]
        rr = dict(r, **{e: (e in actives and r[e]) for e in ETAPES})
        d = digerer(convs, notes, synapses, modele, rr)
        m = mesurer(questions, notes, synapses, d["derivees"], d["synapses"], modele, aujourd_hui, rr)
        nom = "brut" if k == 0 else ETAPES[k - 1]
        gain = None if avant is None else m["score"] - avant
        res.append({"etape": nom, "nom": NOMS_ETAPES[nom], "active": k == 0 or r[nom], "score": m["score"],
                    "justes": m["justes"], "gain": gain, "inutile": gain is not None and q(gain) <= 0,
                    "stats": d["stats"]})
        avant = m["score"]
    return res
