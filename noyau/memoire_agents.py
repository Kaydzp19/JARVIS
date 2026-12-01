"""
Fiches de poste et MÉMOIRE de chaque agent.

- Les 4 voies de départ : noyau/agents/*.json ; les extensions (chercheur, développeur, secrétaire,
  archiviste, rêveur) : noyau/agents_extensions/*.json ; les agents des projets séparés : déclarés dans leur projet.json. Chaque fiche : voie, consigne, outils permis.
- Mémoire d'un agent : ~/.jarvis/agents/<nom>.json (hors dépôt), une liste de souvenirs courts par projet
  (ce qu'il a fait, ce qui a été refusé et pourquoi). Jamais le texte d'une note : des titres, des ids, des raisons.
  Les plus anciens sortent au-delà de 50 souvenirs par projet.
"""

import json
from datetime import datetime
from pathlib import Path

from noyau import agent, reglages

DOSSIER_EXTENSIONS = Path(__file__).resolve().parent / "agents_extensions"
LIMITE = 50


def fiches():
    """Toutes les fiches de poste : {nom: fiche}."""
    res = {}
    for dossier, groupe in ((agent.DOSSIER_AGENTS, "départ"), (DOSSIER_EXTENSIONS, "extension")):
        for f in sorted(Path(dossier).glob("*.json")):
            d = json.loads(f.read_text(encoding="utf-8"))
            res[d["nom"]] = dict(d, groupe=groupe)
    for nom, f in _agents_des_paquets().items():               # les agents déclarés par les paquets de projet
        d = json.loads(f.read_text(encoding="utf-8"))
        res[d["nom"]] = dict(d, groupe="extension")
    return res


def _agents_des_paquets():
    from noyau import paquets
    return {a["nom"]: Path(p["dossier"]) / a["fichier"] for p in paquets.lister() for a in p["agents"]}


def charger_extension(nom, racine=None):
    f = _agents_des_paquets().get(nom)
    return agent.charger(nom, racine=racine, dossier=f.parent if f else DOSSIER_EXTENSIONS)


def _fichier(nom, racine):
    d = (Path(racine) if racine is not None else reglages.dossier_donnees()) / "agents"
    d.mkdir(parents=True, exist_ok=True)
    return d / f"{nom}.json"


def lire(nom, projet=None, racine=None):
    try:
        m = json.loads(_fichier(nom, racine).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        m = {}
    return m.get(projet, []) if projet else m


def retenir(nom, projet, souvenir, racine=None, quand=None):
    """Ajoute un souvenir court ; refuse un texte trop long (jamais le contenu d'une note)."""
    if len(souvenir) > 300:
        raise ValueError("Souvenir trop long : un agent garde des faits courts, jamais le texte d'une note.")
    m = lire(nom, racine=racine)
    m.setdefault(projet, []).append({"quand": quand or datetime.now().isoformat(timespec="minutes"), "souvenir": souvenir})
    m[projet] = m[projet][-LIMITE:]
    _fichier(nom, racine).write_text(json.dumps(m, ensure_ascii=False, indent=1), encoding="utf-8")
    return len(m[projet])
