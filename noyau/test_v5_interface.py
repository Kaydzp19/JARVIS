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
PAGES_GENERALES = ["index.html", "reglages.html", "laboratoire.html", "catalogue.html"]       # V7 : une page centrale + Expert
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

    def test_style_v7(self):
        """V7 : jetons dans UN fichier (jetons.css), style dans interface.css ; casse normale, lettres peu espacées,
        cibles de 44 px, rayons de 6 px, mouvement réduit, aucune lueur ni verre."""
        jetons = (DEMO / "css/jetons.css").read_text(encoding="utf-8")
        css = (DEMO / "css/interface.css").read_text(encoding="utf-8")
        for c in ("--bg:#010409", "--carte:#08121f", "--trait:#16314a", "--bl:#4CC9FF", "--or:#FF8A3D", "--yl:#FFD84A",
                  "--tx:#F1F8FF", "--mu:#8FA9C2", "--cible:44px", "--r1:6px", "--t-page:28px", "--t-carte:18px", "--t-texte:16px", "--t-etiquette:14px"):
            self.assertIn(c, jetons)
        self.assertIn("prefers-reduced-motion", css)
        self.assertNotRegex(css, r"--(bg|carte|trait|bl|or|yl|tx|mu)\s*:", "les couleurs restent dans jetons.css")
        for f in (jetons, css):
            self.assertNotRegex(f, r"text-transform\s*:\s*uppercase")
            for m in re.finditer(r"letter-spacing\s*:\s*([\d.]+)em", f):
                self.assertLessEqual(float(m.group(1)), 0.02, m.group(0))
            self.assertNotRegex(f, r"(box-shadow|text-shadow|backdrop-filter)\s*:\s*(?!none)")
        for ancien in ("jarvis.css", "lisible.css", "sobre.css", "laboratoire.css", "journee.css"):
            self.assertFalse((DEMO / "css" / ancien).exists(), ancien)

    def test_pages_generales_branchees_et_aucune_barre(self):
        """V7 : aucune barre de navigation ; les pages s'ouvrent depuis les widgets (#/nom)."""
        for p in PAGES_GENERALES:
            t = (DEMO / p).read_text(encoding="utf-8")
            self.assertIn("css/jetons.css", t, p)
            self.assertIn("css/interface.css", t, p)
            self.assertIn("js/coquille.js", t, p)
            self.assertNotIn("nav-generale", t, p)
            self.assertNotIn('href="revisions.html"', t, p)
        for ancienne in ("conversation.html", "projets.html", "memoire.html", "reve.html", "journal.html"):
            self.assertFalse((DEMO / ancienne).exists(), ancienne)
        coquille = (DEMO / "js/coquille.js").read_text(encoding="utf-8")
        self.assertNotIn("NAVIGATION", coquille)
        self.assertNotIn("nav-generale", (DEMO / "css/interface.css").read_text(encoding="utf-8"))
        index = (DEMO / "index.html").read_text(encoding="utf-8")
        routes = set(re.findall(r'data-route="([^"]+)"', index))
        self.assertTrue({"systeme", "depense", "sante", "a-valider", "planification", "idee", "radar", "memoire", "notes", "nuit", "journal", "reglages"} <= routes, routes)
        self.assertFalse([r for r in routes if SCOLAIRE.search(r)])

    def test_pages_generees_a_jour(self):
        """catalogue.html est générée depuis index.html (outils/pages_v7.py)."""
        from outils import pages_v7
        index = (DEMO / "index.html").read_text(encoding="utf-8")
        self.assertEqual((DEMO / "catalogue.html").read_text(encoding="utf-8"), pages_v7.catalogue(index), "Relance : python3 outils/pages_v7.py")

    def test_glossaire(self):
        g = json.loads((DEMO / "donnees/vocabulaire.json").read_text(encoding="utf-8"))["mots"]
        techniques = [m["technique"].lower() for m in g]
        self.assertEqual(len(techniques), len(set(techniques)))
        from noyau.vocabulaire import mots_techniques
        for m in g:
            self.assertEqual(mots_techniques(m["simple"]), [], m)


if __name__ == "__main__":
    unittest.main()
