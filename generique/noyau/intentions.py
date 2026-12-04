"""
Personnalisation par la conversation (sans IA : correspondance d'intentions scriptée et DÉTERMINISTE).
Jumeau JS : interface/js/noyau/intentions.js. JARVIS n'applique rien : il PROPOSE dans « À valider ».
"""

import json
import re
import unicodedata

from .schemas import ICI

DONNEES = json.loads((ICI.parent / "interface" / "donnees" / "intentions.json").read_text(encoding="utf-8"))


def normaliser(t):
    """Minuscules sans accents, caractère par caractère (les positions restent celles du texte d'origine)."""
    out = []
    for c in t:
        d = "".join(x for x in unicodedata.normalize("NFD", c) if unicodedata.category(x) != "Mn") or c
        out.append(d.lower()[0])
    return "".join(out)


def _argument(texte, n, marqueurs):
    for m in marqueurs:
        i = n.find(m)
        if i >= 0:
            return texte[i + len(m):].strip(" .!?»«\"'")
    return ""


def type_widget(arg):
    a = normaliser(arg)
    for tw in DONNEES["types_widget"]:
        if any(m in a for m in tw["mots"]):
            return tw["type"]
    return "nombre"


def mots(t):
    return [m for m in re.findall(r"[a-z0-9]+", normaliser(t)) if len(m) >= 3]


def reconnaitre(texte, libelles=None):
    """
    {id, argument?, widget?, cle?} pour un message. libelles : {cle: libellé du réglage dans la langue choisie}
    (pour « que fait ce réglage ? »).
    """
    n = normaliser(texte)
    for it in DONNEES["intentions"]:
        if not any(m in n for m in it["motifs"]):
            continue
        r = {"id": it["id"]}
        if it["id"] == "ajouter_widget":
            arg = _argument(texte, n, it["marqueurs"])
            titre = (arg[:1].upper() + arg[1:])[:32].strip() if arg else ""
            r.update(argument=arg, widget={"titre": titre, "type": type_widget(arg), "source": "manuel"})
        elif it["id"] == "renommer_assistant":
            arg = _argument(texte, n, it["marqueurs"])
            if not arg:  # « Appelle-toi Nova » : le nom suit directement la formule
                m = next(m for m in it["motifs"] if m in n)
                arg = texte[n.find(m) + len(m):].strip(" .!?»«\"'")
            r["argument"] = arg.split(" ")[0][:24] if arg else ""
        elif it["id"] == "expliquer_reglage":
            r["cle"] = reglage_le_plus_proche(texte, libelles or {})
        return r
    return {"id": "inconnu"}


def reglage_le_plus_proche(texte, libelles):
    """Clé du réglage dont le libellé ressemble le plus au message (au moins la moitié de ses mots), sinon None."""
    vus = set(mots(texte))
    meilleur, score = None, 0.0
    for cle, lib in libelles.items():
        m = mots(lib)
        if not m:
            continue
        s = sum(1 for x in m if x in vus) / len(m)
        if s > score:
            meilleur, score = cle, s
    return meilleur if score >= 0.5 else None
