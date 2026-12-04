"""
Opérations PURES sur la configuration (jumeau JavaScript : interface/js/noyau/operations.js).
Chaque fonction reçoit une configuration et renvoie une NOUVELLE configuration (rien n'est modifié en place).
"""

import copy
import re
import unicodedata

from .schemas import COLLECTIONS, RATTACHEES, defauts, erreur, schema_collection


def sans_accents(t):
    return "".join(c for c in unicodedata.normalize("NFD", t) if unicodedata.category(c) != "Mn")


def slug(nom):
    s = re.sub(r"[^a-z0-9]+", "-", sans_accents(str(nom)).lower()).strip("-")[:40].strip("-")
    return s or "element"


def nouvel_id(cfg, collection, nom):
    pris = {e.get("id") for e in cfg.get(collection, [])}
    base, n = slug(nom), 2
    i = base
    while i in pris:
        i, n = f"{base}-{n}", n + 1
    return i


def ajouter(cfg, collection, champs):
    """Ajoute un élément complété par les valeurs par défaut. Renvoie (config, id)."""
    c = copy.deepcopy(cfg)
    el = defauts(schema_collection(COLLECTIONS[collection]))
    el.update(copy.deepcopy(champs))
    el["id"] = nouvel_id(c, collection, el.get("nom") or el.get("titre") or collection)
    c[collection].append(el)
    if collection == "projets":
        c["accueil"]["projet"] = True
    if collection == "widgets":
        c["accueil"]["widgets"] = True
    if collection in ("services", "calendriers"):
        c["accueil"]["service"] = True
    return c, el["id"]


def modifier(cfg, collection, ident, champs):
    c = copy.deepcopy(cfg)
    for el in c[collection]:
        if el["id"] == ident:
            el.update(copy.deepcopy(champs))
    return c


def retirer(cfg, collection, ident):
    c = copy.deepcopy(cfg)
    c[collection] = [e for e in c[collection] if e["id"] != ident]
    return c


# ---------- projets (étanches) ----------

def renommer_projet(cfg, ident, nom):
    return modifier(cfg, "projets", ident, {"nom": nom})


def archiver_projet(cfg, ident, archive=True):
    return modifier(cfg, "projets", ident, {"archive": archive})


def supprimer_projet(cfg, ident, confirmation=False):
    """Suppression DÉFINITIVE : exige une confirmation. Retire le projet et tout ce qui lui appartient."""
    if not confirmation:
        return cfg, [erreur("confirmation", f"projets.{ident}")]
    c = copy.deepcopy(cfg)
    c["projets"] = [p for p in c["projets"] if p["id"] != ident]
    for nom in RATTACHEES:
        c[nom] = [e for e in c[nom] if e.get("projet") != ident]
    return c, []


def elements_du_projet(cfg, ident):
    """Tout ce qui appartient à un projet (et seulement à lui)."""
    return {nom: [e for e in cfg[nom] if e.get("projet") == ident] for nom in RATTACHEES}


# ---------- widgets et disposition ----------

def ajouter_widget_base(cfg, base, projet=None):
    c = copy.deepcopy(cfg)
    ident = nouvel_id(c, "widgets", base)
    c["widgets"].append({"id": ident, "base": base, "titre": "", "taille": "M", "projet": projet})
    c["accueil"]["widgets"] = True
    return c, ident


def deplacer_widget(cfg, ident, sens):
    """Monte (sens = -1) ou descend (+1) un widget parmi ceux de la même section (même projet)."""
    c = copy.deepcopy(cfg)
    ws = c["widgets"]
    i = next((k for k, w in enumerate(ws) if w["id"] == ident), None)
    if i is None:
        return c
    meme = [k for k, w in enumerate(ws) if w.get("projet") == ws[i].get("projet")]
    pos = meme.index(i)
    cible = pos + sens
    if 0 <= cible < len(meme):
        j = meme[cible]
        ws[i], ws[j] = ws[j], ws[i]
    return c


def placer_widget(cfg, ident, index):
    """Glisser-déposer : place le widget à la position « index » de sa section."""
    c = copy.deepcopy(cfg)
    ws = c["widgets"]
    w = next((x for x in ws if x["id"] == ident), None)
    if w is None:
        return c
    meme = [x for x in ws if x.get("projet") == w.get("projet") and x["id"] != ident]
    index = max(0, min(index, len(meme)))
    meme.insert(index, w)
    it = iter(meme)
    c["widgets"] = [next(it) if x.get("projet") == w.get("projet") else x for x in ws]
    return c


def disposition_par_defaut(cfg):
    """Réinitialise la disposition : tailles M, ordre de création (identifiants triés), titres d'origine."""
    c = copy.deepcopy(cfg)
    for w in c["widgets"]:
        w["taille"] = "M"
        if w.get("base"):
            w["titre"] = ""
    return c


# ---------- export / import ----------

def sans_secrets(cfg):
    """Copie sans aucun champ sensible (clés de services) : ce qui peut être partagé."""
    c = copy.deepcopy(cfg)
    sch = schema_collection("service")
    for s in c.get("services", []):
        for k, champ in sch.items():
            if champ.get("sensible"):
                s[k] = champ["defaut"]
    return c


def exporter(cfg):
    """Configuration partageable : projets, widgets, assistants, modèles, traitements, règles, thème. Ni données ni secrets."""
    c = sans_secrets(cfg)
    return {"format": "jarvis-generique-export", "version": c["version"], "config": c}


def importer(doc, valider):
    """Renvoie (config, erreurs). « valider » est la fonction de validation (pour éviter une importation circulaire)."""
    if not isinstance(doc, dict) or doc.get("format") != "jarvis-generique-export":
        return None, [erreur("format", "")]
    cfg = copy.deepcopy(doc["config"])
    errs = valider(cfg)
    return (None, errs) if errs else (cfg, [])


# ---------- données d'exemple (supprimables sans trace) ----------

EXEMPLE = "exemple-demo"


def charger_exemples(cfg, t):
    """Projet « Exemple (démo) » 100 % fictif (textes : fonction de langue t). Chaque élément porte exemple = True."""
    if any(p["id"] == EXEMPLE for p in cfg["projets"]):
        return copy.deepcopy(cfg)
    c = copy.deepcopy(cfg)
    av = copy.deepcopy(c["accueil"])
    p = defauts(schema_collection("projet"))
    p.update(id=EXEMPLE, nom=t("exemple.projet"), icone="etoile", couleur="#7de3a0", ecriture=True, exemple=True)
    c["projets"].append(p)
    w = defauts(schema_collection("widget"))
    w.update(id=EXEMPLE + "-courbe", titre=t("exemple.courbe"), type="courbe", source="manuel", valeur="2, 4, 5, 7, 8",
             projet=EXEMPLE, exemple=True)
    w2 = defauts(schema_collection("widget"))
    w2.update(id=EXEMPLE + "-liste", titre=t("exemple.liste"), type="cocher", source="manuel", valeur=t("exemple.liste_valeur"),
              projet=EXEMPLE, exemple=True)
    c["widgets"] += [w, w2]
    a = defauts(schema_collection("assistant"))
    a.update(id=EXEMPLE + "-assistant", nom=t("exemple.assistant"), consigne=t("exemple.consigne"),
             outils=["lire_notes", "resumer"], projet=EXEMPLE, exemple=True)
    c["assistants"].append(a)
    c["accueil"] = av  # les exemples ne comptent pas comme « fait » : l'accueil reste celui d'avant
    return c


def retirer_exemples(cfg):
    c = copy.deepcopy(cfg)
    c["projets"] = [p for p in c["projets"] if not p.get("exemple")]
    for nom in COLLECTIONS:
        if nom != "projets":
            c[nom] = [e for e in c[nom] if not e.get("exemple")]
    return c


def appliquer_proposition(cfg, prop):
    """Applique une proposition validée (entretien ou conversation) : crée le projet puis ses éléments rattachés."""
    c, pid = cfg, None
    if prop.get("projet"):
        c, pid = ajouter(c, "projets", prop["projet"])
    for nom in ("assistants", "widgets", "traitements", "regles", "objectifs"):
        for el in prop.get(nom, []):
            champs = dict(el)
            if pid and nom != "objectifs":
                champs["projet"] = pid
            c, _ = ajouter(c, nom, champs)
    return c, pid
