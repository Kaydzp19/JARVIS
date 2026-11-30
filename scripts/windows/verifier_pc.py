"""
Rapport d'installation du PC (jour 1) : python scripts\\windows\\verifier_pc.py

Lecture seule : il ne change RIEN sur la machine. Il vérifie ce dont JARVIS a besoin et écrit
le rapport dans ~/.jarvis/rapport-installation.md (hors du dépôt). Marche aussi sur Mac et Linux
(les vérifications propres à Windows sont alors marquées « sans objet »).
PC cible : Ryzen 7 5700X, RTX 5070 12 Go, 32 Go de RAM, réveil à 23:55.
"""

import json
import platform
import shutil
import subprocess
import sys
import urllib.request
from datetime import datetime
from pathlib import Path

RACINE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RACINE))
CIBLE = {"ram_go": 32, "vram_go": 12, "python": (3, 10)}


def commande(args, delai=15):
    """Lance une commande en lecture seule ; renvoie sa sortie, ou None si absente / en erreur."""
    if not shutil.which(args[0]):
        return None
    try:
        r = subprocess.run(args, capture_output=True, text=True, timeout=delai)
        return (r.stdout or r.stderr).strip()
    except (OSError, subprocess.SubprocessError):
        return None


def gpu():
    s = commande(["nvidia-smi", "--query-gpu=name,memory.total,temperature.gpu,driver_version", "--format=csv,noheader,nounits"])
    if not s:
        return None
    nom, mem, temp, pilote = [x.strip() for x in s.splitlines()[0].split(",")]
    return {"nom": nom, "vram_go": round(float(mem) / 1024, 1), "temperature": int(float(temp)), "pilote": pilote}


def ollama():
    present = shutil.which("ollama") is not None
    try:
        with urllib.request.urlopen("http://127.0.0.1:11434/api/tags", timeout=2) as r:
            modeles = [m["name"] for m in json.loads(r.read().decode()).get("models", [])]
        return {"installe": True, "lance": True, "modeles": modeles}
    except Exception:
        return {"installe": present, "lance": False, "modeles": []}


def veille_windows():
    if platform.system() != "Windows":
        return {"etats": "sans objet (pas Windows)", "minuteurs": "sans objet"}
    return {"etats": commande(["powercfg", "/a"]) or "indisponible",
            "minuteurs": commande(["powercfg", "/waketimers"]) or "indisponible"}


def verifier():
    from interface import fournisseurs
    from noyau import reglages
    ram = fournisseurs.ram() or {}
    donnees = reglages.dossier_donnees()
    libre = shutil.disk_usage(Path.home()).free / 1024 ** 3
    g, o, v = gpu(), ollama(), veille_windows()
    py = sys.version_info
    points = [
        ("Python ≥ 3.10", py >= CIBLE["python"], f"{py.major}.{py.minor}.{py.micro}"),
        ("Mémoire vive ≥ 30 Go", (ram.get("totale_go") or 0) >= 30, f"{ram.get('totale_go', '?')} Go"),
        ("Carte NVIDIA détectée", g is not None, g["nom"] if g else "nvidia-smi introuvable (pilote NVIDIA ?)"),
        ("VRAM ≥ 12 Go", bool(g and g["vram_go"] >= 11.5), f"{g['vram_go']} Go" if g else "—"),
        ("Température GPU au repos < 60 °C", bool(g and g["temperature"] < 60), f"{g['temperature']} °C" if g else "—"),
        ("Ollama installé", o["installe"], "oui" if o["installe"] else "non : https://ollama.com (à installer)"),
        ("Ollama lancé", o["lance"], ", ".join(o["modeles"]) or "aucun modèle" if o["lance"] else "non lancé"),
        ("Disque libre ≥ 60 Go", libre >= 60, f"{libre:.0f} Go"),
        ("Dossier de données hors dépôt", RACINE not in Path(donnees).resolve().parents, str(Path(donnees)).replace(str(Path.home()), "~")),
    ]
    return {"date": datetime.now().isoformat(timespec="minutes"), "systeme": f"{platform.system()} {platform.release()}",
            "processeur": platform.processor() or "inconnu", "points": points, "veille": v}


def rapport_markdown(r):
    lignes = [f"# Rapport d'installation JARVIS", "", f"_{r['date']} · {r['systeme']} · {r['processeur']}_", "",
              "| Vérification | État | Détail |", "|---|---|---|"]
    lignes += [f"| {nom} | {'✅' if ok else '⚠️'} | {detail} |" for nom, ok, detail in r["points"]]
    lignes += ["", "## Veille et réveil (Windows)", "", "États de veille disponibles (`powercfg /a`) :", "", "```",
               r["veille"]["etats"], "```", "", "Minuteurs de réveil actifs (`powercfg /waketimers`) :", "", "```",
               r["veille"]["minuteurs"], "```", ""]
    return "\n".join(lignes)


def main():
    from noyau import reglages
    r = verifier()
    texte = rapport_markdown(r)
    sortie = reglages.dossier_donnees() / "rapport-installation.md"
    sortie.parent.mkdir(parents=True, exist_ok=True)
    sortie.write_text(texte, encoding="utf-8")
    for nom, ok, detail in r["points"]:
        print(f"{'OK ' if ok else '!! '} {nom:36} {detail}")
    print(f"\nRapport complet : {sortie}")
    return 0 if all(ok for _, ok, _ in r["points"]) else 1


if __name__ == "__main__":
    sys.exit(main())
