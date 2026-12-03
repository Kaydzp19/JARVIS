"""
Test navigateur V7 (page unique à défilement, widgets-pages, conversation en bas) en 390, 1440 et 1920 px : aucune barre,
champ hors du premier écran, budgets de mots, lisibilité (≥ 14 px, contraste ≥ 4,5 sur la sphère, cibles ≥ 44 px),
sobriété, sphère fixe et réactive, chaque widget ouvre sa page (retour à la même position), chat à 12 % + « Revoir »,
touche « / », bouton rond, clavier de l'iPhone, images par seconde. Puis outils/mesure_interface.py (aucun texte coupé,
aucune majuscule forcée, aucun « (s) », etc.).

    JARVIS_E2E=1 python3 -m unittest interface.test_v7_page
    JARVIS_E2E=1 JARVIS_CAPTURES=docs/captures/v7/apres python3 -m unittest interface.test_v7_page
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
SCRIPT = RACINE / "demo" / "tests" / "v7_playwright.mjs"
NODE = shutil.which("node")


class Silencieux(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


@unittest.skipUnless(os.environ.get("JARVIS_E2E") == "1" and NODE, "Test navigateur : lance-le avec JARVIS_E2E=1 (Node.js et Playwright requis)")
class TestV7(unittest.TestCase):
    def test_page_unique(self):
        captures = os.environ.get("JARVIS_CAPTURES", "")
        serveur = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Silencieux, directory=str(RACINE / "demo")))
        threading.Thread(target=serveur.serve_forever, daemon=True).start()
        try:
            if captures:
                Path(captures).mkdir(parents=True, exist_ok=True)
            r = subprocess.run([NODE, str(SCRIPT), str(serveur.server_address[1])] + ([str(Path(captures).resolve())] if captures else []),
                               capture_output=True, text=True, timeout=1200)
        finally:
            serveur.shutdown()
            serveur.server_close()
        self.assertEqual(r.returncode, 0, r.stderr[-3000:])
        bilan = json.loads(r.stdout.strip().splitlines()[-1])
        self.assertEqual([f"{e['nom']} ({e['detail']})" for e in bilan["etapes"] if not e["ok"]], [])
        self.assertEqual(bilan["erreurs"], [])
        self.assertGreaterEqual(len(bilan["etapes"]), 150)
        print(f"\n{len(bilan['etapes'])} vérifications V7 (page unique) réussies.", file=sys.stderr)

    def test_mesures_v7(self):
        from outils import mesure_interface as M
        res = M.mesurer()
        self.assertEqual(M.ecarts(res), [])
