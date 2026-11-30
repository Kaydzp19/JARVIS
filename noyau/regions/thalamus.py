"""
Thalamus : le FILTRE D'ENTRÉE. Tout ce qui arrive (mail, conversation, veille, fichier) reçoit un
verdict, avec sa raison (écrite au journal) :
  ignorer      publicité, hors sujet, trop court
  archiver     déjà connu (doublon) ou peu utile : gardé à part, sans effet
  quarantaine  import (conversation d'une IA, note reçue) : cherchable, sans effet sur les synapses,
               en attente de validation
  transmettre  utile et pertinent : part vers l'hippocampe (mémoire récente)
La sévérité (0 à 1) monte ou baisse les seuils.
Identique en JavaScript : demo/moteur/thalamus.js.
"""

from noyau.regions import langage
from noyau.regions.commun import reglages

SOURCES_IMPORT = {"claude", "chatgpt", "gemini", "claude-code", "import", "mcp"}
MOTS_PUB = {"promo", "promotion", "gagnez", "offre", "exclusive", "desabonner", "newsletter", "soldes", "cliquez"}
MOTS_URGENCE = {"urgent", "echeance", "relance", "bloquant", "facture"}


def verdict(element, notes_du_projet, modele, r=None, vecs=None):
    """element : {"source", "titre", "texte", "projet"}. Renvoie {"verdict", "raison", "pertinence"}."""
    r = reglages(r)
    sev = r["severite_thalamus"]
    texte = element["titre"] + "\n" + element["texte"]
    m = set(langage.mots(texte))
    pub = len(m & {langage.racine_mot(x) for x in MOTS_PUB})
    urgent = bool(m & {langage.racine_mot(x) for x in MOTS_URGENCE})
    v = modele.vecteur(texte)
    sims = [langage.cosinus(v, (vecs or {}).get(n["id"]) or modele.vecteur(n["titre"] + "\n" + n["texte"]))
            for n in notes_du_projet]
    pertinence = max(sims, default=0.0)
    if pub >= 2:
        return {"verdict": "ignorer", "raison": "publicité ou lettre commerciale", "pertinence": pertinence}
    if element["source"] in SOURCES_IMPORT:
        return {"verdict": "quarantaine", "raison": f"import ({element['source']}) : à valider avant tout effet",
                "pertinence": pertinence}
    if len(element["texte"].strip()) < 40 and not urgent:
        return {"verdict": "ignorer", "raison": "trop court pour être utile", "pertinence": pertinence}
    if pertinence >= 0.92:
        return {"verdict": "archiver", "raison": "déjà connu (doublon d'une note)", "pertinence": pertinence}
    seuil_ignorer, seuil_archiver = 0.05 + 0.20 * sev, 0.12 + 0.25 * sev
    if pertinence < seuil_ignorer and not urgent:
        return {"verdict": "ignorer", "raison": "hors sujet pour ce projet", "pertinence": pertinence}
    if pertinence < seuil_archiver and not urgent:
        return {"verdict": "archiver", "raison": "peu lié au projet : gardé à part", "pertinence": pertinence}
    return {"verdict": "transmettre", "raison": "urgent" if urgent else "pertinent pour le projet",
            "pertinence": pertinence}
