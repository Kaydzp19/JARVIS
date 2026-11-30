"""
Marche A6 — la NUIT COMPLÈTE, avec horaires stricts, sauvegarde et reprise.

    00:00  début de la fenêtre (le PC se réveille à 23:55)
           1. sauvegarde du coffre et des bases de chaque projet (zip, 7 emplacements tournants)
           2. pour chaque projet, les 4 phases du sommeil (tri, analyse, rêve, réveil :
              noyau/sommeil.py, inchangé) ; un point de reprise après chaque projet
    05:45  ARRÊT STRICT : aucun projet n'est entamé après ; celui en cours finit sa phase
    06:00  retour en veille (événement « etat » VEILLE)

Reprise après coupure de courant : le point de reprise (~/.jarvis/nuits/<date>.json) dit ce qui
est fait ; relancer reprend au projet suivant, sans refaire la sauvegarde ni les projets finis.
Mode ACCÉLÉRÉ (démo, tests) : une horloge simulée avance de N minutes par projet, sans attendre.
Les sauvegardes vivent dans ~/.jarvis/sauvegardes/ (hors dépôt) ; rien n'est jamais supprimé
dans le coffre.
"""

import json
import zipfile
from datetime import datetime, timedelta
from pathlib import Path

from noyau import corps_calleux, evenements, projets, reglages, sommeil
from noyau.regions import reve as reve_pur
from noyau.regions.commun import reglages as reglages_moteur

NUITS_GARDEES = 7


def _dossier(racine, nom):
    d = (Path(racine) if racine is not None else reglages.dossier_donnees()) / nom
    d.mkdir(parents=True, exist_ok=True)
    return d


def date_de_nuit(t):
    """La nuit du 27 au 28 s'appelle « 2026-11-28 » (date de son minuit) ; 23:55 compte déjà."""
    return (t + timedelta(minutes=5)).date() if t.hour == 23 else t.date()


class Horloge:
    """Horloge réelle, ou accélérée : part de `debut` et avance de `pas_minutes` à chaque projet."""

    def __init__(self, debut=None, pas_minutes=None):
        self.accelere = pas_minutes is not None
        self.t = debut or datetime.now().replace(microsecond=0)
        self.pas = timedelta(minutes=pas_minutes or 0)

    def maintenant(self):
        return self.t if self.accelere else datetime.now().replace(microsecond=0)

    def avancer(self):
        if self.accelere:
            self.t += self.pas


# ------------------------------------------------------------------
# Sauvegarde
# ------------------------------------------------------------------

def emplacement(nuit, garder=NUITS_GARDEES):
    """7 emplacements tournants : la nuit N réécrit celui de la nuit N-7 (rien n'est jamais supprimé)."""
    from datetime import date
    return f"emplacement-{date.fromisoformat(nuit).toordinal() % garder + 1}"


def sauvegarder(nuit, racine=None, garder=NUITS_GARDEES):
    """Un zip par projet (dossier du projet + coffre s'il est branché), dans l'emplacement tournant
    de cette nuit : on garde ainsi les 7 dernières nuits sans jamais effacer de fichier."""
    base = _dossier(racine, "sauvegardes")
    cible = base / emplacement(nuit, garder)
    cible.mkdir(exist_ok=True)
    (cible / "NUIT.txt").write_text(nuit + "\n", encoding="utf-8")
    faits = []
    for p in corps_calleux.lister_projets(racine):
        sources = [("projet", projets.dossier_projet(p, racine))]
        coffre = projets.chemin_coffre(p, racine)
        if coffre is not None:
            sources.append(("coffre", Path(coffre)))
        archive = cible / f"{p}.zip"
        with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED) as z:
            for nom, dossier in sources:
                for f in sorted(dossier.rglob("*")):
                    if f.is_file() and ".obsidian" not in f.parts and ".trash" not in f.parts:
                        z.write(f, (Path(nom) / f.relative_to(dossier)).as_posix())
        faits.append(f"{cible.name}/{archive.name}")
    return faits


# ------------------------------------------------------------------
# Point de reprise
# ------------------------------------------------------------------

def _point(racine, nuit):
    return _dossier(racine, "nuits") / f"{nuit}.json"


def lire_point(nuit, racine=None):
    try:
        return json.loads(_point(racine, nuit).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {"nuit": nuit, "sauvegarde": False, "projets_faits": [], "statut": "à faire", "arret": None,
                "reprises": 0}


def _ecrire_point(etat, racine):
    f = _point(racine, etat["nuit"])
    tmp = f.with_suffix(".tmp")
    tmp.write_text(json.dumps(etat, ensure_ascii=False, indent=1), encoding="utf-8")
    tmp.replace(f)                                     # écriture atomique : sûre en cas de coupure


# ------------------------------------------------------------------
# La nuit
# ------------------------------------------------------------------

def nuit(horloge=None, racine=None, projets_cibles=None, r=None, dormir_projet=None, emettre=True):
    """
    Lance (ou reprend) la nuit. Renvoie le compte rendu :
    {"nuit", "statut": "terminée" | "arrêtée à 05:45" | "hors fenêtre", "projets", "reprise", ...}
    """
    r = reglages_moteur(r)
    h = horloge or Horloge()
    t = h.maintenant()
    if reve_pur.moment(t.strftime("%H:%M"), r) != "nuit":
        return {"nuit": None, "statut": "hors fenêtre", "heure": t.strftime("%H:%M"),
                "fenetre": f"{r['debut_nuit']} – {r['fin_nuit']}", "projets": {}}
    nom = date_de_nuit(t).isoformat()
    etat = lire_point(nom, racine)
    reprise = etat["statut"] == "en cours"
    if reprise:
        etat["reprises"] += 1
    if etat["statut"] in ("terminée", "arrêtée à 05:45"):
        return dict(etat, reprise=False, projets={}, deja=True)
    etat["statut"] = "en cours"
    _ecrire_point(etat, racine)
    ev = (lambda type_, **d: evenements.creer(type_, racine, **d)) if emettre else (lambda *a, **k: None)
    ev("nuit", phase="debut")
    if not etat["sauvegarde"]:
        etat["fichiers_sauvegarde"] = sauvegarder(nom, racine)
        etat["sauvegarde"] = True
        _ecrire_point(etat, racine)
    cibles = sorted(projets_cibles or corps_calleux.lister_projets(racine))
    dormir_projet = dormir_projet or (lambda p, instant: sommeil.dormir(instant, projet=p, racine=racine))
    bilans = {}
    for k, p in enumerate(cibles):
        if p in etat["projets_faits"]:
            continue
        instant = h.maintenant()
        if reve_pur.moment(instant.strftime("%H:%M"), r) != "nuit":
            etat["statut"], etat["arret"] = "arrêtée à 05:45", f"{p} et suivants non entamés ({instant:%H:%M})"
            break
        res = dormir_projet(p, instant)
        bilans[p] = res.get("projets", {}).get(p, res) if isinstance(res, dict) else res
        etat["projets_faits"].append(p)
        _ecrire_point(etat, racine)
        ev("nuit", phase="reve", projet=p, progression=round((k + 1) / len(cibles), 4))
        h.avancer()
    else:
        etat["statut"] = "terminée"
    etat["fin"] = h.maintenant().isoformat(timespec="minutes")
    _ecrire_point(etat, racine)
    ev("nuit", phase="arret" if etat["statut"].startswith("arrêtée") else "fin",
       compte_rendu={"statut": etat["statut"], "projets": etat["projets_faits"], "reprises": etat["reprises"]})
    return dict(etat, reprise=reprise, projets=bilans)


def retour_en_veille(horloge=None, racine=None, r=None):
    """À 06:00 (ou après) : l'interface repasse en VEILLE. Renvoie True si l'événement est émis."""
    r = reglages_moteur(r)
    t = (horloge or Horloge()).maintenant()
    if reve_pur.moment(t.strftime("%H:%M"), r) == "veille" and t.hour < 12:
        evenements.creer("etat", racine, etat="VEILLE")
        return True
    return False
