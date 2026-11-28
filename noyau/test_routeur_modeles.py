import tempfile
import unittest
from datetime import date
from unittest import mock

from noyau import evenements, routeur_modeles as rm

JOUR = date(2026, 11, 20)


class TestRouteurNiveaux(unittest.TestCase):
    def setUp(self):
        self._d = tempfile.TemporaryDirectory()
        self.d = self._d.name

    def tearDown(self):
        self._d.cleanup()

    def test_moins_cher_suffisant(self):
        res = rm.demander_ia("Où en est la commande ?", 1, jour=JOUR, racine=self.d)
        self.assertTrue(res["ok"])
        self.assertEqual(res["niveau"], 1)
        self.assertEqual(res["cout_eur"], 0.0)

    def test_une_seule_escalade(self):
        res = rm.demander_ia("Résume", 2, difficulte_reelle=3, jour=JOUR, racine=self.d)
        self.assertEqual([e["niveau"] for e in res["essais"]], [2, 3])
        self.assertTrue(res["ok"] and res["escalade"])
        res = rm.demander_ia("Très dur", 2, difficulte_reelle=6, type_tache="rediger", jour=JOUR, racine=self.d)
        self.assertFalse(res["ok"])
        self.assertEqual(len(res["essais"]), 2)        # jamais plus d'une escalade

    def test_sensible_reste_local(self):
        res = rm.demander_ia("Note de santé", 3, True, jour=JOUR, racine=self.d)
        self.assertLessEqual(res["niveau"], 4)
        with self.assertRaises(rm.TacheBloquee) as e:
            rm.demander_ia("Note de santé, gros contexte", 5, True, jour=JOUR, racine=self.d)
        self.assertIn("sensible", str(e.exception))
        # la nuit, le gros modèle local (niveau 4) est permis pour du sensible difficulté 4
        self.assertEqual(rm.demander_ia("Rêve", 4, True, nuit=True, jour=JOUR, racine=self.d)["niveau"], 4)

    def test_budget_bloquant_a_100(self):
        # grosse tâche : niveau 6 ; 10 € de plafond ; on remplit le compteur jusqu'au blocage
        alertes = []
        for _ in range(200):
            try:
                res = rm.demander_ia("Refonte complète", 6, contexte_jetons=80000, jour=JOUR, racine=self.d)
            except rm.TacheBloquee as e:
                self.assertIn("100 %", str(e))
                break
            alertes += [x["alerte"] for x in res["essais"] if x["alerte"]]
        else:
            self.fail("le compteur n'a jamais bloqué")
        self.assertEqual(alertes, [50, 80, 100])
        b = rm.bilan(JOUR, self.d)
        self.assertGreaterEqual(b["api_eur"], 10.0)
        self.assertLess(b["api_eur"], 10.0 + 1.2)     # au plus un appel au-delà du seuil
        self.assertEqual(b["palier_api"], 100)
        self.assertEqual(b["bloques"], 1)
        # le mois suivant repart à zéro
        self.assertTrue(rm.demander_ia("Refonte", 6, contexte_jetons=80000, jour=date(2026, 12, 1), racine=self.d)["ok"])

    def test_quota_du_jour(self):
        with mock.patch.object(rm, "quota", lambda k: 2 if k == 1 else 0):
            for _ in range(2):
                self.assertEqual(rm.demander_ia("x", 1, jour=JOUR, racine=self.d)["niveau"], 1)
            self.assertEqual(rm.demander_ia("x", 1, jour=JOUR, racine=self.d)["niveau"], 2)

    def test_apprentissage(self):
        for _ in range(4):
            rm.demander_ia("Résume", 2, type_tache="resume", difficulte_reelle=3, jour=JOUR, racine=self.d)
        res = rm.demander_ia("Résume", 2, type_tache="resume", difficulte_reelle=3, jour=JOUR, racine=self.d)
        self.assertEqual(res["essais"][0]["niveau"], 3)   # le routeur a appris : plus d'échec inutile
        self.assertFalse(res["escalade"])

    def test_contexte_a_la_bonne_taille(self):
        longueurs = {1: 1500, 2: 1500, 3: 4000}
        res = rm.demander_ia("Résume", 2, contexte_ids=[1, 2, 3], longueurs=longueurs, contexte_jetons=1,
                             jour=JOUR, racine=self.d)
        self.assertEqual(res["essais"][0]["contexte_ids"], [1])   # niveau 2 : 2000 jetons au plus

    def test_evenements_depense_valides(self):
        rm.demander_ia("x", 2, difficulte_reelle=3, jour=JOUR, racine=self.d)
        evs = [e for e in evenements.flux(0, racine=self.d) if e["type"] == "depense"]
        self.assertEqual(len(evs), 2)
        for e in evs:
            self.assertEqual(evenements.valider(e), [])


if __name__ == "__main__":
    unittest.main()
