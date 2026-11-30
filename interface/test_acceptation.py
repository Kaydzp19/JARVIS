"""
Tests d'ACCEPTATION de la démo en ligne (Phase 5), dans un vrai navigateur, comme sur Vercel :
le dossier demo/ servi tel quel (site statique, aucun serveur JARVIS), ouvert sous un nom « en ligne ».

    JARVIS_E2E=1 python3 -m unittest interface.test_acceptation
    JARVIS_E2E=1 JARVIS_CAPTURES=docs/captures python3 -m unittest interface.test_acceptation

Les 12 tests : démarrage (sphère propre), question simple, budget bloqué, nuit, refus d'une
proposition, vue régions, laboratoire (banc 30/30 + export), vague et propagation, hologramme interactif,
écriture refusée, bascule démo/réel, digestion + dépôt + correction. Puis chaque scénario sur Mac
(1440 × 900) et iPhone (390 × 844) : une réponse, aucun débordement, aucune erreur console.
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

RACINE = Path(__file__).resolve().parent.parent
SCRIPT = RACINE / "demo" / "tests" / "acceptation_playwright.mjs"
NODE = shutil.which("node")


class Silencieux(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


@unittest.skipUnless(os.environ.get("JARVIS_E2E") == "1" and NODE,
                     "Test navigateur : lance-le avec JARVIS_E2E=1 (Node.js et Playwright requis)")
class TestAcceptation(unittest.TestCase):

    def test_demo_en_ligne(self):
        captures = os.environ.get("JARVIS_CAPTURES", "")
        serveur = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Silencieux, directory=str(RACINE / "demo")))
        threading.Thread(target=serveur.serve_forever, daemon=True).start()
        try:
            if captures:
                Path(captures).mkdir(parents=True, exist_ok=True)
            r = subprocess.run([NODE, str(SCRIPT), str(serveur.server_address[1])]
                               + ([str(Path(captures).resolve())] if captures else []),
                               capture_output=True, text=True, timeout=1200)
        finally:
            serveur.shutdown()
            serveur.server_close()
        self.assertEqual(r.returncode, 0, r.stderr[-3000:])
        bilan = json.loads(r.stdout.strip().splitlines()[-1])
        echecs = [f"{e['nom']} ({e['detail']})" for e in bilan["etapes"] if not e["ok"]]
        self.assertEqual(echecs, [])
        self.assertEqual(bilan["erreurs"], [])
        self.assertEqual(sum(e["nom"].startswith("A") for e in bilan["etapes"]), 12)
        print(f"\n{len(bilan['etapes'])} vérifications réussies (12 tests d'acceptation + Mac et iPhone), "
              "aucune erreur console.", file=sys.stderr)
