#!/usr/bin/env python3
"""
JARVIS : la commande principale (la « télécommande »).

Exemples (depuis le dossier du dépôt) :
    python3 jarvis.py demo         démo (Projet A, Projet B, fausses données) + interface
    python3 jarvis.py cockpit      ouvre le cockpit (sphère, conversation, widgets, hologrammes)
    python3 jarvis.py maintenant   affiche ce qu'il faut faire maintenant
    python3 jarvis.py tour         un tour de l'orchestrateur (observer, décider, agir, mesurer)
    python3 jarvis.py dormir [projet]     le sommeil et le rêve (un projet ou tous, 1 fois / 24 h)
    python3 jarvis.py installer-sommeil   lance le rêve à chaque réveil du Mac (launchd)
    python3 jarvis.py reve         l'idée du jour de chaque projet
    python3 jarvis.py reve garder "Projet A:1" "raison"    garde une idée (ou : rejeter)
    python3 jarvis.py propositions liste les propositions en attente
    python3 -m noyau.valider "Projet A:3"  valide la proposition 3 du Projet A
    python3 jarvis.py refuser "Projet A" 3 refuse la proposition 3
    python3 jarvis.py modules      liste les modules ; activer / retirer avec --activer / --retirer
    python3 jarvis.py config-claude       affiche le réglage pour brancher Claude Desktop
    python3 jarvis.py mcp          serveur MCP (lancé par Claude Desktop, pas à la main)
    python3 jarvis.py tests        lance tous les tests

Option commune : --dossier CHEMIN pour utiliser un autre dossier de données
que ~/.jarvis (par exemple pour essayer sans toucher à ses vraies données).
"""

import argparse
import json
import os
import sys
from pathlib import Path

RACINE_DEPOT = Path(__file__).resolve().parent
sys.path.insert(0, str(RACINE_DEPOT))


def _afficher(objet):
    print(json.dumps(objet, ensure_ascii=False, indent=2))


def cmd_mcp(args):
    from noyau import serveur_mcp
    serveur_mcp.servir(surveiller=True)       # les coffres Obsidian sont réindexés automatiquement


def cmd_coffre(args):
    """Brancher, lire, surveiller et interroger un coffre Obsidian."""
    from noyau import activation, coffre, surveillant
    if args.action == "brancher":
        if not args.chemin:
            sys.exit("Indique le dossier du coffre : python3 jarvis.py coffre brancher NOM CHEMIN")
        chemin = coffre.brancher(args.nom, args.chemin)
        print(f"Projet « {args.nom} » branché sur le coffre {chemin}.")
        args.action = "synchroniser"
    if args.action in ("synchroniser", "reconstruire"):
        b = (coffre.reconstruire if args.action == "reconstruire" else coffre.synchroniser)(args.nom)
        print(f"Coffre lu : {b['ajoutees']} note(s) ajoutée(s), {b['modifiees']} modifiée(s), "
              f"{b['supprimees']} retirée(s), {b['synapses_creees']} synapse(s) créée(s).")
    elif args.action == "surveiller":
        try:
            surveillant.Surveillant(args.nom).boucle()
        except KeyboardInterrupt:
            print("\nSurveillance arrêtée.")
    elif args.action == "demander":
        coffre.synchroniser(args.nom)
        afficher_trace(activation.tracer(args.nom, args.question or ""))


def afficher_trace(t, nb=8):
    """Affiche une trace d'activation lisible (identifiants, titres, scores ; jamais le contenu)."""
    e = t["etapes"]
    print(f"Question : « {t['requete']} »   (modèle de sens : {t['modele']}, aucun appel IA)")
    print(f"\n1. NOTATION : {len(e['notation'])} neurones notés. Les {min(nb, len(e['notation']))} meilleurs :")
    for x in e["notation"][:nb]:
        print(f"   n{x['id']:<3} {x['titre'][:34]:<34} score {x['score']:.3f}  "
              f"(sens {x['sens']:.2f} · mots {x['mots']:.2f} · force {x['force']:.2f})")
    p = e["propagation"]
    print(f"\n2. PROPAGATION depuis les graines {', '.join('n' + str(g) for g in p['graines'])} :")
    for s in p["synapses_traversees"][:nb * 2]:
        print(f"   pas {s['pas']} : n{s['de']} → n{s['vers']}  (synapse {s['synapse']}, poids {s['poids']:.2f}, "
              f"apport {s['apport']:.3f})")
    sel = e["selection"]
    print(f"\n3. SÉLECTION : {len(sel['retenues'])} notes retenues"
          + (f" (passages : {', '.join('n' + str(i) for i in sel['intermediaires'])})" if sel["intermediaires"] else ""))
    for r in sel["retenues"]:
        print(f"   {r['rang']:>2}. n{r['id']:<3} {r['titre']}{'  [sensible]' if r['sensible'] else ''}  ({r['score']:.3f})")


def cmd_config_claude(args):
    """Affiche le réglage à coller dans Claude Desktop pour brancher JARVIS."""
    config = {"mcpServers": {"jarvis": {"command": sys.executable,
                                        "args": [str(RACINE_DEPOT / "jarvis.py"), "mcp"]}}}
    print("Fichier à modifier (Mac) :")
    print("   ~/Library/Application Support/Claude/claude_desktop_config.json")
    print("Contenu à y mettre (s'il contient déjà des réglages, ajoute seulement le bloc « jarvis ») :")
    _afficher(config)


def cmd_demo(args):
    sys.path.insert(0, str(RACINE_DEPOT / "exemples"))
    import demo
    options = ["--remplacer"] if args.remplacer else []
    if args.sans_navigateur:
        options.append("--sans-navigateur")
    if args.dossier:
        options += ["--dossier", args.dossier]
    demo.main(options)


def cmd_cockpit(args):
    from interface import serveur_web
    serveur_web.lancer(port=args.port, ouvrir=not args.sans_navigateur)


def cmd_maintenant(args):
    from noyau import orchestrateur
    action = orchestrateur.prochaine_action()
    if action is None:
        print("Rien à faire pour l'instant. Lance « python3 jarvis.py tour » si tu as ajouté des tâches.")
    else:
        print(orchestrateur.contrat_en_texte(action))


def cmd_tour(args):
    from noyau import orchestrateur
    _afficher(orchestrateur.tour())


def cmd_dormir(args):
    if args.nuit or args.accelere or args.attendre:
        # Marche A6 : la nuit complète (00:00 – 05:45, sauvegarde, reprise après coupure)
        from datetime import datetime, timedelta
        from noyau import nuit_complete
        debut = None
        if args.accelere:
            base = datetime.fromisoformat(args.date) if args.date and "T" in args.date else \
                datetime.combine(datetime.fromisoformat(args.date).date() if args.date else datetime.now().date(),
                                 datetime.min.time())
            debut = base
        if args.attendre and not args.accelere:
            # Le PC se réveille à 23:55 : on attend minuit (10 minutes au plus), sans rien faire d'autre.
            import time
            maintenant = datetime.now()
            if maintenant.hour == 23 and maintenant.minute >= 50:
                minuit = (maintenant + timedelta(days=1)).replace(hour=0, minute=0, second=5, microsecond=0)
                time.sleep(max(0, (minuit - maintenant).total_seconds()))
        h = nuit_complete.Horloge(debut, args.accelere) if args.accelere else nuit_complete.Horloge()
        cr = nuit_complete.nuit(h, projets_cibles=[args.projet] if args.projet else None)
        cr.pop("projets", None)
        _afficher(cr)
        return
    from noyau import sommeil
    bilan = sommeil.dormir(args.date, projet=args.projet)
    if args.silencieux and not bilan["projets"]:
        return  # rien à faire (règle des 24 h) : on n'encombre pas le journal du Mac
    _afficher(bilan)


def cmd_importer(args):
    """Marche A4 : importer un export (tout entre en quarantaine)."""
    from pathlib import Path
    from noyau import ingestion
    chemin = args.chemin
    if args.source == "claude-code" and not chemin:
        chemin = ingestion.dossier_memoire_claude_code(args.projet_source or args.projet)
    if not chemin or not Path(chemin).exists():
        sys.exit(f"Introuvable : {chemin}")
    bilan = ingestion.importer_source(args.projet, args.source, chemin)
    bilan.pop("details")
    _afficher(bilan)


def cmd_digerer(args):
    """Digestion du contexte : un export de conversations → notes dérivées dans _jarvis/digestion/."""
    from noyau import digestion_coffre
    convs = digestion_coffre.lire_export(args.source, args.chemin, args.projet)
    _afficher(digestion_coffre.digerer_projet(args.projet, convs))


def cmd_depot(args):
    """Dépôt de documents : traiter la boîte 00_Depot/, repérer les modifications de Kayd, lister."""
    from noyau import depot
    if args.action == "traiter":
        bilan = depot.traiter(args.projet)
        for x in bilan:
            x.pop("lecture", None)
        _afficher(bilan)
    elif args.action == "verifier":
        _afficher(depot.verifier_modifications(args.projet))
    else:
        _afficher(depot.documents(args.projet))


def cmd_revisions(args):
    """Révisions : cycle (Pronote → plan → calendrier), préparer les notes, revue du matin, état."""
    from datetime import datetime
    from modules.revisions import orchestre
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


def cmd_manuscrit(args):
    """Dictionnaire personnel d'écriture, accord « modèle plus fort » par matière, export des paires."""
    from noyau import depot
    if args.action == "abreviation":
        depot.ajouter_abreviation(args.projet, args.valeur, args.sens)
        print(f"Abréviation retenue : {args.valeur} = {args.sens}")
    elif args.action in ("autoriser", "retirer"):
        depot.regler_consentement(args.projet, args.valeur, args.action == "autoriser")
        print(f"{args.valeur} : modèle plus fort {'autorisé' if args.action == 'autoriser' else 'retiré'} (zones incertaines seulement)")
    elif args.action == "mesurer":
        from pathlib import Path
        from noyau import mesure_lecture
        _afficher(mesure_lecture.mesurer(Path(args.valeur).read_text(encoding="utf-8"), Path(args.sens).read_text(encoding="utf-8")))
    elif args.action == "exporter":
        sortie, n = depot.exporter_paires(args.projet, args.valeur)
        print(f"{n} paire(s) image / texte : {sortie}")


def cmd_installer_sommeil(args):
    """Installe le sommeil chaque nuit sur Mac (launchd)."""
    import subprocess
    from noyau import reglages, sommeil
    if sys.platform != "darwin":
        print("Cette commande est prévue pour Mac. Ailleurs, utilise le planificateur du système.")
        return
    donnees = reglages.dossier_donnees()
    donnees.mkdir(parents=True, exist_ok=True)
    cible = Path.home() / "Library" / "LaunchAgents" / f"{sommeil.ETIQUETTE}.plist"
    cible.parent.mkdir(parents=True, exist_ok=True)
    cible.write_text(sommeil.plist_launchd(RACINE_DEPOT, donnees,
                                           intervalle_minutes=args.intervalle),
                     encoding="utf-8")
    subprocess.run(["launchctl", "unload", str(cible)], capture_output=True)
    r = subprocess.run(["launchctl", "load", "-w", str(cible)], capture_output=True, text=True)
    if r.returncode == 0:
        print("Rêve installé : « jarvis dormir » se lance au réveil du Mac et à "
              "l'ouverture de session, au plus une fois par 24 h et par projet. "
              f"Journal : {donnees / 'sommeil.log'}")
    else:
        print("Échec de l'installation :", r.stderr.strip())


def cmd_reve(args):
    """Commandes temporaires (avant le cockpit) pour lire et trier les idées rêvées."""
    from noyau import reve
    if args.action == "liste":
        from noyau import corps_calleux
        vues = 0
        for projet in corps_calleux.lister_projets():
            for r in reve.idee_du_jour(projet):
                vues += 1
                print(f"[{projet}:{r['id']}] idée du {r['date']} · score {r['score']}/10 · "
                      f"{r['statut']}")
                print(f"    {r['idee']}")
                print(f"    notes sources : {', '.join(r['sources_titres'])}")
                print(f"    {'pourquoi' if r['statut'] == 'nouvelle' else 'ta raison'} : {r['raison']}")
        if not vues:
            print("Aucune idée pour l'instant. Elles naissent pendant le rêve : python3 jarvis.py dormir")
        else:
            print('Ta décision : python3 jarvis.py reve garder|rejeter <numéro> "raison"')
        return
    if not args.ident:
        sys.exit("Précise le numéro de l'idée, par exemple : python3 jarvis.py reve garder \"Projet A:1\" \"bonne piste\"")
    projet, rid = reve.trouver(args.ident)
    r = (reve.garder if args.action == "garder" else reve.rejeter)(projet, rid, args.raison)
    print(f"Idée {projet}:{rid} {r['statut']}. " + (f"Raison notée : {args.raison}" if args.raison else ""))


def cmd_propositions(args):
    from noyau import corps_calleux as cc
    for projet in cc.lister_projets():
        for p in cc.lister_propositions(projet, "en attente"):
            verif = p["verification"]
            etat = "non vérifiée" if not verif else ("vérifiée OK" if verif["ok"]
                                                       else "à corriger : " + "; ".join(verif["problemes"]))
            print(f"[{projet}] n°{p['id']} ({p['type']}) {p['titre']} — {etat}")
            print("    " + p["contenu"][:200].replace("\n", "\n    "))


def cmd_valider(args):
    from noyau import corps_calleux as cc
    resultat = cc.valider_proposition(args.projet, args.id)
    print(f"Proposition {args.id} validée et écrite (élément n°{resultat}).")


def cmd_refuser(args):
    from noyau import corps_calleux as cc
    cc.refuser_proposition(args.projet, args.id, raison=args.raison)
    print(f"Proposition {args.id} refusée. Rien n'a été écrit.")


def cmd_modules(args):
    from noyau import modules
    if args.activer:
        modules.activer(args.activer, mode=args.mode)
        print(f"Module « {args.activer} » activé en mode {args.mode}.")
    if args.retirer:
        modules.desactiver(args.retirer)
        print(f"Module « {args.retirer} » retiré.")
    for m in modules.decouvrir():
        etat = modules.etat(m["nom"])
        print(f"- {m['nom']} : {m.get('description', '')} "
              f"[{'actif, mode ' + etat['mode'] if etat['actif'] else 'inactif'}]")


def cmd_modeles(args):
    """Banc d'essai des IA locales (Ollama) : choisit la meilleure pour les niveaux 2 à 4."""
    from noyau import benchmark_modeles as B
    if args.action == "benchmark":
        moteur = B.FauxModeles({m: 60 for m in B.candidats()}) if args.faux else B.Ollama()
        _afficher(B.benchmark(moteur))
    else:
        _afficher({"choix": B.modele_des_niveaux(), "a_refaire": B.a_refaire(), "candidats": B.candidats()})


def cmd_claude_hook(args):
    """Appelé par Claude Code à la fin d'une session (hook) : le résumé entre en quarantaine. Ne plante jamais Claude."""
    from noyau import memoire_ia
    try:
        _afficher(memoire_ia.hook_fin_session(json.loads(sys.stdin.read() or "{}")))
    except Exception as e:
        print(f"JARVIS : hook ignoré ({type(e).__name__})", file=sys.stderr)


def cmd_memoire_ia(args):
    """Mémoire commune des IA : configurer Claude, observer sa mémoire, importer un export Gemini."""
    from noyau import memoire_ia
    if args.action == "configurer":
        _afficher({"appliquer": args.appliquer, "changements": memoire_ia.configurer(appliquer=args.appliquer)})
    elif args.action == "observer":
        _afficher(memoire_ia.observer())
    else:
        _afficher(memoire_ia.importer_takeout(args.fichier))


def cmd_mcp_distant(args):
    """MCP distant (claude.ai, Gemini) : servir, jetons, révocation, arrêt d'urgence."""
    from interface import mcp_distant as MD
    g = MD.Gardien()
    if args.action == "servir":
        MD.servir(args.port)
    elif args.action == "jeton":
        print("Jeton (copiez-le maintenant, il ne sera plus jamais affiché) :", g.creer_jeton(args.valeur))
    elif args.action == "revoquer":
        g.revoquer(args.valeur)
        print(f"Jeton de {args.valeur} révoqué.")
    else:
        g.regler_arret(args.valeur == "on")
        print("Arrêt d'urgence :", "ACTIF" if g.arret() else "levé")


def cmd_diagnostic(args):
    """Auto-diagnostic de toutes les briques."""
    from interface import diagnostic
    sys.exit(0 if diagnostic.afficher(diagnostic.briques(args.reel)) else 1)


def cmd_sante(args):
    """Forme du jour, récupération, séance proposée (DEMO : données fictives). Ceci n'est pas un avis médical."""
    from datetime import datetime as _dt

    from modules.sante import module as M
    r = M.calculer(M.source("REEL" if args.reel else "DEMO").lire(), args.maintenant or _dt.now().strftime("%Y-%m-%dT%H:%M"))
    print(r["forme"]["texte"])
    print("Récupération (estimation) :", ", ".join(f"{g} {v} %" for g, v in r["recuperation"].items()))
    print(r["seance"]["texte"])
    print(r["avis"])


def cmd_bus(args):
    """Lit le bus iCloud (marqueurs de l'iPhone) et affiche la fenêtre du rêve."""
    from modules.bus.bus import Bus, dossier_bus
    from noyau import reglages as R
    b = Bus(args.dossier or dossier_bus(), R.dossier_donnees() / "sommeil")
    if args.action == "lire":
        print(b.lire())
    elif args.action == "fenetre":
        print(b.fenetre())
    else:
        print(b.diagnostic())


def cmd_notifier(args):
    """Envoie une notification de test (DEMO : canal factice + file PWA ; --reel : ntfy aussi)."""
    from modules.notifications.notifieur import notifieur_par_defaut
    from noyau import reglages as R
    n = notifieur_par_defaut(R.dossier_donnees() / "notifications", "REEL" if args.reel else "DEMO")
    print(n.notifier("JARVIS · essai", args.texte, args.niveau))


def cmd_service(args):
    """Le service permanent du PC (bus iCloud, révisions, mails, diagnostic, battement pour le veilleur)."""
    from interface.service import service_par_defaut
    s = service_par_defaut(args.reel)
    if args.un_tour:
        print("Tâches faites :", ", ".join(s.tour()) or "aucune")
    else:
        s.boucle(args.pause)


def cmd_creneaux(args):
    """V3 : remplir le calendrier de révisions EXISTANT (réglage calendrier_revisions), tout annuler, ou essayer sur l'élève fictif."""
    import json as _json
    from datetime import datetime as _dt

    from modules.revisions.creneaux_cycle import CreneauxRevisions
    t = args.maintenant or _dt.now().strftime("%Y-%m-%dT%H:%M")
    if args.action == "essai":
        from modules.agenda.source import AgendaFactice
        base = Path(__file__).resolve().parent / "demo" / "donnees" / "eleve"
        lire = lambda n: _json.loads((base / n).read_text(encoding="utf-8"))  # noqa: E731
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            c = CreneauxRevisions(AgendaFactice(lire("agenda.json")), d, nom_calendrier="Révisions", profils=lire("profils.json")["profils"])
            r = c.cycle(lire("pronote.json"), args.maintenant or "2026-11-30T07:00")
        for a in r["plan"]["affectations"]:
            print(f"{a['debut'].replace('T', ' ')} · {a['matiere']} — {a['chapitre']} ({a['duree']} min)")
        return
    from modules.revisions import orchestre
    rev = orchestre.depuis_reglages()
    c = CreneauxRevisions(rev.agenda)
    if args.action == "annuler":
        print(c.annuler())
        return
    r = c.cycle(rev.pronote_local(), t)
    print(f"{len(r['operations'])} créneau(x) mis à jour dans « {c.nom} ».")
    for l in r["lignes"]:
        print(l)


def cmd_tests(args):
    import unittest
    suite = unittest.defaultTestLoader.discover(str(RACINE_DEPOT), top_level_dir=str(RACINE_DEPOT))
    resultat = unittest.TextTestRunner(verbosity=1).run(suite)
    sys.exit(0 if resultat.wasSuccessful() else 1)


def main(argv=None):
    p = argparse.ArgumentParser(prog="jarvis", description="JARVIS, second cerveau personnel.")
    p.add_argument("--dossier", help="dossier de données (par défaut ~/.jarvis)")
    sous = p.add_subparsers(dest="commande", required=True)

    sous.add_parser("mcp", help="serveur MCP pour Claude").set_defaults(f=cmd_mcp)
    s = sous.add_parser("coffre", help="coffre Obsidian : brancher, synchroniser, surveiller, demander")
    s.add_argument("action", choices=["brancher", "synchroniser", "reconstruire", "surveiller", "demander"])
    s.add_argument("nom", help="nom du projet JARVIS")
    s.add_argument("chemin", nargs="?", help="dossier du coffre (pour brancher)")
    s.add_argument("--question", help="la question (pour demander)")
    s.set_defaults(f=cmd_coffre)
    sous.add_parser("config-claude", help="réglage pour brancher Claude Desktop").set_defaults(
        f=cmd_config_claude)
    s = sous.add_parser("demo", help="créer les projets de démonstration")
    s.add_argument("--remplacer", action="store_true", help="recréer la démo de zéro")
    s.add_argument("--sans-navigateur", action="store_true")
    s.set_defaults(f=cmd_demo)
    for nom, aide in (("cockpit", "ouvrir le cockpit (sphère, conversation, widgets, hologrammes)"),
                      ("interface", "même chose que cockpit")):
        s = sous.add_parser(nom, help=aide)
        s.add_argument("--port", type=int, default=8765)
        s.add_argument("--sans-navigateur", action="store_true")
        s.set_defaults(f=cmd_cockpit)
    sous.add_parser("maintenant", help="la prochaine action").set_defaults(f=cmd_maintenant)
    sous.add_parser("tour", help="un tour de l'orchestrateur").set_defaults(f=cmd_tour)
    s = sous.add_parser("dormir", help="le sommeil et le rêve (un projet ou tous)")
    s.add_argument("projet", nargs="?", help="un seul projet (par défaut : tous)")
    s.add_argument("--date", help="moment simulé AAAA-MM-JJ ou AAAA-MM-JJTHH:MM (tests, démo)")
    s.add_argument("--silencieux", action="store_true",
                   help="n'affiche rien s'il n'y a rien à faire (utilisé par le Mac)")
    s.add_argument("--nuit", action="store_true",
                   help="nuit complète : fenêtre 00:00-05:45, sauvegarde, reprise après coupure")
    s.add_argument("--attendre", action="store_true",
                   help="lancé à 23:55 (réveil du PC) : attend minuit avant la nuit complète")
    s.add_argument("--accelere", type=int, metavar="MINUTES",
                   help="nuit complète accélérée : horloge simulée, MINUTES par projet (démo)")
    s.set_defaults(f=cmd_dormir)
    s = sous.add_parser("importer", help="importer un export (Claude, ChatGPT, Claude Code, GEMINI.md) en quarantaine")
    s.add_argument("projet")
    s.add_argument("source", choices=["claude", "chatgpt", "claude-code", "gemini", "claude-md"])
    s.add_argument("chemin", nargs="?", help="fichier ou dossier (claude-code : ~/.claude/projects/<projet>/memory par défaut)")
    s.add_argument("--projet-source", help="claude-code : nom du dossier sous ~/.claude/projects/")
    s.set_defaults(f=cmd_importer)
    s = sous.add_parser("digerer", help="digestion du contexte : un export de conversations en notes dérivées")
    s.add_argument("projet")
    s.add_argument("source", choices=["claude", "chatgpt"])
    s.add_argument("chemin")
    s.set_defaults(f=cmd_digerer)
    s = sous.add_parser("depot", help="dépôt de documents : traiter 00_Depot/, vérifier les modifications, lister")
    s.add_argument("action", choices=["traiter", "verifier", "liste"])
    s.add_argument("projet")
    s.set_defaults(f=cmd_depot)
    sous.add_parser("claude-hook", help="(appelé par Claude Code) résumé de fin de session vers la quarantaine").set_defaults(f=cmd_claude_hook)
    s = sous.add_parser("memoire-ia", help="mémoire commune des IA : configurer Claude, observer, importer un export Gemini")
    s.add_argument("action", choices=["configurer", "observer", "takeout"])
    s.add_argument("fichier", nargs="?", help="takeout : MyActivity.json")
    s.add_argument("--appliquer", action="store_true", help="configurer : écrire vraiment (sinon : montrer seulement)")
    s.set_defaults(f=cmd_memoire_ia)
    s = sous.add_parser("mcp-distant", help="MCP distant sécurisé (claude.ai, Gemini) : servir, jeton, revoquer, arret")
    s.add_argument("action", choices=["servir", "jeton", "revoquer", "arret"])
    s.add_argument("valeur", nargs="?", help="jeton / revoquer : claude ou gemini ; arret : on ou off")
    s.add_argument("--port", type=int, default=8765)
    s.set_defaults(f=cmd_mcp_distant)
    s = sous.add_parser("diagnostic", help="auto-diagnostic de toutes les briques")
    s.add_argument("--reel", action="store_true")
    s.set_defaults(f=cmd_diagnostic)
    s = sous.add_parser("sante", help="forme du jour, récupération, séance proposée (pas un avis médical)")
    s.add_argument("--reel", action="store_true")
    s.add_argument("--maintenant")
    s.set_defaults(f=cmd_sante)
    s = sous.add_parser("bus", help="bus iCloud de l'iPhone : lire, fenetre (du rêve), diagnostic")
    s.add_argument("action", choices=["lire", "fenetre", "diagnostic"])
    s.add_argument("--dossier")
    s.set_defaults(f=cmd_bus)
    s = sous.add_parser("notifier", help="envoyer une notification d'essai")
    s.add_argument("texte")
    s.add_argument("--niveau", choices=["info", "a_voir", "urgent"], default="info")
    s.add_argument("--reel", action="store_true")
    s.set_defaults(f=cmd_notifier)
    s = sous.add_parser("service", help="service permanent du PC (lancé par la tâche planifiée « JARVIS - service »)")
    s.add_argument("--reel", action="store_true")
    s.add_argument("--un-tour", action="store_true", help="un seul tour puis s'arrête (essai)")
    s.add_argument("--pause", type=int, default=60)
    s.set_defaults(f=cmd_service)
    s = sous.add_parser("creneaux", help="V3 : remplir mon calendrier de révisions existant, tout annuler, ou essai (élève fictif)")
    s.add_argument("action", choices=["remplir", "annuler", "essai"])
    s.add_argument("--maintenant")
    s.set_defaults(f=cmd_creneaux)
    s = sous.add_parser("modeles", help="banc d'essai des IA locales : choisit la meilleure (niveaux 2 à 4), chaque mois")
    s.add_argument("action", choices=["benchmark", "choix"])
    s.add_argument("--faux", action="store_true", help="faux modèles (essai sans Ollama)")
    s.set_defaults(f=cmd_modeles)
    s = sous.add_parser("revisions", help="révisions : cycle Pronote → plan → calendrier, préparer les notes, revue du matin, état")
    s.add_argument("action", choices=["cycle", "preparer", "nuit", "briefing", "revue", "valider", "amorcer", "etat"])
    s.add_argument("--matieres", help="amorcer : les matières, séparées par des virgules (ex. Maths,NSI)")
    s.add_argument("--id", help="valider : l'identifiant de la proposition (voir « revue »)")
    s.add_argument("--raison", default="manuel", choices=["manuel", "rythme", "avant_seance"], help="cycle : rythme Pronote (tâche planifiée : rythme)")
    s.add_argument("--maintenant", help="AAAA-MM-JJTHH:MM (tests)")
    s.set_defaults(f=cmd_revisions)
    s = sous.add_parser("manuscrit", help="dictionnaire personnel, accord par matière, export des paires image/texte")
    s.add_argument("action", choices=["abreviation", "autoriser", "retirer", "exporter", "mesurer"])
    s.add_argument("projet")
    s.add_argument("valeur", help="abréviation, matière, dossier d'export, ou transcription.md (mesurer)")
    s.add_argument("sens", nargs="?", help="abréviation : ce qu'elle veut dire ; mesurer : verite.txt")
    s.set_defaults(f=cmd_manuscrit)
    s = sous.add_parser("installer-sommeil", help="lancer le rêve au réveil du Mac")
    s.add_argument("--intervalle", type=int, default=10,
                   help="minutes entre deux vérifications (par défaut 10)")
    s.set_defaults(f=cmd_installer_sommeil)
    s = sous.add_parser("reve", help="l'idée du jour ; garder ou rejeter une idée")
    s.add_argument("action", nargs="?", default="liste", choices=["liste", "garder", "rejeter"])
    s.add_argument("ident", nargs="?", help="numéro de l'idée, ex. « Projet A:1 » (ou 1)")
    s.add_argument("raison", nargs="?", help="pourquoi (entre guillemets)")
    s.set_defaults(f=cmd_reve)
    sous.add_parser("propositions", help="propositions en attente").set_defaults(f=cmd_propositions)
    for nom, f in (("valider", cmd_valider), ("refuser", cmd_refuser)):
        s = sous.add_parser(nom, help=f"{nom} une proposition")
        s.add_argument("projet")
        s.add_argument("id", type=int)
        if nom == "refuser":
            s.add_argument("--raison")
        s.set_defaults(f=f)
    s = sous.add_parser("modules", help="lister, activer ou retirer des modules")
    s.add_argument("--activer")
    s.add_argument("--retirer")
    s.add_argument("--mode", default="DEMO", choices=["DEMO", "REEL"])
    s.set_defaults(f=cmd_modules)
    sous.add_parser("tests", help="lancer tous les tests").set_defaults(f=cmd_tests)

    args = p.parse_args(argv)
    if args.dossier:
        os.environ["DOSSIER_DONNEES"] = str(Path(args.dossier).expanduser().resolve())
    from noyau import reglages
    reglages.creer_fichier_si_absent()  # ~/.jarvis/reglages.local, avec les valeurs par défaut
    args.f(args)


if __name__ == "__main__":
    main()
