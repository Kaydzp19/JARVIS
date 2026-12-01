"""Les attendus croisés du projet Révisions sont à jour (le test JS les compare aux jumeaux JavaScript)."""

import json
import unittest

from projets.revisions.tests import croises


class TestCroisesRevisions(unittest.TestCase):
    def test_attendus_a_jour(self):
        frais = json.loads(json.dumps(croises.calculer(), ensure_ascii=False))
        fichier = json.loads(croises.FICHIER.read_text(encoding="utf-8"))
        self.assertEqual(frais, fichier, "Relance : python3 -m projets.revisions.tests.croises")


if __name__ == "__main__":
    unittest.main()
