"""DÉMO de JARVIS générique (generique-demo/) : site à jour avec l'interface, rien d'extérieur, navigateur.

- site/ = generique/interface copiée telle quelle + les fichiers de la démo (construire.py --verifier) ;
- aucune ressource extérieure ajoutée par la démo ; seule la démo contient des données fictives ;
- stockage du navigateur à part (publiée dans /demo/ du même site que la version générique) ;
- dans un vrai navigateur (JARVIS_E2E=1) : premier passage, étiquette, pages, « Tout effacer » définitif.
"""
import json
import os
import re
import shutil
import subprocess
import sys
import unittest
from pathlib import Path

ICI = Path(__file__).resolve().parent.parent
NODE = shutil.which("node")


class TestDemo(unittest.TestCase):
    def test_site_a_jour(self):
        r = subprocess.run([sys.executable, str(ICI / "construire.py"), "--verifier"], capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_aucune_ressource_exterieure(self):
        for f in (ICI / "source").iterdir():
            texte = f.read_text(encoding="utf-8")
            self.assertEqual(re.findall(r"https?://[^\s'\")]+", texte), [], f.name)

    def test_donnees_marquees(self):
        d = json.loads((ICI / "source" / "fictif.json").read_text(encoding="utf-8"))
        self.assertEqual((d["format"], d["version"]), ("jarvis-fictif", 1))
        self.assertEqual(set(d["textes"]), {"fr", "en"})

    def test_stockage_a_part(self):
        """Publiée sur le même site que la version générique (/demo/) : jamais les mêmes noms de stockage."""
        for f, nom in [("js/etat.js", "'jarvis-demo'"), ("js/base.js", "'jarvis-demo'"), ("js/fichiers.js", "'jarvis-demo-fichiers'"), ("js/demo/demo.js", "'jarvis-demo'")]:
            texte = (ICI / "site" / f).read_text(encoding="utf-8")
            self.assertIn(nom, texte, f)
            self.assertNotRegex(texte, r"'jarvis-generique(-fichiers)?'", f)
        self.assertFalse((ICI / "vercel.json").exists(), "pas de deuxième projet Vercel : la démo est publiée dans /demo/")

    @unittest.skipUnless(os.environ.get("JARVIS_E2E") == "1" and NODE, "tests navigateur : JARVIS_E2E=1 et Playwright requis")
    def test_navigateur(self):
        r = subprocess.run([NODE, str(ICI / "tests" / "navigateur.mjs")], capture_output=True, text=True, encoding="utf-8", timeout=600)
        lignes = [l for l in r.stdout.splitlines() if l.startswith("{")]
        res = json.loads(lignes[-1]) if lignes else {"ok": False, "erreur": r.stderr[-2000:]}
        print(f"\nnavigateur.mjs : {res}")
        self.assertTrue(res["ok"], res.get("erreur"))


if __name__ == "__main__":
    unittest.main()
