"""
Valeur affichée par un widget sur mesure (jumeau JS : interface/js/noyau/widgets.js).
Sources : saisie manuelle, note, fichier CSV/JSON, calcul simple, module, service connecté.
Types : nombre, jauge, liste, courbe, radar, texte, compteur, liste à cocher.
"""

import json
import math
import re

from . import arrondi

NUMERIQUES = ("nombre", "jauge", "compteur")
RE_NOMBRE = re.compile(r"^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$", re.I)


def nombre(x):
    if isinstance(x, bool):
        return None
    if isinstance(x, (int, float)):
        return x if math.isfinite(x) else None
    if x is None:
        return None
    s = str(x).strip().replace(",", ".").replace(" ", "")
    return float(s) if RE_NOMBRE.match(s) else None


def lire_csv(texte):
    """Lignes [{colonne: valeur}] d'un CSV simple (séparateur « , » ou « ; »)."""
    lignes = [l for l in (texte or "").replace("\r", "").split("\n") if l.strip()]
    if not lignes:
        return []
    sep = ";" if lignes[0].count(";") > lignes[0].count(",") else ","
    tetes = [c.strip() for c in lignes[0].split(sep)]
    return [dict(zip(tetes, [c.strip() for c in l.split(sep)])) for l in lignes[1:]]


def serie_de(texte):
    """Série de nombres d'un CSV (dernière colonne numérique), d'un JSON, ou d'une liste « 1, 2, 3 »."""
    t = (texte or "").strip()
    if t.startswith("[") or t.startswith("{"):
        try:
            d = json.loads(t)
        except ValueError:
            return []
        if isinstance(d, dict):
            d = next((v for v in d.values() if isinstance(v, list)), [])
        out = []
        for x in d:
            if isinstance(x, dict):
                nums = [nombre(v) for v in x.values() if nombre(v) is not None]
                if nums:
                    out.append(nums[-1])
            elif nombre(x) is not None:
                out.append(nombre(x))
        return out
    if "\n" in t and ("," in t.split("\n")[0] or ";" in t.split("\n")[0]) and re.search(r"[^\W\d_]", t.split("\n")[0]):
        rows = lire_csv(t)
        if not rows:
            return []
        cols = [c for c in rows[0] if all(nombre(r.get(c)) is not None for r in rows)]
        return [nombre(r[cols[-1]]) for r in rows] if cols else []
    return [n for n in (nombre(x) for x in re.split(r"[,;\n]+", t)) if n is not None]


class _Calcul:
    """Calcul simple et sûr : + - * / ( ) et somme, moyenne, min, max. Aucun code exécuté."""
    FONCTIONS = {"somme": sum, "sum": sum, "moyenne": lambda v: sum(v) / len(v), "avg": lambda v: sum(v) / len(v),
                 "min": min, "max": max}

    def __init__(self, s):
        self.s, self.i = s.replace(" ", ""), 0

    def voir(self):
        return self.s[self.i] if self.i < len(self.s) else ""

    def expr(self):
        v = self.terme()
        while self.voir() in ("+", "-") and self.voir():
            op = self.s[self.i]
            self.i += 1
            v = v + self.terme() if op == "+" else v - self.terme()
        return v

    def terme(self):
        v = self.facteur()
        while self.voir() in ("*", "/") and self.voir():
            op = self.s[self.i]
            self.i += 1
            d = self.facteur()
            if op == "/" and d == 0:
                raise ValueError("division")
            v = v * d if op == "*" else v / d
        return v

    def facteur(self):
        c = self.voir()
        if c == "-":
            self.i += 1
            return -self.facteur()
        if c == "(":
            self.i += 1
            v = self.expr()
            self.attendre(")")
            return v
        m = re.match(r"[a-z]+", self.s[self.i:])
        if m and m.group(0) in self.FONCTIONS:
            self.i += len(m.group(0))
            self.attendre("(")
            args = [self.expr()]
            while self.voir() == ",":
                self.i += 1
                args.append(self.expr())
            self.attendre(")")
            return self.FONCTIONS[m.group(0)](args)
        m = re.match(r"\d+(?:\.\d+)?", self.s[self.i:])
        if not m:
            raise ValueError("calcul")
        self.i += len(m.group(0))
        return float(m.group(0))

    def attendre(self, c):
        if self.voir() != c:
            raise ValueError("calcul")
        self.i += 1


def calculer(expression):
    """Résultat (arrondi à 2 décimales) ou None si le calcul n'est pas compris."""
    try:
        c = _Calcul(str(expression).lower().replace(",", "."))
        # « somme(1.5,2) » : la virgule décimale a été remplacée ; les arguments s'écrivent avec « ; »
        c.s = c.s.replace(";", ",")
        v = c.expr()
        if c.i != len(c.s):
            return None
        return arrondi(v, 2)
    except (ValueError, ZeroDivisionError, IndexError):
        return None


def _module(cle, donnees):
    d = donnees or {}
    if cle in ("notes", "a_valider", "journal", "a_classer"):
        return len(d.get(cle, []))
    if cle == "prochaine":
        plan = d.get("plan", [])
        return f"{plan[0]['titre']} · {plan[0]['debut'][5:].replace('T', ' ')}" if plan else ""
    return None


def valeur(w, donnees=None):
    """{valeur, serie, liste, axes, etat}. etat = alerte si le seuil est franchi, sinon normal."""
    src, typ, brut = w.get("source", "manuel"), w.get("type", "nombre"), w.get("valeur") or ""
    res = {"valeur": None, "serie": [], "liste": [], "axes": [], "etat": "normal"}
    if src == "module":
        brut = _module(brut.strip(), donnees)
        brut = "" if brut is None else str(brut)
    elif src == "service":
        rows = (donnees or {}).get("services", {}).get(brut.strip(), [])
        brut = "\n".join(str(r.get("valeur", "")) for r in rows)
    elif src == "note":
        note = next((n for n in (donnees or {}).get("notes", []) if n.get("titre") == brut.strip()), None)
        brut = note["contenu"] if note else ""
    elif src == "calcul":
        v = calculer(brut)
        brut = "" if v is None else str(v)
    if typ in NUMERIQUES:
        s = serie_de(brut)
        res["valeur"] = s[-1] if s else None
        if typ == "compteur" and src in ("manuel", "note") and len(s) > 1:
            res["valeur"] = len(s)
    elif typ == "courbe":
        res["serie"] = serie_de(brut)
        res["valeur"] = res["serie"][-1] if res["serie"] else None
    elif typ in ("liste", "cocher"):
        res["liste"] = [l.strip(" -*\t") for l in brut.split("\n") if l.strip(" -*\t")][:12]
        res["valeur"] = len(res["liste"])
    elif typ == "radar":
        for l in brut.split("\n"):
            if ":" in l:
                nom, v = l.rsplit(":", 1)
                if nombre(v) is not None:
                    res["axes"].append({"nom": nom.strip(), "valeur": nombre(v)})
        res["valeur"] = len(res["axes"])
    else:
        res["valeur"] = brut.strip()
    v, seuil = res["valeur"], w.get("seuil")
    if seuil is not None and isinstance(v, (int, float)) and not isinstance(v, bool):
        if (w.get("sens", "au_dessus") == "au_dessus" and v > seuil) or (w.get("sens") == "au_dessous" and v < seuil):
            res["etat"] = "alerte"
    return res
