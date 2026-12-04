"""
Registre des modules. Chaque module est un dossier modules/<id>/ avec un module.json (données, pas de code) :
id, nom, description, disponible_web (faux : carte « pas encore disponible »), permissions demandées, réglages (schéma), widgets proposés, pages, services connectés.
Activer ou désactiver un module ne touche JAMAIS au noyau : seule la configuration change.
Un module retiré du disque est simplement ignoré.
"""

import copy
import json
from pathlib import Path

from .schemas import RACINE, defauts, erreur, valider_champ

DOSSIER = RACINE / "interface" / "modules"
PERMISSIONS = ["lire_notes", "ecrire_journal", "lire_agenda", "ecrire_blocs", "notifier", "lire_sante", "micro",
               "haut_parleur", "lire_mails", "internet", "controle_pc"]
CLES = ["id", "nom", "description", "disponible_web", "toujours_actif", "permissions", "reglages", "widgets", "pages", "connecteurs"]


def verifier_manifeste(m):
    """Erreurs d'un module.json (liste vide si valide)."""
    out = []
    if not isinstance(m, dict) or sorted(m) != sorted(CLES):
        return [erreur("manifeste", "")]
    if any(p not in PERMISSIONS for p in m["permissions"]):
        out.append(erreur("permission_inconnue", "permissions"))
    for k, c in m["reglages"].items():
        if "type" not in c or "defaut" not in c or "exemple" not in c or c.get("niveau") not in ("simple", "avance"):
            out.append(erreur("manifeste", f"reglages.{k}"))
            continue
        out += valider_champ(c, c["defaut"], f"reglages.{k}.defaut")
        out += valider_champ(c, c["exemple"], f"reglages.{k}.exemple")
    return out


def charger(dossier=None):
    """Modules présents sur le disque, dans l'ordre de modules/index.json (puis les autres, triés)."""
    dossier = Path(dossier) if dossier else DOSSIER
    ordre = []
    idx = dossier / "index.json"
    if idx.is_file():
        ordre = json.loads(idx.read_text(encoding="utf-8")).get("modules", [])
    presents = sorted(p.parent.name for p in dossier.glob("*/module.json"))
    res = {}
    for mid in [m for m in ordre if m in presents] + [m for m in presents if m not in ordre]:
        m = json.loads((dossier / mid / "module.json").read_text(encoding="utf-8"))
        if m.get("id") == mid and not verifier_manifeste(m):
            res[mid] = m
    return res


def activer(cfg, mid, permissions_acceptees, modules=None):
    """Renvoie (nouvelle configuration, erreurs). Les permissions doivent être acceptées AVANT l'activation."""
    modules = charger() if modules is None else modules
    if mid not in modules:
        return cfg, [erreur("module_absent", mid)]
    if not modules[mid]["disponible_web"]:
        return cfg, [erreur("indisponible", mid)]  # pas encore disponible dans la version web : jamais activé
    if not permissions_acceptees:
        return cfg, [erreur("permissions_a_accepter", mid, permissions=modules[mid]["permissions"])]
    c = copy.deepcopy(cfg)
    etat = c["modules"].setdefault(mid, {"widgets_visibles": True, "reglages": defauts(modules[mid]["reglages"])})
    etat.update(actif=True, permissions_acceptees=True)
    return c, []


def desactiver(cfg, mid, modules=None):
    modules = charger() if modules is None else modules
    if mid in modules and modules[mid]["toujours_actif"]:
        return cfg, [erreur("toujours_actif", mid)]
    c = copy.deepcopy(cfg)
    if mid in c["modules"]:
        c["modules"][mid].update(actif=False, permissions_acceptees=False)
    # ses widgets de base disparaissent de l'accueil
    widgets = set(modules.get(mid, {}).get("widgets", []))
    c["widgets"] = [w for w in c["widgets"] if w.get("base") not in widgets]
    return c, []


def module_du_widget(base, modules=None):
    modules = charger() if modules is None else modules
    for mid, m in modules.items():
        if base in m["widgets"]:
            return mid
    return None
