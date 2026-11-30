import json
import tempfile
import unittest
from pathlib import Path

from modules.notifications import notifieur as N


class FauxNtfy:
    def __init__(self):
        self.requetes = []

    def __call__(self, req, timeout=10):
        self.requetes.append(req)
        outer = self

        class R:
            status = 200

            def __enter__(self):
                return self

            def __exit__(self, *a):
                return False
        outer.dernier = req
        return R()


class TestNotifieur(unittest.TestCase):
    def setUp(self):
        self.t = tempfile.TemporaryDirectory()
        self.d = Path(self.t.name)
        self.ntfy_ouvrir = FauxNtfy()
        self.f = N.CanalFactice()
        self.dort = False
        self.n = N.Notifieur([self.f, N.CanalPWA(self.d), N.CanalNtfy(sujet="sujet-de-test", ouvrir=self.ntfy_ouvrir)], self.d,
                             en_sommeil=lambda: self.dort)

    def tearDown(self):
        self.t.cleanup()

    def test_niveaux_et_canaux(self):
        self.assertEqual(self.n.notifier("Info", "x", "info")["canaux"], ["pwa"])
        self.assertEqual(self.n.notifier("À voir", "y", "a_voir")["canaux"], ["pwa", "ntfy"])
        self.assertEqual(self.n.notifier("Urgent", "z", "urgent")["canaux"], ["pwa", "ntfy", "factice"])
        self.assertEqual(self.ntfy_ouvrir.dernier.headers["Priority"], "5")
        with self.assertRaises(ValueError):
            self.n.notifier("?", "?", "critique")

    def test_silence_pendant_le_sommeil_puis_un_seul_resume(self):
        self.dort = True
        self.assertEqual(self.n.notifier("A", "Contrôle demain", "urgent")["statut"], "en_attente")
        self.n.notifier("B", "2 propositions", "info")
        self.assertEqual(self.f.recus, [])
        self.assertEqual(self.ntfy_ouvrir.requetes, [])
        self.dort = False
        r = self.n.reveil()
        self.assertEqual(r["statut"], "envoye")
        self.assertEqual(len(self.f.recus), 1)                       # urgent → tous les canaux, un seul message
        self.assertIn("2 notification(s)", self.f.recus[0]["texte"])
        self.assertEqual(self.n.reveil()["statut"], "rien")

    def test_sensible_jamais_dans_le_texte(self):
        self.n.notifier("Note de maths", "Mathématiques 7,5/20 au contrôle", "urgent", sensible=True)
        self.assertEqual(self.f.recus[0]["texte"], N.TEXTE_SENSIBLE)
        self.assertNotIn("7,5", self.ntfy_ouvrir.dernier.data.decode())
        self.assertNotIn("7,5", (self.d / "pwa.jsonl").read_text(encoding="utf-8"))
        self.assertNotIn("Mathématiques", (self.d / "journal.jsonl").read_text(encoding="utf-8"))

    def test_panne_relais_et_diagnostic(self):
        n = N.Notifieur([N.CanalNtfy(sujet=None, ouvrir=self.ntfy_ouvrir), N.CanalFactice()], self.d)
        n.canaux["ntfy"].sujet = None
        r = n.notifier("x", "y", "a_voir")
        self.assertEqual(r["canaux"], ["factice"])                   # relais
        diag = n.diagnostic()
        self.assertFalse(diag["ok"])
        self.assertIn("ntfy", diag["pannes"])

    def test_journal_sans_contenu(self):
        self.n.notifier("Titre", "CONTENU-PRIVE", "a_voir")
        for l in (self.d / "journal.jsonl").read_text(encoding="utf-8").splitlines():
            self.assertEqual(set(json.loads(l)), {"quand", "niveau", "canal", "statut"})


if __name__ == "__main__":
    unittest.main()
