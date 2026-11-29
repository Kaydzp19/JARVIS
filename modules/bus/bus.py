"""
Le BUS iCloud : un simple dossier partagé entre l'iPhone et le PC (iCloud Drive/JARVIS/bus).

L'iPhone (Raccourcis → Automatisation → « Quand le mode Sommeil s'active / se désactive », sans confirmation)
écrit un fichier  <type>-<horodatage>.json  :  {"type": "coucher"|"reveil"|"sortie_sommeil", "quand": "AAAA-MM-JJTHH:MM"}
(docs/IPHONE_RACCOURCIS.md). Le PC :
- lit chaque fichier (même un fichier « à la demande » d'iCloud : téléchargement demandé par l'adaptateur machine) ;
- garde les marqueurs dans ~/.jarvis/sommeil/marqueurs.jsonl ;
- range le fichier lu dans bus/traites/ (jamais supprimé) ; un fichier illisible va dans bus/rejetes/ ;
- à la SORTIE du mode Sommeil : briefing + résumé des notifications de la nuit (fonctions données par l'appelant).
Auto-diagnostic : si aucun marqueur depuis plus de 36 h, une alerte « le bus ne reçoit plus rien » est levée.
"""

import json
import os
from datetime import datetime, timedelta
from pathlib import Path

from noyau import reglages
from noyau.regions import sommeil


def dossier_bus():
    d = reglages.lire("bus_dossier")
    if d:
        return Path(d).expanduser()
    from noyau.machine_adaptateur import machine_actuelle
    return Path(machine_actuelle().icloud_racine() or Path.home() / "iCloudDrive") / "JARVIS" / "bus"


class Bus:
    def __init__(self, dossier, etat, machine=None, horloge=datetime.now):
        self.dossier, self.etat = Path(dossier), Path(etat)
        self.machine, self.horloge = machine, horloge
        self.etat.mkdir(parents=True, exist_ok=True)

    def marqueurs(self):
        f = self.etat / "marqueurs.jsonl"
        if not f.is_file():
            return []
        return [m for m in (sommeil.lire_marqueur(json.loads(l)) for l in f.read_text(encoding="utf-8").splitlines() if l.strip()) if m]

    def _ranger(self, f, sous):
        cible = self.dossier / sous / f.name
        cible.parent.mkdir(exist_ok=True)
        if cible.exists():
            cible = cible.with_name(f"{f.stem}-{int(self.horloge().timestamp())}{f.suffix}")
        os.replace(f, cible)

    def lire(self, au_reveil=None):
        """Traite les nouveaux fichiers. au_reveil() est appelé une fois si une sortie du mode Sommeil arrive."""
        if not self.dossier.is_dir():
            return {"nouveaux": 0, "rejetes": 0, "reveil": False, "absent": True}
        if self.machine:
            for p in self.dossier.glob(".*.icloud"):
                self.machine.declencher_telechargement(p)
        nouveaux, rejetes = [], 0
        for f in sorted(self.dossier.glob("*.json")):
            try:
                m = sommeil.lire_marqueur(json.loads(f.read_text(encoding="utf-8")))
            except (json.JSONDecodeError, UnicodeDecodeError, OSError):
                m = None
            if m is None:
                rejetes += 1
                self._ranger(f, "rejetes")
                continue
            nouveaux.append(m)
            self._ranger(f, "traites")
        if nouveaux:
            with open(self.etat / "marqueurs.jsonl", "a", encoding="utf-8") as fo:
                for m in sorted(nouveaux, key=lambda x: x["quand"]):
                    fo.write(json.dumps(m, ensure_ascii=False) + "\n")
        reveil = any(m["type"] in ("sortie_sommeil", "reveil") for m in nouveaux) and not sommeil.en_sommeil(self.marqueurs())
        if reveil and au_reveil:
            au_reveil()
        return {"nouveaux": len(nouveaux), "rejetes": rejetes, "reveil": reveil}

    def en_sommeil(self):
        return sommeil.en_sommeil(self.marqueurs())

    def fenetre(self):
        return sommeil.fenetre_reve(self.marqueurs())

    def diagnostic(self, heures=36):
        m = self.marqueurs()
        if not self.dossier.is_dir():
            return {"ok": False, "alerte": "dossier du bus introuvable (iCloud Drive installé ?)"}
        if not m:
            return {"ok": False, "alerte": "aucun marqueur reçu : automatisations de l'iPhone à créer (docs/IPHONE_RACCOURCIS.md)"}
        dernier = datetime.fromisoformat(m[-1]["quand"])
        if self.horloge() - dernier > timedelta(hours=heures):
            return {"ok": False, "alerte": f"le bus ne reçoit plus rien depuis {m[-1]['quand']}", "dernier": m[-1]["quand"]}
        return {"ok": True, "dernier": m[-1]["quand"], "en_sommeil": sommeil.en_sommeil(m)}
