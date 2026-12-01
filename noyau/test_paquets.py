"""La prise « paquet de projet » : chargement sans connaître le contenu, isolement des pannes, outils publics seulement."""

import json
import sys
import tempfile
import unittest
from pathlib import Path

from noyau import paquets


class TestPaquets(unittest.TestCase):
    def setUp(self):
        self.t = tempfile.TemporaryDirectory()
        self.d = Path(self.t.name)
        (self.d / "essai").mkdir()
        (self.d / "essai" / "essai_paquet_v5.py").write_text(
            "def ligne(jour, ctx):\n    return {'sections': [{'titre': 'Essai', 'lignes': [f'une ligne pour le {jour}'], 'vide': '-'}]}\n"
            "def panne(jour, ctx):\n    raise RuntimeError('boum')\n"
            "def commande(argv):\n    return len(argv)\n", encoding="utf-8")
        sys.path.insert(0, str(self.d / "essai"))
        self.ecrire("essai", {"id": "essai", "nom": "Essai", "briefing": [{"fonction": "essai_paquet_v5:ligne"}, {"fonction": "essai_paquet_v5:panne"}],
                              "commandes": [{"nom": "essai", "fonction": "essai_paquet_v5:commande", "aide": "x"}],
                              "widgets": [{"id": "w1", "titre": "W", "fonction": "essai_paquet_v5:ligne", "actif": False}],
                              "pages": {"entree": "projets/essai/index.html"}, "outils_partages": ["journal", "evenements"]})

    def tearDown(self):
        sys.path.remove(str(self.d / "essai"))
        self.t.cleanup()

    def ecrire(self, nom, p):
        (self.d / nom).mkdir(exist_ok=True)
        (self.d / nom / "projet.json").write_text(json.dumps(p), encoding="utf-8")

    def test_chargement_et_contributions(self):
        self.assertEqual([p["id"] for p in paquets.lister(self.d)], ["essai"])
        c = paquets.contributions_briefing("2026-12-01", {}, self.d)                     # la panne n'ajoute rien
        self.assertEqual(c, [{"sections": [{"titre": "Essai", "lignes": ["une ligne pour le 2026-12-01"], "vide": "-"}]}])
        from noyau.regions import briefing
        self.assertIn("## Essai\n\n- une ligne pour le 2026-12-01", briefing.construire({"date": "2026-12-01", "projets": c})["note"])
        self.assertEqual(paquets.reactions("sortie_sommeil", self.d), [])
        self.assertEqual(paquets.appeler(paquets.commandes(self.d)[0]["fonction"], ["a", "b"])["resultat"], 2)
        self.assertEqual(paquets.widgets(self.d), [])
        self.assertEqual(len(paquets.widgets(self.d, actifs_seulement=False)), 1)
        self.assertEqual(paquets.pages(self.d)[0]["entree"], "projets/essai/index.html")

    def test_paquet_casse_ou_retire_le_noyau_continue(self):
        (self.d / "casse").mkdir()
        (self.d / "casse" / "projet.json").write_text("{pas du json", encoding="utf-8")
        self.ecrire("intrus", {"id": "intrus", "nom": "Intrus", "outils_partages": ["base_de_donnees_interne"]})
        self.assertEqual([p["id"] for p in paquets.lister(self.d)], ["essai"])
        self.assertEqual({e["paquet"] for e in paquets.lister.erreurs}, {"casse", "intrus"})
        self.assertFalse(paquets.appeler("module_absent_v5:f")["ok"])
        self.assertEqual(paquets.lister(self.d / "absent"), [])
