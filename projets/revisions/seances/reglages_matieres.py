"""
Réglages réels par matière : ~/.jarvis/matieres/<matière>.json (jamais dans le dépôt).

Le type d'épreuve d'un contrôle vient de Pronote s'il y est. Sinon : on ne l'invente jamais. On te le
propose UNE fois (demander=True), puis on retient ta réponse pour la matière.
"""

import json
import os
from pathlib import Path

from noyau import reglages
from projets.revisions.seances.seance import norm


def _fichier(matiere, racine=None):
    d = (Path(racine) if racine else reglages.dossier_donnees()) / "matieres"
    d.mkdir(parents=True, exist_ok=True)
    return d / f"{norm(matiere).replace(' ', '-') or 'matiere'}.json"


def lire(matiere, racine=None):
    f = _fichier(matiere, racine)
    return json.loads(f.read_text(encoding="utf-8")) if f.is_file() else {"matiere": matiere}


def ecrire(matiere, racine=None, **champs):
    f = _fichier(matiere, racine)
    v = dict(lire(matiere, racine), **champs)
    tmp = f.with_name(f".{f.name}.tmp")
    tmp.write_text(json.dumps(v, ensure_ascii=False, indent=1), encoding="utf-8")
    os.replace(tmp, f)
    return v


def type_epreuve(matiere, controle, racine=None):
    """(type ou None, faut-il te le demander maintenant ?)"""
    if controle and controle.get("type"):
        return controle["type"], False
    r = lire(matiere, racine)
    if r.get("type_epreuve"):
        return r["type_epreuve"], False
    return None, bool(controle) and not r.get("demande_faite")


def repondre_type(matiere, type_, racine=None):
    """Ta réponse (ou « je ne sais pas » = None) : on ne te redemande plus."""
    return ecrire(matiere, racine, type_epreuve=type_ or None, demande_faite=True)
