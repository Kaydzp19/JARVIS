import tempfile
import unittest
from pathlib import Path

from modules.notifications.notifieur import CanalFactice, Notifieur
from projets.revisions.planification import matin
from modules.sante.source import SanteFactice
from modules.veille.source import VeilleFactice, configuration, selection


class FausseRevisions:
    def __init__(self):
        self.extras = None

    def briefing(self, jour, ton, extras):
        from noyau.regions import briefing
        from projets.revisions.planification import briefing_revisions
        self.extras = extras
        return briefing.construire(briefing_revisions.entree(dict({"date": jour}, **extras)), ton)


class TestMatin(unittest.TestCase):
    def test_reveil_briefing_une_notification_sans_detail_de_sante(self):
        with tempfile.TemporaryDirectory() as d:
            f = CanalFactice()
            dort = [True]
            n = Notifieur([f], Path(d), en_sommeil=lambda: dort[0])
            n.notifier("x", "Pronote mis à jour", "info")
            dort[0] = False
            conf = configuration()
            r = matin.au_reveil(FausseRevisions(), n, "2026-11-29", SanteFactice().lire(), selection(VeilleFactice().articles(conf), conf))
        self.assertEqual(len(f.recus), 2)                      # le résumé de la nuit, puis le briefing
        self.assertIn("Forme", r["briefing"]["note"])
        self.assertIn("avis médical", r["briefing"]["note"])
        self.assertNotIn("sommeil", f.recus[1]["texte"].lower())
        self.assertNotIn("cardiaque", f.recus[1]["texte"].lower())

    def test_contexte_planif(self):
        from modules.bus.bus import Bus  # noqa: F401  (le bus fournit les marqueurs en vrai)
        m = [{"type": "coucher", "quand": "2026-11-28T23:00"}, {"type": "sortie_sommeil", "quand": "2026-11-29T07:00"}]
        rp = matin.contexte_planif(m, SanteFactice().lire(), ["2026-11-29", "2026-11-30"])
        self.assertEqual(rp["sommeil"][0], ["2026-11-29T23:00", "2026-11-30T07:00"])
        self.assertEqual(rp["forme"], {"2026-11-29": 0.75})


if __name__ == "__main__":
    unittest.main()
