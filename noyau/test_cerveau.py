import tempfile
import unittest
from datetime import date

from noyau import cerveau, corps_calleux, evenements, projets, routeur_modeles

JOUR = date(2026, 11, 20)


class TestCerveau(unittest.TestCase):
    def setUp(self):
        self._d = tempfile.TemporaryDirectory()
        d = self.d = self._d.name
        projets.creer_projet("Atelier", racine=d)
        projets.creer_projet("Coach", racine=d)
        self.ids = [projets.creer_note("Atelier", t, c, racine=d, validee=True) for t, c in [
            ("Prix des tasses", "Tasse émaillée vendue 16 €, lot de deux 29 €. Voir [[Fournisseur émail]]."),
            ("Fournisseur émail", "Le fournisseur livre les tasses brutes en 10 jours. Lié à [[Prix des tasses]]."),
            ("Banque", "Coordonnées bancaires de l'atelier.")]]
        projets.creer_note("Coach", "Plan 10 km", "Trois sorties par semaine pendant huit semaines.", racine=d, validee=True)

    def tearDown(self):
        self._d.cleanup()

    def test_demande_simple_evenements_valides(self):
        res = cerveau.demander("Atelier", "Quel prix pour les tasses ?", racine=self.d, jour=JOUR)
        types = [e["type"] for e in res["evenements"]]
        self.assertEqual(types[:3], ["etat", "etat", "trace"])
        self.assertEqual(types[-1], "etat")
        for e in evenements.flux(0, racine=self.d):
            self.assertEqual(evenements.valider(e), [])
        parole = [e for e in res["evenements"] if e["type"] == "parole"][0]["donnees"]["texte"]
        self.assertIn("Prix des tasses", parole)
        # étanche : aucune note du projet Coach dans la trace
        trace = [e for e in res["evenements"] if e["type"] == "trace"][0]["donnees"]
        self.assertTrue(set(x["id"] for x in trace["retenues"]) <= set(self.ids))

    def test_ecriture_sur_note_humaine_devient_proposition(self):
        res = cerveau.demander("Atelier", "Corrige la note des prix", racine=self.d, jour=JOUR, r={"autonomie": 4},
                               options={"action": {"geste": "modifier", "zone": "coffre", "origine_note": "humain",
                                                   "note": self.ids[0]}})
        self.assertEqual(res["bilan"]["garde"]["decision"], "proposer")      # niveaux 1 à 4 : l'agent propose
        props = corps_calleux.lister_propositions("Atelier", "en attente", racine=self.d)
        self.assertEqual(len(props), 1)
        self.assertIn("Prix des tasses", props[0]["titre"])
        # la note de Kayd n'a pas bougé
        self.assertIn("16 €", projets.lire_note("Atelier", self.ids[0], self.d))

    def test_budget_partage_avec_le_routeur(self):
        cerveau.demander("Atelier", "Rédige le rapport annuel", racine=self.d, jour=JOUR,
                         options={"pieces_jointes_jetons": 90000})
        b = routeur_modeles.bilan(JOUR, self.d)
        self.assertGreater(b["api_eur"], 0)
        self.assertIn(6, b["par_niveau"])

    def test_memoire_de_travail_conservee(self):
        cerveau.demander("Atelier", "Quel prix ?", racine=self.d, jour=JOUR)
        cerveau.demander("Atelier", "Et le fournisseur ?", racine=self.d, jour=JOUR)
        e = cerveau._etat("Atelier", [], [], JOUR, self.d)
        self.assertEqual(e["memoire"]["tour"], 2)


if __name__ == "__main__":
    unittest.main()
