"""
Marche A2 — la porte vers les modèles, sur l'échelle des 6 NIVEAUX (noyau/regions/ganglions.py).

    demander_ia(tache, difficulte, sensible, ...) -> {"ok", "niveau", "reponse", "cout_eur", "essais", ...}

1 code seul · 2 local 7-8 B · 3 local 14 B · 4 ~30 B de nuit · 5 abonnement Claude (part réservée
15 %, coupures 50/80/100 %) · 6 API payante plafonnée à 10 €/mois, grosses tâches seulement.

Ce qui est fait ici (et seulement ici) :
- le choix du niveau (ganglions.choisir), avec les scores appris rangés dans ~/.jarvis/systeme.db ;
- le COMPTEUR BLOQUANT : à 100 % du plafond, le niveau 6 est refusé avant tout appel ;
- les QUOTAS par jour et par niveau (réglage quota_niveau_N, 0 = illimité) ;
- UNE escalade au plus en cas d'échec ;
- le contexte à la bonne taille pour le niveau choisi (ganglions.contexte) ;
- un événement « depense » (contrat d'événements) après chaque appel.

Les exécutants sont des ADAPTATEURS : par défaut de FAUX exécutants déterministes, sans réseau
(la démo et les tests). Sur le PC : Ollama pour 2-4, l'abonnement et l'API Claude pour 5-6
(à brancher ; voir ETAT.md). Une note sensible ne quitte jamais la machine (niveaux 1 à 4).
L'ancien routeur (noyau/routeur_ia.py) reste en place, inchangé.
"""

import json
from datetime import date as _date

from noyau import reglages as reglages_jarvis
from noyau import evenements, reglages, systeme
from noyau.regions import ganglions
from noyau.regions.commun import fnv1a, reglages as reglages_moteur

TABLES = """
CREATE TABLE IF NOT EXISTS budget_niveaux (
    mois TEXT PRIMARY KEY, api_eur REAL NOT NULL DEFAULT 0, abonnement REAL NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS appels_niveaux (
    id INTEGER PRIMARY KEY AUTOINCREMENT, jour TEXT NOT NULL, tache TEXT NOT NULL, type TEXT NOT NULL,
    niveau INTEGER, sensible INTEGER NOT NULL, jetons INTEGER NOT NULL, cout_eur REAL NOT NULL,
    statut TEXT NOT NULL, raison TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS scores_routeur (cle TEXT PRIMARY KEY, succes INTEGER NOT NULL, echecs INTEGER NOT NULL);
"""


class TacheBloquee(Exception):
    """Aucun niveau permis (budget à 100 %, quota, sensible trop difficile de jour…)."""

    def __init__(self, message, refus):
        super().__init__(message)
        self.refus = refus


# ------------------------------------------------------------------
# Faux exécutants (déterministes, sans réseau)
# ------------------------------------------------------------------

class FauxExecutant:
    """Réussit si son niveau atteint la difficulté RÉELLE de la tâche (inconnue du routeur)."""

    def __init__(self, niveau):
        self.niveau = niveau
        self.nom = f"faux-niveau-{niveau}"

    def executer(self, tache, fiche, contexte_ids):
        reelle = fiche.get("difficulte_reelle", fiche["difficulte"])
        ok = self.niveau >= reelle
        empreinte = fnv1a(f"{tache}|{self.niveau}|{','.join(map(str, contexte_ids))}") % 1000
        texte = (f"[{ganglions.NIVEAUX[self.niveau - 1]['nom']}] réponse simulée n°{empreinte} "
                 f"à « {tache} » avec {len(contexte_ids)} note(s).") if ok else ""
        return {"ok": ok, "reponse": texte, "jetons": 200 + 40 * len(contexte_ids)}


def executants_par_defaut():
    return {k: FauxExecutant(k) for k in range(1, 7)}


# ------------------------------------------------------------------
# Mémoire persistante (budget du mois, quotas du jour, scores appris)
# ------------------------------------------------------------------

def _conn(racine):
    c = systeme.connexion(racine)
    c.executescript(TABLES)
    return c


def budget(jour=None, racine=None, nuit=False):
    jour = jour or _date.today()
    c = _conn(racine)
    try:
        r = c.execute("SELECT * FROM budget_niveaux WHERE mois = ?", (jour.strftime("%Y-%m"),)).fetchone()
    finally:
        c.close()
    return {"api_eur": r["api_eur"] if r else 0.0, "abonnement": mesure_abonnement(r["abonnement"] if r else 0.0), "nuit": nuit}


def mesure_abonnement(consomme):
    """La part de l'abonnement Claude consommée, selon la façon dont l'usage automatisé est compté (on ne présume de rien).

    Réglage claude_quota_mode :
      « limite » (défaut) : consomme = fraction de la limite d'usage de l'abonnement (0 à 1) ;
      « credit »          : consomme = euros dépensés sur un crédit séparé ; part = euros / claude_credit_eur.
    Les coupures (50/80/100 % de la part réservée de 15 %) s'appliquent dans les deux cas."""
    mode = str(reglages_jarvis.lire("claude_quota_mode", "limite")).strip().lower()
    if mode == "credit":
        credit = reglages_jarvis.lire_nombre("claude_credit_eur", 0.0)
        return (consomme / credit) if credit > 0 else 1.0       # pas de crédit déclaré : bloqué par prudence
    return consomme


def scores(racine=None):
    c = _conn(racine)
    try:
        return {r["cle"]: {"succes": r["succes"], "echecs": r["echecs"]}
                for r in c.execute("SELECT * FROM scores_routeur")}
    finally:
        c.close()


def appels_du_jour(niveau, jour=None, racine=None):
    jour = (jour or _date.today()).isoformat()
    c = _conn(racine)
    try:
        return c.execute("SELECT COUNT(*) FROM appels_niveaux WHERE jour = ? AND niveau = ? AND statut != 'bloqué'",
                         (jour, niveau)).fetchone()[0]
    finally:
        c.close()


def quota(niveau):
    try:
        return int(float(reglages.lire(f"quota_niveau_{niveau}", "0") or 0))
    except ValueError:
        return 0


def _noter(c, jour, tache, fiche, niveau, jetons, cout_eur, statut, raison=""):
    c.execute("INSERT INTO appels_niveaux (jour, tache, type, niveau, sensible, jetons, cout_eur, statut, raison) "
              "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
              (jour.isoformat(), tache, fiche["type"], niveau, int(bool(fiche["sensible"])), jetons, cout_eur,
               statut, raison))


# ------------------------------------------------------------------
# La porte
# ------------------------------------------------------------------

def demander_ia(tache, difficulte, sensible=False, *, type_tache="chercher", contexte_ids=(), longueurs=None,
                contexte_jetons=0, nuit=False, jour=None, racine=None, executants=None, r=None,
                difficulte_reelle=None, emettre=True):
    """
    tache       : ce qu'il faut faire (texte court ; jamais rangé avec le contenu des notes)
    difficulte  : 1 à 6 (fiche de tâche) ; sensible : True si une note sensible est en jeu
    contexte_ids/longueurs : les notes retenues (dans l'ordre) et leur taille en jetons
    Lève TacheBloquee si aucun niveau n'est permis. Renvoie le résultat (ok peut être False
    si l'échec persiste après l'unique escalade).
    """
    r = reglages_moteur(r)
    jour = jour or _date.today()
    executants = executants or executants_par_defaut()
    longueurs = longueurs or {}
    fiche = {"demande": tache, "type": type_tache, "difficulte": int(difficulte), "sensible": bool(sensible),
             "contexte_jetons": int(contexte_jetons or sum(longueurs.get(i, 0) for i in contexte_ids))}
    if difficulte_reelle is not None:
        fiche["difficulte_reelle"] = int(difficulte_reelle)
    b = budget(jour, racine, nuit)
    choix = ganglions.choisir(fiche, b, scores(racine), r)
    # quotas du jour : un niveau dont le quota est atteint sort de la liste des permis
    for k in list(choix["permis"]):
        if quota(k) and appels_du_jour(k, jour, racine) >= quota(k):
            choix["permis"].remove(k)
            choix["refus"][k] = f"quota du jour atteint ({quota(k)} appels)"
    if choix["niveau"] not in choix["permis"]:
        choix["niveau"] = choix["permis"][0] if choix["permis"] else None
    if choix["niveau"] is None:
        c = _conn(racine)
        try:
            with c:
                _noter(c, jour, tache, fiche, None, 0, 0.0, "bloqué", "; ".join(f"{k}: {v}" for k, v in choix["refus"].items()))
        finally:
            c.close()
        if emettre:
            _emettre_depense(b, None, 0.0, r, racine, bloque=True, raison="aucun niveau permis")
        raise TacheBloquee("Tâche bloquée : " + " ; ".join(f"niveau {k} — {v}" for k, v in sorted(choix["refus"].items())),
                           choix["refus"])

    essais, niveau = [], choix["niveau"]
    for tentative in range(2):                          # le premier essai + UNE escalade au plus
        ctx = ganglions.contexte(list(contexte_ids), niveau, {i: longueurs.get(i, 0) for i in contexte_ids})
        res = executants[niveau].executer(tache, fiche, ctx["ids"])
        envoyes = ctx["jetons"] if contexte_ids else min(fiche["contexte_jetons"], ctx["limite"])
        jetons = res["jetons"] + envoyes
        b, alerte = ganglions.depense(b, niveau, jetons, r)
        cout_eur = ganglions.cout(niveau, jetons)
        essais.append({"niveau": niveau, "ok": res["ok"], "jetons": jetons, "cout_eur": cout_eur,
                       "contexte_ids": ctx["ids"], "alerte": alerte})
        _enregistrer(jour, tache, fiche, niveau, jetons, cout_eur, res["ok"], b, racine)
        if emettre:
            _emettre_depense(b, niveau, cout_eur, r, racine)
        if res["ok"]:
            return {"ok": True, "niveau": niveau, "reponse": res["reponse"], "cout_eur": sum(e["cout_eur"] for e in essais),
                    "essais": essais, "raison": choix["raison"], "refus": choix["refus"], "fiche": fiche,
                    "escalade": tentative == 1}
        if tentative == 0:
            suivant = ganglions.escalader(dict(choix, niveau=niveau))
            if suivant is None:
                break
            # l'escalade respecte le budget à jour : on revérifie les permis
            permis, _ = ganglions.niveaux_permis(fiche, b, r)
            if suivant not in permis:
                break
            niveau = suivant
    return {"ok": False, "niveau": niveau, "reponse": "", "cout_eur": sum(e["cout_eur"] for e in essais),
            "essais": essais, "raison": "échec après l'unique escalade", "refus": choix["refus"], "fiche": fiche,
            "escalade": len(essais) > 1}


def _enregistrer(jour, tache, fiche, niveau, jetons, cout_eur, ok, b, racine):
    c = _conn(racine)
    try:
        with c:
            _noter(c, jour, tache, fiche, niveau, jetons, cout_eur, "ok" if ok else "échec")
            c.execute("INSERT INTO budget_niveaux (mois, api_eur, abonnement) VALUES (?, ?, ?) "
                      "ON CONFLICT(mois) DO UPDATE SET api_eur = excluded.api_eur, abonnement = excluded.abonnement",
                      (jour.strftime("%Y-%m"), b["api_eur"], b["abonnement"]))
            cle = f"{fiche['type']}|{niveau}"
            c.execute("INSERT INTO scores_routeur (cle, succes, echecs) VALUES (?, ?, ?) ON CONFLICT(cle) DO UPDATE SET "
                      "succes = succes + excluded.succes, echecs = echecs + excluded.echecs",
                      (cle, int(ok), int(not ok)))
    finally:
        c.close()


def _emettre_depense(b, niveau, cout_eur, r, racine, bloque=False, raison=None):
    donnees = {"niveau": niveau or 0, "cout_eur": round(cout_eur, 6), "api_eur": round(b["api_eur"], 6),
               "plafond_eur": r["budget_api_eur"], "palier": ganglions.palier(b["api_eur"] / r["budget_api_eur"]),
               "abonnement": round(b["abonnement"] / r["part_abonnement"], 6), "bloque": bloque}
    if raison:
        donnees["raison"] = raison
    evenements.creer("depense", racine, **donnees)


def bilan(jour=None, racine=None, r=None):
    """Pour l'écran « Dépense IA » : compteur, paliers, appels du mois par niveau."""
    r = reglages_moteur(r)
    jour = jour or _date.today()
    b = budget(jour, racine)
    c = _conn(racine)
    try:
        par_niveau = {row["niveau"]: {"appels": row["n"], "cout_eur": row["cout"]} for row in c.execute(
            "SELECT niveau, COUNT(*) n, SUM(cout_eur) cout FROM appels_niveaux WHERE substr(jour,1,7) = ? "
            "AND niveau IS NOT NULL GROUP BY niveau", (jour.strftime("%Y-%m"),))}
        bloques = c.execute("SELECT COUNT(*) FROM appels_niveaux WHERE substr(jour,1,7) = ? AND statut = 'bloqué'",
                            (jour.strftime("%Y-%m"),)).fetchone()[0]
    finally:
        c.close()
    part_abo = b["abonnement"] / r["part_abonnement"]
    return {"api_eur": b["api_eur"], "plafond_eur": r["budget_api_eur"],
            "palier_api": ganglions.palier(b["api_eur"] / r["budget_api_eur"]),
            "abonnement_part": part_abo, "palier_abonnement": ganglions.palier(part_abo),
            "par_niveau": par_niveau, "bloques": bloques}


if __name__ == "__main__":  # petit essai : python -m noyau.routeur_modeles
    import tempfile
    with tempfile.TemporaryDirectory() as d:
        print(json.dumps(demander_ia("Résume la semaine", 2, difficulte_reelle=3, racine=d), ensure_ascii=False, indent=1))
