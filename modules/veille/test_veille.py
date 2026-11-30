import unittest

from modules.veille.source import VeilleFactice, VeilleRSS, configuration, lire_flux, selection

RSS = b"""<?xml version="1.0"?><rss><channel><item><title>Nouveau LLM local</title><link>https://a.test/1</link>
<pubDate>Sun, 29 Nov 2026 08:00:00 GMT</pubDate><description>Un mod\xc3\xa8le IA</description></item></channel></rss>"""
ATOM = b"""<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Startup</title><link href="https://b.test/2"/>
<updated>2026-11-29T08:00:00Z</updated><summary>levee</summary></entry></feed>"""


class TestVeille(unittest.TestCase):
    def test_flux_rss_et_atom(self):
        self.assertEqual(lire_flux(RSS, "IA")[0]["lien"], "https://a.test/1")
        self.assertEqual(lire_flux(ATOM, "entrepreneuriat")[0]["lien"], "https://b.test/2")

    def test_selection_trois_par_theme_pertinents(self):
        conf = configuration()
        sel = selection(VeilleFactice().articles(conf), conf)
        self.assertEqual(sorted(sel), ["IA", "crypto et vie privée", "entrepreneuriat"])
        self.assertTrue(all(len(v) == 3 for v in sel.values()))
        self.assertNotIn("Recette de crêpes", [a["titre"] for a in sel["crypto et vie privée"]])

    def test_flux_en_panne_n_arrete_pas(self):
        def ouvrir(req, timeout=15):
            raise OSError("hors ligne")
        v = VeilleRSS(ouvrir)
        self.assertEqual(v.articles(configuration()), [])
        self.assertEqual(len(v.pannes), 3)


if __name__ == "__main__":
    unittest.main()
