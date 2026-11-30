"""Sauvegarde + test de restauration, mise à jour avec retour arrière, veilleur (dépôts et dossiers TEMPORAIRES)."""

import json
import subprocess
import tempfile
import unittest
from datetime import datetime
from pathlib import Path

from outils import mise_a_jour as MJ
from outils import sauvegarde as SV
from outils import veilleur as VE


class TestSauvegarde(unittest.TestCase):
    def test_sauver_restaurer_ranger(self):
        with tempfile.TemporaryDirectory() as t:
            src, cible = Path(t) / "jarvis", Path(t) / "sauvegardes"
            (src / "revisions").mkdir(parents=True)
            (src / "revisions" / "plan.json").write_text('{"fictif": true}', encoding="utf-8")
            (src / "secrets").mkdir()
            (src / "secrets" / "jeton").write_text("NE-PAS-COPIER", encoding="utf-8")
            (src / "x.tmp").write_text("temp", encoding="utf-8")
            for k in range(4):
                r = SV.sauver(src, cible, garder=2, maintenant=datetime(2026, 11, 29, 3, 0, k))
            self.assertEqual(r["fichiers"], 1)
            self.assertEqual(len(SV.sauvegardes(cible)), 2)
            self.assertEqual(len(list((cible / "_anciennes").iterdir())), 2)       # rangées, pas supprimées
            derniere = SV.sauvegardes(cible)[-1]
            self.assertFalse((derniere / "secrets").exists())
            self.assertTrue(SV.tester_restauration(cible)["ok"])
            (derniere / "revisions" / "plan.json").write_text("abîmé", encoding="utf-8")
            res = SV.tester_restauration(cible)
            self.assertFalse(res["ok"])
            self.assertEqual(res["abimes"], ["revisions/plan.json"])

    def test_sans_sauvegarde(self):
        with tempfile.TemporaryDirectory() as t:
            self.assertFalse(SV.tester_restauration(Path(t) / "rien")["ok"])


def git(d, *a):
    subprocess.run(["git", "-C", str(d), *a], check=True, capture_output=True,
                   env={"GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@exemple.test", "GIT_COMMITTER_NAME": "t",
                        "GIT_COMMITTER_EMAIL": "t@exemple.test", "PATH": "/usr/bin:/bin:/usr/local/bin", "HOME": str(d)})


class TestMiseAJour(unittest.TestCase):
    def setUp(self):
        self.t = tempfile.TemporaryDirectory()
        b = Path(self.t.name)
        self.origine, self.pc = b / "origine", b / "pc"
        self.origine.mkdir()
        git(self.origine, "init", "-q", "-b", "main")
        (self.origine / "v.txt").write_text("1", encoding="utf-8")
        git(self.origine, "add", ".")
        git(self.origine, "commit", "-q", "-m", "v1")
        git(b, "clone", "-q", str(self.origine), str(self.pc))

    def tearDown(self):
        self.t.cleanup()

    def nouvelle_version(self, contenu):
        (self.origine / "v.txt").write_text(contenu, encoding="utf-8")
        git(self.origine, "commit", "-q", "-am", contenu)

    def test_a_jour_puis_mise_a_jour(self):
        self.assertEqual(MJ.mettre_a_jour(self.pc, tester=lambda d: (True, ""))["statut"], "a_jour")
        self.nouvelle_version("2")
        self.assertEqual(MJ.mettre_a_jour(self.pc, tester=lambda d: (True, ""), essai=True)["statut"], "essai")
        self.assertEqual((self.pc / "v.txt").read_text(encoding="utf-8"), "1")
        journal = Path(self.t.name) / "j.jsonl"
        self.assertEqual(MJ.mettre_a_jour(self.pc, tester=lambda d: (True, ""), journal=journal)["statut"], "mis_a_jour")
        self.assertEqual((self.pc / "v.txt").read_text(encoding="utf-8"), "2")
        self.assertEqual(json.loads(journal.read_text(encoding="utf-8").splitlines()[-1])["statut"], "mis_a_jour")

    def test_retour_arriere_si_tests_rouges(self):
        self.nouvelle_version("cassée")
        r = MJ.mettre_a_jour(self.pc, tester=lambda d: (False, "1 échec"))
        self.assertEqual(r["statut"], "retour_arriere")
        self.assertEqual((self.pc / "v.txt").read_text(encoding="utf-8"), "1")


class TestVeilleur(unittest.TestCase):
    def test_vivant_relance_alerte(self):
        with tempfile.TemporaryDirectory() as t:
            b, e = Path(t) / "battement", Path(t) / "veilleur.json"
            VE.ecrire_battement(b, horloge=lambda: 1000.0)
            relances = []
            self.assertEqual(VE.verifier(b, e, lambda: relances.append(1), horloge=lambda: 1100.0)["statut"], "vivant")
            for k in range(3):
                self.assertEqual(VE.verifier(b, e, lambda: relances.append(1), horloge=lambda: 2000.0 + k)["statut"], "relance")
            self.assertEqual(VE.verifier(b, e, lambda: relances.append(1), horloge=lambda: 2010.0)["statut"], "alerte")
            self.assertEqual(len(relances), 3)
            self.assertEqual(VE.verifier(b, e, lambda: relances.append(1), horloge=lambda: 9000.0)["statut"], "relance")


if __name__ == "__main__":
    unittest.main()
