"""Les documents promis existent, sont à jour et ne pointent pas vers des commandes inexistantes."""

import re
import unittest
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent


class TestDocs(unittest.TestCase):
    def test_documents_presents(self):
        for f in ("docs/SPEC.md", "ETAT.md", "docs/AUTORISATIONS_UNIQUES.md", "docs/CONFIDENTIALITE.md", "docs/IPHONE_RACCOURCIS.md",
                  "docs/GUIDE.md", "docs/JARVIS_guide.pdf", "JOUR1_CHECKLIST.md", "JOUR1_RISQUES.md", "LISEZ-MOI.md", "README.en.md",
                  "CONTRIBUER.md", "LICENCE_A_CHOISIR.md", "pc/LISEZ-MOI.md"):
            self.assertTrue((RACINE / f).is_file(), f)

    def test_autorisations_a_jour(self):
        from outils.guide import texte_autorisations
        self.assertEqual((RACINE / "docs/AUTORISATIONS_UNIQUES.md").read_text(encoding="utf-8"), texte_autorisations(),
                         "Relancez : python3 outils/guide.py autorisations")

    def test_commandes_citees_existent(self):
        import jarvis
        from noyau import paquets
        aide = {a for a in jarvis.__dict__ if a.startswith("cmd_")} | {"cmd_" + c["nom"] for c in paquets.commandes()}  # + commandes des projets
        for f in ("docs/GUIDE.md", "JOUR1_CHECKLIST.md", "JOUR1_RISQUES.md", "docs/AUTORISATIONS_UNIQUES.md", "docs/IPHONE_RACCOURCIS.md"):
            for cmd in re.findall(r"jarvis\.py ([a-z][a-z-]*)", (RACINE / f).read_text(encoding="utf-8")):
                self.assertIn("cmd_" + cmd.replace("-", "_"), aide, f"{f} : « jarvis.py {cmd} » n'existe pas")
            for chemin in re.findall(r"`((?:pc|outils|scripts|modules|docs)[\\/][\w./\\-]+\.(?:ps1|py|md|mjs|json))", (RACINE / f).read_text(encoding="utf-8")):
                self.assertTrue((RACINE / chemin.replace("\\", "/")).exists(), f"{f} : {chemin} introuvable")

    def test_confidentialite_ne_cite_pas_le_nom_en_clair(self):
        t = (RACINE / "docs/CONFIDENTIALITE.md").read_text(encoding="utf-8")
        self.assertIn("20c973f", t)
        self.assertIn("irréversible", t)


if __name__ == "__main__":
    unittest.main()
