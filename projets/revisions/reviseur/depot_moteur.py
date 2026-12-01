"""
DÉPÔT DE DOCUMENTS : lecture, transcription COMPLÈTE, restructuration, zéro perte. Pur et déterministe ;
identique en JavaScript (demo/projets/revisions/moteur/depot.js). Les fichiers et le coffre sont gérés par projets/revisions/reviseur/depot.py.

Pour chaque document : (a) l'original, archivé tel quel ; (b) la Transcription : tout, dans l'ordre, un
identifiant stable par segment (^p3-l12 page/ligne, ^t00-12-30 minute ; Obsidian n'accepte pas « : »
dans un identifiant) ; (c) le Restructuré : plan, définitions, formules, exemples, dates, fiche de 10
lignes, glossaire, notes proches ; chaque élément cite les identifiants qu'il reprend. Contrôle de
couverture : chaque segment est repris OU listé dans « Éléments non intégrés ». Rien n'est inventé.

Lecture (manuscrit surtout) : 7 leviers activables (réglages lev_*). Un passage incertain porte
⚠[option1|option2|option3 · confiance %] ; jamais deviné en silence.
Les « extracteurs » de la démo et des tests sont FAUX : chaque mot de la fixture a sa vérité, une
lisibilité (0 à 1) et des lectures fautives possibles. Les vrais (vision, OCR, audio) : sur le PC.
"""

import re

from noyau.regions import langage
from noyau.regions.commun import fnv1a, reglages

LEVIERS = ("lev_preparation", "lev_contexte", "lev_recoupement", "lev_deux_passes", "lev_lectures_multiples",
           "lev_dictionnaire", "lev_cloud")
NOMS_LEVIERS = {"lev_preparation": "préparation de l'image", "lev_contexte": "contexte de la matière",
                "lev_recoupement": "recoupement des sources", "lev_deux_passes": "deux passes",
                "lev_lectures_multiples": "lectures multiples", "lev_dictionnaire": "dictionnaire personnel",
                "lev_cloud": "modèle plus fort pour les morceaux incertains"}
ORDRE_TYPES = {"pdf": 0, "texte": 0, "audio": 1, "capture": 2, "photo": 3}
HESITATIONS = {"euh", "bon", "alors", "ben", "hum"}
# Calibrage des FAUX lecteurs (gains de lisibilité par levier, seuil de lecture, bruit) : modestes, pour
# que la mesure « avec / sans chaque levier » ait du sens. Les vrais chiffres viendront du PC (projets/revisions/docs/JOUR1_REVISIONS.md).
GAIN = {"lev_preparation": 0.06, "lev_contexte": 0.08, "lev_recoupement": 0.12}
SEUIL_LECTURE, BRUIT, GAIN_CLOUD = 0.6, 0.4, 0.12
PONCT = ",.;:!?«»()\"'"
ANNEE = re.compile(r"\b(1\d{3}|20\d{2})\b")
JOURS = ("lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche")


def cle(mot):
    return langage.normaliser(mot).strip(PONCT)


def pourcent(x):
    return int(x * 100 + 0.5)


def bruit(*morceaux):
    return fnv1a("|".join(str(m) for m in morceaux)) / 4294967296


def contexte_lecture(doc, vocabulaire=(), autres=(), dictionnaire=None):
    """vocabulaire : mots de la matière (notes validées, titres) ; autres : textes lus des documents du MÊME cours."""
    voc = {cle(m) for t in vocabulaire for m in t.split() if cle(m)}
    rec = {cle(m) for t in autres for m in t.split() if cle(m)}
    dico = dictionnaire or {"abreviations": {}, "corrections": []}
    connus = set(dico.get("abreviations", {})) | {c["correct"] for c in dico.get("corrections", [])}
    return {"vocabulaire": voc, "recoupement": rec, "dictionnaire": connus}


def lire_mot(doc, seg, k, mot, passe, ctx, r, image):
    v, l, confusions = mot
    leff = l
    if r["lev_preparation"] and image:
        leff += GAIN["lev_preparation"]
    if r["lev_contexte"] and cle(v) in ctx["vocabulaire"]:
        leff += GAIN["lev_contexte"]
    if r["lev_recoupement"] and cle(v) in ctx["recoupement"]:
        leff += GAIN["lev_recoupement"]
    if r["lev_dictionnaire"] and v in ctx["dictionnaire"]:
        leff = max(leff, 0.9)
    if not confusions or leff + (bruit(doc, seg, k, passe) - 0.5) * BRUIT >= SEUIL_LECTURE:
        return v, leff
    return confusions[passe % len(confusions)], leff


def lire_segment(doc, seg, ctx, r=None, sensible=False, consentement=False):
    """Lit un segment mot par mot. Renvoie [{lu, vrai, options, confiance, incertain, litteral, cloud}]."""
    r = reglages(r)
    image = doc["type"] in ("photo", "capture")
    passes = 3 if r["lev_lectures_multiples"] else 1
    res = []
    for k, mot in enumerate(seg["mots"]):
        v, l, conf = mot
        lectures, leff = [], l
        for p in range(passes):
            lu, leff = lire_mot(doc["nom"], seg["id"], k, mot, p, ctx, r, image)
            lectures.append(lu)
        options = []
        for x in lectures:
            if x not in options:
                options.append(x)
        options.sort(key=lambda x: -lectures.count(x))
        meilleur = options[0]
        if passes > 1:
            confiance = lectures.count(meilleur) / passes
            incertain = len(options) > 1
        else:
            confiance = min(0.99, leff + (bruit(doc["nom"], seg["id"], k, "auto") - 0.5) * 0.3)
            incertain = bool(conf) and confiance < r["seuil_incertain"]
        litteral = "[?]" if r["lev_deux_passes"] and conf and leff < 0.35 else meilleur
        if incertain:
            if leff >= 0.3 and v not in options:
                options.append(v)
            for x in conf:
                if x not in options:
                    options.append(x)
            options = options[:3]
        cloud = False
        if incertain and r["lev_cloud"] and consentement and not sensible:
            cloud = True
            if l + GAIN_CLOUD + (bruit(doc["nom"], seg["id"], k, "cloud") - 0.5) * 0.2 >= SEUIL_LECTURE:
                meilleur, incertain, confiance, options = v, False, 0.9, [v]
        if not conf:
            confiance = 1.0
        res.append({"lu": meilleur, "vrai": v, "options": options if incertain else [meilleur], "confiance": confiance,
                    "incertain": incertain, "litteral": litteral, "cloud": cloud})
    return res


def segments_du_doc(doc):
    if doc["type"] == "audio":
        return [dict(s, page=None, minute=k) for k, s in enumerate(doc["minutes"])]
    return [dict(s, page=p + 1) for p, page in enumerate(doc["pages"]) for s in page]


def lire_document(doc, ctx, r=None, sensible=False, consentement=False):
    r = reglages(r)
    return [{"seg": s, "mots": lire_segment(doc, s, ctx, r, sensible, consentement)} for s in segments_du_doc(doc)]


def texte_lu(lecture):
    return " ".join(m["lu"] for x in lecture for m in x["mots"])


def mesure_lecture(lecture):
    mots = [m for x in lecture for m in x["mots"]]
    erreurs = [m for m in mots if m["lu"] != m["vrai"]]
    return {"mots": len(mots), "erreurs": len(erreurs), "silencieuses": sum(not m["incertain"] for m in erreurs),
            "incertains": sum(m["incertain"] for m in mots), "cloud": sum(m["cloud"] for m in mots),
            "taux_erreur": len(erreurs) / len(mots) if mots else 0.0,
            "taux_incertains": sum(m["incertain"] for m in mots) / len(mots) if mots else 0.0}


# ------------------------------------------------------------------
# Transcription complète
# ------------------------------------------------------------------

def marqueur(m):
    return f"⚠[{'|'.join(m['options'])} · {pourcent(m['confiance'])} %]"


def transcrire(doc, lecture):
    """Les segments affichables : tout, dans l'ordre (rien n'est résumé ni réorganisé)."""
    segs = []
    for x in lecture:
        s, mots = x["seg"], x["mots"]
        texte = " ".join(marqueur(m) if m["incertain"] else m["lu"] for m in mots)
        brut = " ".join(m["lu"] for m in mots)
        if s.get("rature"):
            texte = f"~~{s['rature']}~~ " + texte
        confs = [m["confiance"] for m in mots]
        segs.append({"id": s["id"], "page": s.get("page"), "texte": texte.strip(), "brut": brut.strip(),
                     "litteral": " ".join(m["litteral"] for m in mots).strip(),
                     "confiance": min(confs) if confs else 1.0, "titre": bool(s.get("titre")), "marge": bool(s.get("marge")),
                     "schema": s.get("schema"), "zone": s.get("zone"), "rature": s.get("rature"),
                     "incertitudes": [{"mot": k, "lu": m["lu"], "options": m["options"], "confiance": m["confiance"]}
                                      for k, m in enumerate(mots) if m["incertain"]]})
    return segs


def heure(seg_id):
    return seg_id[1:].replace("-", ":")


def md_transcription(doc, segs, titre_restructure, statut="à relire"):
    conf = min([s["confiance"] for s in segs], default=1.0)
    l = ["---", "type: transcription", f"source: \"[[Sources/{doc['nom']}]]\"", f"matiere: {doc['matiere']}",
         f"chapitre: {doc['chapitre']}", f"cours: {doc.get('cours', '')}", f"date: {doc.get('date', '')}",
         f"confiance: {conf:.2f}", f"statut: {statut}", "modifiee_par_kayd: non",
         f"restructure: \"[[{titre_restructure}]]\"", "---", "", f"# Transcription — {doc['nom']}", ""]
    page = None
    for s in segs:
        if doc["type"] == "audio":
            l += [f"## {heure(s['id'])}", ""]
        elif s["page"] != page:
            page = s["page"]
            l += [f"## Page {page}", ""]
        if s["schema"]:
            l.append(f"*(schéma)* {s['schema']} ![[Sources/{doc['nom']}]] ^{s['id']}")
        elif s["marge"]:
            l.append(f"> Marge : {s['texte']} ^{s['id']}")
        elif s["titre"]:
            l.append(f"**{s['texte']}** ^{s['id']}")
        else:
            l.append(f"{s['texte']} ^{s['id']}")
        l.append("")
    incs = [(s["id"], i) for s in segs for i in s["incertitudes"]]
    l += ["## Incertitudes", ""]
    if incs:
        l += ["| Repère | Lu | Options | Confiance |", "|---|---|---|---|"]
        l += [f"| ^{sid} | {i['lu']} | {' / '.join(i['options'])} | {pourcent(i['confiance'])} % |" for sid, i in incs]
    else:
        l.append("Aucune : tout a été lu avec assurance.")
    return "\n".join(l) + "\n"


# ------------------------------------------------------------------
# Restructuration (code seul : rien n'est inventé, tout est cité)
# ------------------------------------------------------------------

def classer(s):
    b = s["brut"]
    n = cle(b)
    mots = [m for m in b.split() if cle(m)]
    if s["schema"] or (s["marge"] and mots):
        return "points"
    if not mots or all(cle(m) in HESITATIONS for m in mots) or len(langage.mots(b)) < 2 and not s["titre"]:
        return "non_integres"
    if s["titre"]:
        return "plan"
    if n.startswith(("exemple", "ex ", "par exemple")):
        return "exemples"
    if any(c.isdigit() for c in b) and ("=" in b or "→" in b):
        return "formules"
    if ANNEE.search(b) or any(j in n.split() or j + "," in n.split() for j in JOURS):
        return "dates"
    if " : " in b and len(b.split(" : ")[0].split()) <= 3 or " est le " in n or " est la " in n:
        return "definitions"
    return "points"


def terme(s):
    b = s["brut"]
    if " : " in b:
        gauche, droite = b.split(" : ", 1)
        if cle(gauche) in ("definition", "def"):
            n = droite.split(" est ")[0] if " est " in droite else droite
            return n.strip(PONCT + " "), droite
        return gauche.strip(PONCT + " "), droite
    a, _, droite = b.partition(" est ")
    return a.strip(PONCT + " "), droite


def restructurer(doc, segs, proches=(), r=None):
    r = reglages(r)
    sections = {k: [] for k in ("plan", "definitions", "formules", "exemples", "dates", "points", "non_integres")}
    for s in segs:
        c = classer(s)
        texte = s["texte"] if not s["schema"] else f"(schéma) {s['schema']}"
        if s["marge"]:
            texte = f"(marge) {texte}"
        sections[c].append({"id": s["id"], "texte": texte, "segment": s})
    glossaire = []
    for x in sections["definitions"]:
        t, d = terme(x["segment"])
        x["terme"] = t
        glossaire.append({"terme": t, "definition": d.strip(), "id": x["id"]})
    fiche = ([x["texte"] for x in sections["definitions"]] + [x["texte"] for x in sections["formules"]]
             + [x["texte"] for x in sections["dates"]] + [x["texte"] for x in sections["points"] if not x["segment"]["schema"]])[:10]
    cites = sorted({x["id"] for k, v in sections.items() if k != "non_integres" for x in v})
    return {"sections": sections, "glossaire": glossaire, "fiche": fiche, "proches": list(proches), "cites": cites,
            "non_integres": [x["id"] for x in sections["non_integres"]]}


def titre_restructure(doc):
    base = doc["nom"].rsplit(".", 1)[0]
    return f"{doc['chapitre']} — {base} (restructuré)"


def titre_transcription(doc):
    return f"{doc['nom'].rsplit('.', 1)[0]} (transcription)"


def md_restructure(doc, rs, segs, statut="à relire"):
    conf = min([s["confiance"] for s in segs], default=1.0)
    S = rs["sections"]
    l = ["---", "type: restructure", f"matiere: {doc['matiere']}", f"chapitre: {doc['chapitre']}",
         f"source: \"[[Sources/{doc['nom']}]]\"", f"transcription: \"[[{titre_transcription(doc)}]]\"",
         f"page_ou_minute: {', '.join(rs['cites'])}", f"confiance: {conf:.2f}", f"statut: {statut}",
         "modifiee_par_kayd: non", "---", "", f"# {titre_restructure(doc)}", ""]

    def bloc(nom, items, fmt):
        if items:
            l.extend([f"## {nom}", ""] + [fmt(x) for x in items] + [""])

    bloc("Plan", S["plan"], lambda x: f"- {x['texte']} (^{x['id']})")
    bloc("Définitions", S["definitions"], lambda x: f"- **{x['terme']}** : {x['texte']} (^{x['id']})")
    bloc("Formules", S["formules"], lambda x: f"- `{x['texte']}` (^{x['id']})")
    bloc("Exemples", S["exemples"], lambda x: f"- {x['texte']} (^{x['id']})")
    bloc("Dates", S["dates"], lambda x: f"- {x['texte']} (^{x['id']})")
    bloc("Points clés", S["points"], lambda x: f"- {x['texte']} (^{x['id']})")
    l += ["## Fiche de synthèse", ""] + [f"{k + 1}. {t}" for k, t in enumerate(rs["fiche"])] + [""]
    if rs["glossaire"]:
        l += ["## Glossaire", ""] + [f"- **{g['terme']}** : {g['definition']}" for g in rs["glossaire"]] + [""]
    if rs["proches"]:
        l += ["## Notes proches", ""] + [f"- [[{t}]]" for t in rs["proches"]] + [""]
    l += ["## Éléments non intégrés", ""]
    l += [f"- ^{x['id']} : « {x['texte']} »" for x in S["non_integres"]] or ["- (aucun)"]
    return "\n".join(l) + "\n"


def couverture(segs, rs):
    """Chaque segment est repris (cité) ou listé dans « Éléments non intégrés ». Sinon : orphelin."""
    ids = [s["id"] for s in segs]
    vus = set(rs["cites"]) | set(rs["non_integres"])
    orphelins = [i for i in ids if i not in vus]
    return {"total": len(ids), "repris": len([i for i in ids if i in rs["cites"]]), "non_integres": len(rs["non_integres"]),
            "orphelins": orphelins, "taux": (len(ids) - len(orphelins)) / len(ids) if ids else 1.0}


# ------------------------------------------------------------------
# Les modifications de Kayd
# ------------------------------------------------------------------

BLOC = re.compile(r"^(.*?)\s*\^([A-Za-z0-9-]+)\s*$")


def segments_md(md):
    """{identifiant: texte} d'une transcription (lignes terminées par ^id)."""
    res = {}
    for ligne in md.splitlines():
        m = BLOC.match(ligne)
        if m:
            res[m.group(2)] = m.group(1).strip()
    return res


def differences(avant, apres):
    a, b = segments_md(avant), segments_md(apres)
    return [{"id": i, "avant": a.get(i), "apres": b.get(i)} for i in sorted(set(a) | set(b)) if a.get(i) != b.get(i)]


def nettoyer_marques(t):
    t = re.sub(r"⚠\[([^\]|·]+)[^\]]*\]", r"\1", t)
    return t.replace("**", "").replace("> Marge : ", "").strip()


def corrections_apprises(diffs):
    """Mots corrigés par Kayd (pour le dictionnaire personnel) : alignés mot à mot quand c'est possible."""
    res = []
    for d in diffs:
        if not d["avant"] or not d["apres"]:
            continue
        av, ap = nettoyer_marques(d["avant"]).split(), nettoyer_marques(d["apres"]).split()
        if len(av) == len(ap):
            res += [{"segment": d["id"], "lu": x, "correct": y} for x, y in zip(av, ap) if x != y]
        else:
            res.append({"segment": d["id"], "lu": " ".join(av), "correct": " ".join(ap)})
    return res


def mise_a_jour_proposee(rs, diffs, restructure_modifiee):
    """Les éléments du Restructuré qui citent un segment corrigé. Si Kayd a aussi modifié le Restructuré,
    seuls ces éléments sont proposés (jamais de réécriture complète)."""
    touches = {d["id"]: d for d in diffs}
    changements = []
    for nom, items in rs["sections"].items():
        for x in items:
            if x["id"] in touches:
                changements.append({"section": nom, "id": x["id"], "avant": x["texte"],
                                    "apres": nettoyer_marques(touches[x["id"]]["apres"] or "")})
    return {"mode": "seulement les changements" if restructure_modifiee else "mise à jour du Restructuré",
            "changements": changements}


def validation_auto(segs, r=None):
    r = reglages(r)
    if not r["validation_auto"]:
        return False
    return not any(s["incertitudes"] for s in segs) and min([s["confiance"] for s in segs], default=1) >= r["seuil_validation_auto"]


# ------------------------------------------------------------------
# Révisions actives (réglage revisions_actives) : cartes et répétition espacée
# ------------------------------------------------------------------

def cartes(doc, rs):
    res = []
    for g in rs["glossaire"]:
        res.append({"id": f"{doc['nom']}#{g['id']}", "question": f"Qu'est-ce que : {g['terme']} ?", "reponse": nettoyer_marques(g["definition"])})
    for x in rs["sections"]["formules"]:
        res.append({"id": f"{doc['nom']}#{x['id']}", "question": "Complète la formule : " + nettoyer_marques(x["texte"]).split("→")[0].strip() + " → …",
                    "reponse": nettoyer_marques(x["texte"])})
    return res


def prochaine_revision(stabilite, reussi):
    """Stabilité en jours : × 2,5 après une réussite, retour à 1 après un oubli (comme l'oubli en courbe)."""
    return int(stabilite * 2.5 * 100 + 0.5) / 100 if reussi else 1.0
