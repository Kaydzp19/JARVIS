import importlib.util
import unittest
from pathlib import Path
from unittest import mock

spec = importlib.util.spec_from_file_location("module_machine", Path(__file__).resolve().parent.parent / "modules" / "machine" / "module.py")
machine = importlib.util.module_from_spec(spec)
spec.loader.exec_module(machine)


class TestMachine(unittest.TestCase):
    def test_demo_deterministe_et_pc_cible(self):
        a, b = machine.mesurer("DEMO", t=1000), machine.mesurer("DEMO", t=1000)
        self.assertEqual(a, b)
        self.assertEqual(a["gpu"]["nom"], "NVIDIA GeForce RTX 5070")
        self.assertEqual(a["gpu"]["vram_totale_go"], 12.0)
        self.assertEqual(a["ram"]["totale_go"], 32.0)
        self.assertEqual(a["alertes"], [])

    def test_charge_ia_fait_monter_le_gpu(self):
        repos, charge = machine.mesure_demo(t=0), machine.mesure_demo(t=0, charge_ia=1.0)
        self.assertGreater(charge["gpu"]["vram_utilisee_go"], repos["gpu"]["vram_utilisee_go"] + 7)
        self.assertGreater(charge["gpu"]["temperature"], repos["gpu"]["temperature"])

    def test_alertes(self):
        m = {"gpu": {"temperature": 85, "vram_utilisee_go": 11.8, "vram_totale_go": 12}, "cpu": {"temperature": 50}}
        self.assertEqual(len(machine._alertes(m)), 2)

    def test_reel_sans_psutil_ni_pynvml(self):
        import builtins
        vrai_import = builtins.__import__

        def faux(nom, *a, **k):
            if nom in ("psutil", "pynvml"):
                raise ImportError(nom)
            return vrai_import(nom, *a, **k)
        with mock.patch.object(builtins, "__import__", faux):
            m = machine.mesurer("REEL")
        self.assertTrue(m["source"].startswith("standard"))
        self.assertIsNone(m["gpu"])
        self.assertIn("charge", m["cpu"])


if __name__ == "__main__":
    unittest.main()
