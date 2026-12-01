"""Les mesures V5 (données FICTIVES) sont à jour et tiennent leurs promesses : zéro erreur silencieuse, zéro perte,
aucune compression risquée, prédiction meilleure que le hasard, aucune fuite de note scolaire."""

import json
import unittest

from projets.revisions.outils import mesures_v5 as M


class MesuresV5(unittest.TestCase):
    def test_a_jour_et_promesses(self):
        frais = json.loads(json.dumps(M.calculer(), ensure_ascii=False))
        self.assertEqual(frais, json.loads(M.SORTIE.read_text(encoding="utf-8")), "Relance : python3 projets/revisions/outils/mesures_v5.py")
        self.assertEqual(frais["transcription"]["silencieuses"], 0)
        self.assertLess(frais["transcription"]["taux_erreur"], 0.05)
        self.assertEqual(frais["couverture"]["chapitre"], 1.0)
        self.assertTrue(frais["compression"]["jamais_avec_passage_a_verifier"] and frais["compression"]["pdf_exclus_par_defaut"])
        self.assertLess(frais["prediction"]["brier"], frais["prediction"]["brier_naif"])
        self.assertEqual(frais["non_fuite"]["marqueurs_trouves"], [])


if __name__ == "__main__":
    unittest.main()
