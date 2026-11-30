"""
Amygdale : score d'IMPORTANCE de chaque note, de 0 à 1.

Facteurs : urgence (mots « urgent », « vite »…), échéance proche, enjeu (argent, client, contrat,
santé, décision…), répétition (la note revient souvent), et marquage par Kayd (front matter
« importance »), qui l'emporte s'il est plus haut. Un score élevé ralentit l'oubli des synapses
de la note et la fait remonter dans la notation. Dans la sphère : neurone plus gros et plus éclatant.
Identique en JavaScript : demo/moteur/amygdale.js.
"""

from noyau.regions import langage
from noyau.regions.commun import jours_entre, q, reglages

MOTS_URGENCE = {"urgent", "urgence", "vite", "asap", "immediat", "aujourd", "bloquant", "critique", "relance"}
MOTS_ENJEU = {"budget", "contrat", "client", "sante", "decision", "paiement", "facture", "juridique",
              "lancement", "chiffre", "investis", "salaire", "risque", "securite"}


def facteurs(note, aujourd_hui, repetitions=0):
    m = set(langage.mots(note["titre"] + " " + note["texte"]))
    urgence = min(1.0, len(m & {langage.racine_mot(x) for x in MOTS_URGENCE}) / 2)
    enjeu = min(1.0, len(m & {langage.racine_mot(x) for x in MOTS_ENJEU}) / 3)
    echeance = 0.0
    if note.get("echeance"):
        reste = jours_entre(aujourd_hui, note["echeance"])
        echeance = 1.0 if reste <= 2 else (0.0 if reste >= 30 else (30 - reste) / 28)
        if reste < 0:
            echeance = 0.5          # échéance dépassée : encore importante, moins pressante
    repetition = min(1.0, repetitions / 5)
    f = {"urgence": urgence, "echeance": echeance, "enjeu": enjeu, "repetition": repetition}
    if note.get("surprise") is not None:        # notes dérivées : écart avec leurs voisines (0 à 1)
        f["surprise"] = float(note["surprise"])
    return f


def importance(note, aujourd_hui, repetitions=0, r=None):
    """Renvoie {"score", "facteurs", "marquage"}. Amygdale désactivée : score = marquage seul (ou 0)."""
    r = reglages(r)
    f = facteurs(note, aujourd_hui, repetitions)
    marquage = note.get("importance")
    if not r["amygdale"]:
        return {"score": float(marquage or 0.0), "facteurs": f, "marquage": marquage}
    poids = {"urgence": r["facteur_urgence"], "echeance": r["facteur_echeance"],
             "enjeu": r["facteur_enjeu"], "repetition": r["facteur_repetition"]}
    if "surprise" in f:
        poids["surprise"] = r["facteur_surprise"]
    total = sum(poids.values()) or 1.0
    score = sum(poids[k] * f[k] for k in ("urgence", "echeance", "enjeu", "repetition", "surprise") if k in poids) / total
    if marquage is not None:
        score = max(score, float(marquage))
    return {"score": min(1.0, score), "facteurs": f, "marquage": marquage}


def importances(notes, aujourd_hui, repetitions=None, r=None):
    repetitions = repetitions or {}
    return {n["id"]: importance(n, aujourd_hui, repetitions.get(n["id"], 0), r)["score"] for n in notes}


def top(notes, aujourd_hui, nombre=5, repetitions=None, r=None):
    imp = importances(notes, aujourd_hui, repetitions, r)
    tri = sorted(notes, key=lambda n: (-q(imp[n["id"]]), n["id"]))
    return [{"id": n["id"], "titre": n["titre"], "score": imp[n["id"]]} for n in tri[:nombre]]
