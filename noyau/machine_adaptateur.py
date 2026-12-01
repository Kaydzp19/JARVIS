"""
L'adaptateur MACHINE : tout ce qui diffère entre Windows et Mac passe par ici (aucune commande système en dur ailleurs).

    m = machine_actuelle()
    m.icloud_racine()                    le dossier iCloud Drive habituel
    m.declencher_telechargement(chemin)  demande à iCloud de télécharger un fichier « à la demande »
    m.commande_reveil(quand)             la commande qui programme le réveil du PC (non exécutée ici)

Les tests utilisent une fausse machine (tests du coffre, dans le projet qui l'utilise). Rien de dangereux n'est exécuté sans être demandé explicitement.
"""

import os
import platform
import subprocess
from pathlib import Path


class Machine:
    nom = "inconnue"

    def icloud_racine(self):
        return None

    def declencher_telechargement(self, chemin):
        """Lire un octet suffit souvent à faire télécharger un fichier « à la demande »."""
        try:
            with open(chemin, "rb") as f:
                f.read(1)
            return True
        except OSError:
            return False

    def commande_reveil(self, quand):
        return []


class Windows(Machine):
    nom = "windows"

    def icloud_racine(self):
        return Path(os.path.expanduser("~")) / "iCloudDrive"

    def commande_reveil(self, quand):
        """Tâche planifiée qui RÉVEILLE le PC (la tâche JARVIS - nuit est créée par pc/nuit.ps1)."""
        return ["powershell", "-NoProfile", "-Command",
                f"Set-ScheduledTask -TaskName 'JARVIS - nuit' -Trigger (New-ScheduledTaskTrigger -Once -At '{quand}')"]


class Mac(Machine):
    nom = "mac"

    def icloud_racine(self):
        return Path(os.path.expanduser("~")) / "Library" / "Mobile Documents" / "com~apple~CloudDocs"

    def declencher_telechargement(self, chemin):
        p = Path(chemin)
        cible = p.parent / p.name[1:-len(".icloud")] if p.name.startswith(".") and p.name.endswith(".icloud") else p
        try:
            subprocess.run(["brctl", "download", str(cible)], capture_output=True, timeout=30)
            return True
        except (OSError, subprocess.SubprocessError):
            return False

    def commande_reveil(self, quand):
        return ["sudo", "pmset", "schedule", "wake", quand]


class Linux(Machine):
    nom = "linux"


def machine_actuelle():
    return {"Windows": Windows, "Darwin": Mac}.get(platform.system(), Linux)()
