"""Banc d'essai des IA locales avec de FAUX modèles (aucun GPU, aucun réseau)."""

import tempfile
import unittest
from datetime import date

from noyau import benchmark_modeles as B


class Benchmark(unittest.TestCase):
    def test_trente_scenarios_six_categories(self):
        self.assertEqual(len(B.SCENARIOS), 30)
        self.assertEqual(len({s["categorie"] for s in B.SCENARIOS}), 6)
        self.assertTrue(all(B.verifier(s, B.reponse_juste(s)) for s in B.SCENARIOS))
        self.assertFalse(any(B.verifier(s, "je ne sais pas") for s in B.SCENARIOS if s["mode"] != "lignes_max"))

    def test_candidats_filtres_par_la_vram(self):
        self.assertNotIn("qwen3:30b", B.candidats(12))
        self.assertIn("qwen3:8b", B.candidats(12))

    def test_choix_un_seul_modele_a_la_fois_et_garde_l_ancien(self):
        with tempfile.TemporaryDirectory() as d:
            m = B.FauxModeles({"a": 50, "b": 90, "c": 70}, {"a": 50, "b": 300, "c": 80})
            r = B.benchmark(m, ["a", "b", "c"], d, date(2026, 12, 1))
            self.assertEqual(r["choix"], "b")
            self.assertEqual(B.lire_config(d)["niveaux"], {"2": "b", "3": "b", "4": "b"})
            self.assertEqual([x[0] for x in m.journal].count("decharger"), 3)
            # le mois suivant, un nouveau candidat pas meilleur : l'ancien reste
            r2 = B.benchmark(B.FauxModeles({"b": 90, "d": 85}), ["b", "d"], d, date(2027, 1, 2))
            self.assertEqual(r2["choix"], "b")
            self.assertFalse(B.a_refaire(date(2027, 1, 20), d))
            self.assertTrue(B.a_refaire(date(2027, 2, 2), d))
            r3 = B.benchmark(B.FauxModeles({"b": 60, "e": 95}), ["b", "e"], d, date(2027, 2, 2))
            self.assertEqual(r3["choix"], "e")


class QuotaClaude(unittest.TestCase):
    def test_limite_ou_credit_sans_presumer(self):
        import os
        from noyau import routeur_modeles as R
        anciens = {k: os.environ.get(k) for k in ("claude_quota_mode", "claude_credit_eur")}
        try:
            os.environ["claude_quota_mode"] = "limite"
            self.assertEqual(R.mesure_abonnement(0.3), 0.3)
            os.environ["claude_quota_mode"] = "credit"
            os.environ["claude_credit_eur"] = "20"
            self.assertEqual(R.mesure_abonnement(5.0), 0.25)
            os.environ["claude_credit_eur"] = "0"
            self.assertEqual(R.mesure_abonnement(0.01), 1.0)          # crédit inconnu : bloqué par prudence
        finally:
            for k, v in anciens.items():
                os.environ.pop(k, None) if v is None else os.environ.__setitem__(k, v)


if __name__ == "__main__":
    unittest.main()
