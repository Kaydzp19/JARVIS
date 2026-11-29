"""
Conversion des objets pronotepy vers le format « brut » commun (celui de pronote.json).

Fonctions pures (aucun import de pronotepy) : testées avec de faux objets. Rien n'écrit sur Pronote.
Les contrôles à venir n'existent pas tels quels dans pronotepy : on les déduit
  - des cours marqués « devoir » dans le cahier de textes (Lesson.test) ;
  - des devoirs dont le texte annonce un contrôle (DS, interro, évaluation…) → incertain ⚠.
Le type d'épreuve n'est jamais inventé : None tant que tu ne l'as pas donné (réglage par matière).
"""

import re

MOTS_CONTROLE = re.compile(r"\b(contr[oô]les?|ds|devoirs? surveill[ée]s?|interros?|interrogations?|[ée]valuations?|examens?|bac blanc)\b", re.I)


def _jour(d):
    return d.isoformat()[:10] if d is not None else None


def _heure(d):
    return d.strftime("%H:%M") if d is not None else None


def nombre(t):
    """« 13,5 » → 13.5 ; « Abs », « Disp », « N.Not » … → None."""
    if t is None:
        return None
    try:
        return float(str(t).replace(",", ".").strip())
    except ValueError:
        return None


def matiere(o):
    s = getattr(o, "subject", None)
    return getattr(s, "name", None) or "?"


def lecon(l):
    return {"id": str(l.id), "date": _jour(l.start), "debut": _heure(l.start), "fin": _heure(l.end), "matiere": matiere(l),
            "salle": ", ".join(getattr(l, "classrooms", None) or []) or None, "prof": ", ".join(getattr(l, "teacher_names", None) or []) or None,
            "statut": "annulé" if getattr(l, "canceled", False) else (getattr(l, "status", None) or None)}


def devoir(h):
    return {"id": str(h.id), "matiere": matiere(h), "pour_le": _jour(h.date), "description": (h.description or "").strip(), "fait": bool(h.done)}


def note(g):
    """Une note lisible (None si « Abs », « Disp »…) : les valeurs restent LOCALES (jamais vers un modèle cloud)."""
    v, sur = nombre(g.grade), nombre(g.out_of)
    if v is None or not sur:
        return None
    coef = nombre(getattr(g, "coefficient", None)) or 1.0
    return {"id": str(g.id), "matiere": matiere(g), "date": _jour(g.date), "note": v, "sur": sur, "coefficient": coef,
            "moyenne_classe": nombre(getattr(g, "average", None)) if nombre(getattr(g, "average", None)) is not None else v,
            "min": nombre(getattr(g, "min", None)), "max": nombre(getattr(g, "max", None)), "libelle": getattr(g, "comment", None) or None}


def contenu(l):
    c = getattr(l, "content", None)
    if c is None or not (c.title or c.description):
        return None
    return {"id": f"cours-{l.id}", "matiere": matiere(l), "date": _jour(l.start), "titre": (c.title or "").strip() or None,
            "texte": (c.description or "").strip()}


def pieces(l_ou_h, date, mat):
    res = []
    for f in getattr(l_ou_h, "files", None) or []:
        if getattr(f, "type", 1) != 1:          # 0 = simple lien : pas de fichier à déposer
            continue
        res.append({"id": str(f.id), "matiere": mat, "date": date, "nom": f.name or f"piece-{f.id}"})
    return res


def evaluations(lecons, devoirs):
    """Les contrôles à venir déduits du cahier de textes et des devoirs (type jamais inventé)."""
    res, vus = [], set()
    for l in lecons:
        if getattr(l, "test", False) and not getattr(l, "canceled", False):
            cle = (matiere(l), _jour(l.start))
            if cle in vus:
                continue
            vus.add(cle)
            res.append({"id": f"cours-{l.id}", "matiere": matiere(l), "date": _jour(l.start), "coefficient": 1,
                        "libelle": "Devoir prévu (cahier de textes)", "type": None, "chapitres": [], "incertain": False})
    for h in devoirs:
        if MOTS_CONTROLE.search(h.description or ""):
            cle = (matiere(h), _jour(h.date))
            if cle in vus:
                continue
            vus.add(cle)
            res.append({"id": f"devoir-{h.id}", "matiere": matiere(h), "date": _jour(h.date), "coefficient": 1,
                        "libelle": "Contrôle annoncé dans un devoir", "type": None, "chapitres": [], "incertain": True})
    return res


def absence(a):
    return {"id": str(a.id), "date": _jour(a.from_date), "debut": _heure(a.from_date), "fin": _heure(a.to_date),
            "motif": "justifiée" if a.justified else "non justifiée"}


def information(i):
    return {"id": str(i.id), "date": _jour(i.creation_date), "titre": i.title or None, "texte": (getattr(i, "content", None) or "").strip()}
