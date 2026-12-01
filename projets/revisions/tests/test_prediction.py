"""Prédiction des contrôles (décision 27) sur l'élève FICTIF à vérité connue : précision (Brier), mutation, apprentissage."""

import json
import unittest
from pathlib import Path

from projets.revisions.planification.prediction import moteur as P

DONNEES = json.loads((Path(__file__).resolve().parents[3] / "demo/projets/revisions/donnees/eleve/predictions.json").read_text(encoding="utf-8"))
JOUR = DONNEES["aujourd_hui"]


def sans(cle_matiere, champ):
    d = json.loads(json.dumps(DONNEES))
    for m in d["matieres"].values():
        if champ == "annonces":
            m["annonces"] = []
        elif champ == "appuis":
            m["appuis"] = {}
    return d


class Prediction(unittest.TestCase):
    def setUp(self):
        self.pr, self.v = P.predire_tout(DONNEES, JOUR), P.verite_semaines(DONNEES, JOUR)

    def test_frise_de_quatre_semaines_et_methode(self):
        for p in self.pr:
            self.assertEqual(len(p["semaines"]), 4)
            self.assertTrue(all(0 <= s["p"] <= 1 for s in p["semaines"]))
        self.assertIn("pas une promesse", P.METHODE)

    def test_meilleur_que_la_prediction_naive(self):
        self.assertLess(P.brier(self.pr, self.v), P.brier_reference(self.v) / 2)
        self.assertEqual(sum(x["fausses_alertes"] for x in P.verifier(self.pr, self.v)), 0)

    def test_mutation_chaque_indice_compte(self):
        """Retirer un indice dégrade la prédiction : le test échouerait si un indice ne servait à rien."""
        base = P.brier(self.pr, self.v)
        for nom, pr in (("annonces", P.predire_tout(sans(None, "annonces"), JOUR)),
                        ("rythme", P.predire_tout(DONNEES, JOUR, r={"poids_rythme": 0})),
                        ("fin de chapitre", P.predire_tout(DONNEES, JOUR, r={"poids_fin": 0}))):
            self.assertGreater(P.brier(pr, self.v), base, nom)
        hg = lambda pr: next(p for p in pr if p["matiere"] == "Histoire-Géographie")["semaines"][1]["p"]  # noqa: E731
        self.assertGreater(hg(self.pr), hg(P.predire_tout(sans(None, "appuis"), JOUR)))        # les appuis du prof comptent

    def test_seances_preparees_seuil_14_jours_charge_75(self):
        s = P.seances_a_preparer(self.pr, JOUR)
        self.assertTrue(s and all(x["p"] >= 0.5 and x["charge"] == 0.75 and x["annulable"] for x in s))
        self.assertTrue(all(x["ligne"].endswith("Annuler ?") and x["ligne"].count(".") <= 2 for x in s))   # une ligne
        self.assertNotIn("SVT", [x["matiere"] for x in s])                     # le contrôle de SVT est à 15 jours : rien encore

    def test_apprentissage_des_habitudes(self):
        appr = P.apprendre({}, self.pr, self.v)
        self.assertGreater(appr["SVT"]["poids_rythme"], P.PREDICTION["poids_rythme"])     # le rythme avait raison
        faux = {k: [0] * 4 for k in self.v}
        self.assertLess(P.apprendre({}, self.pr, faux)["SVT"]["poids_rythme"], P.PREDICTION["poids_rythme"])


if __name__ == "__main__":
    unittest.main()
