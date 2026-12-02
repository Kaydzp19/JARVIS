"""
Tests du site statique demo/ (publié sur Vercel avec « répertoire racine = demo »).

- aucun appel réseau extérieur (pas de CDN) : Three.js et les polices sont embarqués ;
- aucune clé, aucun chemin d'ordinateur ;
- la configuration Vercel sert le dossier tel quel, sans construction.
"""

import json
import re
import unittest
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
DEMO = RACINE / "demo"
EXTERIEUR = re.compile(r"https?://(?!127\.0\.0\.1|localhost|www\.w3\.org|openapi\.vercel\.sh)[a-z0-9.\-]+", re.I)


class TestDemoStatique(unittest.TestCase):

    def fichiers(self, *ext):
        return [f for f in DEMO.rglob("*") if f.is_file() and f.suffix in ext and "tests" not in f.parts
                and "vendor" not in f.parts]

    def test_aucun_cdn_ni_appel_exterieur(self):
        for f in self.fichiers(".html", ".js", ".css", ".json"):
            m = EXTERIEUR.search(f.read_text(encoding="utf-8"))
            self.assertIsNone(m, f"{f.relative_to(RACINE)} : {m.group(0) if m else ''}")

    def test_three_et_polices_embarques(self):
        self.assertTrue((DEMO / "vendor" / "three.module.js").stat().st_size > 1_000_000)
        self.assertEqual(len(list((DEMO / "polices").glob("*.woff2"))), 6)
        for licence in ("vendor/LICENCE-three.txt", "polices/LICENCE-Rajdhani-OFL.txt",
                        "polices/LICENCE-JetBrainsMono-OFL.txt"):
            self.assertTrue((DEMO / licence).exists(), licence)
        index = (DEMO / "index.html").read_text(encoding="utf-8")
        self.assertIn('"three": "./vendor/three.module.js"', index)
        self.assertIn("url(../polices/rajdhani", (DEMO / "css" / "interface.css").read_text(encoding="utf-8"))

    def test_sans_cle_ni_chemin(self):
        for f in self.fichiers(".html", ".js", ".css", ".json", ".md"):
            texte = f.read_text(encoding="utf-8")
            m = re.search(r"(sk-ant|sk-[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{20,}|/Users/(?!exemple)|reglages\.local)", texte)
            self.assertIsNone(m, f"{f.name} : {m.group(0) if m else ''}")

    def test_vercel(self):
        for conf in (RACINE / "vercel.json", DEMO / "vercel.json"):
            c = json.loads(conf.read_text(encoding="utf-8"))
            self.assertIsNone(c["framework"])
            self.assertNotIn("buildCommand", c)
        self.assertEqual(json.loads((RACINE / "vercel.json").read_text(encoding="utf-8"))["outputDirectory"], "demo")


class TestHorsLigne(__import__("unittest").TestCase):
    def test_liste_du_service_worker_a_jour(self):
        import re
        from outils import liste_hors_ligne as lh
        sw = (lh.DEMO / "sw.js").read_text(encoding="utf-8")
        liste = lh.fichiers()
        self.assertIn(f"const VERSION = '{lh.version(liste)}';", sw,
                      "Lance : python3 outils/liste_hors_ligne.py")
        fichiers = json.loads(re.search(r"const FICHIERS = (\[.*?\]);", sw, re.S).group(1))
        self.assertEqual(fichiers, ["./"] + liste)
        self.assertIn("donnees/demo.json", liste)
        self.assertIn("vendor/three.module.js", liste)
