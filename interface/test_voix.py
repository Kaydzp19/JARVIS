import unittest

from interface import voix as V


class TestVoix(unittest.TestCase):
    def setUp(self):
        self.v = V.voix_factice(lambda t: f"Bien, Monsieur : {t}")

    def test_mot_de_reveil(self):
        self.assertIsNone(self.v.ecouter("quelle heure est-il"))
        r = self.v.ecouter("Jarvis, quel est mon programme ?")
        self.assertEqual(r["entendu"], "quel est mon programme ?")
        self.assertEqual(self.v.synthese.dits[-1], "Bien, Monsieur : quel est mon programme ?")
        self.assertEqual(self.v.ecouter("hey jarvis")["reponse"], "Monsieur ?")

    def test_bouton_sans_mot_de_reveil(self):
        self.assertEqual(self.v.ecouter("lance la révision", bouton=True)["entendu"], "lance la révision")

    def test_diagnostic(self):
        self.assertTrue(self.v.diagnostic()["ok"])


if __name__ == "__main__":
    unittest.main()
