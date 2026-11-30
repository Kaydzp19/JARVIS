import tempfile
import unittest
import zipfile
from datetime import datetime
from pathlib import Path

from noyau import evenements, nuit_complete as nc, projets


class Coupure(Exception):
    pass


class TestNuitComplete(unittest.TestCase):
    def setUp(self):
        self._d = tempfile.TemporaryDirectory()
        self.d = self._d.name
        for p in ("Atelier", "Coach", "Veille"):
            projets.creer_projet(p, racine=self.d)
            projets.creer_note(p, f"Note de {p}", "Un texte assez long pour être une vraie note du projet.",
                               racine=self.d, validee=True)
        self.appels = []

    def tearDown(self):
        self._d.cleanup()

    def faux_dormir(self, couper_apres=None):
        def f(p, instant):
            self.appels.append((p, instant.strftime("%H:%M")))
            if couper_apres and len(self.appels) == couper_apres:
                raise Coupure()
            return {"projets": {p: {"renforcees": 1}}}
        return f

    def test_hors_fenetre(self):
        h = nc.Horloge(datetime(2026, 11, 28, 14, 0), 30)
        self.assertEqual(nc.nuit(h, self.d)["statut"], "hors fenêtre")

    def test_nuit_acceleree_complete_avec_sauvegarde(self):
        h = nc.Horloge(datetime(2026, 11, 28, 0, 0), 30)
        cr = nc.nuit(h, self.d, dormir_projet=self.faux_dormir())
        self.assertEqual(cr["statut"], "terminée")
        self.assertEqual([a[1] for a in self.appels], ["00:00", "00:30", "01:00"])
        dossier = Path(self.d) / "sauvegardes" / nc.emplacement("2026-11-28")
        self.assertEqual((dossier / "NUIT.txt").read_text().strip(), "2026-11-28")
        zips = sorted(dossier.glob("*.zip"))
        self.assertEqual([z.stem for z in zips], ["Atelier", "Coach", "Veille"])
        with zipfile.ZipFile(zips[0]) as z:
            self.assertTrue(any(n.endswith(".md") for n in z.namelist()))
        phases = [e["donnees"]["phase"] for e in evenements.flux(0, racine=self.d) if e["type"] == "nuit"]
        self.assertEqual(phases, ["debut", "reve", "reve", "reve", "fin"])
        # relancer la même nuit ne refait rien
        self.assertTrue(nc.nuit(nc.Horloge(datetime(2026, 11, 28, 2, 0), 30), self.d,
                                dormir_projet=self.faux_dormir()).get("deja"))
        self.assertEqual(len(self.appels), 3)

    def test_arret_strict_a_05h45(self):
        h = nc.Horloge(datetime(2026, 11, 28, 5, 0), 30)
        cr = nc.nuit(h, self.d, dormir_projet=self.faux_dormir())
        self.assertEqual(cr["statut"], "arrêtée à 05:45")
        self.assertEqual([a[1] for a in self.appels], ["05:00", "05:30"])   # rien après 05:45
        self.assertIn("Veille", cr["arret"])

    def test_reprise_apres_coupure(self):
        with self.assertRaises(Coupure):
            nc.nuit(nc.Horloge(datetime(2026, 11, 28, 0, 0), 30), self.d, dormir_projet=self.faux_dormir(couper_apres=2))
        point = nc.lire_point("2026-11-28", self.d)
        self.assertEqual((point["statut"], point["projets_faits"], point["sauvegarde"]), ("en cours", ["Atelier"], True))
        self.appels.clear()
        cr = nc.nuit(nc.Horloge(datetime(2026, 11, 28, 1, 10), 30), self.d, dormir_projet=self.faux_dormir())
        self.assertTrue(cr["reprise"])
        self.assertEqual([a[0] for a in self.appels], ["Coach", "Veille"])
        self.assertEqual((cr["statut"], cr["reprises"]), ("terminée", 1))

    def test_23h55_appartient_a_la_nuit_suivante(self):
        self.assertEqual(nc.date_de_nuit(datetime(2026, 11, 27, 23, 55)).isoformat(), "2026-11-28")

    def test_garde_sept_nuits(self):
        for j in range(1, 10):
            nc.sauvegarder(f"2026-11-{j:02d}", self.d)
        self.assertEqual(len(list((Path(self.d) / "sauvegardes").iterdir())), 7)
        # la nuit du 8 a réécrit l'emplacement de la nuit du 1er
        self.assertEqual(nc.emplacement("2026-11-08"), nc.emplacement("2026-11-01"))

    def test_vrai_sommeil_accelere(self):
        cr = nc.nuit(nc.Horloge(datetime(2026, 11, 28, 0, 0), 20), self.d)
        self.assertEqual(cr["statut"], "terminée")
        self.assertEqual(sorted(cr["projets"]), ["Atelier", "Coach", "Veille"])

    def test_retour_en_veille(self):
        self.assertFalse(nc.retour_en_veille(nc.Horloge(datetime(2026, 11, 28, 5, 50), 1), self.d))
        self.assertTrue(nc.retour_en_veille(nc.Horloge(datetime(2026, 11, 28, 6, 0), 1), self.d))


if __name__ == "__main__":
    unittest.main()
