"""
GARDE-FOUS de la séparation (V5, lot 2) : le noyau, les modules généraux et l'interface générale ne connaissent aucun
projet séparé ; un projet ne passe que par les interfaces publiques du noyau. Voir docs/PROJETS.md.

    a) noyau/, modules/, interface/ et jarvis.py n'importent rien de projets/ (aucun import écrit) ;
       la démo générale (demo/ hors demo/projets/) n'importe aucun fichier de demo/projets/ ;
    b) le vocabulaire scolaire est absent du code du noyau, des modules, de l'interface et de la démo générale ;
    c) un projet n'importe du noyau que ses interfaces publiques ; son projet.json est valide et toutes ses
       fonctions déclarées existent ;
    d) les données d'exécution d'un projet sont hors dépôt et hors iCloud (~/.jarvis/projets/<nom>/).
"""

import ast
import json
import re
import unittest
from pathlib import Path

from noyau import paquets

RACINE = Path(__file__).resolve().parent.parent
SCOLAIRE = re.compile(r"pronote|r[ée]vis(?:ions?|eur|er)\b|r[ée]vise\b|mati[èe]res?\b|chapitres?\b|[ée]l[èe]ves?\b|lyc[ée]e|professeur", re.I)
# Les interfaces PUBLIQUES du noyau qu'un projet peut importer (le reste est interne).
PUBLIQUES = {
    "noyau.reglages", "noyau.coffre_secrets", "noyau.evenements", "noyau.extracteurs", "noyau.projets", "noyau.corps_calleux",
    "noyau.cerveau", "noyau.synapses", "noyau.machine_adaptateur", "noyau.paquets",
    "noyau.regions.briefing", "noyau.regions.langage", "noyau.regions.commun", "noyau.regions.dates", "noyau.regions.sante",
    "noyau.regions.sommeil", "noyau.regions.ton",
    "modules.sante.source", "modules.notifications.notifieur", "modules.veille.source", "modules.messagerie.module", "modules.bus.bus",
}


def fichiers_python(*dossiers, tests=True):
    for d in dossiers:
        chemin = RACINE / d
        for f in ([chemin] if chemin.is_file() else sorted(chemin.rglob("*.py"))):
            if "__pycache__" in f.parts or (not tests and f.name.startswith("test_")):
                continue
            yield f


def imports(f):
    """Les modules importés par un fichier Python (y compris dans les fonctions)."""
    res = []
    for n in ast.walk(ast.parse(f.read_text(encoding="utf-8"))):
        if isinstance(n, ast.Import):
            res += [a.name for a in n.names]
        elif isinstance(n, ast.ImportFrom) and n.module and not n.level:
            res += [n.module] + [f"{n.module}.{a.name}" for a in n.names]
    return res


def code_de_la_demo_generale():
    d = RACINE / "demo"
    for f in sorted(d.rglob("*")):
        r = f.relative_to(d).as_posix()
        if f.is_file() and f.suffix in (".js", ".mjs", ".html", ".css") and not r.startswith(("projets/", "vendor/", "tests/")) \
                and r != "sw.js":                                   # sw.js : la liste générée des fichiers hors ligne
            yield f


class Separation(unittest.TestCase):
    def test_a_le_noyau_n_importe_aucun_projet(self):
        for f in fichiers_python("noyau", "modules", "interface", "jarvis.py"):
            for m in imports(f):
                self.assertFalse(m == "projets" or m.startswith("projets."), f"{f.relative_to(RACINE)} importe {m}")

    def test_a_la_demo_generale_n_importe_aucun_projet(self):
        rx = re.compile(r"""(?:from\s+|import\s*\(\s*|href=|src=)['"][^'"]*projets/""")
        for f in code_de_la_demo_generale():
            self.assertIsNone(rx.search(f.read_text(encoding="utf-8")), f"{f.relative_to(RACINE)} charge un fichier de projet")

    def test_b_aucun_vocabulaire_scolaire_dans_le_general(self):
        trouves = []
        for f in list(fichiers_python("noyau", "modules", "interface", "jarvis.py", tests=False)) + list(code_de_la_demo_generale()):
            for i, ligne in enumerate(f.read_text(encoding="utf-8").splitlines(), 1):
                m = SCOLAIRE.search(ligne)
                if m:
                    trouves.append(f"{f.relative_to(RACINE)}:{i} « {m.group(0)} »")
        self.assertEqual(trouves, [], "vocabulaire scolaire hors du projet :\n" + "\n".join(trouves))

    def test_c_un_projet_ne_passe_que_par_les_interfaces_publiques(self):
        for p in paquets.lister():
            for f in fichiers_python(Path(p["dossier"]).relative_to(RACINE).as_posix()):
                for m in imports(f):
                    racine = m.split(".")[0]
                    if racine in ("noyau", "modules", "interface"):
                        ok = m in PUBLIQUES or any(m.startswith(x + ".") for x in PUBLIQUES) or f"{m}" in {x.rsplit(".", 1)[0] for x in PUBLIQUES}
                        self.assertTrue(ok, f"{f.relative_to(RACINE)} importe {m} (interface non publique)")

    def test_c_projet_json_valide_et_fonctions_existantes(self):
        self.assertEqual(paquets.lister.erreurs if paquets.lister() else ["aucun paquet"], [])
        for p in paquets.lister():
            for champ in ("taches_nuit", "widgets", "briefing", "reactions", "commandes", "routes"):
                for x in p[champ]:
                    self.assertTrue(callable(paquets.fonction(x["fonction"])), f"{p['id']}.{champ} : {x['fonction']}")
            for a in p["agents"]:
                self.assertTrue((Path(p["dossier"]) / a["fichier"]).is_file(), a)
            self.assertTrue(set(p["outils_partages"]) <= paquets.OUTILS_PUBLICS)

    def test_d_donnees_d_execution_hors_depot_et_hors_icloud(self):
        for p in paquets.lister():
            d = p.get("donnees", "")
            self.assertTrue(d.startswith("~/.jarvis/projets/"), d)
            self.assertNotIn("iCloud", d)
            self.assertNotIn("Mobile Documents", d)

    def test_demo_projets_declares(self):
        liste = json.loads((RACINE / "demo/donnees/projets.json").read_text(encoding="utf-8"))["projets"]
        for p in liste:
            if p.get("paquet"):
                self.assertTrue((RACINE / "demo" / p["pages"]).is_file(), p["pages"])
                self.assertTrue((RACINE / "demo" / p["extension"]).is_file(), p["extension"])


if __name__ == "__main__":
    unittest.main()
