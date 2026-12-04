"""
Traitement automatique (chaîne d'étapes) d'un fichier déposé dans un projet. DÉTERMINISTE (jumeau JS :
interface/js/noyau/traitement.js).

Vrais lecteurs : texte (.txt, .md), tableau (.csv), données (.json), calendrier (.ics). Rien n'est deviné.
Les PDF, images, sons, diaporamas et documents Word sont ACCEPTÉS et rangés dans le projet, mais marqués
« lecture pas encore disponible ici » : aucun texte n'en est tiré (pas de faux contenu).
Un fichier douteux (type inconnu, vide, mal formé) part dans « À classer » sans bloquer la file.
"""

import json
import re

from . import arrondi
from .modeles import nom_fichier, rendre
from .operations import sans_accents
from .planificateur import lire_ics

LISIBLES = {"txt": "texte", "md": "texte", "csv": "tableau", "json": "donnees", "ics": "calendrier"}
NON_LUS = {"pdf": "pdf", "png": "image", "jpg": "image", "jpeg": "image", "gif": "image", "webp": "image", "heic": "image",
           "mp3": "audio", "m4a": "audio", "wav": "audio", "ogg": "audio", "pptx": "diaporama", "key": "diaporama",
           "docx": "word", "odt": "word", "pages": "word"}
SEUIL_DOUTE = 0.7


def extension(nom):
    return nom.rsplit(".", 1)[-1].lower() if "." in nom else ""


def type_de(nom):
    e = extension(nom)
    return LISIBLES.get(e) or NON_LUS.get(e)


def lisible(nom):
    return extension(nom) in LISIBLES


def _scalaire(v):
    if isinstance(v, bool):
        return "true" if v else "false"
    if v is None:
        return "null"
    if isinstance(v, float) and v.is_integer():
        return str(int(v))
    return str(v)


def _feuilles(v, chemin, out):
    if isinstance(v, dict):
        for k, x in v.items():
            _feuilles(x, f"{chemin}.{k}" if chemin else str(k), out)
    elif isinstance(v, list):
        for i, x in enumerate(v):
            _feuilles(x, f"{chemin}.{i + 1}" if chemin else str(i + 1), out)
    else:
        out.append(f"{chemin} : {_scalaire(v)}" if chemin else _scalaire(v))


def lignes_de(typ, contenu):
    """Lignes de texte VRAIMENT lues dans le fichier, ou None s'il est mal formé."""
    if typ == "donnees":
        try:
            doc = json.loads(contenu)
        except ValueError:
            return None
        out = []
        _feuilles(doc, "", out)
        return out
    if typ == "calendrier":
        return [f"{e['debut'].replace('T', ' ')} · {e['titre']}".rstrip(" ·") for e in lire_ics(contenu)]
    lignes = [l.strip() for l in (contenu or "").replace("\r\n", "\n").split("\n")]
    if typ == "tableau":
        sep = ";" if lignes and lignes[0].count(";") > lignes[0].count(",") else ","
        lignes = [" · ".join(c.strip().strip('"') for c in l.split(sep)) for l in lignes]
    return lignes


def extraire(nom, contenu):
    """
    {type, lisible, segments [{texte, confiance}], couverture}, ou None si le type est inconnu.
    Les vrais lecteurs lisent tout (confiance 1, couverture 1) ; un type non lu n'a aucun segment.
    """
    typ = type_de(nom)
    if typ is None:
        return None
    if not lisible(nom):
        return {"type": typ, "lisible": False, "segments": [], "couverture": 0.0}
    lignes = lignes_de(typ, contenu)
    if lignes is None:
        return {"type": typ, "lisible": True, "mal_forme": True, "segments": [], "couverture": 0.0}
    segs = [{"texte": l, "confiance": 1.0} for l in lignes if l.strip()]
    return {"type": typ, "lisible": True, "segments": segs, "couverture": 1.0 if segs else 0.0}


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
    Renvoie {statut: valide | a_valider | a_classer | non_lu, raison, etapes, couverture, confiance, douteux, dossier, note}.
    """
    etapes = traitement.get("etapes", [])
    res = {"statut": "a_classer", "raison": "", "etapes": [], "couverture": 0.0, "confiance": 0.0,
           "douteux": [], "dossier": None, "note": None, "compression": None}
    ext = extraire(fichier["nom"], fichier.get("contenu", ""))
    res["etapes"].append("extraire")
    if ext is None:
        res["raison"] = "type_inconnu"
        return res
    if not ext["lisible"]:
        # accepté et rangé dans le projet, sans rien inventer : la lecture n'existe pas encore ici
        res.update(statut="non_lu", raison="lecture_indisponible", dossier=traitement.get("dossier") or t("dossier.range"))
        return res
    if ext.get("mal_forme"):
        res["raison"] = "mal_forme"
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
    a_completer = False
    if "restructurer" in etapes and ctx.get("modele"):
        res["etapes"].append("restructurer")
        contenu, a_completer = rendre(ctx["modele"], cr, t), True
    else:
        contenu = f"# {sujet}\n\n{texte}\n"
    if "verifier" in etapes:
        res["etapes"].append("verifier")  # les vrais lecteurs lisent tout : rien de douteux à signaler
        res["douteux"] = [s["texte"] for s in segs if s["confiance"] < SEUIL_DOUTE]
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
    if a_completer:
        statut, res["raison"] = "a_valider", "a_completer"  # le gabarit est à compléter : jamais rangé comme fini
    nom = nom_fichier(ctx.get("nommage") or traitement.get("nommage"), cr)
    if "ranger" in etapes:
        res["etapes"].append("ranger")
    res.update(statut=statut, dossier=dossier, note={"titre": sujet, "fichier": f"{dossier}/{nom}", "contenu": contenu})
    if "compresser" in etapes:
        res["etapes"].append("compresser")
        res["compression"] = {"apres_jours": traitement.get("compresser_jours", 30), "annulable": True}
    return res
