"""
Le VEILLEUR (watchdog) : vérifie toutes les 5 minutes que le service JARVIS est vivant (battement de cœur récent)
et le relance sinon, au plus 3 fois par heure ; au-delà, il alerte (notification « urgent ») au lieu de boucler.

    python outils/veilleur.py --battement ~/.jarvis/battement --relancer "schtasks /Run /TN \"JARVIS - service\""

Le service écrit l'heure dans ~/.jarvis/battement à chaque tour (ecrire_battement()).
"""

import argparse
import json
import shlex
import subprocess
import sys
import time
from pathlib import Path

MAX_RELANCES_HEURE = 3
SILENCE_MAX_S = 300


def ecrire_battement(fichier, horloge=time.time):
    f = Path(fichier)
    f.parent.mkdir(parents=True, exist_ok=True)
    tmp = f.with_name(f.name + ".tmp")
    tmp.write_text(str(horloge()), encoding="utf-8")
    tmp.replace(f)


def verifier(battement, etat_f, relancer, horloge=time.time, silence_max=SILENCE_MAX_S):
    """Renvoie {"statut": "vivant" | "relance" | "alerte"}. relancer() relance le service."""
    t = horloge()
    try:
        dernier = float(Path(battement).read_text(encoding="utf-8").strip())
    except (OSError, ValueError):
        dernier = 0.0
    etat_f = Path(etat_f)
    etat = json.loads(etat_f.read_text(encoding="utf-8")) if etat_f.is_file() else {"relances": []}
    etat["relances"] = [x for x in etat["relances"] if t - x < 3600]
    if t - dernier <= silence_max:
        res = {"statut": "vivant", "silence_s": int(t - dernier)}
    elif len(etat["relances"]) >= MAX_RELANCES_HEURE:
        res = {"statut": "alerte", "raison": f"{len(etat['relances'])} relances dans l'heure : le service ne repart pas"}
    else:
        relancer()
        etat["relances"].append(t)
        res = {"statut": "relance", "silence_s": int(t - dernier)}
    etat_f.parent.mkdir(parents=True, exist_ok=True)
    etat_f.write_text(json.dumps(etat), encoding="utf-8")
    return res


def main(argv=None):
    a = argparse.ArgumentParser(description="Veilleur du service JARVIS")
    a.add_argument("--battement", default=str(Path.home() / ".jarvis" / "battement"))
    a.add_argument("--relancer", required=True, help="commande qui relance le service")
    x = a.parse_args(argv)
    res = verifier(x.battement, Path(x.battement).with_name("veilleur.json"),
                   lambda: subprocess.run(shlex.split(x.relancer, posix=False), timeout=60))
    if res["statut"] == "alerte":
        try:
            sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
            from modules.notifications.notifieur import notifieur_par_defaut
            notifieur_par_defaut(Path.home() / ".jarvis" / "notifications", "REEL").notifier("JARVIS · service arrêté", res["raison"], "urgent")
        except Exception:
            pass
    print(json.dumps(res, ensure_ascii=False))
    return 0 if res["statut"] != "alerte" else 1


if __name__ == "__main__":
    sys.exit(main())
