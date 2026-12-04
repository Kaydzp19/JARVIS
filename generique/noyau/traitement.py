"""
Traitement automatique (chaîne d'étapes) d'un fichier déposé dans un projet. DÉTERMINISTE (jumeau JS :
interface/js/noyau/traitement.js). Lecteurs : texte, PDF texte, PDF scanné, image, audio, diaporama, Word.
En démo ce sont de faux lecteurs (le « contenu » est déjà du texte) ; de vrais lecteurs se branchent à la place.

Faux lecteurs de reconnaissance (PDF scanné, image, audio) : une ligne contenant « ?? » est reconnue avec une
confiance de 0,5 ; une ligne « [illisible] » ou « [inaudible] » n'est pas transcrite (la couverture baisse).
Un fichier douteux (type inconnu, vide) part dans « À classer » sans bloquer la file.
"""

from . import arrondi
import re

from .modeles import nom_fichier, rendre
from .operations import sans_accents

TYPES = {"txt": "texte", "md": "texte", "pdf": "pdf", "png": "image", "jpg": "image", "jpeg": "image",
         "mp3": "audio", "m4a": "audio", "wav": "audio", "pptx": "diaporama", "docx": "word"}
CONFIANCE = {"texte": 1.0, "pdf": 1.0, "pdf_scanne": 0.95, "image": 0.95, "audio": 0.9, "diaporama": 1.0, "word": 1.0}
SEUIL_DOUTE = 0.7
RE_PERDU = re.compile(r"^\[(illisible|inaudible)\]$", re.I)


def type_de(nom, contenu=""):
    ext = nom.rsplit(".", 1)[-1].lower() if "." in nom else ""
    t = TYPES.get(ext)
    if t == "pdf" and contenu.startswith("%SCAN"):
        return "pdf_scanne"
    return t


def extraire(nom, contenu):
    """Segments [{texte, confiance}] et couverture (part transcrite). None si le type est inconnu."""
    typ = type_de(nom, contenu)
    if typ is None:
        return None
    if typ == "pdf_scanne":
        contenu = contenu.split("\n", 1)[1] if "\n" in contenu else ""
    reconnaissance = typ in ("pdf_scanne", "image", "audio")
    brut = contenu.replace("\n---\n", "\n") if typ == "diaporama" else contenu
    segs, total = [], 0
    for ligne in brut.split("\n"):
        ligne = ligne.strip()
        if not ligne:
            continue
        total += 1
        if reconnaissance and RE_PERDU.match(ligne):
            continue
        conf = CONFIANCE[typ]
        if reconnaissance and "??" in ligne:
            conf, ligne = 0.5, re.sub(r"\s*\?\?\s*", " ", ligne).strip()
        segs.append({"texte": ligne, "confiance": conf})
    couverture = arrondi(len(segs) / total, 2) if total else 0.0
    return {"type": typ, "segments": segs, "couverture": couverture}


def norm(t):
    return sans_accents(t).lower()


def classer(texte, traitement, fichier, assistant_present):
    """Dossier choisi (ou None) : par mots-clés, par dossier d'origine, ou par l'assistant (le mot le plus fréquent)."""
    mode = traitement.get("classer_mode", "mots_cles")
    if mode == "dossier":
        return fichier.get("dossier") or None
    regles = []
    for ligne in (traitement.get("classer_regles") or "").split("\n"):
        if ":" in ligne:
            mot, dossier = ligne.split(":", 1)
            if mot.strip() and dossier.strip():
                regles.append((norm(mot.strip()), dossier.strip()))
    tn = norm(texte)
    if mode == "assistant" and assistant_present:
        meilleurs = sorted(((tn.count(m), i) for i, (m, _) in enumerate(regles) if tn.count(m)), key=lambda x: (-x[0], x[1]))
        return regles[meilleurs[0][1]][1] if meilleurs else None
    for mot, dossier in regles:
        if mot in tn:
            return dossier
    return None


def sujet_de(nom):
    base = nom.rsplit(".", 1)[0] if "." in nom else nom
    s = re.sub(r"[_\-]+", " ", base).strip()
    return s[:1].upper() + s[1:]


def executer(traitement, fichier, ctx, t):
    """
    Exécute la chaîne sur un fichier {nom, contenu, dossier?}. ctx : {date, projet, assistant, modele}.
    Renvoie {statut: valide | a_valider | a_classer, raison, etapes, couverture, confiance, douteux, dossier, note}.
    """
    etapes = traitement.get("etapes", [])
    res = {"statut": "a_classer", "raison": "", "etapes": [], "couverture": 0.0, "confiance": 0.0,
           "douteux": [], "dossier": None, "note": None, "compression": None}
    ext = extraire(fichier["nom"], fichier.get("contenu", ""))
    res["etapes"].append("extraire")
    if ext is None:
        res["raison"] = "type_inconnu"
        return res
    if not ext["segments"]:
        res["raison"] = "vide"
        return res
    segs = ext["segments"]
    texte = "\n".join(s["texte"] for s in segs)
    res["couverture"] = ext["couverture"]
    res["confiance"] = arrondi(sum(s["confiance"] for s in segs) / len(segs), 2)
    dossier = traitement.get("dossier") or t("dossier.range")
    if "classer" in etapes:
        res["etapes"].append("classer")
        d = classer(texte, traitement, fichier, ctx.get("assistant") is not None)
        if d:
            dossier = d
    sujet = sujet_de(fichier["nom"])
    cr = {"sujet": sujet, "date": ctx.get("date", ""), "projet": ctx.get("projet", ""), "sources": [texte]}
    if "restructurer" in etapes and ctx.get("modele") and ctx.get("assistant"):
        res["etapes"].append("restructurer")
        contenu = rendre(ctx["modele"], cr, t)
    else:
        contenu = f"# {sujet}\n\n{texte}\n"
    if "verifier" in etapes:
        res["etapes"].append("verifier")
        res["douteux"] = [s["texte"] for s in segs if s["confiance"] < SEUIL_DOUTE]
        if res["douteux"] or res["couverture"] < 1:
            contenu += f"\n## {t('rendu.a_verifier')}\n\n"
            contenu += "".join(f"- {t('rendu.passage_douteux', texte=s['texte'], pct=arrondi(s['confiance'] * 100))}\n"
                               for s in segs if s["confiance"] < SEUIL_DOUTE)
            if res["couverture"] < 1:
                contenu += f"- {t('rendu.couverture', pct=arrondi(res['couverture'] * 100))}\n"
    statut = "valide"
    if "valider" in etapes:
        res["etapes"].append("valider")
        if res["confiance"] < traitement.get("seuil", 0.8) or res["couverture"] < 1:
            statut = "a_valider"
    else:
        statut = "a_valider"
    a = ctx.get("assistant")
    if a is not None and a.get("ecriture") != "ecrire_projet":
        statut = "a_valider"  # garde d'écriture : un assistant sans droit d'écriture ne fait que proposer
    nom = nom_fichier(ctx.get("nommage") or traitement.get("nommage"), cr)
    if "ranger" in etapes:
        res["etapes"].append("ranger")
    res.update(statut=statut, dossier=dossier, note={"titre": sujet, "fichier": f"{dossier}/{nom}", "contenu": contenu})
    if "compresser" in etapes:
        res["etapes"].append("compresser")
        res["compression"] = {"apres_jours": traitement.get("compresser_jours", 30), "annulable": True}
    return res
