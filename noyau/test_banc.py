import unittest

from noyau import banc


class TestBanc(unittest.TestCase):
    def test_trente_scenarios(self):
        res = banc.jouer_tout()
        self.assertEqual(len(res), 30)
        for sid, echecs in res.items():
            self.assertEqual(echecs, [], sid)


if __name__ == "__main__":
    unittest.main()
