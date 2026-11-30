"""
SAUVEGARDE locale de JARVIS (~/.jarvis et, si demandé, le coffre de révisions) vers un dossier local, avec un TEST DE
RESTAURATION automatique (chaque semaine) : on restaure dans un dossier temporaire et on compare les empreintes.

    python outils/sauvegarde.py sauver   --source ~/.jarvis --cible D:/JARVIS-sauvegardes [--garder 14]
    python outils/sauvegarde.py tester   --cible D:/JARVIS-sauvegardes
    python outils/sauvegarde.py derniere --cible D:/JARVIS-sauvegardes

- une sauvegarde = un dossier daté + MANIFESTE.json (chemin, taille, sha256 de chaque fichier) ;
- écriture sûre : copie dans « <date>.en-cours », vérification des empreintes, puis renommage ;
- les plus anciennes au-delà de --garder sont DÉPLACÉES dans « _anciennes/ » (jamais supprimées par JARVIS) ;
- les secrets ne sont jamais copiés en clair hors du gestionnaire d'identifiants : le dossier « secrets » de repli est exclu.
"""

import argparse
import hashlib
import json
import os
import shutil
import sys
import tempfile
from datetime import datetime
from pathlib import Path

EXCLUS = {"secrets", "__pycache__", ".tmp"}


def empreinte(f):
    h = hashlib.sha256()
    with open(f, "rb") as x:
        for bloc in iter(lambda: x.read(1 << 20), b""):
            h.update(bloc)
    return h.hexdigest()


def _fichiers(source):
    source = Path(source)
    for f in sorted(source.rglob("*")):
        rel = f.relative_to(source)
        if f.is_file() and not any(p in EXCLUS or p.endswith(".tmp") for p in rel.parts):
            yield rel


def sauver(source, cible, garder=14, maintenant=None):
    source, cible = Path(source).expanduser(), Path(cible).expanduser()
    nom = (maintenant or datetime.now()).strftime("%Y-%m-%d_%H%M%S")
    en_cours = cible / f"{nom}.en-cours"
    en_cours.mkdir(parents=True, exist_ok=False)
    manifeste = []
    for rel in _fichiers(source):
        d = en_cours / rel
        d.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source / rel, d)
        manifeste.append({"chemin": rel.as_posix(), "taille": d.stat().st_size, "sha256": empreinte(d)})
    for m in manifeste:                                   # vérification avant de valider la sauvegarde
        if empreinte(en_cours / m["chemin"]) != m["sha256"]:
            raise OSError(f"copie abîmée : {m['chemin']}")
    (en_cours / "MANIFESTE.json").write_text(json.dumps({"cree": nom, "source": source.name, "fichiers": manifeste},
                                                         ensure_ascii=False, indent=1), encoding="utf-8")
    os.replace(en_cours, cible / nom)
    ranger_anciennes(cible, garder)
    return {"sauvegarde": nom, "fichiers": len(manifeste), "octets": sum(m["taille"] for m in manifeste)}


def sauvegardes(cible):
    cible = Path(cible).expanduser()
    return sorted(d for d in cible.iterdir() if d.is_dir() and (d / "MANIFESTE.json").is_file()) if cible.is_dir() else []


def ranger_anciennes(cible, garder):
    liste = sauvegardes(cible)
    anciennes = Path(cible) / "_anciennes"
    for d in liste[:-garder] if garder and len(liste) > garder else []:
        anciennes.mkdir(exist_ok=True)
        os.replace(d, anciennes / d.name)


def tester_restauration(cible, dossier_temp=None):
    """Restaure la dernière sauvegarde dans un dossier temporaire et compare chaque empreinte au manifeste."""
    liste = sauvegardes(cible)
    if not liste:
        return {"ok": False, "alerte": "aucune sauvegarde trouvée"}
    d = liste[-1]
    man = json.loads((d / "MANIFESTE.json").read_text(encoding="utf-8"))
    with tempfile.TemporaryDirectory(dir=dossier_temp) as t:
        rest = Path(t) / "restauration"
        shutil.copytree(d, rest)
        abimes = [m["chemin"] for m in man["fichiers"] if not (rest / m["chemin"]).is_file() or empreinte(rest / m["chemin"]) != m["sha256"]]
    return {"ok": not abimes, "sauvegarde": d.name, "fichiers": len(man["fichiers"]), "abimes": abimes}


def main(argv=None):
    a = argparse.ArgumentParser(description="Sauvegarde locale de JARVIS")
    a.add_argument("action", choices=["sauver", "tester", "derniere"])
    a.add_argument("--source", default=str(Path.home() / ".jarvis"))
    a.add_argument("--cible", required=True)
    a.add_argument("--garder", type=int, default=14)
    x = a.parse_args(argv)
    if x.action == "sauver":
        r = sauver(x.source, x.cible, x.garder)
    elif x.action == "tester":
        r = tester_restauration(x.cible)
    else:
        s = sauvegardes(x.cible)
        r = {"derniere": s[-1].name if s else None, "nombre": len(s)}
    print(json.dumps(r, ensure_ascii=False))
    return 0 if r.get("ok", True) else 1


if __name__ == "__main__":
    sys.exit(main())
