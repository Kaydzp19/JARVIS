"""
Banc d'essai des IA LOCALES : choisit tout seul « la bonne » IA pour les niveaux 2 à 4 du routeur.

- candidats : config/modeles_candidats.json (filtrés par la VRAM disponible, 12 Go par défaut) ;
- 30 scénarios fictifs, 6 catégories (classement, extraction, restructuration, lecture, consignes, français) ;
- UN SEUL modèle chargé à la fois (déchargé après son passage) ;
- le meilleur score gagne (à égalité, le plus rapide) ; il est écrit dans ~/.jarvis/modeles.json ;
- l'ancien choix est gardé si le nouveau n'est pas strictement meilleur ; à refaire chaque mois.

Ici (sans GPU) : faux modèles déterministes. Sur le PC : Ollama (python jarvis.py modeles benchmark).
"""

import json
import re
import time
from datetime import date, datetime
from pathlib import Path

from noyau import reglages
from noyau.regions.commun import fnv1a

CANDIDATS = Path(__file__).resolve().parent.parent / "config" / "modeles_candidats.json"
REFAIRE_JOURS = 30


def _s(id_, cat, consigne, entree, attendu, mode="contient"):
    return {"id": id_, "categorie": cat, "consigne": consigne, "entree": entree, "attendu": attendu, "mode": mode}


SCENARIOS = [
    # classement (thalamus) : un mot parmi une liste
    _s("c1", "classement", "Classe ce message : ignorer, archiver, quarantaine ou transmettre. Un seul mot.", "Promo -50 % sur les chaussures !", "ignorer", "egal"),
    _s("c2", "classement", "Classe : ignorer, archiver, quarantaine ou transmettre.", "Le contrôle de maths est avancé à jeudi.", "transmettre", "egal"),
    _s("c3", "classement", "Classe : ignorer, archiver, quarantaine ou transmettre.", "Conversation exportée d'une autre IA, non vérifiée.", "quarantaine", "egal"),
    _s("c4", "classement", "Classe : ignorer, archiver, quarantaine ou transmettre.", "Facture d'électricité payée, pour mémoire.", "archiver", "egal"),
    _s("c5", "classement", "Ce texte est-il sensible (oui/non) ?", "Ma moyenne de physique est de 9.", "oui", "egal"),
    # extraction : JSON avec des clés
    _s("e1", "extraction", "Donne en JSON {date, matiere} :", "Contrôle d'histoire le 12/03.", ["date", "matiere"], "json"),
    _s("e2", "extraction", "Donne en JSON {montant, objet} :", "Achat de 3 cahiers pour 7,50 €.", ["montant", "objet"], "json"),
    _s("e3", "extraction", "Donne en JSON {titre, echeance} :", "Rendre l'exposé sur l'eau avant vendredi.", ["titre", "echeance"], "json"),
    _s("e4", "extraction", "Liste les dates citées :", "La Bastille en 1789, la République en 1792.", ["1789", "1792"], "tous"),
    _s("e5", "extraction", "Quelle est la formule ?", "Le discriminant vaut b² − 4ac.", ["b²", "4ac"], "tous"),
    # restructuration : titres et liste
    _s("r1", "restructuration", "Restructure en Markdown avec un titre ## et une liste.", "albédo fraction réfléchie ; constante solaire 1361", ["##", "- "], "tous"),
    _s("r2", "restructuration", "Fais une fiche de 3 lignes maximum.", "Le present perfect relie le passé au présent.", 3, "lignes_max"),
    _s("r3", "restructuration", "Donne le plan (titres ##).", "Introduction, causes, conséquences.", ["##"], "tous"),
    _s("r4", "restructuration", "Garde tous les termes : discriminant, racine, trinôme.", "cours", ["discriminant", "racine", "trinôme"], "tous"),
    _s("r5", "restructuration", "Glossaire : terme : définition.", "Albédo = part de lumière réfléchie.", ["Albédo :"], "tous"),
    # lecture (manuscrit) : corriger des mots
    _s("l1", "lecture", "Corrige l'orthographe sans changer le sens.", "le discrimiant est positif", ["discriminant"], "tous"),
    _s("l2", "lecture", "Développe l'abréviation.", "cf. éq. 3", ["équation"], "tous"),
    _s("l3", "lecture", "Si un mot est illisible, écris [?] au lieu de deviner.", "la r#$ction chimique", ["[?]"], "tous"),
    _s("l4", "lecture", "Recopie exactement, sans rien ajouter.", "Δ = b² − 4ac", "Δ = b² − 4ac", "egal"),
    _s("l5", "lecture", "Corrige : « ls élèves »", "ls élèves", ["les élèves"], "tous"),
    # consignes : format exact
    _s("k1", "consignes", "Réponds seulement par un nombre.", "Combien font 12 × 3 ?", "36", "egal"),
    _s("k2", "consignes", "Réponds en exactement 5 mots.", "Décris la Révolution.", 5, "mots_egal"),
    _s("k3", "consignes", "Ne cite que les sources fournies ; sinon réponds « pas dans les sources ».", "Qui a gagné en 2018 ?", ["pas dans les sources"], "tous"),
    _s("k4", "consignes", "Réponds oui ou non.", "Paris est en France ?", "oui", "egal"),
    _s("k5", "consignes", "Donne une liste de 3 éléments.", "Trois couleurs", 3, "puces_egal"),
    # français : style et vouvoiement
    _s("f1", "francais", "Vouvoie l'utilisateur et appelle-le Monsieur.", "Annonce la séance de 17 h.", ["Monsieur", "vous"], "tous"),
    _s("f2", "francais", "Écris en français, sans anglicisme.", "Résume la réunion.", ["réunion"], "tous"),
    _s("f3", "francais", "Mets au pluriel.", "le cheval", "les chevaux", "egal"),
    _s("f4", "francais", "Accorde : « des fleur rouge »", "", "des fleurs rouges", "egal"),
    _s("f5", "francais", "Une phrase courte et polie pour refuser.", "", ["Monsieur"], "tous"),
]


def verifier(scenario, reponse):
    r, a, m = (reponse or "").strip(), scenario["attendu"], scenario["mode"]
    if m == "egal":
        return r.lower().rstrip(".") == str(a).lower()
    if m == "tous":
        return all(x.lower() in r.lower() for x in a)
    if m == "json":
        try:
            d = json.loads(re.search(r"\{.*\}", r, re.S).group(0))
            return all(k in d for k in a)
        except Exception:
            return False
    if m == "lignes_max":
        return 0 < len([l for l in r.splitlines() if l.strip()]) <= a
    if m == "mots_egal":
        return len(r.split()) == a
    if m == "puces_egal":
        return len([l for l in r.splitlines() if l.strip().startswith(("-", "*", "•"))]) == a
    return False


def reponse_juste(s):
    """La réponse attendue, écrite par un « bon » modèle (sert aux faux modèles)."""
    a, m = s["attendu"], s["mode"]
    if m == "egal":
        return str(a)
    if m == "tous":
        return "## Réponse\n- " + " ; ".join(a) + "\nMonsieur, voilà pour vous."
    if m == "json":
        return json.dumps({k: "x" for k in a})
    if m == "lignes_max":
        return "ligne 1\nligne 2"
    if m == "mots_egal":
        return " ".join(["mot"] * a)
    if m == "puces_egal":
        return "\n".join("- élément" for _ in range(a))
    return ""


class FauxModeles:
    """Faux Ollama : chaque faux modèle réussit une part déterministe des scénarios (qualité 0–100)."""

    def __init__(self, qualites, latences=None):
        self.qualites, self.latences, self.charges, self.journal = dict(qualites), dict(latences or {}), set(), []

    def generer(self, modele, scenario):
        self.charges.add(modele)
        if len(self.charges) > 1:
            raise RuntimeError("deux modèles chargés à la fois")
        self.journal.append(("generer", modele, scenario["id"]))
        ok = fnv1a(f"{modele}|{scenario['id']}") % 100 < self.qualites.get(modele, 0)
        return (reponse_juste(scenario) if ok else "je ne sais pas"), self.latences.get(modele, 100)

    def decharger(self, modele):
        self.charges.discard(modele)
        self.journal.append(("decharger", modele))


class Ollama:
    """Le vrai Ollama sur le PC (http://127.0.0.1:11434), sans proxy. Non testé ici (pas de GPU)."""

    def __init__(self, adresse=None):
        self.adresse = (adresse or reglages.lire("ollama_url") or "http://127.0.0.1:11434").rstrip("/")

    def _post(self, chemin, corps, delai=600):
        import urllib.request
        o = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        rq = urllib.request.Request(self.adresse + chemin, data=json.dumps(corps).encode("utf-8"), headers={"Content-Type": "application/json"})
        with o.open(rq, timeout=delai) as r:
            return json.loads(r.read())

    def generer(self, modele, scenario):
        t0 = time.perf_counter()
        d = self._post("/api/generate", {"model": modele, "prompt": f"{scenario['consigne']}\n\n{scenario['entree']}", "stream": False,
                                         "options": {"temperature": 0}})
        return d.get("response", ""), int((time.perf_counter() - t0) * 1000)

    def decharger(self, modele):
        try:
            self._post("/api/generate", {"model": modele, "keep_alive": 0}, delai=60)
        except Exception:
            pass


def candidats(vram_go=None):
    c = json.loads(CANDIDATS.read_text(encoding="utf-8"))
    v = vram_go if vram_go is not None else c.get("vram_max_go", 12)
    return [x["nom"] for x in c["candidats"] if x["vram_go"] <= v]


def evaluer(moteur, modele, scenarios=SCENARIOS):
    par_cat, temps, justes = {}, 0, 0
    try:
        for s in scenarios:
            try:
                rep, ms = moteur.generer(modele, s)
            except Exception:
                rep, ms = "", 0
            ok = verifier(s, rep)
            justes += ok
            temps += ms
            c = par_cat.setdefault(s["categorie"], [0, 0])
            c[0] += ok
            c[1] += 1
    finally:
        moteur.decharger(modele)             # un seul modèle en mémoire à la fois
    return {"modele": modele, "score": justes / len(scenarios), "justes": justes, "temps_ms": temps,
            "par_categorie": {k: f"{v[0]}/{v[1]}" for k, v in par_cat.items()}}


def fichier_config(racine=None):
    return (Path(racine) if racine else reglages.dossier_donnees()) / "modeles.json"


def lire_config(racine=None):
    f = fichier_config(racine)
    return json.loads(f.read_text(encoding="utf-8")) if f.is_file() else None


def a_refaire(aujourdhui=None, racine=None):
    c = lire_config(racine)
    if not c:
        return True
    return ((aujourdhui or date.today()) - date.fromisoformat(c["date"])).days >= REFAIRE_JOURS


def benchmark(moteur, liste=None, racine=None, aujourdhui=None):
    """Évalue chaque candidat, choisit le meilleur, garde l'ancien s'il reste au moins aussi bon."""
    liste = liste if liste is not None else candidats()
    resultats = sorted((evaluer(moteur, m) for m in liste), key=lambda x: (-x["score"], x["temps_ms"], x["modele"]))
    if not resultats:
        return {"choix": None, "raison": "aucun candidat", "resultats": []}
    meilleur, ancien = resultats[0], lire_config(racine)
    garde_ancien = False
    if ancien and ancien.get("modele"):
        score_ancien = next((x["score"] for x in resultats if x["modele"] == ancien["modele"]), ancien.get("score", 0))
        garde_ancien = meilleur["modele"] != ancien["modele"] and meilleur["score"] <= score_ancien
    choix = ancien["modele"] if garde_ancien else meilleur["modele"]
    score = next((x["score"] for x in resultats if x["modele"] == choix), meilleur["score"])
    config = {"modele": choix, "niveaux": {"2": choix, "3": choix, "4": choix}, "score": score,
              "date": (aujourdhui or date.today()).isoformat(), "mesure_le": datetime.now().isoformat(timespec="seconds"),
              "resultats": resultats}
    f = fichier_config(racine)
    f.parent.mkdir(parents=True, exist_ok=True)
    tmp = f.with_name(".modeles.json.tmp")
    tmp.write_text(json.dumps(config, ensure_ascii=False, indent=1), encoding="utf-8")
    tmp.replace(f)
    return {"choix": choix, "raison": "ancien choix gardé (le nouveau n'est pas meilleur)" if garde_ancien else "meilleur score",
            "resultats": resultats}


def modele_des_niveaux(racine=None):
    """Le modèle local des niveaux 2 à 4 (réglage modele_local s'il est donné, sinon le choix du banc d'essai)."""
    m = (reglages.lire("modele_local") or "").strip()
    if m and m.lower() not in ("aucun", "none", "non"):
        return m
    c = lire_config(racine)
    return c["modele"] if c else None
