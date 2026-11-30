import json
import tempfile
import unittest
from datetime import datetime, timedelta
from pathlib import Path

from interface.service import Service
from modules.notifications.notifieur import CanalFactice, Notifieur


class Horloge:
    def __init__(self):
        self.t = datetime(2026, 11, 29, 8, 0)

    def __call__(self):
        return self.t


class TestService(unittest.TestCase):
    def test_rythmes_battement_et_panne_isolee(self):
        with tempfile.TemporaryDirectory() as d:
            h, appels, f = Horloge(), [], CanalFactice()
            n = Notifieur([f], Path(d) / "n")

            def casse(m):
                raise ConnectionError("Pronote injoignable")
            s = Service(d, {"bus": lambda m: appels.append("bus"), "mail": lambda m: appels.append("mail"), "revisions": casse},
                        notifieur=n, horloge=h, rythmes={"mail": 15, "revisions": 30})
            self.assertEqual(s.tour(), ["bus", "mail"])
            h.t += timedelta(minutes=5)
            self.assertEqual(s.tour(), ["bus"])                        # le mail attend son rythme
            self.assertEqual(f.recus, [])                              # 2 échecs : pas encore d'alerte
            h.t += timedelta(minutes=15)
            self.assertEqual(s.tour(), ["bus", "mail"])
            self.assertEqual(float((Path(d) / "battement").read_text()), h.t.timestamp())
            self.assertEqual(len(f.recus), 1)                          # 3e échec d'affilée : une alerte
            s.tour()
            self.assertEqual(len(f.recus), 1)                          # pas de répétition
            self.assertIn("revisions", f.recus[0]["texte"])
            self.assertNotIn("injoignable", f.recus[0]["texte"])
            etat = json.loads((Path(d) / "service.json").read_text(encoding="utf-8"))
            self.assertEqual(etat["erreurs"]["revisions"]["fois"], 4)
            s2 = Service(d, {"revisions": lambda m: None}, horloge=h)   # l'état survit au redémarrage
            self.assertEqual(s2.tour(), ["revisions"])
            self.assertNotIn("revisions", s2.etat["erreurs"])


if __name__ == "__main__":
    unittest.main()
