import json
import tempfile
import unittest
from pathlib import Path

from modules.sante import module as M
from modules.sante.source import CORPS_ENTIER, SanteExportJSON, SanteFactice

EXPORT = {"data": {"metrics": [
    {"name": "sleep_analysis", "units": "hr", "data": [{"date": "2026-11-28 00:00:00 +0100", "asleep": 7.4},
                                                       {"date": "2026-11-29 00:00:00 +0100", "asleep": 6.2}]},
    {"name": "resting_heart_rate", "data": [{"date": "2026-11-29 00:00:00 +0100", "qty": 55}]},
    {"name": "heart_rate_variability", "data": [{"date": "2026-11-29 00:00:00 +0100", "qty": 61}]},
    {"name": "step_count", "data": [{"date": "2026-11-29 08:00:00 +0100", "qty": 3000}, {"date": "2026-11-29 18:00:00 +0100", "qty": 4500}]},
    {"name": "inconnue", "data": [{"date": "2026-11-29", "qty": 1}]}],
    "workouts": [{"name": "Musculation jambes", "start": "2026-11-28 18:00:00 +0100", "duration": 4200},
                 {"name": "Fonctionnel", "start": "2026-11-27 18:00:00 +0100", "duration": 30}]}}


class TestSante(unittest.TestCase):
    def test_factice(self):
        d = SanteFactice().lire()
        self.assertGreater(len(d["jours"]), 5)
        self.assertTrue(SanteFactice().diagnostic()["ok"])

    def test_export_health_auto_export(self):
        with tempfile.TemporaryDirectory() as t:
            (Path(t) / "export.json").write_text(json.dumps(EXPORT), encoding="utf-8")
            (Path(t) / "abime.json").write_text("{pas du json", encoding="utf-8")
            d = SanteExportJSON(t).lire()
        j = {x["date"]: x for x in d["jours"]}
        self.assertEqual(j["2026-11-29"], {"date": "2026-11-29", "sommeil_h": 6.2, "fc_repos": 55, "hrv": 61, "pas": 7500})
        self.assertEqual(d["seances"][0]["groupes"], CORPS_ENTIER)
        self.assertEqual(d["seances"][1], {"date": "2026-11-28", "groupes": {"jambes": 7, "abdos": 2}, "intensite": 3})

    def test_calcul_et_avis(self):
        r = M.calculer(SanteFactice().lire(), "2026-11-29T07:30")
        self.assertIn("avis médical", r["avis"])
        self.assertEqual(set(r["recuperation"]), {"jambes", "pectoraux", "dos", "epaules", "bras", "abdos"})
        self.assertLess(r["forme"]["facteur"], 1)

    def test_diagnostic_source_absente(self):
        self.assertFalse(SanteExportJSON("/dossier/inexistant").diagnostic()["ok"])


if __name__ == "__main__":
    unittest.main()
