"""
Schémas et validation de la configuration (jumeau JavaScript : interface/js/noyau/schemas.js).

La configuration est de la DONNÉE : un dictionnaire JSON. Chaque erreur est un petit dictionnaire
{"code", "chemin", "params"} ; le texte simple et la solution viennent des fichiers de langue
(clés « erreur.<code> » et « solution.<code> »). Aucune phrase n'est écrite ici.
"""

from . import arrondi
import copy
import json
import re
from pathlib import Path

ICI = Path(__file__).resolve().parent
RACINE = ICI.parent
SCHEMAS = json.loads((RACINE / "interface" / "donnees" / "schemas.json").read_text(encoding="utf-8"))
EDITEURS = json.loads((RACINE / "interface" / "donnees" / "editeurs.json").read_text(encoding="utf-8"))["editeurs"]

# Collections de la configuration : nom de la liste -> schéma de ses éléments
COLLECTIONS = {
    "projets": "projet", "widgets": "widget", "assistants": "assistant", "modeles_sortie": "modele_sortie",
    "traitements": "traitement", "regles": "regle", "calendriers": "calendrier", "services": "service",
    "objectifs": "objectif",
}
# Collections rattachées à un projet (étanchéité) : un élément ne voit que son projet
RATTACHEES = ("widgets", "assistants", "modeles_sortie", "traitements", "regles", "services")
WIDGETS_BASE = ["systeme", "depense", "a_valider", "idee", "taches", "journal", "memoire", "notes", "nuit", "sante", "radar", "reglages"]
# les 4 modèles de sortie neutres fournis (noyau/modeles.py), utilisables par tous les projets
MODELES_FOURNIS = ["note-structuree", "fiche-une-page", "compte-rendu", "quiz"]
RE_COULEUR = re.compile(r"^#[0-9a-fA-F]{6}$")
RE_HEURE = re.compile(r"^([01][0-9]|2[0-3]):[0-5][0-9]$")
RE_ID = re.compile(r"^[a-z0-9][a-z0-9-]{0,47}$")


def erreur(code, chemin="", **params):
    return {"code": code, "chemin": chemin, "params": params}


def schema_collection(nom):
    return SCHEMAS["collections"][nom]


def defauts(champs):
    """Valeurs par défaut d'un groupe de champs (copie profonde)."""
    return {k: copy.deepcopy(c["defaut"]) for k, c in champs.items()}


def valider_champ(c, v, chemin):
    """Erreurs d'UN champ (liste vide si valide)."""
    t = c["type"]
    if v is None:
        if c.get("requis"):
            return [erreur("requis", chemin)]
        return [] if (c.get("optionnel") or t == "reference" or c["defaut"] is None) else [erreur("type", chemin, attendu=t)]
    if t in ("texte", "texte_long"):
        if not isinstance(v, str):
            return [erreur("type", chemin, attendu=t)]
        if c.get("requis") and not v.strip():
            return [erreur("requis", chemin)]
        if len(v) > c.get("max", 10_000_000):
            return [erreur("trop_long", chemin, max=c["max"])]
        if v and len(v.strip()) < c.get("min", 0):
            return [erreur("requis", chemin)]
        return []
    if t == "nombre":
        if isinstance(v, bool) or not isinstance(v, (int, float)):
            return [erreur("type", chemin, attendu=t)]
        if v < c["min"] or v > c["max"]:
            return [erreur("hors_bornes", chemin, min=c["min"], max=c["max"])]
        return []
    if t == "booleen":
        return [] if isinstance(v, bool) else [erreur("type", chemin, attendu=t)]
    if t == "choix":
        return [] if v in c["options"] else [erreur("choix", chemin, options=c["options"])]
    if t == "multi":
        if not isinstance(v, list) or any(x not in c["options"] for x in v) or len(set(v)) != len(v):
            return [erreur("choix", chemin, options=c["options"])]
        return []
    if t == "couleur":
        return [] if isinstance(v, str) and RE_COULEUR.match(v) else [erreur("couleur", chemin)]
    if t == "heure":
        return [] if isinstance(v, str) and RE_HEURE.match(v) else [erreur("heure", chemin)]
    if t == "reference":
        return [] if isinstance(v, str) and RE_ID.match(v) else [erreur("type", chemin, attendu=t)]
    if t == "sections":
        if not isinstance(v, list) or not v:
            return [erreur("sections_vides", chemin)]
        if len(v) > 12:
            return [erreur("trop_long", chemin, max=12)]
        out = []
        for i, s in enumerate(v):
            out += valider_objet(SCHEMAS["collections"]["section"], s, f"{chemin}[{i}]")
        return out
    if t == "etapes":
        permises = ["extraire", "classer", "restructurer", "verifier", "valider", "ranger", "compresser"]
        if not isinstance(v, list) or not v or any(x not in permises for x in v) or len(set(v)) != len(v):
            return [erreur("etapes", chemin)]
        # l'ordre est imposé (extraire d'abord, ranger après valider) pour qu'un débutant ne se trompe pas
        if [x for x in permises if x in v] != v:
            return [erreur("etapes_ordre", chemin)]
        return []
    if t == "correspondance":
        ok = isinstance(v, dict) and all(isinstance(k, str) and isinstance(x, str) for k, x in v.items())
        return [] if ok else [erreur("type", chemin, attendu=t)]
    return [erreur("type", chemin, attendu=t)]


def valider_objet(champs, obj, chemin=""):
    if not isinstance(obj, dict):
        return [erreur("type", chemin, attendu="objet")]
    out = []
    for k, c in champs.items():
        out += valider_champ(c, obj.get(k, c["defaut"]), f"{chemin}.{k}" if chemin else k)
    return out


def completer(champs, obj):
    """Ajoute les valeurs par défaut manquantes (ne retire rien)."""
    r = defauts(champs)
    r.update(obj or {})
    return r


# ---------- contraste (garde-fou de la palette) ----------

def _lin(c):
    c = c / 255
    return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4


def luminance(hexa):
    r, g, b = (int(hexa[i:i + 2], 16) for i in (1, 3, 5))
    return 0.2126 * _lin(r) + 0.7152 * _lin(g) + 0.0722 * _lin(b)


def contraste(a, b):
    la, lb = luminance(a), luminance(b)
    hi, lo = max(la, lb), min(la, lb)
    return arrondi((hi + 0.05) / (lo + 0.05), 2)


def texte_sur(fond):
    """Couleur du texte choisie automatiquement : clair sur fond sombre, sombre sur fond clair."""
    return "#f1f8ff" if contraste("#f1f8ff", fond) >= contraste("#0b1220", fond) else "#0b1220"


def corriger(couleur, fond, minimum=4.5):
    """Couleur la plus proche qui atteint le contraste : éclaircit (fond sombre) ou fonce (fond clair)."""
    if contraste(couleur, fond) >= minimum:
        return couleur.lower()
    vers = 255 if texte_sur(fond) == "#f1f8ff" else 0
    r, g, b = (int(couleur[i:i + 2], 16) for i in (1, 3, 5))
    for pas in range(1, 21):
        t = pas / 20
        c = "#" + "".join(f"{arrondi(x + (vers - x) * t):02x}" for x in (r, g, b))
        if contraste(c, fond) >= minimum:
            return c
    return texte_sur(fond)


def verifier_palette(app):
    """Erreurs de contraste de la palette (avec la couleur proposée en solution)."""
    fond = app.get("palette_fond", "#05080d")
    out = []
    for k in ("palette_accent", "palette_activite", "palette_alerte"):
        c = app.get(k)
        if isinstance(c, str) and RE_COULEUR.match(c) and RE_COULEUR.match(fond) and contraste(c, fond) < 4.5:
            out.append(erreur("contraste", f"reglages.apparence.{k}", ratio=contraste(c, fond), propose=corriger(c, fond)))
    return out


# ---------- configuration complète ----------

def config_vide():
    """La version VIDE : aucun projet ni donnée, tout désactivé sauf le cerveau ; seuls les widgets de base de l'accueil
    (état vide expliqué) sont posés, dans l'ordre de « accueil_defaut »."""
    from . import registre
    reglages = {s: defauts(ch) for s, ch in SCHEMAS["reglages"].items()}
    cfg = {"format": "jarvis-generique", "version": SCHEMAS["version"], "reglages": reglages, "modules": {},
           "accueil": {"projet": False, "widgets": False, "service": False}}
    for nom in COLLECTIONS:
        cfg[nom] = []
    for mid, man in registre.charger().items():
        cfg["modules"][mid] = {"actif": bool(man["toujours_actif"]), "permissions_acceptees": bool(man["toujours_actif"]),
                               "widgets_visibles": True, "reglages": defauts(man["reglages"])}
    cfg["widgets"] = [{"id": b.replace("_", "-"), "base": b, "titre": "", "taille": "M", "projet": None} for b in SCHEMAS.get("accueil_defaut", [])]
    return cfg


def valider_config(cfg, modules=None):
    """Toutes les erreurs de la configuration : schémas, références, étanchéité, permissions, contraste."""
    from . import registre
    modules = registre.charger() if modules is None else modules
    out = []
    if not isinstance(cfg, dict) or cfg.get("format") != "jarvis-generique":
        return [erreur("format", "")]
    for s, champs in SCHEMAS["reglages"].items():
        r = cfg.get("reglages", {}).get(s, {})
        out += valider_objet(champs, r, f"reglages.{s}")
        inconnus = sorted(set(r) - set(champs))
        out += [erreur("inconnu", f"reglages.{s}.{k}") for k in inconnus]
    out += verifier_palette(cfg.get("reglages", {}).get("apparence", {}))
    for mid, etat in (cfg.get("modules") or {}).items():
        man = modules.get(mid)
        if man is None:
            continue  # module retiré du disque : ignoré, jamais bloquant
        out += valider_objet(man["reglages"], etat.get("reglages", {}), f"modules.{mid}.reglages")
        if etat.get("actif") and not etat.get("permissions_acceptees"):
            out.append(erreur("permissions_a_accepter", f"modules.{mid}"))
        if man["toujours_actif"] and not etat.get("actif"):
            out.append(erreur("toujours_actif", f"modules.{mid}"))
        if etat.get("actif") and not man["disponible_web"]:
            out.append(erreur("indisponible", f"modules.{mid}"))
    ids = {}
    for nom, sch in COLLECTIONS.items():
        liste = cfg.get(nom, [])
        if not isinstance(liste, list):
            out.append(erreur("type", nom, attendu="liste"))
            continue
        vus = set()
        for i, el in enumerate(liste):
            ch = f"{nom}[{i}]"
            if not isinstance(el, dict) or not RE_ID.match(str(el.get("id", ""))):
                out.append(erreur("id", ch))
                continue
            if el["id"] in vus:
                out.append(erreur("id_double", ch))
            vus.add(el["id"])
            if nom == "widgets" and el.get("base"):
                if el["base"] not in WIDGETS_BASE:
                    out.append(erreur("choix", f"{ch}.base", options=WIDGETS_BASE))
                continue
            out += valider_objet(schema_collection(sch), el, ch)
        ids[nom] = {el.get("id"): el for el in liste if isinstance(el, dict)}
    out += _references(cfg, ids)
    return out


def _references(cfg, ids):
    """Références existantes ET étanchéité : un élément ne pointe jamais vers un autre projet."""
    out = []
    projets = ids.get("projets", {})
    autor = cfg.get("reglages", {}).get("autorisations", {})

    def projet_ok(el, ch, requis):
        p = el.get("projet")
        if p is None:
            if requis:
                out.append(erreur("requis", f"{ch}.projet"))
            return
        if p not in projets:
            out.append(erreur("reference", f"{ch}.projet"))

    for nom in RATTACHEES + ("objectifs",):
        for i, el in enumerate(cfg.get(nom, [])):
            if nom == "objectifs":
                continue
            sch = COLLECTIONS[nom]
            requis = schema_collection(sch).get("projet", {}).get("requis", False)
            projet_ok(el, f"{nom}[{i}]", requis)
    for i, a in enumerate(cfg.get("assistants", [])):
        ch = f"assistants[{i}]"
        p = projets.get(a.get("projet"))
        if p and not p.get("ecriture", False):
            if a.get("ecriture") == "ecrire_projet" or "ecrire_notes" in a.get("outils", []):
                out.append(erreur("permission_projet", ch))
        if str(a.get("modele", "")).startswith("cloud") and not autor.get("cloud_permis", False):
            out.append(erreur("cloud_interdit", f"{ch}.modele"))
    modeles_connus = {i: {"projet": None} for i in MODELES_FOURNIS}
    modeles_connus.update(ids.get("modeles_sortie", {}))
    for i, t in enumerate(cfg.get("traitements", [])):
        ch = f"traitements[{i}]"
        a = ids["assistants"].get(t.get("assistant")) if t.get("assistant") else None
        if t.get("assistant") and a is None:
            out.append(erreur("reference", f"{ch}.assistant"))
        elif a is not None and a.get("projet") != t.get("projet"):
            out.append(erreur("autre_projet", f"{ch}.assistant"))
        m = modeles_connus.get(t.get("modele")) if t.get("modele") else None
        if t.get("modele") and m is None:
            out.append(erreur("reference", f"{ch}.modele"))
        elif m is not None and m.get("projet") not in (None, t.get("projet")):
            out.append(erreur("autre_projet", f"{ch}.modele"))
        if "restructurer" in t.get("etapes", []) and (a is None or m is None):
            out.append(erreur("restructurer_incomplet", ch))
        if t.get("cloud") and not autor.get("cloud_permis", False):
            out.append(erreur("cloud_interdit", f"{ch}.cloud"))
    for i, r in enumerate(cfg.get("regles", [])):
        if r.get("calendrier") not in ids.get("calendriers", {}):
            out.append(erreur("reference", f"regles[{i}].calendrier"))
    return out
