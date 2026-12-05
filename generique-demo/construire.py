"""Construit la DÉMO (site/) : l'interface de generique/ copiée TELLE QUELLE, plus les fichiers de la démo (source/).

    python generique-demo/construire.py            # reconstruit site/
    python generique-demo/construire.py --verifier # vérifie que site/ est à jour (sortie 1 sinon)

Ajouts au-dessus de l'interface : js/demo/demo.js (lanceur), js/demo/fictif.js (construction des données),
donnees/fictif.json (les données fictives), css/demo.css (l'étiquette). Dans index.html, seul le lanceur remplace
js/app.js (il remplit le navigateur à la première visite, puis démarre l'interface). Le cache hors ligne (sw.js) liste
les fichiers du site et porte son propre nom. Le stockage du navigateur a ses propres noms (jarvis-demo…) : la démo est
publiée dans /demo/ du MÊME site que la version générique (voir generique/vercel.json), sans rien mélanger.
"""
import filecmp
import re
import shutil
import sys
import tempfile
from pathlib import Path

ICI = Path(__file__).resolve().parent
INTERFACE = ICI.parent / "generique" / "interface"
SOURCE = ICI / "source"
STOCKAGE = [("js/etat.js", "const CLE = 'jarvis-generique';", "const CLE = 'jarvis-demo';"),
            ("js/base.js", "localStorage.getItem('jarvis-generique')", "localStorage.getItem('jarvis-demo')"),
            ("js/fichiers.js", "const BASE = 'jarvis-generique-fichiers'", "const BASE = 'jarvis-demo-fichiers'")]
AJOUTS = {"demo.js": "js/demo/demo.js", "fictif.js": "js/demo/fictif.js", "fictif.json": "donnees/fictif.json", "demo.css": "css/demo.css"}


def remplacer(texte, avant, apres):
    if avant not in texte:
        raise SystemExit(f"construire.py : repère introuvable dans l'interface : {avant!r}")
    return texte.replace(avant, apres, 1)


def construire(sortie):
    site = sortie / "site"
    if site.exists():
        shutil.rmtree(site)
    shutil.copytree(INTERFACE, site, ignore=shutil.ignore_patterns("__pycache__"))
    for src, dst in AJOUTS.items():
        (site / dst).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(SOURCE / src, site / dst)
    html = (site / "index.html").read_text(encoding="utf-8")
    html = remplacer(html, '<script type="module" src="js/app.js"></script>', '<script type="module" src="js/demo/demo.js"></script>')
    html = remplacer(html, '<link rel="stylesheet" href="css/app.css">', '<link rel="stylesheet" href="css/app.css">\n<link rel="stylesheet" href="css/demo.css">')
    html = remplacer(html, '<link rel="modulepreload" href="js/app.js">',
                     '<link rel="modulepreload" href="js/demo/demo.js">\n<link rel="modulepreload" href="js/demo/fictif.js">\n<link rel="modulepreload" href="js/app.js">')
    html = remplacer(html, '<link rel="preload" href="modules/index.json" as="fetch" crossorigin="anonymous">',
                     '<link rel="preload" href="modules/index.json" as="fetch" crossorigin="anonymous">\n<link rel="preload" href="donnees/fictif.json" as="fetch" crossorigin="anonymous">')
    (site / "index.html").write_text(html, encoding="utf-8")
    # Même adresse de site que la version générique (publiée dans /demo/) : stockage du navigateur À PART.
    for fichier, avant, apres in STOCKAGE:
        f = site / fichier
        f.write_text(remplacer(f.read_text(encoding="utf-8"), avant, apres), encoding="utf-8")
    fichiers = sorted(p.relative_to(site).as_posix() for p in site.rglob("*")
                      if p.is_file() and p.name != "sw.js" and not p.name.startswith("LICENCE"))
    sw = (site / "sw.js").read_text(encoding="utf-8")
    sw, n = re.subn(r"const FICHIERS = \[\n(.*?)\];", lambda m: "const FICHIERS = [\n  './',\n" + "".join(f"  '{f}',\n" for f in fichiers) + "];", sw, flags=re.S)
    sw, k = re.subn(r"jarvis-generique-web-(\d+)", r"jarvis-generique-demo-\1", sw)
    if n != 1 or k != 1:
        raise SystemExit("construire.py : sw.js de l'interface a changé de forme")
    (site / "sw.js").write_text(sw, encoding="utf-8")


def differences(a, b):
    c = filecmp.dircmp(a, b)
    out = [f"{a.name}/{x}" for x in c.left_only + c.right_only + c.diff_files + c.funny_files]
    for s in c.common_dirs:
        out += differences(a / s, b / s)
    return out


if __name__ == "__main__":
    if "--verifier" in sys.argv:
        with tempfile.TemporaryDirectory() as t:
            construire(Path(t))
            d = differences(Path(t) / "site", ICI / "site")
        if d:
            print("La démo n'est pas à jour. Lance : python generique-demo/construire.py\n" + "\n".join(d[:20]))
            sys.exit(1)
        print("Démo à jour.")
    else:
        construire(ICI)
        print("Démo construite dans generique-demo/site/.")
