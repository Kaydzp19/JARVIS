"""
Test navigateur de la page RÉVISIONS (demo/projets/revisions/index.html, données FICTIVES) :

    JARVIS_E2E=1 python3 -m unittest projets.revisions.tests.test_revisions_page
    JARVIS_E2E=1 JARVIS_CAPTURES=docs/captures python3 -m unittest projets.revisions.tests.test_revisions_page
"""

import functools
import json
import os
import shutil
import subprocess
import sys
import threading
import unittest
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

RACINE = Path(__file__).resolve().parents[3]
SCRIPT = RACINE / "demo" / "projets" / "revisions" / "tests" / "revisions_playwright.mjs"
NODE = shutil.which("node")


class Silencieux(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


@unittest.skipUnless(os.environ.get("JARVIS_E2E") == "1" and NODE, "Test navigateur : lance-le avec JARVIS_E2E=1 (Node.js et Playwright requis)")
class TestPageRevisions(unittest.TestCase):
    def test_page_revisions(self):
        captures = os.environ.get("JARVIS_CAPTURES", "")
        serveur = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Silencieux, directory=str(RACINE / "demo")))
        threading.Thread(target=serveur.serve_forever, daemon=True).start()
        try:
            if captures:
                Path(captures).mkdir(parents=True, exist_ok=True)
            r = subprocess.run([NODE, str(SCRIPT), str(serveur.server_address[1])] + ([str(Path(captures).resolve())] if captures else []),
                               capture_output=True, text=True, timeout=900)
        finally:
            serveur.shutdown()
            serveur.server_close()
        self.assertEqual(r.returncode, 0, r.stderr[-3000:])
        bilan = json.loads(r.stdout.strip().splitlines()[-1])
        self.assertEqual([f"{e['nom']} ({e['detail']})" for e in bilan["etapes"] if not e["ok"]], [])
        self.assertEqual(bilan["erreurs"], [])
        self.assertEqual(len(bilan["etapes"]), 19)
        print(f"\n{len(bilan['etapes'])} vérifications de la page Révisions réussies, aucune erreur console.", file=sys.stderr)


if __name__ == "__main__":
    unittest.main()
