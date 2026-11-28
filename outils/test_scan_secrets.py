"""Tests du scan de secrets (et vérification que le dépôt entier est propre)."""

import unittest

from outils import scan_secrets


class TestScanSecrets(unittest.TestCase):

    def test_detecte(self):
        exemples = ["cle = 'sk-ant-" + "a" * 30 + "'", "AIza" + "B" * 35, "ghp_" + "c" * 36,
                    "-----BEGIN " + "RSA PRIVATE KEY-----", 'password = "' + 'hunter22"',
                    "CLE_API_GEMINI=" + "abcdefgh1234", "kayd." + "test@" + "icloud.com",
                    "/Users/" + "kayd/Documents/coffre", "C:\\" + "Users\\kayd\\notes"]
        for e in exemples:
            self.assertTrue(scan_secrets.scanner_texte(e), e)

    def test_ignore_le_normal(self):
        for e in ["CLE_API_GEMINI=", "noreply@anthropic.com", "~/.jarvis/reglages.local",
                  "mot de passe d'app", "Path.home() / '.jarvis'", "cle-de-test",
                  "/Users/exemple/JARVIS", "C:\\Users\\exemple\\coffre", "/home/user/JARVIS"]:
            self.assertEqual(scan_secrets.scanner_texte(e), [], e)

    def test_depot_entier_propre(self):
        self.assertEqual(scan_secrets.scanner(scan_secrets.fichiers(tout=True)), [])
