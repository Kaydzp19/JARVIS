"""Phase 5 : scripts du jour 1 sur Windows (vérifiés ici sans Windows : contenu et portabilité)."""

import os
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
WIN = RACINE / "scripts" / "windows"


class TestScriptsWindows(unittest.TestCase):
    def test_fichiers_presents(self):
        for nom in ("installer.ps1", "installer_outils.ps1", "rgb_nuit.ps1", "tache_reveil.ps1", "minuteurs_reveil.ps1", "temperatures_gpu.ps1",
                    "verifier_pc.py", "PLAN_B_BIOS.md", "CONSEILS.md"):
            self.assertTrue((WIN / nom).is_file(), nom)

    def test_powershell_lisible_par_windows_5(self):
        for f in WIN.glob("*.ps1"):
            octets = f.read_bytes()
            self.assertTrue(octets.startswith(b"\xef\xbb\xbf"), f"{f.name} : UTF-8 avec BOM attendu")
            texte = octets.decode("utf-8-sig")
            self.assertNotRegex(texte, r"(?i)C:\\Users\\", f"{f.name} : chemin personnel en dur")
            self.assertTrue(any(x in texte for x in ("$PSScriptRoot", "$env:USERPROFILE", "$env:ProgramFiles", "nvidia-smi", "powercfg")))

    def test_reveil_23h55_et_lecture_seule_par_defaut(self):
        t = (WIN / "tache_reveil.ps1").read_bytes().decode("utf-8-sig")
        self.assertIn('"23:55"', t)
        self.assertIn("-WakeToRun", t)
        self.assertIn("dormir --attendre", t)
        self.assertRegex(t, r"if \(-not \$Appliquer\)")            # rien sans -Appliquer
        m = (WIN / "minuteurs_reveil.ps1").read_bytes().decode("utf-8-sig")
        self.assertIn("powercfg /a", m)
        self.assertIn("powercfg /waketimers", m)
        self.assertRegex(m, r"if \(\$Appliquer\)")

    def test_rapport_installation(self):
        with tempfile.TemporaryDirectory() as d:
            env = dict(os.environ, DOSSIER_DONNEES=d)
            r = subprocess.run([sys.executable, str(WIN / "verifier_pc.py")], capture_output=True, text=True, env=env, timeout=60)
            self.assertIn(r.returncode, (0, 1), r.stderr)
            rapport = (Path(d) / "rapport-installation.md").read_text(encoding="utf-8")
            self.assertIn("| Python ≥ 3.10 | ✅ |", rapport)
            self.assertIn("powercfg /a", rapport)

    def test_installation_complete_seulement_avec_appliquer(self):
        t = (WIN / "installer_outils.ps1").read_bytes().decode("utf-8-sig")
        for outil in ("Python.Python.3.12", "Git.Git", "Ollama.Ollama", "TesseractOCR", "fra.traineddata", "faster-whisper", "qwen2.5vl"):
            self.assertIn(outil, t)
        self.assertRegex(t, r"if \(-not \$Appliquer\)")
        self.assertIn("rapport-outils.txt", t)
        self.assertTrue((RACINE / "projets/revisions/docs/JOUR1_REVISIONS.md").is_file())

    def test_jour1_treize_points(self):
        t = (RACINE / "JOUR1.md").read_text(encoding="utf-8")
        self.assertEqual(len(re.findall(r"^- \[ \] \*\*\d+\.", t, re.M)), 13)


if __name__ == "__main__":
    unittest.main()
