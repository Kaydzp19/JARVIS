import json
import tempfile
import unittest
from pathlib import Path

from noyau import evenements

EXEMPLES = json.loads((Path(__file__).resolve().parent.parent / "demo/contrat/exemples.json").read_text(encoding="utf-8"))


class TestContrat(unittest.TestCase):
    def test_neuf_types(self):
        self.assertEqual(sorted(evenements.SCHEMA["types"]), sorted(
            ["etat", "parole", "trace", "affichage.action", "affichage.mettre_a_jour", "proposition", "depense", "tache", "nuit",
             "pronote", "revisions"]))   # + 2 types ajoutés par le module Pronote (sans aucun texte de note)

    def test_valides(self):
        for ev in EXEMPLES["valides"]:
            self.assertEqual(evenements.valider(ev), [], ev["type"])

    def test_invalides(self):
        for cas in EXEMPLES["invalides"]:
            self.assertTrue(evenements.valider(cas["ev"]), cas["cas"])

    def test_ranger_et_relire(self):
        with tempfile.TemporaryDirectory() as d:
            a = evenements.creer("etat", d, etat="ECOUTE")
            evenements.creer("parole", d, texte="Bonjour", fin=True)
            self.assertEqual([e["type"] for e in evenements.flux(0, racine=d)], ["etat", "parole"])
            self.assertEqual([e["type"] for e in evenements.flux(a["seq"], racine=d)], ["parole"])
            with self.assertRaises(ValueError):
                evenements.creer("trace", d, projet="A", requete="q", notation=[{"texte": "x"}], graines=[],
                                 synapses_traversees=[], retenues=[], intermediaires=[])


if __name__ == "__main__":
    unittest.main()
