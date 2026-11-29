"""Garde d'écriture : niveau « maximum » par défaut (méga-prompt), niveaux 1 à 4 inchangés."""

import unittest

from noyau.regions import prefrontal
from noyau.regions.commun import REGLAGES

A = {"acteur": "agent:proposer", "zone": "coffre", "origine_note": "humain"}


class GardeMaximum(unittest.TestCase):
    def test_defaut_maximum(self):
        self.assertEqual(REGLAGES["autonomie"], 5)
        self.assertEqual(prefrontal.garde(dict(A, geste="modifier"))["decision"], "ecrire_revue")
        self.assertEqual(prefrontal.garde(dict(A, geste="creer"), quota_restant=0)["decision"], "ecrire_revue")   # pas de quota au maximum

    def test_jamais_de_suppression_seche(self):
        self.assertEqual(prefrontal.garde(dict(A, geste="supprimer"))["decision"], "archiver")

    def test_ne_pas_toucher_a_tous_les_niveaux(self):
        for n in (1, 2, 3, 4, 5):
            self.assertEqual(prefrontal.garde(dict(A, geste="modifier", ne_pas_toucher=True), {"autonomie": n})["decision"], "refuser")

    def test_niveaux_1_a_4_proposent_pour_une_note_humaine(self):
        for n in (1, 2, 3, 4):
            self.assertEqual(prefrontal.garde(dict(A, geste="modifier"), {"autonomie": n})["decision"], "proposer")

    def test_niveau_lu_dans_les_reglages(self):
        import os
        from noyau import cerveau
        ancien = os.environ.get("autonomie")
        try:
            os.environ["autonomie"] = "3"
            self.assertEqual(cerveau.niveau_garde(), 3)
            os.environ["autonomie"] = "maximum"
            self.assertEqual(cerveau.niveau_garde(), 5)
        finally:
            os.environ.pop("autonomie", None) if ancien is None else os.environ.__setitem__("autonomie", ancien)


if __name__ == "__main__":
    unittest.main()
