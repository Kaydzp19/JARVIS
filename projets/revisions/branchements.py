"""
Les BRANCHEMENTS du projet Révisions sur JARVIS (déclarés dans projets/revisions/projet.json).

Le noyau ne connaît aucune de ces fonctions par un import écrit : il les trouve dans projet.json et les appelle à la
demande (noyau/paquets.py). Ici vivent, déplacées telles quelles depuis le noyau :
- les commandes `python jarvis.py revisions | depot | manuscrit …` (mêmes options qu'avant) ;
- la tâche périodique « revisions » du service (Pronote → plan → calendrier) ;
- la réaction à la sortie du mode Sommeil (résumé de la nuit + briefing) ;
- la route `/api/revisions/etat` de l'interface locale ;
- la contribution au briefing général et le widget « Notes et prochains contrôles ».
"""

import argparse
import json
from datetime import datetime
from pathlib import Path


def _afficher(objet):
    print(json.dumps(objet, ensure_ascii=False, indent=2))


# ------------------------------------------------------------------ commandes

def commande_depot(argv):
    """Dépôt de documents : traiter la boîte 00_Depot/, repérer les modifications de Kayd, lister."""
    s = argparse.ArgumentParser(prog="jarvis depot", description="dépôt de documents : traiter 00_Depot/, vérifier les modifications, lister")
    s.add_argument("action", choices=["traiter", "verifier", "liste"])
    s.add_argument("projet")
    args = s.parse_args(argv)
    from projets.revisions.reviseur import depot
    if args.action == "traiter":
        bilan = depot.traiter(args.projet)
        for x in bilan:
            x.pop("lecture", None)
        _afficher(bilan)
    elif args.action == "verifier":
        _afficher(depot.verifier_modifications(args.projet))
    else:
        _afficher(depot.documents(args.projet))


def commande_revisions(argv):
    """Révisions : cycle (Pronote → plan → calendrier), préparer les notes, revue du matin, état."""
    s = argparse.ArgumentParser(prog="jarvis revisions",
                                description="révisions : cycle Pronote → plan → calendrier, préparer les notes, revue du matin, état")
    s.add_argument("action", choices=["cycle", "preparer", "nuit", "briefing", "revue", "valider", "amorcer", "etat"])
    s.add_argument("--matieres", help="amorcer : les matières, séparées par des virgules (ex. Maths,NSI)")
    s.add_argument("--id", help="valider : l'identifiant de la proposition (voir « revue »)")
    s.add_argument("--raison", default="manuel", choices=["manuel", "rythme", "avant_seance"], help="cycle : rythme Pronote (tâche planifiée : rythme)")
    s.add_argument("--maintenant", help="AAAA-MM-JJTHH:MM (tests)")
    args = s.parse_args(argv)
    from projets.revisions.planification import orchestre
    r = orchestre.depuis_reglages()
    t = args.maintenant or datetime.now().strftime("%Y-%m-%dT%H:%M")
    if args.action == "cycle":
        c = r.cycle(t, args.raison)
        _afficher({"pronote": c["pronote"], "seances": [f"{s['debut']} {s['matiere']} : {s['chapitre']} ({s['type']})" for s in c["plan"]["seances"]],
                   "refus": c["plan"]["refus"], "alertes": c["alertes"], "operations": len(c["operations"]["operations"])})
    elif args.action == "preparer":
        _afficher(r.preparer_les_seances(t))
    elif args.action == "revue":
        _afficher({"coffre": r.coffre.revue_du_matin(), "a_valider": r.propositions()})
    elif args.action == "amorcer":
        _afficher({"crees": r.coffre.amorcer([m.strip() for m in (args.matieres or "").split(",") if m.strip()])})
    elif args.action == "nuit":
        _afficher(r.nuit(t))
    elif args.action == "briefing":
        from noyau import reglages as rg
        b = r.briefing(t[:10], str(rg.lire("ton", "monsieur")))
        _afficher({"notification": b["notification"], "note": b.get("ecriture")})
    elif args.action == "valider":
        c = r.valider(args.id, t)
        _afficher({"seances": len(c["plan"]["seances"]), "a_valider": r.propositions()})
    else:
        _afficher({"alertes": r.coffre.alertes_premiere_connexion(), "machine": r.coffre.machine, "peut_ecrire": r.coffre.peut_ecrire()})


def commande_manuscrit(argv):
    """Dictionnaire personnel d'écriture, accord « modèle plus fort » par matière, export des paires."""
    s = argparse.ArgumentParser(prog="jarvis manuscrit", description="dictionnaire personnel, accord par matière, export des paires image/texte")
    s.add_argument("action", choices=["abreviation", "autoriser", "retirer", "exporter", "mesurer"])
    s.add_argument("projet")
    s.add_argument("valeur", help="abréviation, matière, dossier d'export, ou transcription.md (mesurer)")
    s.add_argument("sens", nargs="?", help="abréviation : ce qu'elle veut dire ; mesurer : verite.txt")
    args = s.parse_args(argv)
    from projets.revisions.reviseur import depot
    if args.action == "abreviation":
        depot.ajouter_abreviation(args.projet, args.valeur, args.sens)
        print(f"Abréviation retenue : {args.valeur} = {args.sens}")
    elif args.action in ("autoriser", "retirer"):
        depot.regler_consentement(args.projet, args.valeur, args.action == "autoriser")
        print(f"{args.valeur} : modèle plus fort {'autorisé' if args.action == 'autoriser' else 'retiré'} (zones incertaines seulement)")
    elif args.action == "mesurer":
        from projets.revisions.reviseur import mesure_lecture
        _afficher(mesure_lecture.mesurer(Path(args.valeur).read_text(encoding="utf-8"), Path(args.sens).read_text(encoding="utf-8")))
    elif args.action == "exporter":
        sortie, n = depot.exporter_paires(args.projet, args.valeur)
        print(f"{n} paire(s) image / texte : {sortie}")


def commande_reviseur(argv):
    """Agent Réviseur : voir la file, scanner les trois voies, ou « Traiter maintenant »."""
    s = argparse.ArgumentParser(prog="jarvis reviseur", description="agent Réviseur : file de dépôt, scanner, traiter maintenant")
    s.add_argument("action", choices=["file", "scanner", "traiter-maintenant", "seance", "garder", "compression"])
    s.add_argument("valeurs", nargs="*", help="seance : <matière> <chapitre> ; garder : <identifiant>")
    s.add_argument("--maintenant", help="AAAA-MM-JJTHH:MM (tests)")
    args = s.parse_args(argv)
    from projets.revisions.reviseur.agent import depuis_reglages
    rv = depuis_reglages()
    t = args.maintenant or datetime.now().strftime("%Y-%m-%dT%H:%M")
    if args.action == "file":
        _afficher([{k: e.get(k) for k in ("nom", "voie", "statut", "dossier")} for e in rv.file()])
    elif args.action == "scanner":
        _afficher({"ajoutes": [e["nom"] for e in rv.scanner(t)]})
    elif args.action == "seance":
        s = rv.seance(args.valeurs[0], args.valeurs[1], t[:10])
        _afficher({"ecrite": bool(s), "quiz": s and s["quiz"], "exercices": s and s["exercices_min"]})
    elif args.action == "garder":
        rv.garder(args.valeurs[0])
        _afficher({"garde": args.valeurs[0]})
    elif args.action == "compression":
        from projets.revisions.reviseur import reviseur as RV
        _afficher(RV.plan_compression(rv.file(), t))            # le plan seulement : la compression se fait la nuit
    else:
        _afficher(rv.tour(t, force=True))


# ------------------------------------------------------------------ service (tâche périodique, réveil)

def tache_cycle(maintenant, contexte=None):
    """Tâche « revisions » du service : Pronote → plan → calendrier."""
    from projets.revisions.planification.orchestre import depuis_reglages
    depuis_reglages().cycle(maintenant.strftime("%Y-%m-%dT%H:%M"))


def tache_creneaux(maintenant, contexte=None):
    """Tâche « creneaux » : remplit les blocs EXISTANTS du calendrier de révisions (rien hors des blocs), une ligne si ça bouge,
    puis prépare les séances des contrôles probables (prédiction). Seulement si le calendrier a été choisi (réglage)."""
    from noyau import reglages as rg
    nom = rg.lire("calendrier_revisions")
    if not nom:
        return {"ignore": "calendrier_revisions non réglé"}
    from projets.revisions.planification.creneaux_cycle import CreneauxRevisions
    from projets.revisions.planification.orchestre import depuis_reglages
    r = depuis_reglages()
    res = CreneauxRevisions(r.agenda, nom_calendrier=nom).cycle(r.pronote_local(), maintenant.strftime("%Y-%m-%dT%H:%M"))
    if res["lignes"] and contexte and contexte.get("notifieur"):
        contexte["notifieur"].notifier("JARVIS · révisions", res["lignes"][0] + " (Annuler dans la page Planification)", "info")
    return {"operations": len(res["operations"]), "lignes": res["lignes"]}


def tache_reviseur(maintenant, contexte=None):
    """Tâche « reviseur » du service : la nuit, un document de la file à la fois (rien le jour sans demande)."""
    from projets.revisions.reviseur.agent import depuis_reglages
    from projets.revisions.reviseur.agent import compresseur_par_defaut
    rv, t = depuis_reglages(), maintenant.strftime("%Y-%m-%dT%H:%M")
    rv.tour(t)
    from projets.revisions.reviseur import reviseur as RV
    if RV.dans_fenetre(t[11:16], rv.r["reviseur_fenetre"]):
        rv.compresser(t, compresseur_par_defaut)                      # 30 jours après validation, vérifiée, sinon rien


def au_reveil(maintenant, contexte):
    """Sortie du mode Sommeil : résumé de la nuit puis briefing (contexte : notifieur, donnees_sante(), ton)."""
    from projets.revisions.planification import matin
    from projets.revisions.planification.orchestre import depuis_reglages
    matin.au_reveil(depuis_reglages(), contexte["notifieur"], maintenant.date().isoformat(), contexte["donnees_sante"](),
                    ton=contexte.get("ton", "monsieur"))


# ------------------------------------------------------------------ interface locale

def route_etat(racine=None):
    """Mode RÉEL de la page Révisions : un résumé en LECTURE SEULE de ~/.jarvis/revisions/plan.json (sans note ni moyenne)."""
    from noyau import reglages as _reglages
    f = (Path(racine) if racine else _reglages.dossier_donnees()) / "revisions" / "plan.json"
    if not f.is_file():
        return {"seances": 0, "alertes": ["aucun plan : lance « python jarvis.py revisions cycle »"], "propositions": 0, "prochaines": []}
    plan = json.loads(f.read_text(encoding="utf-8"))
    prevues = [x for x in plan.get("seances", []) if x.get("statut") == "prevue"]
    return {"seances": len(prevues), "alertes": plan.get("alertes", []), "propositions": len(plan.get("propositions", [])),
            "prochaines": [{k: x[k] for k in ("debut", "fin", "matiere", "chapitre", "type")} for x in prevues[:5]]}


def contribution_briefing(jour, contexte=None):
    """Ce que le projet ajoute au briefing général : séances du jour et contrôles proches (lu dans les données locales)."""
    from projets.revisions.planification import briefing_revisions
    ctx = contexte or {}
    return briefing_revisions.contribution(ctx.get("seances", []), ctx.get("controles", []))


def widget_notes_controles(racine=None):
    """Widget « Notes et prochains contrôles » (local seulement) : les prochaines séances prévues, sans note ni moyenne."""
    e = route_etat(racine)
    return {"titre": "Notes et prochains contrôles", "seances": e["seances"], "prochaines": e["prochaines"][:3]}
