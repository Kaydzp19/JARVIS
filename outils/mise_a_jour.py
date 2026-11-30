"""
MISE À JOUR automatique de JARVIS sur le PC, avec RETOUR ARRIÈRE automatique.

    python outils/mise_a_jour.py [--depot .] [--branche main] [--essai]

1. git fetch de la branche suivie (main par défaut : seulement ce que vous avez fusionné) ;
2. s'il y a du nouveau : on note la version actuelle, on avance (fast-forward seulement, jamais de fusion) ;
3. on lance les tests ; s'ils échouent, on revient à la version notée (git checkout de l'ancienne version) et on alerte ;
4. un journal ~/.jarvis/mises_a_jour.jsonl garde chaque tentative.
Rien n'est poussé, rien n'est supprimé. --essai : dit ce qui serait fait, sans rien changer.
"""

import argparse
import json
import subprocess
import sys
from datetime import datetime
from pathlib import Path


def _git(depot, *args):
    r = subprocess.run(["git", "-C", str(depot), *args], capture_output=True, text=True, timeout=300)
    if r.returncode != 0:
        raise RuntimeError(f"git {' '.join(args)} : {r.stderr.strip()[:300]}")
    return r.stdout.strip()


def tests_par_defaut(depot):
    r = subprocess.run([sys.executable, "-m", "unittest", "discover", "-q"], cwd=depot, capture_output=True, text=True, timeout=1800)
    return r.returncode == 0, r.stderr[-1500:]


def mettre_a_jour(depot, branche="main", tester=tests_par_defaut, essai=False, journal=None):
    depot = Path(depot)
    _git(depot, "fetch", "--quiet", "origin", branche)
    avant, distant = _git(depot, "rev-parse", "HEAD"), _git(depot, "rev-parse", f"origin/{branche}")
    if avant == distant:
        res = {"statut": "a_jour", "version": avant[:12]}
    elif _git(depot, "merge-base", avant, distant) != avant:
        res = {"statut": "refuse", "raison": "la version locale a des changements propres : pas d'avance rapide possible", "version": avant[:12]}
    elif essai:
        res = {"statut": "essai", "de": avant[:12], "vers": distant[:12]}
    else:
        _git(depot, "merge", "--ff-only", "--quiet", distant)
        ok, sortie = tester(depot)
        if ok:
            res = {"statut": "mis_a_jour", "de": avant[:12], "vers": distant[:12]}
        else:
            _git(depot, "reset", "--keep", avant)                 # retour arrière : on revient à la version qui marchait
            res = {"statut": "retour_arriere", "de": avant[:12], "essaye": distant[:12], "tests": sortie[-500:]}
    res["quand"] = datetime.now().isoformat(timespec="seconds")
    if journal:
        Path(journal).parent.mkdir(parents=True, exist_ok=True)
        with open(journal, "a", encoding="utf-8") as f:
            f.write(json.dumps(res, ensure_ascii=False) + "\n")
    return res


def main(argv=None):
    a = argparse.ArgumentParser(description="Mise à jour de JARVIS avec retour arrière")
    a.add_argument("--depot", default=str(Path(__file__).resolve().parent.parent))
    a.add_argument("--branche", default="main")
    a.add_argument("--essai", action="store_true")
    x = a.parse_args(argv)
    r = mettre_a_jour(x.depot, x.branche, essai=x.essai, journal=Path.home() / ".jarvis" / "mises_a_jour.jsonl")
    print(json.dumps(r, ensure_ascii=False))
    return 1 if r["statut"] in ("retour_arriere", "refuse") else 0


if __name__ == "__main__":
    sys.exit(main())
