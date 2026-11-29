import unittest

from modules.messagerie.source import MailFactice, MailIMAP, trier


class FauxIMAP:
    def __init__(self):
        self.appels = []

    def login(self, i, m):
        self.appels.append("login")

    def select(self, boite, readonly=False):
        self.appels.append(("select", readonly))

    def uid(self, cmd, *a):
        self.appels.append(cmd)
        if cmd == "SEARCH":
            return "OK", [b"7 8"]
        brut = (b"From: Lyc\xc3\xa9e <a@b.test>\r\nSubject: =?utf-8?q?Contr=C3=B4le?=\r\nDate: Sun, 29 Nov 2026 10:00:00 +0100\r\n\r\n"
                b"Bonjour,\r\n  texte du message")
        return "OK", [(b"1 (BODY[...]", brut), b")"]

    def logout(self):
        self.appels.append("logout")


class TestMessagerie(unittest.TestCase):
    def test_tri_local(self):
        t = trier(MailFactice().nouveaux(0), ["club.test"])
        self.assertEqual([m["uid"] for m in t["important"]], [101, 103, 104])
        self.assertEqual([m["uid"] for m in t["reste"]], [102])
        self.assertEqual(MailFactice().nouveaux(103)[0]["uid"], 104)

    def test_imap_lecture_seule_sans_marquer_lu(self):
        import noyau.coffre_secrets as CS
        faux = FauxIMAP()
        ancien = CS.lire
        CS.lire = lambda cle, *a, **k: "x"
        try:
            res = MailIMAP(connexion=lambda: faux).nouveaux(7)
        finally:
            CS.lire = ancien
        self.assertIn(("select", True), faux.appels)
        self.assertNotIn("STORE", faux.appels)
        self.assertEqual(res[0]["uid"], 8)
        self.assertEqual(res[0]["sujet"], "Contrôle")
        self.assertEqual(faux.appels[-1], "logout")

    def test_sans_autorisation(self):
        import noyau.coffre_secrets as CS
        ancien = CS.lire
        CS.lire = lambda cle, *a, **k: None
        try:
            with self.assertRaises(PermissionError):
                MailIMAP(connexion=FauxIMAP).nouveaux(0)
        finally:
            CS.lire = ancien


if __name__ == "__main__":
    unittest.main()
