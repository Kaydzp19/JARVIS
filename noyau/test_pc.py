"""Scripts pc\\ (Windows) vérifiés ici sans Windows : présence, -DryRun, aucune action hors Invoke-Etape, portabilité.
La vraie analyse de syntaxe PowerShell + l'essai -DryRun tournent sur Windows dans la CI (tâche « windows »)."""

import re
import unittest
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
PC = RACINE / "pc"
SCRIPTS = ["installer.ps1", "modeles.ps1", "service.ps1", "nuit.ps1", "sauvegarde.ps1", "jetons.ps1", "premier_lancement.ps1"]
ACTIONS = ("Register-ScheduledTask ", "Unregister-ScheduledTask", "winget install", "pip install", "ollama pull", "powercfg /SET",
           "SetSuspendState", "npm install", "New-Item ")


def lire(nom):
    b = (PC / nom).read_bytes()
    assert b.startswith(b"\xef\xbb\xbf"), f"{nom} : UTF-8 avec BOM attendu (Windows PowerShell 5)"
    return b.decode("utf-8-sig")


def sans_chaines(t):
    t = re.sub(r"#.*", "", t)
    return re.sub(r'"(?:[^"`]|`.)*"|\'[^\']*\'', '""', t)


class TestScriptsPC(unittest.TestCase):
    def test_tous_presents_avec_dryrun(self):
        for nom in SCRIPTS:
            t = lire(nom)
            self.assertRegex(t, r"param\([^)]*\[switch\]\$DryRun", nom)
            self.assertIn('. (Join-Path $PSScriptRoot "commun.ps1")', t, nom)
            self.assertIn("$Global:JarvisDryRun = [bool]$DryRun", t, nom)

    def test_actions_seulement_dans_invoke_etape(self):
        """Toute action qui change la machine est dans un bloc Invoke-Etape (donc seulement affichée avec -DryRun)."""
        for nom in SCRIPTS + ["commun.ps1"]:
            lignes = lire(nom).splitlines()
            for i, l in enumerate(lignes):
                if any(a in l for a in ACTIONS) and not l.lstrip().startswith("#"):
                    contexte = "\n".join(lignes[max(0, i - 6):i + 1])
                    self.assertTrue("Invoke-Etape" in contexte or "if (-not $Global:JarvisDryRun)" in contexte, f"{nom}:{i + 1} : {l.strip()}")

    def test_accolades_et_parentheses_equilibrees(self):
        for nom in SCRIPTS + ["commun.ps1"]:
            t = sans_chaines(lire(nom))
            for a, b in ("{}", "()", "[]"):
                self.assertEqual(t.count(a), t.count(b), f"{nom} : {a}{b} déséquilibrées")

    def test_portable_et_sans_donnee_perso(self):
        for nom in SCRIPTS + ["commun.ps1"]:
            t = lire(nom)
            self.assertNotRegex(t, r"(?i)[A-Z]:\\Users\\", nom)
            self.assertNotRegex(t, r"(?i)password|motdepasse\s*=", nom)

    def test_regles_de_la_nuit_et_des_mises_a_jour(self):
        n = lire("nuit.ps1")
        self.assertIn("05:45", n)
        self.assertIn("-Reveiller", n)
        self.assertIn('"bus", "fenetre"', n)
        s = lire("service.ps1")
        self.assertIn('"--branche", "main"', s)                       # seulement ce que vous avez fusionné
        self.assertIn("veilleur.py", s)
        self.assertIn("tester", lire("sauvegarde.ps1"))

    def test_rotation_des_jetons(self):
        import tempfile

        from interface.mcp_distant import Gardien
        from outils.rotation_jetons import tourner
        with tempfile.TemporaryDirectory() as d:
            g = Gardien(racine=d, debit=5)
            ancien = g.creer_jeton("claude")
            ranges, notes = {}, []
            self.assertEqual(tourner(g, lambda c, j: ranges.update({c: j}), lambda *a: notes.append(a), jours=30)["tournes"], [])
            res = tourner(g, lambda c, j: ranges.update({c: j}), lambda *a: notes.append(a), jours=0)
            self.assertEqual(res["tournes"], ["claude"])
            self.assertIsNone(g.client("Bearer " + ancien))
            self.assertEqual(g.client("Bearer " + ranges["claude"]), "claude")
            self.assertNotIn(ranges["claude"], str(notes))           # le jeton n'apparaît jamais dans la notification


if __name__ == "__main__":
    unittest.main()
