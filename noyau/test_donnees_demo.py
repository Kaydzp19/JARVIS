"""Phase 3 : les données de démo FICTIVES (exemples/demo_max → demo/donnees/demo.json) sont complètes et cohérentes."""

import json
import re
import sys
import unittest
from pathlib import Path

from noyau.regions import neocortex
from outils.scan_secrets import scanner_texte

RACINE = Path(__file__).resolve().parent.parent
DONNEES = json.loads((RACINE / "demo" / "donnees" / "demo.json").read_text(encoding="utf-8"))
COFFRES = RACINE / "exemples" / "demo_max" / "coffres"


class TestDonneesDemo(unittest.TestCase):
    def test_trois_projets_de_25_a_60_notes(self):
        self.assertEqual([p["nom"] for p in DONNEES["projets"]], ["Atelier", "Veille", "Coach", "Révisions"])
        for p in DONNEES["projets"]:
            self.assertTrue(25 <= p["notes"] <= 60, p)

    def test_une_quarantaine_d_imports(self):
        q = [n for n in DONNEES["notes"] if n["quarantaine"]]
        self.assertTrue(35 <= len(q) <= 45)
        self.assertTrue(all(n["origine"] == "import" for n in q))

    def test_front_matter_et_six_mois(self):
        dates = sorted(n["date"] for n in DONNEES["notes"])
        self.assertLessEqual(dates[0], "2026-06-05")
        self.assertGreaterEqual(dates[-1], "2026-11-20")
        fichiers = list(COFFRES.rglob("*.md"))
        notes_md = [f for f in fichiers if "propositions" not in f.parts and "reves" not in f.parts]
        self.assertEqual(len(notes_md), len(DONNEES["notes"]))
        for f in notes_md:
            tete = f.read_text(encoding="utf-8").split("---")[1]
            for cle in ("id:", "projet:", "origine:", "sensible:"):
                self.assertIn(cle, tete, f.name)

    def test_liens_coherents_et_projets_scelles(self):
        titres = {(n["projet"], n["titre"]) for n in DONNEES["notes"]}
        for n in DONNEES["notes"]:
            for l in re.findall(r"\[\[([^\]]+)\]\]", n["texte"]):
                self.assertIn((n["projet"], l), titres, f"{n['titre']} → {l}")
        self.assertEqual(neocortex.synapses_entre_projets(DONNEES["notes"], DONNEES["synapses"]), [])

    def test_historique(self):
        h = DONNEES["historique"]
        self.assertEqual([m["mois"] for m in h["mois"]], [f"2026-{k:02d}" for k in range(6, 12)])
        self.assertTrue(any(s["archivee"] for s in DONNEES["synapses"]))          # des synapses oubliées
        self.assertTrue(any(s["poids"] > 0.5 for s in DONNEES["synapses"]))       # des synapses renforcées
        self.assertGreater(len(h["journal"]), 20)
        self.assertAlmostEqual(h["mois"][-1]["api_eur"], DONNEES["budget"]["api_eur"])
        self.assertLess(DONNEES["budget"]["api_eur"], 5.0)                        # sous 50 % du plafond

    def test_propositions_et_idees_refusees(self):
        self.assertEqual([p["statut"] for p in DONNEES["propositions"]], ["en attente"] * 3)
        self.assertEqual(len(DONNEES["rejetees"]), 2)
        self.assertTrue(all(r["raison"] for r in DONNEES["rejetees"]))

    def test_aucun_secret(self):
        for f in list(COFFRES.rglob("*.md")) + [RACINE / "demo" / "donnees" / "demo.json"]:
            self.assertEqual(scanner_texte(f.read_text(encoding="utf-8")), [], f.name)

    def test_generateur_deterministe(self):
        sys.path.insert(0, str(RACINE / "exemples" / "demo_max"))
        import generer
        notes, ident = [], 1
        for projet, fichier, _, _ in generer.PROJETS:
            du = generer.lire_source(projet, fichier, ident)
            ident += len(du)
            imp = generer.notes_imports(projet, ident)
            ident += len(imp)
            notes += du + imp
        e, _, mois, _, _ = generer.rejouer(notes)
        self.assertEqual(json.loads(json.dumps(e["synapses"])), DONNEES["synapses"])
        self.assertEqual(json.loads(json.dumps(mois)), DONNEES["historique"]["mois"])


if __name__ == "__main__":
    unittest.main()
