import json
import tempfile
import unittest
from datetime import datetime
from pathlib import Path

from modules.bus.bus import Bus


class FausseMachine:
    def __init__(self):
        self.demandes = []

    def declencher_telechargement(self, p):
        self.demandes.append(Path(p).name)


class TestBus(unittest.TestCase):
    def setUp(self):
        self.t = tempfile.TemporaryDirectory()
        self.bus = Path(self.t.name) / "bus"
        self.bus.mkdir()
        self.machine = FausseMachine()
        self.b = Bus(self.bus, Path(self.t.name) / "etat", self.machine, horloge=lambda: datetime(2026, 11, 30, 7, 30))

    def tearDown(self):
        self.t.cleanup()

    def deposer(self, nom, d):
        (self.bus / nom).write_text(json.dumps(d) if not isinstance(d, str) else d, encoding="utf-8")

    def test_coucher_puis_sortie_declenche_le_briefing_une_fois(self):
        appels = []
        self.deposer("coucher-1.json", {"type": "coucher", "quand": "2026-11-29T23:10"})
        r = self.b.lire(au_reveil=lambda: appels.append(1))
        self.assertEqual((r["nouveaux"], r["reveil"]), (1, False))
        self.assertTrue(self.b.en_sommeil())
        self.deposer("sortie-1.json", {"type": "sortie_sommeil", "quand": "2026-11-30T07:05"})
        (self.bus / ".photo.json.icloud").write_text("x", encoding="utf-8")
        r = self.b.lire(au_reveil=lambda: appels.append(1))
        self.assertEqual((r["nouveaux"], r["reveil"], appels), (1, True, [1]))
        self.assertFalse(self.b.en_sommeil())
        self.assertEqual(self.machine.demandes, [".photo.json.icloud"])
        self.assertEqual(self.b.lire(au_reveil=lambda: appels.append(1))["nouveaux"], 0)
        self.assertEqual(sorted(p.name for p in (self.bus / "traites").iterdir()), ["coucher-1.json", "sortie-1.json"])
        self.assertTrue(self.b.diagnostic()["ok"])
        self.assertEqual(self.b.fenetre()["fin"], "05:45")

    def test_fichier_illisible_mis_de_cote_jamais_supprime(self):
        self.deposer("abime.json", "{pas du json")
        self.deposer("inconnu.json", {"type": "danse", "quand": "2026-11-30T07:00"})
        r = self.b.lire()
        self.assertEqual(r["rejetes"], 2)
        self.assertEqual(len(list((self.bus / "rejetes").iterdir())), 2)

    def test_diagnostic(self):
        self.assertFalse(self.b.diagnostic()["ok"])
        self.deposer("c.json", {"type": "coucher", "quand": "2026-11-27T23:00"})
        self.b.lire()
        self.assertIn("ne reçoit plus rien", self.b.diagnostic()["alerte"])
        self.assertTrue(Bus(Path(self.t.name) / "absent", Path(self.t.name) / "e2").lire()["absent"])


if __name__ == "__main__":
    unittest.main()
