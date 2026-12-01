import unittest

from projets.revisions.reviseur import mesure_lecture

MD = """---
type: transcription
---
**Photosynthèse** ^p1-l1

⚠[ds|dr · 67 %] les chloroplates des feuilles ^p1-l2
"""


class TestMesure(unittest.TestCase):
    def test_erreurs_et_silencieuses(self):
        m = mesure_lecture.mesurer(MD, "Photosynthèse dans les chloroplastes des feuilles")
        self.assertEqual(m["mots"], 6)
        self.assertEqual(m["erreurs"], 2)          # « ds » (signalé ⚠) et « chloroplates » (silencieuse)
        self.assertEqual(m["silencieuses"], 1)
        self.assertEqual(m["incertains"], 1)

    def test_parfait(self):
        self.assertEqual(mesure_lecture.mesurer(MD.replace("chloroplates", "chloroplastes").replace("⚠[ds|dr · 67 %]", "dans"),
                                                "Photosynthèse dans les chloroplastes des feuilles")["erreurs"], 0)


if __name__ == "__main__":
    unittest.main()
