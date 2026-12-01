"""
La prise générique « PAQUET DE PROJET » : un projet séparé se branche sur JARVIS sans que le noyau
connaisse son contenu.

Un paquet = un dossier `projets/<nom>/` avec un fichier `projet.json` qui déclare :
    id, nom, description, version
    agents          [{nom, fichier}]                    ses agents (fiches JSON)
    taches_nuit     [{nom, fonction, rythme_min}]       ses tâches périodiques ou de nuit (fonction(maintenant, contexte))
    evenements      {ecoute: [...], emet: [...]}         les événements génériques qu'il écoute et émet
    pages           {entree, sous_parties: [...]}        ses pages (ouvertes en panneau, la sphère reste visible)
    widgets         [{id, titre, fonction, actif}]       ses widgets pour l'écran principal (désactivables)
    briefing        [{fonction}]                         sa contribution au briefing du matin (fonction(jour, contexte) →
                                                         {sections, points, resume, urgent} ; voir noyau/regions/briefing.py)
    reactions       [{evenement, fonction}]              ce qu'il fait sur un événement général (fonction(maintenant, contexte))
    commandes       [{nom, fonction, aide}]              ses commandes `python jarvis.py <nom> …` (fonction(argv) → code)
    routes          [{chemin, fonction}]                 ses routes de l'interface locale (fonction(racine) → JSON)
    reglages        [noms]                               ses réglages
    outils_partages [noms]                               les outils du noyau qu'il utilise (interfaces publiques)
    droits          {lecture: [...], ecriture: [...]}    ce qu'il a le droit de lire et d'écrire
    sous_dossiers_ecriture [préfixes]                    les sous-dossiers de notes où ses agents peuvent écrire
    donnees         chemin de ses données à l'exécution (hors dépôt, hors iCloud), ex. ~/.jarvis/projets/<nom>/
Une « fonction » s'écrit « paquet.module:fonction » ; elle est chargée À LA DEMANDE (importlib), jamais par un import
écrit dans le noyau. Si un paquet est retiré, mal écrit ou plante, le noyau continue (l'erreur est rangée, jamais levée).
"""

import importlib
import json
import os
from pathlib import Path

DEPOT = Path(__file__).resolve().parent.parent
CHAMPS_LISTES = ("agents", "taches_nuit", "widgets", "briefing", "reactions", "commandes", "routes", "reglages", "outils_partages",
                 "sous_dossiers_ecriture")
OUTILS_PUBLICS = {"modeles", "routeur", "garde_ecriture", "journal", "evenements", "extracteurs", "nuit", "widgets", "secrets",
                  "reglages", "notifier", "calendrier_general", "forme_du_jour", "fenetre_de_sommeil", "mesures_du_pc"}


def dossier_projets():
    return Path(os.environ.get("JARVIS_PROJETS", DEPOT / "projets"))


def lister(dossier=None):
    """Les paquets valides, triés par id. Un paquet illisible est ignoré (et signalé dans `erreurs`)."""
    res, erreurs = [], []
    d = Path(dossier or dossier_projets())
    for f in sorted(d.glob("*/projet.json")) if d.is_dir() else []:
        try:
            p = json.loads(f.read_text(encoding="utf-8"))
            if not p.get("id") or not p.get("nom"):
                raise ValueError("id et nom obligatoires")
            for c in CHAMPS_LISTES:
                p.setdefault(c, [])
            inconnus = set(p["outils_partages"]) - OUTILS_PUBLICS
            if inconnus:
                raise ValueError(f"outils non publics demandés : {sorted(inconnus)}")
            p["dossier"] = str(f.parent)
            res.append(p)
        except (ValueError, json.JSONDecodeError) as e:
            erreurs.append({"paquet": f.parent.name, "erreur": str(e)})
    lister.erreurs = erreurs
    return sorted(res, key=lambda p: p["id"])


lister.erreurs = []


def fonction(chemin):
    """« paquet.module:fonction » → la fonction (import à la demande)."""
    module, _, nom = chemin.partition(":")
    return getattr(importlib.import_module(module), nom)


def appeler(chemin, *args, **kwargs):
    """Appelle une fonction de paquet sans jamais faire tomber le noyau : {ok, resultat | erreur}."""
    try:
        return {"ok": True, "resultat": fonction(chemin)(*args, **kwargs)}
    except Exception as e:                                       # un paquet qui plante ne casse pas JARVIS
        return {"ok": False, "erreur": f"{type(e).__name__}: {str(e)[:200]}"}


def _tous(champ, dossier=None):
    return [dict(x, paquet=p["id"]) for p in lister(dossier) for x in p[champ]]


def commandes(dossier=None):
    return _tous("commandes", dossier)


def taches_nuit(dossier=None):
    return _tous("taches_nuit", dossier)


def widgets(dossier=None, actifs_seulement=True):
    return [w for w in _tous("widgets", dossier) if w.get("actif", True) or not actifs_seulement]


def routes(dossier=None):
    return {r["chemin"]: r for r in _tous("routes", dossier)}


def contributions_briefing(jour, contexte=None, dossier=None):
    """Les contributions de chaque paquet au briefing général (un paquet en panne n'ajoute rien)."""
    res = []
    for b in _tous("briefing", dossier):
        r = appeler(b["fonction"], jour, contexte or {})
        if r["ok"] and isinstance(r["resultat"], dict):
            res.append(r["resultat"])
    return res


def reactions(evenement, dossier=None):
    """Les fonctions des paquets qui réagissent à un événement général (ex. « sortie_sommeil »)."""
    return [r for r in _tous("reactions", dossier) if r.get("evenement") == evenement]


def sous_dossiers_ecriture(dossier=None):
    """Les préfixes de sous-dossiers de notes déclarés par les paquets (ex. « Cours/ »), jamais « .. »."""
    return [s for p in lister(dossier) for s in p["sous_dossiers_ecriture"] if isinstance(s, str) and ".." not in s and s.endswith("/")]


def pages(dossier=None):
    """Pour la navigation générale : la liste « Projets » (nom + page d'entrée), sans rien connaître du contenu."""
    return [{"id": p["id"], "nom": p["nom"], "entree": (p.get("pages") or {}).get("entree"), "paquet": True} for p in lister(dossier)]
