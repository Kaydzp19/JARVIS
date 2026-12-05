"""Lanceur local : l'état passe par le dossier de données de l'utilisateur (hors dépôt), validé, avec historique."""
import json
import tempfile
import threading
import unittest
import urllib.request
from http.server import ThreadingHTTPServer

import lancer
from noyau.depot import Depot
from noyau.operations import ajouter
from noyau.schemas import config_vide


class TestLancer(unittest.TestCase):
    def test_lire_ecrire_refuser(self):
        with tempfile.TemporaryDirectory() as d:
            dep = Depot(d)
            srv = ThreadingHTTPServer(("127.0.0.1", 0), lancer.fabrique(dep))
            threading.Thread(target=srv.serve_forever, daemon=True).start()
            base = f"http://127.0.0.1:{srv.server_address[1]}"
            try:
                lit = lambda: json.loads(urllib.request.urlopen(base + "/api/etat").read())  # noqa: E731
                self.assertEqual(lit()["cfg"], config_vide())
                c, _ = ajouter(config_vide(), "projets", {"nom": "Essai"})
                req = urllib.request.Request(base + "/api/etat", data=json.dumps({"cfg": c, "don": {"notes": []}}).encode(), method="PUT")
                self.assertEqual(urllib.request.urlopen(req).status, 200)
                self.assertEqual(lit()["cfg"], c)
                self.assertEqual(len(dep.historique()), 1)
                mauvais = {**c, "widgets": [{"id": "x"}]}
                req = urllib.request.Request(base + "/api/etat", data=json.dumps({"cfg": mauvais}).encode(), method="PUT")
                with self.assertRaises(urllib.error.HTTPError) as e:
                    urllib.request.urlopen(req)
                self.assertEqual(e.exception.code, 400)
                page = urllib.request.urlopen(base + "/interface/index.html").read().decode("utf-8")
                self.assertIn('id="plateau"', page)
            finally:
                srv.shutdown()
                srv.server_close()


if __name__ == "__main__":
    unittest.main()
