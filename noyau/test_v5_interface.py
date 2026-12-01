"""V5 lot 1 sans navigateur : aucun emoji ni pictogramme en couleur dans le code de l'interface, icônes SVG monochromes,
couche de lisibilité à jour, glossaire cohérent, navigation générale sans élément scolaire, pages générales branchées."""

import json
import re
import unittest
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
DEMO = RACINE / "demo"
EMOJI = re.compile("[\U0001F300-\U0001FAFF\U00002600-\U000027BF\U0001F000-\U0001F2FF⭐⬆▶◀●★☆"
                   "✅❌✓✗✔✖✕＋➕️]")
TABLES_DE_CORRESPONDANCE = {"icones.js", "coquille.js"}       # elles NOMMENT les anciens pictogrammes pour les remplacer
PAGES_GENERALES = ["index.html", "memoire.html", "reve.html", "journal.html", "reglages.html", "laboratoire.html", "catalogue.html"]
SCOLAIRE = re.compile(r"révision|revision|matière|chapitre|contrôle|séance|pronote|copie|cours|élève|réviseur", re.I)


def code_interface():
    for f in sorted(list(DEMO.glob("*.html")) + list((DEMO / "js").rglob("*.js")) + list((DEMO / "css").glob("*.css"))):
        if f.name not in TABLES_DE_CORRESPONDANCE:
            yield f


class TestInterfaceV5(unittest.TestCase):
    def test_aucun_emoji_dans_le_code_de_l_interface(self):
        trouves = [f"{f.relative_to(RACINE)}:{i + 1}" for f in code_interface()
                   for i, l in enumerate(f.read_text(encoding="utf-8").splitlines()) if EMOJI.search(l)]
        self.assertEqual(trouves, [])

    def test_icones_svg_monochromes(self):
        t = (DEMO / "js/icones.js").read_text(encoding="utf-8")
        self.assertIn('stroke="currentColor"', t)
        self.assertNotRegex(t, r'(fill|stroke)="#[0-9A-Fa-f]{3,6}"')
        self.assertNotRegex(t, r"https?://(?!www\.w3\.org)")

    def test_style_sobre(self):
        css = (DEMO / "css/sobre.css").read_text(encoding="utf-8")
        for c in ("box-shadow: none !important", "backdrop-filter: none !important", "text-shadow: none !important", "--sobre-cible: 46px"):
            self.assertIn(c, css)

    def test_couche_lisible_a_jour(self):
        from outils.css_lisible import PROJETS, SORTIE, SOURCES, generer
        for sortie, sources in [(SORTIE, SOURCES)] + list(PROJETS.items()):
            self.assertEqual(sortie.read_text(encoding="utf-8"), generer(sources), "Relancez : python3 outils/css_lisible.py")

    def test_pages_generales_branchees_et_navigation_sans_scolaire(self):
        for p in PAGES_GENERALES:
            t = (DEMO / p).read_text(encoding="utf-8")
            self.assertIn("css/sobre.css", t, p)
            self.assertIn("js/coquille.js", t, p)
            self.assertNotIn('href="revisions.html"', t, p)
        nav = (DEMO / "js/coquille.js").read_text(encoding="utf-8")
        entrees = re.findall(r"txt: '([^']+)'", nav)
        self.assertEqual(entrees, ["Sphère", "Mémoire", "Rêve", "Laboratoire", "Journal", "Réglages"])
        self.assertFalse([e for e in entrees if SCOLAIRE.search(e)])

    def test_glossaire(self):
        g = json.loads((DEMO / "donnees/vocabulaire.json").read_text(encoding="utf-8"))["mots"]
        techniques = [m["technique"].lower() for m in g]
        self.assertEqual(len(techniques), len(set(techniques)))
        from noyau.vocabulaire import mots_techniques
        for m in g:
            self.assertEqual(mots_techniques(m["simple"]), [], m)


if __name__ == "__main__":
    unittest.main()
