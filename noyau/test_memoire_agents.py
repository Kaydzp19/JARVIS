import tempfile
import unittest

from noyau import memoire_agents


class TestAgents(unittest.TestCase):
    def test_dix_fiches(self):
        f = memoire_agents.fiches()
        for nom in ("planificateur", "redacteur", "comparateur", "verificateur", "chercheur", "developpeur", "secretaire",
                    "archiviste", "reveur", "reviseur"):
            self.assertIn(nom, f)
        self.assertTrue(all("proposer" in x["outils"] or "se_souvenir" in x["outils"] for x in f.values()))
        self.assertNotIn("ecrire", {o for x in f.values() for o in x["outils"]})
        a = memoire_agents.charger_extension("reviseur")
        self.assertEqual(a.voie, "proposer")

    def test_memoire_par_projet(self):
        with tempfile.TemporaryDirectory() as d:
            for k in range(55):
                memoire_agents.retenir("reveur", "Atelier", f"idée {k} refusée : déjà essayé", d)
            self.assertEqual(len(memoire_agents.lire("reveur", "Atelier", d)), 50)
            self.assertEqual(memoire_agents.lire("reveur", "Coach", d), [])
            with self.assertRaises(ValueError):
                memoire_agents.retenir("reveur", "Atelier", "x" * 400, d)


if __name__ == "__main__":
    unittest.main()
