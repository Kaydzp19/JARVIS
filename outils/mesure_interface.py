"""
Mesure de l'INTERFACE de la démo (V6 ; étendue en V7 : mots par écran, défilement, images par seconde) : ce que l'œil voit, page par page, en 390 × 844, 1440 × 900, 1920 × 1080.

    python3 outils/mesure_interface.py                        tableau (Markdown) des mesures
    python3 outils/mesure_interface.py --captures <dossier>   + une capture par page et par écran
    python3 outils/mesure_interface.py --verifier             sert de TEST : échoue si une règle V6 n'est pas tenue

Mesures : mots visibles, plus longue phrase (en mots), éléments cliquables, hauteur (en écrans), textes coupés
(« … » ou débordement caché), majuscules forcées, espacement de lettres excessif, emojis, « (s) » / « undefined » /
« [[ », doublons consécutifs, textes de moins de 16 px, débordement horizontal. Navigateur : Playwright (Node).
"""

import argparse
import functools
import json
import shutil
import subprocess
import sys
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
DEMO = RACINE / "demo"
SCRIPT = Path(__file__).resolve().parent / "mesure_interface.mjs"
# V7 : une page centrale (les autres pages s'ouvrent dans sa couche, #/nom) + Réglages, Expert et le projet séparé
PAGES = ["index.html", "index.html#/systeme", "index.html#/journal", "reglages.html", "laboratoire.html", "catalogue.html",
         "projets/revisions/index.html"]


class _Silencieux(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def mesurer(captures=None, pages=None):
    pages = [p for p in (pages or PAGES) if (DEMO / p.split('#')[0]).is_file()]
    serveur = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(_Silencieux, directory=str(DEMO)))
    threading.Thread(target=serveur.serve_forever, daemon=True).start()
    try:
        if captures:
            Path(captures).mkdir(parents=True, exist_ok=True)
        r = subprocess.run([shutil.which("node"), str(SCRIPT), str(serveur.server_address[1]), ",".join(pages)]
                           + ([str(Path(captures).resolve())] if captures else []), capture_output=True, text=True, timeout=1800,
                           cwd=str(RACINE))
    finally:
        serveur.shutdown()
        serveur.server_close()
    if r.returncode:
        raise RuntimeError(r.stderr[-2000:])
    return json.loads(r.stdout.strip().splitlines()[-1])


def tableau(res):
    l = ["| Page | Écran | Mots (1er écran) | Phrase max | Cliquables | Écrans | Coupés | MAJ | Espacés | < 14 px | Interdits | Débord. |",
         "|---|---|---|---|---|---|---|---|---|---|---|---|"]
    for m in res["mesures"]:
        l.append(f"| {m['page']} | {m['ecran']} | {m['mots']} ({m['mots_ecran']}) | {m['plus_longue_phrase']} | {m['cliquables']} | {m['hauteur_ecrans']} | "
                 f"{m['nb_coupes'] + len(m['suspension'])} | {m['majuscules']} | {m['espacement']} | {m['petits']} | "
                 f"{len(m['interdits']) + len(m['emojis']) + len(m['doublons'])} | {'oui' if m['debordement'] else 'non'} |")
    centrale = [m for m in res["mesures"] if "defilement" in m]
    if centrale:
        l += ["", "Page centrale au défilement : mots à l'écran à 0 / 50 / 100 %, images par seconde pendant un défilement continu.", "",
              "| Écran | 0 % | 50 % | 100 % | Images/s |", "|---|---|---|---|---|"]
        for m in centrale:
            d = m["defilement"]
            l.append(f"| {m['ecran']} | {d['0']} | {d['50']} | {d['100']} | {m['images_par_seconde']} |")
    return "\n".join(l)


def ecarts(res):
    """Les règles V6 non tenues (liste vide = tout est conforme)."""
    e = [f"erreur de page : {x}" for x in res["erreurs"]]
    for m in res["mesures"]:
        lieu = f"{m['page']} ({m['ecran']})"
        if m["nb_coupes"] or m["suspension"]:
            e.append(f"{lieu} : texte coupé {m['coupes'] + m['suspension']}")
        if m["majuscules"]:
            e.append(f"{lieu} : majuscules forcées {m['exemples_majuscules']}")
        if m["espacement"]:
            e.append(f"{lieu} : lettres trop espacées ({m['espacement']})")
        if m["emojis"] or m["interdits"] or m["doublons"]:
            e.append(f"{lieu} : {m['emojis'] + m['interdits'] + m['doublons']}")
        if m["petits"] and m["page"] != "laboratoire.html":
            e.append(f"{lieu} : texte de moins de 14 px {m['exemples_petits']}")
        if m["debordement"]:
            e.append(f"{lieu} : débordement horizontal")
    return e


if __name__ == "__main__":
    a = argparse.ArgumentParser(description="Mesure de l'interface de la démo")
    a.add_argument("--captures")
    a.add_argument("--verifier", action="store_true")
    a.add_argument("--json")
    args = a.parse_args()
    res = mesurer(args.captures)
    if args.json:
        Path(args.json).write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    print(tableau(res))
    if args.verifier:
        e = ecarts(res)
        print("\n".join(e) if e else "Toutes les règles V6 sont tenues.")
        sys.exit(1 if e else 0)
