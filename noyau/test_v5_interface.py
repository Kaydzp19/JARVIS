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
PAGES_GENERALES = ["index.html", "conversation.html", "projets.html", "memoire.html", "reve.html", "journal.html", "reglages.html", "laboratoire.html", "catalogue.html"]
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

    def test_style_unique_v6(self):
        """V6 : une seule feuille (jetons + composants), casse normale, lettres non espacées, cibles de 46 px, mouvement réduit."""
        css = (DEMO / "css/interface.css").read_text(encoding="utf-8")
        for c in ("--cible:46px", "prefers-reduced-motion", "--t-page", "--t-carte", "--t-texte", "--t-etiquette", "#4CC9FF", "#FF8A3D", "#FFD84A"):
            self.assertIn(c, css)
        self.assertNotRegex(css, r"text-transform\s*:\s*uppercase")
        for m in re.finditer(r"letter-spacing\s*:\s*([\d.]+)em", css):
            self.assertLessEqual(float(m.group(1)), 0.02, m.group(0))
        self.assertNotRegex(css, r"(box-shadow|text-shadow|backdrop-filter)\s*:\s*(?!none)")
        for ancien in ("jarvis.css", "lisible.css", "sobre.css", "laboratoire.css", "journee.css"):
            self.assertFalse((DEMO / "css" / ancien).exists(), ancien)

    def test_pages_generales_branchees_et_navigation_sans_scolaire(self):
        for p in PAGES_GENERALES:
            t = (DEMO / p).read_text(encoding="utf-8")
            self.assertIn("css/interface.css", t, p)
            self.assertIn("js/coquille.js", t, p)
            self.assertNotIn('href="revisions.html"', t, p)
        nav = (DEMO / "js/coquille.js").read_text(encoding="utf-8")
        entrees = re.findall(r"txt: '([^']+)'", nav)
        self.assertEqual(entrees, ["Accueil", "Conversation", "Projets", "Mémoire", "Journal", "Réglages"])
        self.assertFalse([e for e in entrees if SCOLAIRE.search(e)])

    def test_pages_generees_a_jour(self):
        """conversation.html et catalogue.html sont générées depuis index.html (outils/pages_v6.py)."""
        from outils import pages_v6
        index = (DEMO / "index.html").read_text(encoding="utf-8")
        self.assertEqual((DEMO / "conversation.html").read_text(encoding="utf-8"), pages_v6.conversation(index), "Relance : python3 outils/pages_v6.py")
        self.assertEqual((DEMO / "catalogue.html").read_text(encoding="utf-8"), pages_v6.catalogue(index), "Relance : python3 outils/pages_v6.py")

    def test_glossaire(self):
        g = json.loads((DEMO / "donnees/vocabulaire.json").read_text(encoding="utf-8"))["mots"]
        techniques = [m["technique"].lower() for m in g]
        self.assertEqual(len(techniques), len(set(techniques)))
        from noyau.vocabulaire import mots_techniques
        for m in g:
            self.assertEqual(mots_techniques(m["simple"]), [], m)


if __name__ == "__main__":
    unittest.main()
