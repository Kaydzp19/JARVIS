"""G6 — Connecteurs : chacun dans connecteurs/<nom>/, décrit par connecteur.json, lu par lecteur.py.
Les modules ne citent que des connecteurs présents ; le connecteur d'exemple ne touche jamais le réseau."""
import importlib.util
import json
import socket
import unittest
from pathlib import Path
from unittest import mock

from noyau.registre import charger as charger_modules

RACINE = Path(__file__).resolve().parent.parent
DOSSIER = RACINE / "connecteurs"
FR = json.loads((RACINE / "interface" / "i18n" / "fr.json").read_text(encoding="utf-8"))
CLES = ["id", "nom", "description", "demo", "local", "reseau", "entree", "extensions", "champs_sensibles", "sortie"]


def lecteur(nom):
    spec = importlib.util.spec_from_file_location(f"connecteur_{nom.replace('-', '_')}", DOSSIER / nom / "lecteur.py")
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


class TestConnecteurs(unittest.TestCase):
    def test_manifestes(self):
        index = json.loads((DOSSIER / "index.json").read_text(encoding="utf-8"))["connecteurs"]
        self.assertEqual(sorted(index), sorted(p.parent.name for p in DOSSIER.glob("*/connecteur.json")))
        for nom in index:
            with self.subTest(connecteur=nom):
                m = json.loads((DOSSIER / nom / "connecteur.json").read_text(encoding="utf-8"))
                self.assertEqual(sorted(m), sorted(CLES))
                self.assertEqual(m["id"], nom)
                if m["demo"]:
                    # exemple pour développeurs : textes dans son propre fichier, rien dans l'application publiée
                    self.assertNotIn(m["nom"], FR)
                else:
                    self.assertIn(m["nom"], FR)
                    self.assertIn(m["description"], FR)
                self.assertTrue((DOSSIER / nom / "lecteur.py").is_file())
                if m["local"]:
                    self.assertEqual(m["reseau"], [])

    def test_les_modules_citent_des_connecteurs_presents(self):
        presents = {p.parent.name for p in DOSSIER.glob("*/connecteur.json")}
        for mid, m in charger_modules().items():
            for c in m["connecteurs"]:
                self.assertIn(c, presents, f"{mid} → {c}")

    def test_lecture_sans_reseau(self):
        with mock.patch.object(socket, "socket", side_effect=AssertionError("réseau interdit en démo")), \
                mock.patch.object(socket, "create_connection", side_effect=AssertionError("réseau interdit en démo")):
            lignes = lecteur("exemple-api").lire(reglages={"cle": "fictive"})
            ev = lecteur("ics").lire((RACINE / "tests" / "fixtures" / "agenda_fictif.ics").read_text(encoding="utf-8"))
        self.assertEqual([sorted(x) for x in lignes], [["date", "valeur"]] * 3)
        self.assertEqual(len(ev), 5)
        self.assertEqual(sorted(ev[0]), ["debut", "fin", "titre"])

    def test_import_de_fichiers_avec_correspondance_et_essai_a_blanc(self):
        f = lecteur("fichier")
        csv = (RACINE / "tests" / "fixtures" / "progression.csv").read_text(encoding="utf-8")
        r = f.lire(csv, {"type": "csv", "correspondance": {"date": "semaine", "valeur": "score"}})
        self.assertEqual(r[0], {"date": "2026-01-05", "valeur": "8"})
        self.assertEqual(f.lire('{"mesures": [{"jour": "2026-01-01", "n": 4}]}', {"type": "json"}), [{"date": "2026-01-01", "valeur": 4}])
        self.assertEqual(len(f.lire("# Un\ntexte\n# Deux\nautre", {"type": "markdown"})), 2)
        self.assertEqual(f.lire("pas du json", {"type": "json"}), [])


if __name__ == "__main__":
    unittest.main()
