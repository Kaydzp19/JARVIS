"""
Marche A5 — le CERVEAU au travail sur les vraies données (un projet à la fois, scellé).

    demander(projet, demande)  -> {"evenements", "bilan"}
    dormir_projet(projet)      -> {"evenements", "compte_rendu"}

Il charge le projet (notes du coffre ou de l'index, synapses), appelle l'orchestrateur PUR
(noyau/regions/orchestrateur.py, le même qu'en ligne), puis applique ses décisions avec les
outils existants, sans rien contourner :
- événements rangés et vérifiés (noyau/evenements.py) → l'interface en mode RÉEL ;
- budget et scores appris : les tables du routeur à 6 niveaux (noyau/routeur_modeles.py) ;
- propositions : corps_calleux.proposer (rien n'est écrit sans Kayd) ;
- notes servies ensemble : corps_calleux.activer (renforcées à la nuit suivante) ;
- journal du projet : corps_calleux.journal.
Mémoire de travail, notes servies du jour, écritures du jour : ~/.jarvis/cerveau/<projet>.json.
Une note sans origine connue est traitée comme écrite par Kayd (la plus protégée).
"""

import json
from datetime import date as _date

from noyau import corps_calleux, evenements, projets, reglages, routeur_modeles, synapses
from noyau.coffre import lire_front_matter
from noyau.regions import memoire, orchestrateur
from noyau.regions.langage import FauxModele

ACTEUR = "orchestrateur"


def _fichier_etat(projet, racine=None):
    from pathlib import Path
    d = (Path(racine) if racine is not None else reglages.dossier_donnees()) / "cerveau"
    d.mkdir(parents=True, exist_ok=True)
    return d / f"{projet}.json"


def _vrai(v):
    return str(v).strip().lower() in ("true", "oui", "1", "vrai", "yes")


def charger_notes(projet, racine=None):
    notes = []
    for n in projets.lister_notes(projet, racine):
        try:
            meta, corps = lire_front_matter(projets.lire_note(projet, n["id"], racine))
        except (KeyError, OSError):
            continue
        origine = meta.get("origine") or ("import" if n.get("type") == "import" else "humain")
        try:
            importance = float(meta["importance"]) if meta.get("importance") not in (None, "") else None
        except ValueError:
            importance = None
        notes.append({"id": n["id"], "projet": projet, "titre": n["titre"], "texte": corps,
                      "date": (n.get("creee_le") or "")[:10] or None, "origine": origine, "importance": importance,
                      "sensible": bool(n.get("sensible")) or _vrai(meta.get("sensible", "")),
                      "quarantaine": n.get("type") == "import" and not n.get("validee"),
                      "echeance": meta.get("echeance") or None,
                      "liens": projets.trouver_liens(corps)})
    return notes


def charger_synapses(projet, racine=None):
    return [{"id": s["id"], "a": s["note_source"], "b": s["note_cible"], "poids": s["poids"],
             "epinglee": False, "archivee": bool(s["archivee"]), "projet": projet}
            for s in synapses.lister_synapses(projet, racine)]


def _etat(projet, notes, syn, jour, racine):
    e = orchestrateur.etat_initial(notes, syn)
    try:
        sauve = json.loads(_fichier_etat(projet, racine).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        sauve = {}
    if sauve.get("jour") == jour.isoformat():          # les compteurs du jour repartent chaque matin
        e["ecritures_jour"] = sauve.get("ecritures_jour", 0)
        e["servies"] = sauve.get("servies", [])
    e["memoire"] = sauve.get("memoire") or memoire.vide()
    b = routeur_modeles.budget(jour, racine)
    e["budget"] = {"api_eur": b["api_eur"], "abonnement": b["abonnement"]}
    e["scores"] = routeur_modeles.scores(racine)
    return e


def _sauver(projet, e, jour, racine=None):
    _fichier_etat(projet, racine).write_text(json.dumps(
        {"jour": jour.isoformat(), "ecritures_jour": e["ecritures_jour"], "servies": e["servies"],
         "memoire": e["memoire"]}, ensure_ascii=False), encoding="utf-8")


def _emettre(evs, racine):
    return [evenements.creer(ev["type"], racine, **ev["donnees"]) for ev in evs]


NIVEAUX_GARDE = {"1": 1, "2": 2, "3": 3, "4": 4, "5": 5, "maximum": 5, "max": 5}


def niveau_garde():
    """Le niveau de la garde d'écriture choisi dans les réglages (« maximum » par défaut)."""
    return NIVEAUX_GARDE.get(str(reglages.lire("autonomie", "maximum")).strip().lower(), 5)


def demander(projet, demande, racine=None, options=None, jour=None, modele=None, r=None):
    """Une demande de Kayd dans un projet. Renvoie {"evenements", "bilan"}."""
    r = dict({"autonomie": niveau_garde()}, **(r or {}))
    if projet not in corps_calleux.lister_projets(racine):
        raise ValueError(f"Projet inconnu : {projet!r}.")
    jour = jour or _date.today()
    modele = modele or FauxModele()
    notes, syn = charger_notes(projet, racine), charger_synapses(projet, racine)
    e = _etat(projet, notes, syn, jour, racine)
    nb_props = len(e["propositions"])
    e2, evs, bilan = orchestrateur.traiter(e, demande, projet, modele, jour.isoformat(), r=r, options=options)

    # budget + scores : une ligne par essai dans les tables du routeur (une seule mémoire des coûts)
    for essai in bilan["essais"]:
        b = {"api_eur": e2["budget"]["api_eur"], "abonnement": e2["budget"]["abonnement"]}
        routeur_modeles._enregistrer(jour, demande[:80], bilan["fiche"], essai["niveau"], essai["jetons"],
                                     routeur_modeles.ganglions.cout(essai["niveau"], essai["jetons"]),
                                     essai["ok"], b, racine)
    par_id = {n["id"]: n for n in notes}
    for p in e2["propositions"][nb_props:]:
        contenu = modele.repondre(demande, p["notes"])
        titres = [par_id[i]["titre"] for i in p["notes"] if i in par_id]
        pid = corps_calleux.proposer(projet, "note", contenu, titres, titre=p["titre"], racine=racine,
                                     acteur=p["acteur"], raison=p["raison"])
        for ev in evs:
            if ev["type"] == "proposition" and ev["donnees"]["id"] == p["id"]:
                ev["donnees"]["id"] = pid                    # le vrai numéro de la proposition
    if e2["servies"][len(e["servies"]):]:
        for groupe in e2["servies"][len(e["servies"]):]:
            corps_calleux.activer(projet, groupe, racine=racine, acteur=ACTEUR, raison="notes servies ensemble")
    for ligne in e2["journal"][len(e["journal"]):]:
        corps_calleux.journal(projet, ligne["evenement"], ligne["raison"], racine=racine, acteur=ACTEUR)
    _sauver(projet, e2, jour, racine)
    return {"evenements": _emettre(evs, racine), "bilan": bilan}
