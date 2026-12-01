"""
Pronote, partie pure (sans réseau ni disque) — jumeau de demo/projets/revisions/moteur/pronote.js.

- normaliser(brut)      : les 8 catégories lues sur Pronote → {catégorie: {clé stable: élément}}
- differences(av, ap)   : nouveaux / modifiés / supprimés, avec un résumé SANS donnée sensible (jamais une note)
- a_replanifier(diff)   : un changement qui touche le planning (contrôle, cours annulé, devoir, note, cours)
- autorise(etat, …)     : rythme des synchros (toutes les 3 h, avant chaque séance), limite, recul après erreur
- rattacher(…)          : matière (dossier du coffre) et chapitre d'une pièce jointe ou d'un cours, ⚠ si incertain

Lecture seule : rien ici n'écrit sur Pronote (et aucune fonction ne le permet).
"""

from noyau.regions.commun import fnv1a
from projets.revisions.seances.seance import norm, rapprocher_matiere

CATEGORIES = ["evaluations", "edt", "devoirs", "notes", "contenu_cours", "pieces_jointes", "informations", "absences"]
LIBELLES = {"evaluations": "contrôle", "edt": "cours", "devoirs": "devoir", "notes": "note", "contenu_cours": "contenu de cours",
            "pieces_jointes": "pièce jointe", "informations": "information", "absences": "absence"}
RYTHME = {"intervalle_min": 180, "avant_seance_min": 15, "ecart_min": 10, "recul_min": 5, "recul_max": 360}
PLANNING = {"evaluations", "edt", "devoirs", "notes", "contenu_cours", "pieces_jointes"}


def _num(x):
    if isinstance(x, float) and x == int(x) and abs(x) < 1e15:
        return str(int(x))
    if isinstance(x, float):
        return repr(x)
    return str(x)


def _chaine(t):
    res = ['"']
    for ch in t:
        if ch in '"\\':
            res.append("\\" + ch)
        elif ch == "\n":
            res.append("\\n")
        elif ch == "\t":
            res.append("\\t")
        elif ch == "\r":
            res.append("\\r")
        elif ord(ch) < 0x20:
            res.append(f"\\u{ord(ch):04x}")
        else:
            res.append(ch)
    res.append('"')
    return "".join(res)


def canon(x):
    """JSON canonique (clés triées, sans espaces) : même texte en JS, donc même empreinte."""
    if x is None:
        return "null"
    if x is True:
        return "true"
    if x is False:
        return "false"
    if isinstance(x, (int, float)):
        return _num(x)
    if isinstance(x, str):
        return _chaine(x)
    if isinstance(x, (list, tuple)):
        return "[" + ",".join(canon(v) for v in x) + "]"
    return "{" + ",".join(_chaine(k) + ":" + canon(x[k]) for k in sorted(x)) + "}"


def empreinte(x):
    return f"{fnv1a(canon(x)):08x}"


def _date_edt(semaine, jour):
    from projets.revisions.planification.planif import iso_jour, jour_num
    return iso_jour(jour_num(semaine) + jour)


def cle(categorie, e):
    if e.get("id"):
        return f"{categorie}:{e['id']}"
    morceaux = {
        "edt": [e.get("date"), e.get("debut"), e.get("matiere")],
        "devoirs": [e.get("matiere"), e.get("pour_le"), (e.get("description") or "")[:60]],
        "notes": [e.get("matiere"), e.get("date"), e.get("sur"), e.get("coefficient"), e.get("libelle")],
        "contenu_cours": [e.get("matiere"), e.get("date"), e.get("titre")],
        "pieces_jointes": [e.get("matiere"), e.get("date"), e.get("nom")],
        "informations": [e.get("date"), (e.get("titre") or e.get("texte") or "")[:60]],
        "absences": [e.get("date"), e.get("debut")],
        "evaluations": [e.get("matiere"), e.get("date"), e.get("libelle")],
    }[categorie]
    return f"{categorie}:{empreinte(morceaux)}"


def normaliser(brut):
    """Les données lues (faux Pronote, enregistrement ou vrai) → {catégorie: {clé: élément}}."""
    res = {c: {} for c in CATEGORIES}
    for c in CATEGORIES:
        for e in brut.get(c) or []:
            e = dict(e)
            if c == "edt" and "date" not in e and brut.get("semaine"):
                e["date"] = _date_edt(brut["semaine"], e["jour"])
            res[c][cle(c, e)] = e
    if isinstance(brut.get("appreciations"), dict):
        res["appreciations"] = {f"appreciations:{m}": {"matiere": m, "texte": t} for m, t in sorted(brut["appreciations"].items())}
    return res


def _jjmm(iso):
    return f"{iso[8:10]}/{iso[5:7]}" if iso and len(iso) >= 10 else "?"


def resume(categorie, e, action):
    """Une phrase courte et SANS donnée sensible (jamais la valeur d'une note, d'une moyenne ni d'une appréciation)."""
    m = e.get("matiere") or ""
    if categorie == "evaluations":
        quoi = {"nouveau": "nouveau contrôle", "modifie": "contrôle modifié", "supprime": "contrôle retiré"}[action]
        return f"{quoi} en {m} le {_jjmm(e.get('date'))}"
    if categorie == "edt":
        if action == "modifie" and e.get("statut") == "annulé":
            return f"cours annulé : {m} le {_jjmm(e.get('date'))} à {e.get('debut')}"
        quoi = {"nouveau": "nouveau cours", "modifie": "cours modifié", "supprime": "cours retiré"}[action]
        return f"{quoi} : {m} le {_jjmm(e.get('date'))} à {e.get('debut')}"
    if categorie == "devoirs":
        quoi = {"nouveau": "nouveau devoir", "modifie": "devoir modifié", "supprime": "devoir retiré"}[action]
        return f"{quoi} en {m} pour le {_jjmm(e.get('pour_le'))}"
    if categorie == "notes":
        return {"nouveau": f"nouvelle note en {m}", "modifie": f"note modifiée en {m}", "supprime": f"note retirée en {m}"}[action]
    if categorie == "appreciations":
        return f"appréciation mise à jour en {m}"
    if categorie == "contenu_cours":
        return f"{'nouveau contenu' if action == 'nouveau' else 'contenu modifié' if action == 'modifie' else 'contenu retiré'} de cours en {m} ({_jjmm(e.get('date'))})"
    if categorie == "pieces_jointes":
        return f"{'nouvelle pièce jointe' if action == 'nouveau' else 'pièce jointe modifiée' if action == 'modifie' else 'pièce jointe retirée'} en {m}"
    if categorie == "informations":
        return f"{'nouvelle information' if action == 'nouveau' else 'information modifiée' if action == 'modifie' else 'information retirée'} du {_jjmm(e.get('date'))}"
    return f"{'nouvelle absence' if action == 'nouveau' else 'absence modifiée' if action == 'modifie' else 'absence retirée'} du {_jjmm(e.get('date'))}"


def differences(avant, apres):
    """Ce qui a changé entre deux lectures normalisées (avant peut être vide : première synchro)."""
    res = []
    for c in CATEGORIES + ["appreciations"]:
        a, b = (avant or {}).get(c, {}), apres.get(c, {})
        for k in sorted(set(a) | set(b)):
            if k in a and k in b:
                if empreinte(a[k]) == empreinte(b[k]):
                    continue
                champs = sorted(x for x in set(a[k]) | set(b[k]) if canon(a[k].get(x)) != canon(b[k].get(x)))
                res.append({"categorie": c, "action": "modifie", "cle": k, "champs": champs, "resume": resume(c, b[k], "modifie")})
            elif k in b:
                res.append({"categorie": c, "action": "nouveau", "cle": k, "champs": [], "resume": resume(c, b[k], "nouveau")})
            else:
                res.append({"categorie": c, "action": "supprime", "cle": k, "champs": [], "resume": resume(c, a[k], "supprime")})
    return res


def a_replanifier(diff):
    """(faut-il replanifier, raisons) : seuls les changements qui touchent les révisions comptent."""
    raisons = [d["resume"] for d in diff if d["categorie"] in PLANNING]
    return bool(raisons), raisons


def compter(diff):
    n = {"nouveaux": 0, "modifies": 0, "supprimes": 0}
    for d in diff:
        n[{"nouveau": "nouveaux", "modifie": "modifies", "supprime": "supprimes"}[d["action"]]] += 1
    return n


# ---------------------------------------------------------------- rythme, limite et recul

def _min(iso):
    from projets.revisions.planification.planif import absolu
    return absolu(iso)


def recul(echecs, r=None):
    """Attente après `echecs` erreurs d'affilée : 5, 10, 20, 40 … min, au plus 6 h."""
    r = dict(RYTHME, **(r or {}))
    if echecs <= 0:
        return 0
    return min(r["recul_max"], r["recul_min"] * 2 ** (echecs - 1))


def autorise(etat, maintenant, raison="rythme", r=None):
    """(oui/non, minutes à attendre, pourquoi) avant d'interroger Pronote."""
    r = dict(RYTHME, **(r or {}))
    t = _min(maintenant)
    if etat.get("derniere_tentative"):
        attente = _min(etat["derniere_tentative"]) + max(r["ecart_min"], recul(etat.get("echecs", 0), r)) - t
        if attente > 0:
            why = (f"recul après {etat['echecs']} erreur{'s' if etat['echecs'] > 1 else ''}" if etat.get("echecs")
                   else "limite : une lecture toutes les 10 min au plus")
            return False, attente, why
    if raison == "manuel" or not etat.get("derniere"):
        return True, 0, "première lecture" if not etat.get("derniere") else "demandé"
    ecart = t - _min(etat["derniere"])
    seuil = r["avant_seance_min"] if raison == "avant_seance" else r["intervalle_min"]
    if ecart >= seuil:
        return True, 0, "avant la séance" if raison == "avant_seance" else "toutes les 3 h"
    return False, seuil - ecart, "déjà à jour"


def apres_tentative(etat, maintenant, reussi):
    e = dict(etat, derniere_tentative=maintenant)
    if reussi:
        e.update(derniere=maintenant, echecs=0)
    else:
        e["echecs"] = etat.get("echecs", 0) + 1
    return e


# ---------------------------------------------------------------- rattachement matière / chapitre

def rattacher(categorie, e, dossiers, cours):
    """Le dossier de matière et le chapitre d'un élément ; certain=False → ⚠ à vérifier."""
    dossier, score = rapprocher_matiere(e.get("matiere") or "", dossiers)
    if dossier is None:
        return {"dossier": None, "chapitre": None, "certain": False, "raison": f"matière « {e.get('matiere')} » sans dossier dans le coffre"}
    if categorie == "contenu_cours" and e.get("titre"):
        return {"dossier": dossier, "chapitre": e["titre"], "certain": score >= 1.0, "raison": "titre du cours"}
    date = e.get("date") or e.get("pour_le") or ""
    memes = sorted([c for c in cours if c["matiere"] == e.get("matiere") and c.get("titre")], key=lambda c: (c["date"], c["titre"]))
    jour = [c for c in memes if c["date"] == date]
    if jour:
        return {"dossier": dossier, "chapitre": jour[-1]["titre"], "certain": score >= 1.0, "raison": "cours du même jour"}
    nom = norm((e.get("nom") or "") + " " + (e.get("description") or ""))
    par_nom = [c for c in memes if norm(c["titre"]) and norm(c["titre"]) in nom]
    if par_nom:
        return {"dossier": dossier, "chapitre": par_nom[-1]["titre"], "certain": score >= 1.0, "raison": "titre du chapitre dans le nom"}
    avant = [c for c in memes if c["date"] <= date]
    if avant:
        return {"dossier": dossier, "chapitre": avant[-1]["titre"], "certain": False, "raison": "déduit du dernier cours avant cette date"}
    return {"dossier": dossier, "chapitre": None, "certain": False, "raison": "aucun cours de cette matière avant cette date"}
