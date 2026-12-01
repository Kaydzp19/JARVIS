"""Correction de copies photographiées (lecture FICTIVE) : jamais certaine, ressenti déduit."""

import json
import unittest
from pathlib import Path

from projets.revisions.copies import copies
from projets.revisions.seances import seance

C = json.loads((Path(__file__).resolve().parents[3] / "demo/projets/revisions/donnees/revisions/coffre.json").read_text(encoding="utf-8"))["fichiers"]
NOTE = seance.preparer(seance.construire_demande("Second degré", "01/12/2026", None, seance.chapitres_existants(C, "Mathématiques")),
                       "Mathématiques", C)["note"]


class Copies(unittest.TestCase):
    def test_bonne_copie(self):
        r = copies.corriger(NOTE, [{"texte": "Ex 1 : polynôme du second degré : une fonction ; forme canonique", "confiance": 0.9},
                                   {"texte": "Ex 2 : Δ = 16, racines 4 et 8", "confiance": 0.9},
                                   {"texte": "Ex 3 : Δ = 1 puis racines 0 et 1 (je pose la fonction)", "confiance": 0.9},
                                   {"texte": "Ex 4 : discriminant, polynôme, fonction, forme canonique", "confiance": 0.9}])
        self.assertEqual([d["verdict"] for d in r["details"]][:2], ["juste", "juste"])
        self.assertGreaterEqual(r["estimation_sur_20"], 14)
        self.assertIn("jamais une note certaine", r["avertissement"])

    def test_lecture_douteuse_incertaine_et_absent(self):
        r = copies.corriger(NOTE, [{"texte": "Ex 2 : Δ = 16", "confiance": 0.4}])
        d = {x["exercice"]: x for x in r["details"]}
        self.assertEqual(d[2]["verdict"], "incertain")
        self.assertEqual(d[1]["verdict"], "absent")
        self.assertEqual(r["a_verifier"], [2])
        self.assertEqual(r["ressenti"], "difficile")
        self.assertTrue(all(x["confiance"] <= 0.95 for x in r["details"] if x["verdict"] != "absent"))


if __name__ == "__main__":
    unittest.main()
