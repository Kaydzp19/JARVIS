"""
L'agent RÉVISEUR, partie pure (sans disque ni réseau) — jumeau : demo/projets/revisions/moteur/reviseur.js.
S'appuie sur le moteur du dépôt (depot_moteur : lecture, transcription, restructuration d'UN document).

B1 · file de dépôt : trois voies (`<Matière>/00_Depot/`, le dossier de dépôt général, la page « Déposer un cours ») ;
     un fichier = une entrée, reconnu par son empreinte (jamais traité deux fois).
B2 · la nuit : la file est traitée dans la fenêtre du rêve, UN document à la fois (un seul gros modèle, 12 Go de VRAM) ;
     « Traiter maintenant » seulement sur demande.
B3 · transcription fidèle : dans la langue d'origine, tout dans l'ordre ; un passage illisible garde « ⚠ » + confiance
     (l'interface affiche « à vérifier ») ; l'original reste à côté. Explications en français.
B4 · classement : matière et chapitre (chemin du dépôt, sinon mots-clés) ; en cas de doute « À classer », sans bloquer.
B5 · restructuration : UNE note par chapitre, même avec plusieurs fichiers (une transcription par fichier) : plan,
     définitions, formules, exemples, dates, explication simple, fiche d'une page, glossaire, carte mentale, questions,
     code couleur. Rien n'est inventé : chaque élément cite « fichier#segment ».
B6 · relecture : validation automatique « moyen » (aucun passage à vérifier, confiance moyenne ≥ 0,80, aucun passage
     < 0,60 ; réglable) ; sinon la note attend la relecture, les passages les moins sûrs d'abord.
"""

import math
import re

from projets.revisions.reviseur import depot_moteur as DM

REGLAGES_REVISEUR = {
    "reviseur_validation": "moyen",          # « moyen », « strict » ou « aucune »
    "reviseur_seuil_moyenne": 0.80, "reviseur_seuil_minimum": 0.60,
    "reviseur_seuil_classement": 0.5,
    "reviseur_fenetre": ["00:00", "05:45"],  # la fenêtre du rêve (traitement de nuit)
    "reviseur_par_tour": 1,                  # un gros modèle à la fois
    "reviseur_fiche_lignes": 15,             # fiche d'une page
}
SEUILS_VALIDATION = {"moyen": (0.80, 0.60), "strict": (0.90, 0.75)}
VOIES = ("matiere", "general", "page")
A_CLASSER = "À classer"
PARENTHESES = re.compile(r"[()\[\]]")
TYPES = {"pdf": "pdf", "m4a": "audio", "mp3": "audio", "wav": "audio", "ogg": "audio", "png": "capture", "jpg": "photo",
         "jpeg": "photo", "heic": "photo", "pptx": "diaporama", "ppt": "diaporama", "key": "diaporama", "docx": "word",
         "doc": "word", "txt": "texte", "md": "texte"}
COULEURS = {"plan": "gris", "definitions": "bleu", "formules": "violet", "exemples": "vert", "dates": "orange", "points": "gris"}
NOMS_SECTIONS = {"plan": "Plan", "definitions": "Définitions", "formules": "Formules", "exemples": "Exemples", "dates": "Dates",
                 "points": "Points importants"}
MOTS_LANGUES = {
    "fr": {"le", "la", "les", "des", "est", "et", "une", "dans", "du", "qui", "que", "pour", "sur", "en", "au"},
    "en": {"the", "is", "and", "of", "to", "in", "a", "that", "it", "for", "are", "with", "this", "was", "have"},
    "es": {"el", "los", "las", "es", "y", "una", "que", "por", "con", "para", "del", "se", "como", "son"},
    "de": {"der", "die", "das", "und", "ist", "nicht", "ein", "eine", "mit", "zu", "von", "den", "auf", "sind"},
    "it": {"il", "lo", "gli", "di", "che", "è", "e", "un", "una", "per", "con", "sono", "non", "della"},
}


def r4(x):
    """Arrondi à 4 décimales, identique en JavaScript."""
    return math.floor(x * 10000 + 0.5) / 10000


def reglages(r=None):
    return dict(REGLAGES_REVISEUR, **(r or {}))


def mots(texte):
    return [m for m in re.split(r"[^\wÀ-ÿ']+", (texte or "").lower()) if m]


# ------------------------------------------------------------------ B1 · la file de dépôt

def type_de(nom):
    ext = nom.rsplit(".", 1)[-1].lower() if "." in nom else ""
    t = TYPES.get(ext, "texte")
    if t == "photo" and "capture" in nom.lower():
        return "capture"
    return t


def entree(chemin, empreinte, voie, depose_le, taille=0):
    """Une entrée de la file. Voie « matiere » : le chemin commence par « <Matière>/00_Depot/ »."""
    if voie not in VOIES:
        raise ValueError(f"voie inconnue : {voie}")
    parties = chemin.replace("\\", "/").split("/")
    matiere = parties[0] if voie == "matiere" and len(parties) > 2 and parties[1] == "00_Depot" else None
    return {"id": empreinte[:12], "empreinte": empreinte, "chemin": chemin, "nom": parties[-1], "type": type_de(parties[-1]),
            "voie": voie, "matiere": matiere, "depose_le": depose_le, "taille": taille, "statut": "en_attente", "historique": []}


def ajouter(file, e):
    """Ajoute une entrée ; un fichier déjà connu (même empreinte) n'est jamais ajouté deux fois."""
    if any(x["empreinte"] == e["empreinte"] for x in file):
        return file, False
    return file + [e], True


def passer(file, ident, statut, quand, **infos):
    """Change le statut d'une entrée (en_attente → en_cours → traite | a_relire | erreur), avec historique."""
    res = []
    for x in file:
        if x["id"] == ident:
            x = dict(x, statut=statut, **infos)
            x["historique"] = x["historique"] + [{"quand": quand, "statut": statut}]
        res.append(x)
    return res


# ------------------------------------------------------------------ B2 · la nuit

def dans_fenetre(heure, fenetre):
    debut, fin = fenetre
    return debut <= heure < fin if debut <= fin else heure >= debut or heure < fin


def a_traiter(file, maintenant, r=None, force=False):
    """Les entrées à traiter à ce tour : la nuit (ou sur demande), les plus anciennes d'abord, UNE à la fois."""
    r = reglages(r)
    if not force and not dans_fenetre(maintenant[11:16], r["reviseur_fenetre"]):
        return []
    attente = sorted((x for x in file if x["statut"] == "en_attente"), key=lambda x: (x["depose_le"], x["id"]))
    return [x["id"] for x in attente[: r["reviseur_par_tour"]]]


# ------------------------------------------------------------------ B3 · transcription fidèle

def langue(texte):
    """Langue d'origine (fr, en, es, de, it) par les mots les plus courants ; « fr » par défaut."""
    m = mots(texte)
    scores = {l: sum(1 for x in m if x in s) for l, s in MOTS_LANGUES.items()}
    meilleure = max(sorted(scores), key=lambda l: scores[l])
    return meilleure if scores[meilleure] > 0 else "fr"


def fidelite(segs):
    """Mesure de la transcription : passages à vérifier, confiance moyenne et minimale, langue."""
    confs = [s["confiance"] for s in segs]
    return {"segments": len(segs), "a_verifier": sum(len(s["incertitudes"]) for s in segs),
            "moyenne": r4(sum(confs) / len(confs)) if confs else 1.0, "minimum": min(confs) if confs else 1.0,
            "langue": langue(" ".join(s["brut"] for s in segs))}


# ------------------------------------------------------------------ B4 · classement

def classer(entree_, texte, matieres, chapitres=None, r=None):
    """matieres : {nom: [mots-clés]} ; chapitres : {matière: [titres]}. Doute → « À classer » (ne bloque rien)."""
    r = reglages(r)
    m = set(mots(texte + " " + entree_["nom"].replace("-", " ").replace("_", " ")))
    if entree_.get("matiere"):
        matiere, conf = entree_["matiere"], 1.0
    else:
        scores = sorted(((sum(1 for k in cles if k.lower() in m) / max(1, len(cles)), nom) for nom, cles in matieres.items()),
                        key=lambda x: (-x[0], x[1]))
        top = scores[0] if scores else (0.0, A_CLASSER)
        egalite = len(scores) > 1 and scores[1][0] == top[0]
        matiere, conf = (top[1], r4(top[0])) if top[0] > 0 and not egalite else (A_CLASSER, 0.0)
    chapitre, conf_ch = A_CLASSER, 0.0
    for titre in (chapitres or {}).get(matiere, []):
        t = set(mots(titre)) - MOTS_LANGUES["fr"]
        c = len(t & m) / len(t) if t else 0.0
        if c > conf_ch:
            chapitre, conf_ch = titre, r4(c)
    if conf_ch < r["reviseur_seuil_classement"]:
        chapitre, conf_ch = A_CLASSER, conf_ch
    a_classer = matiere == A_CLASSER or chapitre == A_CLASSER or (not entree_.get("matiere") and conf < r["reviseur_seuil_classement"])
    dossier = f"{A_CLASSER}/" if matiere == A_CLASSER else f"{matiere}/" + ("" if chapitre == A_CLASSER else f"{chapitre}/")
    return {"matiere": matiere, "chapitre": chapitre, "confiance": conf, "confiance_chapitre": conf_ch,
            "a_classer": a_classer, "dossier": dossier}


# ------------------------------------------------------------------ B5 · une note restructurée par chapitre

def restructurer_chapitre(matiere, chapitre, documents, r=None):
    """documents : [{nom, segs}] (une transcription par fichier) → UNE note du chapitre. Tout est cité « nom#segment »."""
    r = reglages(r)
    sections = {k: [] for k in NOMS_SECTIONS}
    glossaire, vus, non_integres, langues = [], set(), [], []
    for d in sorted(documents, key=lambda d: d["nom"]):
        rs = DM.restructurer({"nom": d["nom"]}, d["segs"])
        langues.append(langue(" ".join(s["brut"] for s in d["segs"])))
        for k in sections:
            for x in rs["sections"][k]:
                sections[k].append({"source": f"{d['nom']}#{x['id']}", "texte": x["texte"]})
        for g in rs["glossaire"]:
            if DM.cle(g["terme"]) not in vus:
                vus.add(DM.cle(g["terme"]))
                glossaire.append({"terme": g["terme"], "definition": g["definition"], "source": f"{d['nom']}#{g['id']}"})
        non_integres += [f"{d['nom']}#{i}" for i in rs["non_integres"]]
    origine = max(sorted(set(langues)), key=langues.count) if langues else "fr"
    explications = [{"terme": g["terme"], "texte": f"En clair : « {g['terme']} », c'est {DM.nettoyer_marques(g['definition']).rstrip('.')}.",
                     "source": g["source"]} for g in glossaire]
    fiche = ([x["texte"] for x in sections["definitions"]] + [x["texte"] for x in sections["formules"]]
             + [x["texte"] for x in sections["dates"]] + [x["texte"] for x in sections["points"]])[: r["reviseur_fiche_lignes"]]
    carte = {"centre": chapitre, "branches": [{"nom": NOMS_SECTIONS[k], "couleur": COULEURS[k],
                                                "feuilles": [DM.nettoyer_marques(x["texte"])[:60] for x in v]}
                                               for k, v in sections.items() if v and k != "plan"]}
    questions = ([{"question": f"Qu'est-ce que : {g['terme']} ?", "reponse": DM.nettoyer_marques(g["definition"]), "source": g["source"]}
                  for g in glossaire]
                 + [{"question": "Complète : " + DM.nettoyer_marques(x["texte"]).split("=")[0].split("→")[0].strip() + " …",
                     "reponse": DM.nettoyer_marques(x["texte"]), "source": x["source"]} for x in sections["formules"]])
    traductions = [] if origine == "fr" else [{"source": x["source"], "texte": x["texte"], "traduction": "à traduire (modèle local, la nuit)"}
                                              for x in sections["exemples"]]
    cites = sorted({x["source"] for v in sections.values() for x in v})
    return {"matiere": matiere, "chapitre": chapitre, "langue": origine, "fichiers": sorted(d["nom"] for d in documents),
            "sections": sections, "glossaire": glossaire, "explications": explications, "fiche": fiche, "carte_mentale": carte,
            "questions": questions, "traductions": traductions, "couleurs": COULEURS, "cites": cites, "non_integres": non_integres}


def couverture_chapitre(documents, note):
    """Chaque segment de chaque fichier est repris OU listé dans « non intégrés » : zéro perte."""
    tous = {f"{d['nom']}#{s['id']}" for d in documents for s in d["segs"]}
    pris = set(note["cites"]) | set(note["non_integres"])
    return {"segments": len(tous), "repris": len(tous & pris), "manquants": sorted(tous - pris),
            "taux": r4(len(tous & pris) / len(tous)) if tous else 1.0}


def md_chapitre(note):
    """La note Markdown du chapitre (callouts Obsidian ; le code couleur passe par le type de callout)."""
    callout = {"bleu": "info", "violet": "abstract", "vert": "example", "orange": "warning", "gris": "note"}
    l = ["---", f"matiere: {note['matiere']}", f"chapitre: {note['chapitre']}", f"langue: {note['langue']}",
         "fichiers: [" + ", ".join(note["fichiers"]) + "]", "---", "", f"# {note['chapitre']}", ""]
    for k, nom in NOMS_SECTIONS.items():
        if note["sections"][k]:
            l += [f"> [!{callout[COULEURS[k]]}] {nom}"] + [f"> - {x['texte']} ({x['source']})" for x in note["sections"][k]] + [""]
    if note["explications"]:
        l += ["## Explication simple", ""] + [f"- {x['texte']} ({x['source']})" for x in note["explications"]] + [""]
    l += ["## Fiche (une page)", ""] + [f"- {x}" for x in note["fiche"]] + [""]
    if note["glossaire"]:
        l += ["## Glossaire", ""] + [f"- **{g['terme']}** : {g['definition']} ({g['source']})" for g in note["glossaire"]] + [""]
    l += ["## Carte mentale", "", "```mermaid", "mindmap", f"  root(({note['chapitre']}))"]
    for b in note["carte_mentale"]["branches"]:
        l += [f"    {b['nom']}"] + ["      " + PARENTHESES.sub(" ", f).strip() for f in b["feuilles"]]
    l += ["```", ""]
    if note["questions"]:
        l += ["## Questions", ""] + [f"- {q['question']} ({q['source']})" for q in note["questions"]] + [""]
    if note["traductions"]:
        l += ["## Exemples et traduction", ""] + [f"- {t['texte']} → {t['traduction']} ({t['source']})" for t in note["traductions"]] + [""]
    if note["non_integres"]:
        l += ["## Éléments non intégrés", ""] + [f"- {x}" for x in note["non_integres"]] + [""]
    return "\n".join(l).rstrip() + "\n"


# ------------------------------------------------------------------ B6 · relecture et validation automatique

def validation(segs, r=None):
    """« moyen » : aucun passage à vérifier, moyenne ≥ 0,80, aucun passage < 0,60. Renvoie le statut et les raisons."""
    r = reglages(r)
    f = fidelite(segs)
    niveau = r["reviseur_validation"]
    if niveau == "aucune":
        return {"statut": "à relire", "raisons": ["validation automatique désactivée"], "mesure": f}
    moy, mini = (r["reviseur_seuil_moyenne"], r["reviseur_seuil_minimum"]) if niveau == "moyen" else SEUILS_VALIDATION[niveau]
    raisons = []
    if f["a_verifier"]:
        raisons.append(f"{f['a_verifier']} passage(s) à vérifier")
    if f["moyenne"] < moy:
        raisons.append(f"confiance moyenne {DM.pourcent(f['moyenne'])} % < {DM.pourcent(moy)} %")
    if f["minimum"] < mini:
        raisons.append(f"un passage à {DM.pourcent(f['minimum'])} % < {DM.pourcent(mini)} %")
    return {"statut": "à relire" if raisons else "validée", "raisons": raisons, "mesure": f}


def a_relire(documents):
    """Les passages à vérifier de tous les fichiers, les moins sûrs d'abord."""
    res = [{"fichier": d["nom"], "segment": s["id"], "mot": i["mot"], "lu": i["lu"], "options": i["options"], "confiance": i["confiance"]}
           for d in documents for s in d["segs"] for i in s["incertitudes"]]
    return sorted(res, key=lambda x: (x["confiance"], x["fichier"], x["segment"], x["mot"]))


# ------------------------------------------------------------------ B7 · compression des originaux (30 jours après validation)

COMPRESSION = {"compression_delai_jours": 30, "compression_pdf": False, "compression_types": ["photo", "capture", "audio", "diaporama"]}


def plan_compression(file, maintenant, r=None):
    """Quels originaux compresser : validés depuis 30 jours, sans passage à vérifier, pas un PDF (par défaut), pas gardé.
    Avant 30 jours : « annulable » (Kayd peut dire « garder »). Jamais un fichier qui a encore un passage à vérifier."""
    from noyau.regions.dates import iso_jour, jour_num
    r = dict(COMPRESSION, **(r or {}))
    res = []
    for e in file:
        if e.get("compresse") or e.get("garder"):
            continue
        if e["statut"] != "traite" or e.get("a_verifier", 0):
            continue
        if e["type"] not in r["compression_types"] and not (e["type"] == "pdf" and r["compression_pdf"]):
            continue
        valide = next((h["quand"] for h in reversed(e["historique"]) if h["statut"] == "traite"), None)
        if not valide:
            continue
        echeance = iso_jour(jour_num(valide[:10]) + r["compression_delai_jours"])
        res.append({"id": e["id"], "nom": e["nom"], "echeance": echeance, "etat": "a_compresser" if maintenant[:10] >= echeance else "annulable"})
    return res


def verifier_compression(avant, apres):
    """La copie compressée est acceptée seulement si elle est plus petite ET lisible (même type, même dimensions ou durée)."""
    ok = apres["taille"] < avant["taille"] and apres.get("type") == avant.get("type") and apres.get("dimensions") == avant.get("dimensions") \
        and apres.get("duree") == avant.get("duree")
    return {"ok": ok, "gain": r4(1 - apres["taille"] / avant["taille"]) if avant["taille"] else 0.0}


# ------------------------------------------------------------------ B8 · nommage des notes (décision repoussée : tout est réglable)

PRESETS_NOMMAGE = {
    "simple": {"cours": "{chapitre}", "transcription": "Transcriptions/{fichier}", "seance": "Séances/{date} {chapitre}"},
    "numerote": {"cours": "{numero} │ {chapitre} — Cours", "transcription": "{numero} │ {chapitre} — Transcription {fichier}",
                 "seance": "{numero} │ {chapitre} — Séance du {date}"},
}
INTERDITS = re.compile(r'[\\:*?"<>|]')


def nommer(type_note, contexte, r=None):
    """Le chemin (sans « .md ») d'une note : préréglage « simple » ou « numerote », ou modèle libre (réglage nommage_notes)."""
    r = r or {}
    choix = r.get("nommage_notes", "simple")
    modeles = dict(PRESETS_NOMMAGE.get(choix, PRESETS_NOMMAGE["simple"]), **r.get("nommage_modeles", {}))
    valeurs = {"chapitre": "", "fichier": "", "date": "", "matiere": "", "numero": "00"}
    valeurs.update({k: str(v) for k, v in contexte.items()})
    if "fichier" in contexte:
        valeurs["fichier"] = valeurs["fichier"].rsplit(".", 1)[0]
    nom = modeles[type_note].format(**valeurs)
    return "/".join(INTERDITS.sub("-", morceau).strip() for morceau in nom.split("/"))


# ------------------------------------------------------------------ B9 · la séance regénérée depuis les sources

def seance_depuis_sources(note, duree=60, date=""):
    """Une note de séance construite UNIQUEMENT depuis la note du chapitre (donc depuis les sources) : 1/6 quiz, 5/6 exercices.
    Elle coexiste avec la séance faite à la main (autre nom) ; chaque question et exercice cite sa source."""
    quiz = min(duree, max(5, int(duree / 6 + 0.5)))
    questions = note["questions"][:8]
    exercices = ([{"consigne": f"Applique : {DM.nettoyer_marques(x['texte'])}", "source": x["source"]} for x in note["sections"]["formules"]]
                 + [{"consigne": f"Refais l'exemple sans regarder : {DM.nettoyer_marques(x['texte'])}", "source": x["source"]} for x in note["sections"]["exemples"]]
                 + [{"consigne": f"Explique avec tes mots : {g['terme']}", "source": g["source"]} for g in note["glossaire"]])[:6]
    l = ["---", f"matiere: {note['matiere']}", f"chapitre: {note['chapitre']}", f"date: {date}", "origine: regeneree depuis les sources", "---", "",
         f"# Séance · {note['chapitre']}", "", f"Durée : {duree} min = {quiz} min de quiz + {duree - quiz} min d'exercices.", "",
         f"## Quiz ({quiz} min, sans regarder le cours)", ""]
    l += [f"{i + 1}. {q['question']} ({q['source']})" for i, q in enumerate(questions)] or ["- (aucune question : la note du chapitre est vide)"]
    l += ["", f"## Exercices ({duree - quiz} min)", ""]
    l += [f"{i + 1}. {x['consigne']} ({x['source']})" for i, x in enumerate(exercices)] or ["- (aucun exercice tiré des sources)"]
    l += ["", "## Réponses du quiz", ""] + [f"- {q['reponse']}" for q in questions]
    return {"quiz": quiz, "exercices_min": duree - quiz, "questions": questions, "exercices": exercices,
            "sources": sorted({q["source"] for q in questions} | {x["source"] for x in exercices}), "markdown": "\n".join(l).rstrip() + "\n"}
