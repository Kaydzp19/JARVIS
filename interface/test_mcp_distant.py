"""MCP distant (claude.ai, Gemini) testé avec un FAUX client HTTP : jetons, révocation, débit, arrêt, non-fuite."""

import json
import os
import threading
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

from interface import mcp_distant as MD
from noyau import corps_calleux, projets
from noyau.base_tests import TestTemporaire


class FauxClient:
    def __init__(self, port, jeton, origine=None):
        self.url, self.jeton, self.origine, self.n = f"http://127.0.0.1:{port}/mcp", jeton, origine, 0
        self.ouvreur = urllib.request.build_opener(urllib.request.ProxyHandler({}))

    def appel(self, methode, params=None):
        self.n += 1
        h = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream"}
        if self.jeton:
            h["Authorization"] = "Bearer " + self.jeton
        if self.origine:
            h["Origin"] = self.origine
        rq = urllib.request.Request(self.url, json.dumps({"jsonrpc": "2.0", "id": self.n, "method": methode, "params": params or {}}).encode(), h)
        try:
            with self.ouvreur.open(rq, timeout=10) as r:
                return r.status, json.loads(r.read() or b"null")
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read() or b"null")


class McpDistant(TestTemporaire):
    def setUp(self):
        super().setUp()
        projets.creer_projet("Atelier", racine=self.racine)
        projets.creer_projet("Révisions", racine=self.racine)
        projets.creer_note("Atelier", "Prix des tasses", "Une tasse coûte 4 euros à fabriquer.", racine=self.racine)
        projets.creer_note("Atelier", "Code du coffre-fort", "Le code des tasses est 1234.", sensible=True, racine=self.racine)
        projets.creer_note("Révisions", "Notes de maths", "Moyenne de maths des tasses : 9.", racine=self.racine)
        self.g = MD.Gardien(self.racine, debit=50)
        self.srv = ThreadingHTTPServer(("127.0.0.1", 0), MD.fabrique(self.g, self.racine, projets=["Atelier"]))
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()
        self.port = self.srv.server_address[1]
        self.jeton_claude = self.g.creer_jeton("claude")

    def tearDown(self):
        self.srv.shutdown()
        self.srv.server_close()
        super().tearDown()

    def test_deux_outils_et_aucune_note_sensible(self):
        c = FauxClient(self.port, self.jeton_claude)
        self.assertEqual(c.appel("initialize")[0], 200)
        outils = [o["name"] for o in c.appel("tools/list")[1]["result"]["tools"]]
        self.assertEqual(outils, ["se_souvenir", "proposer"])
        code, r = c.appel("tools/call", {"name": "se_souvenir", "arguments": {"projet": "Atelier", "requete": "tasses"}})
        texte = r["result"]["content"][0]["text"]
        self.assertIn("Prix des tasses", texte)
        self.assertNotIn("1234", texte)
        self.assertNotIn("coffre-fort", texte)
        _, r = c.appel("tools/call", {"name": "se_souvenir", "arguments": {"projet": "Révisions", "requete": "maths"}})
        self.assertTrue(r["result"]["isError"])                                    # projet non ouvert à distance
        self.assertNotIn("Moyenne", json.dumps(r))
        _, r = c.appel("tools/call", {"name": "activer", "arguments": {"projet": "Atelier"}})
        self.assertIn("error", r)
        _, r = c.appel("tools/call", {"name": "proposer", "arguments": {"projet": "Atelier", "titre": "Idée", "contenu": "Vendre des sous-tasses."}})
        self.assertIn("en attente", r["result"]["content"][0]["text"])
        self.assertEqual(len(corps_calleux.lister_propositions("Atelier", "en attente", racine=self.racine)), 1)

    def test_jetons_revocation_rotation(self):
        self.assertEqual(FauxClient(self.port, None).appel("ping")[0], 401)
        self.assertEqual(FauxClient(self.port, "jv_claude_faux").appel("ping")[0], 401)
        jeton_gemini = self.g.creer_jeton("gemini")
        self.assertEqual(FauxClient(self.port, jeton_gemini).appel("ping")[0], 200)
        self.g.revoquer("gemini")
        self.assertEqual(FauxClient(self.port, jeton_gemini).appel("ping")[0], 401)       # jeton révoqué refusé
        nouveau = self.g.creer_jeton("claude")                                           # rotation : l'ancien ne marche plus
        self.assertEqual(FauxClient(self.port, self.jeton_claude).appel("ping")[0], 401)
        self.assertEqual(FauxClient(self.port, nouveau).appel("ping")[0], 200)
        stock = (self.racine / "mcp_distant" / "jetons.json").read_text(encoding="utf-8")
        self.assertNotIn(nouveau, stock)                                                   # seule l'empreinte est gardée

    def test_debit_arret_origine_et_journal(self):
        self.g.debit = 5
        c = FauxClient(self.port, self.jeton_claude)
        codes = [c.appel("ping")[0] for _ in range(7)]
        self.assertEqual(codes[:5], [200] * 5)
        self.assertEqual(codes[5:], [429, 429])
        self.g.regler_arret(True)
        self.assertEqual(FauxClient(self.port, self.jeton_claude).appel("ping")[0], 503)
        self.g.regler_arret(False)
        self.assertEqual(FauxClient(self.port, self.g.creer_jeton("gemini"), origine="https://site-malveillant.example").appel("ping")[0], 403)
        journal = (self.racine / "mcp_distant" / "journal.jsonl").read_text(encoding="utf-8")
        self.assertIn("débit dépassé", journal)
        self.assertNotIn("tasses", journal)                                                # jamais le contenu


if __name__ == "__main__":
    import unittest
    unittest.main()
