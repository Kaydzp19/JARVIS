"""
Dossier de données de l'utilisateur, HORS du dépôt : JARVIS_GENERIQUE_DONNEES, sinon ~/.jarvis-generique.
  config.json                 réglages, modules, éléments sans projet
  projets/<id>/projet.json    le projet et TOUT ce qui lui appartient (étanche)
  projets/<id>/donnees/       ses notes et fichiers déposés
  sauvegardes/                copie automatique avant chaque changement (les 20 dernières)
  historique.json             les 20 dernières modifications
Chemins construits avec pathlib : marche sur Mac et Windows.
"""

import copy
import json
import os
from datetime import datetime
from pathlib import Path

from .schemas import COLLECTIONS, RATTACHEES, config_vide, valider_config

GARDER = 20


def dossier_par_defaut():
    return Path(os.environ.get("JARVIS_GENERIQUE_DONNEES") or (Path.home() / ".jarvis-generique"))


def _ecrire(f, donnees):
    f.parent.mkdir(parents=True, exist_ok=True)
    tmp = f.with_suffix(".tmp")
    tmp.write_text(json.dumps(donnees, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, f)


class Depot:
    def __init__(self, racine=None):
        self.racine = Path(racine) if racine else dossier_par_defaut()

    # ---- lecture / écriture d'une configuration découpée en fichiers ----
    def charger(self):
        f = self.racine / "config.json"
        if not f.is_file():
            return config_vide()
        cfg = json.loads(f.read_text(encoding="utf-8"))
        for pf in sorted((self.racine / "projets").glob("*/projet.json")):
            p = json.loads(pf.read_text(encoding="utf-8"))
            cfg["projets"].append(p["projet"])
            for nom in RATTACHEES:
                cfg[nom] += p.get(nom, [])
        ordre = cfg.pop("_ordre", {})
        for nom, ids in ordre.items():
            rang = {i: k for k, i in enumerate(ids)}
            cfg[nom].sort(key=lambda e: rang.get(e["id"], len(rang)))
        return cfg

    def _ecrire_config(self, cfg):
        globale = copy.deepcopy(cfg)
        globale["projets"] = []
        for nom in RATTACHEES:
            globale[nom] = [e for e in cfg[nom] if not e.get("projet")]
        globale["_ordre"] = {nom: [e["id"] for e in cfg[nom]] for nom in COLLECTIONS}
        _ecrire(self.racine / "config.json", globale)
        gardes = set()
        for p in cfg["projets"]:
            contenu = {"projet": p}
            for nom in RATTACHEES:
                contenu[nom] = [e for e in cfg[nom] if e.get("projet") == p["id"]]
            _ecrire(self.racine / "projets" / p["id"] / "projet.json", contenu)
            (self.racine / "projets" / p["id"] / "donnees").mkdir(parents=True, exist_ok=True)
            gardes.add(p["id"])
        for pf in (self.racine / "projets").glob("*/projet.json"):
            if pf.parent.name not in gardes:
                pf.unlink()  # projet supprimé (confirmé) : sa configuration part ; ses données restent sur le disque

    def enregistrer(self, cfg, resume):
        """Valide, sauvegarde l'ancienne configuration, écrit la nouvelle, note la modification. Renvoie les erreurs."""
        errs = valider_config(cfg)
        if errs:
            return errs
        f = self.racine / "config.json"
        if f.is_file():
            sv = self.racine / "sauvegardes"
            sv.mkdir(parents=True, exist_ok=True)
            n = len(list(sv.glob("config-*.json")))
            _ecrire(sv / f"config-{datetime.now().strftime('%Y%m%d-%H%M%S')}-{n:04d}.json", self.charger())
            for vieux in sorted(sv.glob("config-*.json"))[:-GARDER]:
                vieux.unlink()
        self._ecrire_config(cfg)
        h = self.historique()
        h.append({"date": datetime.now().isoformat(timespec="seconds"), "resume": resume})
        _ecrire(self.racine / "historique.json", h[-GARDER:])
        return []

    def historique(self):
        f = self.racine / "historique.json"
        return json.loads(f.read_text(encoding="utf-8")) if f.is_file() else []

    def sauvegardes(self):
        return sorted((self.racine / "sauvegardes").glob("config-*.json"))

    def restaurer(self, fichier):
        cfg = json.loads(Path(fichier).read_text(encoding="utf-8"))
        return self.enregistrer(cfg, "restaurer")
