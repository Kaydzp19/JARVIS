"""V3 sans navigateur : couche de lisibilité à jour, glossaire cohérent, système de design présent, vocabulaire appliqué."""

import json
import re
import unittest
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
DEMO = RACINE / "demo"


class TestV3Statique(unittest.TestCase):
    def test_couche_lisible_a_jour(self):
        from outils.css_lisible import SORTIE, generer
        self.assertEqual(SORTIE.read_text(encoding="utf-8"), generer(), "Relancez : python3 outils/css_lisible.py")

    def test_glossaire(self):
        g = json.loads((DEMO / "donnees/vocabulaire.json").read_text(encoding="utf-8"))["mots"]
        self.assertGreaterEqual(len(g), 30)
        techniques = [m["technique"].lower() for m in g]
        self.assertEqual(len(techniques), len(set(techniques)))
        from noyau.vocabulaire import mots_techniques, simplifier
        for m in g:
            self.assertTrue(m["simple"] and m["explication"].endswith("."), m)
            self.assertEqual(mots_techniques(m["simple"]), [], f"le mot simple « {m['simple']} » contient un mot technique")
            self.assertEqual(mots_techniques(simplifier(m["technique"])), [], m["technique"])
        for exigence in ("quarantaine", "synapse", "neurone", "thalamus", "garde d'écriture"):
            self.assertIn(exigence, techniques)

    def test_design_unique(self):
        css = (DEMO / "css/hud.css").read_text(encoding="utf-8")
        for c in ("--hud-cyan", "--hud-or", ".hud-carte", ".hud-jauge", ".hud-bouton", ".hud-etiquette", ".hud-tableau", ".hud-onglets",
                  ".hud-volet", "prefers-reduced-motion", "--hud-cible: 44px"):
            self.assertIn(c, css)
        for page in DEMO.glob("*.html"):
            t = page.read_text(encoding="utf-8")
            self.assertIn("css/hud.css", t, page.name)
            self.assertIn("js/hud.js", t, page.name)
            self.assertNotRegex(t, r"https?://(?!www\.w3\.org)", page.name)

    def test_jarvis_parle_simplement(self):
        from noyau.regions import ton
        self.assertEqual(ton.habiller("3 notes en quarantaine, 12 synapses", "tutoiement"), "3 notes à vérifier, 12 liens entre notes")
        self.assertNotRegex(ton.habiller("Le thalamus a trié", "monsieur"), re.compile("thalamus", re.I))
