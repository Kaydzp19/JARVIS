"""G10 — Tests dans un vrai navigateur (Chromium sans écran), à partir de la version VIDE, uniquement par l'interface :
scénario central, simplicité, écrans aux trois tailles en français et en anglais, version web (départ vide,
aucun autre domaine, « pas encore disponible » expliqué, persistance, export complet, hors ligne), données fictives
de la première ouverture (signalées, rien d'écrit, « Tout effacer » définitif), règle d'or de l'interface.
Lancés seulement avec JARVIS_E2E=1 (Playwright requis). Les mesures (clics, écrans, mots) sont imprimées.
"""
import json
import os
import shutil
import subprocess
import unittest
from pathlib import Path

ICI = Path(__file__).resolve().parent / "navigateur"
NODE = shutil.which("node")


def lancer(script, *args):
    r = subprocess.run([NODE, str(ICI / script), *args], capture_output=True, text=True, encoding="utf-8", timeout=900)
    lignes = [l for l in r.stdout.splitlines() if l.startswith("{")]
    res = json.loads(lignes[-1]) if lignes else {"ok": False, "erreur": r.stderr[-2000:]}
    print(f"\n{script} : {json.dumps(res, ensure_ascii=False)[:1500]}")
    return res


@unittest.skipUnless(os.environ.get("JARVIS_E2E") == "1" and NODE, "tests navigateur : JARVIS_E2E=1 et Playwright requis")
class TestNavigateur(unittest.TestCase):
    def test_scenario_central(self):
        r = lancer("scenario_central.mjs")
        self.assertTrue(r["ok"], r.get("erreur"))
        self.assertEqual([e["nom"] for e in r["etapes"]], ["projet", "assistant", "modele", "traitement", "traitement_maintenant",
                                                          "planning", "widgets", "verification", "export_import"])

    def test_simplicite(self):
        r = lancer("simplicite.mjs")
        self.assertTrue(r["ok"], r.get("erreur"))
        self.assertLessEqual(r["premier_widget_clics"], 6)
        self.assertLessEqual(r["max_mots"], 60)
        self.assertLessEqual(r["max_etapes"], 7)

    def test_version_web(self):
        r = lancer("web.mjs")
        self.assertTrue(r["ok"], r.get("erreur"))

    def test_donnees_fictives(self):
        r = lancer("fictif.mjs")
        self.assertTrue(r["ok"], r.get("erreur"))

    def test_ecrans(self):
        r = lancer("ecrans.mjs", *([os.environ["JARVIS_CAPTURES"]] if os.environ.get("JARVIS_CAPTURES") else []))
        self.assertTrue(r["ok"], r.get("erreur"))

    def test_iron(self):
        """Règle d'or : rien ne recouvre la sphère (4 tailles, défilement, transitions), six widgets, sphère, détail."""
        r = lancer("iron.mjs")
        self.assertTrue(r["ok"], r.get("erreur"))
        self.assertEqual(r["tailles"], [f"{t} (données fictives)" for t in ("iphone", "tablette", "pc", "grand")] + ["iphone (vide)", "pc (vide)"])
        self.assertGreater(r["images_transition"], 200)


if __name__ == "__main__":
    unittest.main()
