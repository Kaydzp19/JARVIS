"""
Le SERVICE de JARVIS sur le PC : une boucle qui tourne en permanence (tâche planifiée « JARVIS - service »).

À chaque tour (toutes les 60 s) :
- battement de cœur (~/.jarvis/battement) pour le veilleur ;
- lecture du bus iCloud : à la sortie du mode Sommeil → résumé de la nuit + briefing (une notification) ;
- les tâches périodiques, chacune à son rythme : mails, veille, santé, auto-diagnostic (une alerte « à voir » par jour
  au plus, par brique en panne), et les tâches déclarées par les projets séparés (paquets, voir noyau/paquets.py) ;
- à la sortie du mode Sommeil, les réactions déclarées par les projets.
Une tâche qui plante n'arrête pas le service : l'erreur est notée (sans contenu) et la tâche est retentée au tour suivant.

    python jarvis.py service            (DEMO : sources factices, dossier temporaire conseillé)
    python jarvis.py service --reel     (sur le PC)
"""

import json
import os
import time
from datetime import datetime
from pathlib import Path

RYTHMES_MIN = {"mail": 15, "veille": 360, "sante": 60, "diagnostic": 1440}


class Service:
    def __init__(self, dossier, taches, notifieur=None, horloge=datetime.now, rythmes=None):
        """taches : {nom: fonction(maintenant)} ; « bus » est appelé à chaque tour."""
        self.dossier = Path(dossier)
        self.dossier.mkdir(parents=True, exist_ok=True)
        self.taches, self.notifieur, self.horloge = taches, notifieur, horloge
        self.rythmes = dict(RYTHMES_MIN, **(rythmes or {}))
        self.f_etat = self.dossier / "service.json"
        self.etat = json.loads(self.f_etat.read_text(encoding="utf-8")) if self.f_etat.is_file() else {"derniers": {}, "erreurs": {}}

    def _sauver(self):
        tmp = self.f_etat.with_name(".service.json.tmp")
        tmp.write_text(json.dumps(self.etat, ensure_ascii=False, indent=1), encoding="utf-8")
        os.replace(tmp, self.f_etat)

    def _du(self, nom, maintenant):
        d = self.etat["derniers"].get(nom)
        return d is None or (maintenant - datetime.fromisoformat(d)).total_seconds() >= 60 * self.rythmes.get(nom, 0)

    def tour(self):
        maintenant = self.horloge()
        from outils.veilleur import ecrire_battement
        ecrire_battement(self.dossier / "battement", horloge=lambda: maintenant.timestamp())
        faits = []
        for nom, f in self.taches.items():
            if nom != "bus" and not self._du(nom, maintenant):
                continue
            try:
                f(maintenant)
                self.etat["derniers"][nom] = maintenant.isoformat(timespec="seconds")
                self.etat["erreurs"].pop(nom, None)
                faits.append(nom)
            except (Exception, SystemExit) as e:                   # même un « sys.exit » d'une tâche n'arrête pas le service
                err = self.etat["erreurs"].setdefault(nom, {"depuis": maintenant.isoformat(timespec="seconds"), "fois": 0})
                err["fois"] += 1
                err["type"] = type(e).__name__
                if err["fois"] == 3 and self.notifieur:          # une seule alerte, au 3e échec d'affilée
                    self.notifieur.notifier("JARVIS · une tâche échoue", f"« {nom} » échoue depuis {err['depuis'][11:16]} ({err['type']}).", "a_voir")
        self._sauver()
        return faits

    def boucle(self, pause_s=60, tours=None):
        n = 0
        while tours is None or n < tours:
            self.tour()
            n += 1
            if tours is None or n < tours:
                time.sleep(pause_s)


def service_par_defaut(reel=False):
    """Assemble les vraies tâches (sources factices en DEMO)."""
    from modules.bus.bus import Bus, dossier_bus
    from modules.notifications.notifieur import notifieur_par_defaut
    from modules.sante import module as sante
    from noyau import paquets, reglages
    base = reglages.dossier_donnees()
    mode = "REEL" if reel else "DEMO"
    bus = Bus(dossier_bus() if reel else base / "bus_demo", base / "sommeil")
    notif = notifieur_par_defaut(base / "notifications", mode, en_sommeil=bus.en_sommeil)

    def t_bus(maintenant):
        def au_reveil():
            contexte = {"notifieur": notif, "mode": mode, "donnees_sante": lambda: sante.source(mode).lire(),
                        "ton": str(reglages.lire("ton", "monsieur"))}
            for r in paquets.reactions("sortie_sommeil"):
                paquets.fonction(r["fonction"])(maintenant, contexte)
        bus.lire(au_reveil=au_reveil)

    def tache_de_paquet(chemin):
        return lambda maintenant: paquets.fonction(chemin)(maintenant, {"notifieur": notif, "mode": mode})

    def t_mail(maintenant):
        from types import SimpleNamespace

        from modules.messagerie import module as mm
        d = base / "modules" / "messagerie"
        d.mkdir(parents=True, exist_ok=True)
        r = mm.recevoir("mail_lire", {}, SimpleNamespace(mode=mode, dossier=d))
        if r["important"]:
            notif.notifier("JARVIS · mail", f"{r['important']} mail(s) important(s).", "a_voir")

    def t_diagnostic(maintenant):
        from interface import diagnostic
        for b in diagnostic.briques(reel):
            if not b["ok"]:
                notif.notifier("JARVIS · diagnostic", f"À vérifier : {b['brique']}.", "a_voir")

    taches = {"bus": t_bus, "mail": t_mail, "diagnostic": t_diagnostic}
    rythmes = {}
    for t in paquets.taches_nuit():                      # les tâches des projets séparés, à leur rythme
        taches.setdefault(t["nom"], tache_de_paquet(t["fonction"]))
        rythmes[t["nom"]] = t.get("rythme_min", 60)
    return Service(base, taches, notif, rythmes=rythmes)
