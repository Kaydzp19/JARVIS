"""
Brancher le calendrier iCloud (CalDAV) sur TON ordinateur, pas à pas. Rien n'est affiché ni journalisé du mot de passe.

    python -m projets.revisions.agenda.connexion_icloud enregistrer     identifiant Apple + mot de passe d'application → ~/.jarvis/secrets/icloud.json
    python -m projets.revisions.agenda.connexion_icloud lire            LECTURE SEULE : noms des calendriers et nombre d'événements sur 7 jours
    python -m projets.revisions.agenda.connexion_icloud test-ecriture   crée UN événement de test dans le calendrier dédié, le relit, le supprime
    python -m projets.revisions.agenda.connexion_icloud exporter        plan B : écrit ~/.jarvis/revisions/revisions.ics (à importer à la main)

Le calendrier dédié est celui du réglage agenda_dedie (« JARVIS Révisions » par défaut). Pour un premier essai,
crée un calendrier « JARVIS-Test » et lance avec agenda_dedie=JARVIS-Test.
"""

import getpass
import json
import sys
from datetime import datetime, timedelta

from projets.revisions.agenda.source import AgendaCalDAV, AgendaIndisponible, vers_ics
from noyau import coffre_secrets, reglages
from projets.revisions.planification import planif as P

CAUSES = [
    ("refuse l'identifiant", "Identifiant ou mot de passe d'application refusé : regénère un mot de passe d'application sur appleid.apple.com "
                            "(Connexion et sécurité › Mots de passe pour les apps) et relance « enregistrer ». Le mot de passe habituel ne marche PAS."),
    ("injoignable", "iCloud ne répond pas : vérifie Internet, puis réessaie sur un autre réseau (certains réseaux bloquent CalDAV)."),
    ("introuvable", "Le calendrier dédié n'existe pas : crée-le dans l'app Calendrier (iPhone ou Mac) avec EXACTEMENT le nom du réglage agenda_dedie."),
    ("répond 4", "iCloud refuse cette requête : garde ce rapport tel quel et demande de l'aide (ne pas deviner)."),
    ("répond 5", "Erreur du côté d'iCloud : réessaie plus tard."),
]


def conseil(message):
    for motif, texte in CAUSES:
        if motif in message:
            return texte
    return "Cause inconnue : garde ce rapport tel quel (il ne contient aucun mot de passe) et demande de l'aide. Plan B : voir projets/revisions/scripts/agenda/connexion_icloud.md."


def agenda():
    return AgendaCalDAV.depuis_secrets(dedie=reglages.lire("agenda_dedie") or "JARVIS Révisions")


def enregistrer():
    ident = input("Identifiant Apple (adresse e-mail) : ").strip()
    mdp = getpass.getpass("Mot de passe d'APPLICATION (xxxx-xxxx-xxxx-xxxx, ne s'affiche pas) : ").strip()
    coffre_secrets.ecrire("icloud", {"identifiant": ident, "mot_de_passe_app": mdp})
    print("Enregistré dans ~/.jarvis/secrets/icloud.json (droits restreints, hors iCloud, hors dépôt).")
    return lire()


def lire():
    try:
        a = agenda()
        cals = a.calendriers()
        jour = datetime.now().date()
        evts = a.lire(jour.isoformat(), (jour + timedelta(days=7)).isoformat())
    except AgendaIndisponible as e:
        print("✗ Lecture impossible :", coffre_secrets.nettoyer(e))
        print("→", conseil(str(e)))
        return 1
    print(f"✓ {len(cals)} calendrier(s) lus (lecture seule) :")
    for c in cals:
        n = sum(1 for e in evts if e["calendrier"] == c["id"])
        print(f"   - {c['nom']}{'  ← calendrier dédié' if c['dedie'] else ''} : {n} événement(s) sur 7 jours")
    if not any(c["dedie"] for c in cals):
        print("⚠ Pas de calendrier dédié :", conseil("introuvable"))
        return 1
    return 0


def test_ecriture():
    """Un seul événement de test, dans le calendrier dédié seulement ; vérifie que rien d'autre n'a bougé."""
    try:
        a = agenda()
        dedie = a.id_dedie()
        jour = datetime.now().date()
        du, au = jour.isoformat(), (jour + timedelta(days=8)).isoformat()
        avant = a.lire(du, au)
        autres = sorted({e["calendrier"] for e in avant if e["calendrier"] != dedie})
        empreinte = P.empreinte(avant, autres)
        debut = datetime.combine(jour + timedelta(days=7), datetime.min.time()).replace(hour=21)
        sid = "test-" + datetime.now().strftime("%Y%m%d%H%M%S")
        e = {"uid": P.uid_evenement(sid), "calendrier": dedie, "debut": debut.strftime("%Y-%m-%dT%H:%M"),
             "fin": (debut + timedelta(minutes=15)).strftime("%Y-%m-%dT%H:%M"), "titre": "Test JARVIS (à supprimer)",
             "disponibilite": "occupé", "journee": False, "notes": "Événement de test créé puis supprimé par JARVIS.", "url": "",
             "alerte_min": 15, "jarvis": True}
        a.appliquer([{"op": "creer", "id": sid, "evenement": e}], {})
        relu = [x for x in a.lire(du, au) if x["uid"] == e["uid"]]
        print(("✓" if relu else "✗") + " événement de test créé et relu dans le calendrier dédié")
        index = {sid: {"uid": e["uid"], "debut": e["debut"], "fin": e["fin"]}}
        a.appliquer([{"op": "supprimer", "id": sid, "evenement": {"uid": e["uid"], "calendrier": dedie}}], index)
        apres = a.lire(du, au)
        parti = not any(x["uid"] == e["uid"] for x in apres)
        intact = P.empreinte(apres, autres) == empreinte
        print(("✓" if parti else "✗") + " événement de test supprimé")
        print(("✓" if intact else "✗") + " autres calendriers identiques avant/après (empreinte)")
        return 0 if relu and parti and intact else 1
    except (AgendaIndisponible, P.HorsCalendrierDedie) as ex:
        print("✗", coffre_secrets.nettoyer(ex))
        print("→", conseil(str(ex)))
        return 1


def exporter(chemin=None):
    """Plan B : un fichier .ics des séances prévues, à importer à la main dans Calendrier (pas de synchro)."""
    from pathlib import Path
    d = reglages.dossier_donnees() / "revisions"
    plan = json.loads((d / "plan.json").read_text(encoding="utf-8")) if (d / "plan.json").is_file() else {"seances": []}
    coffre = Path(reglages.lire("coffre_revisions_chemin") or "Révisions").name
    corps = []
    for s in plan["seances"]:
        if s.get("statut") == "prevue":
            ics = vers_ics(P.contenu_evenement(s, "export", coffre))
            corps.append(ics[ics.index("BEGIN:VEVENT"):ics.index("END:VEVENT") + len("END:VEVENT")])
    f = Path(chemin) if chemin else d / "revisions.ics"
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//JARVIS//Revisions//FR\r\n" + "\r\n".join(corps) + "\r\nEND:VCALENDAR\r\n", encoding="utf-8")
    print(f"{len(corps)} séance(s) exportée(s) : {f} (double-clique pour l'importer dans le calendrier « JARVIS Révisions »)")
    return 0


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    action = argv[0] if argv else ""
    f = {"enregistrer": enregistrer, "lire": lire, "test-ecriture": test_ecriture, "exporter": exporter}.get(action)
    if not f:
        print(__doc__)
        return 2
    return f()


if __name__ == "__main__":
    sys.exit(main())
