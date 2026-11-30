import json
import tempfile
import unittest
from pathlib import Path

from noyau import digestion_coffre, projets
from noyau.regions import digestion, langage
from noyau.regions.commun import reglages

RACINE = Path(__file__).resolve().parent.parent
D = json.loads((RACINE / "demo/donnees/demo.json").read_text(encoding="utf-8"))
C = json.loads((RACINE / "demo/donnees/conversations.json").read_text(encoding="utf-8"))
M = langage.FauxModele()


class TestDigestion(unittest.TestCase):
    def test_lot_fictif(self):
        self.assertEqual(len(C["conversations"]), 200)
        self.assertEqual(len(C["questions"]), 15)

    def test_porte_doublons_et_publicite(self):
        gardees, verdicts = digestion.porte(C["conversations"], M)
        v = [x["verdict"] for x in verdicts]
        self.assertGreaterEqual(v.count("doublon"), 10)          # 10 doublons exacts dans le lot
        self.assertEqual(v.count("ignorer"), 6)                  # 6 publicités
        self.assertTrue(all(x["provenance"] for x in verdicts))
        self.assertEqual(len(gardees), v.count("quarantaine"))

    def test_atomes_et_types(self):
        a = digestion.atomiser(C["conversations"][:40])
        self.assertTrue(all(x["quarantaine"] and x["source"] for x in a))
        self.assertIn("procedurale", {x["type_memoire"] for x in digestion.atomiser(C["conversations"])})
        self.assertEqual(digestion.nature("Il faut contacter l'imprimeur Ardoise."), "tache")
        self.assertEqual(digestion.nature("On a décidé de publier chaque trimestre."), "decision")
        self.assertEqual(digestion.entites("Le testeur Basile a trouvé 2 bugs."), ["Basile", "2"])

    def test_brut_jamais_modifie_et_notes_de_kayd_protegees(self):
        avant = json.dumps(C["conversations"], sort_keys=True)
        d = digestion.digerer(C["conversations"], D["notes"], D["synapses"], M)
        self.assertEqual(json.dumps(C["conversations"], sort_keys=True), avant)
        humaines = {n["id"] for n in D["notes"] if n["origine"] == "humain"}
        self.assertFalse(humaines & set(d["archivees"]))           # jamais une note de Kayd archivée
        self.assertTrue(all(x["quarantaine"] for x in d["derivees"]))
        self.assertTrue(all(digestion.BASE_ID <= s["a"] for s in d["synapses"]))
        self.assertTrue(all(s["poids"] == 0.05 for s in d["synapses"]))   # poids de départ réduit

    def test_la_plus_recente_gagne(self):
        d = digestion.digerer(C["conversations"], D["notes"], D["synapses"], M)
        textes = [x["texte"] for x in d["derivees"]]
        self.assertTrue(any("21 €" in t for t in textes))
        self.assertFalse(any("grande tasse" in t and "19 €" in t for t in textes))

    def test_scores_avant_apres(self):
        res = digestion.mesurer_etapes(C["conversations"], D["notes"], D["synapses"], C["questions"], M, D["aujourd_hui"])
        self.assertEqual([x["etape"] for x in res][0], "brut")
        self.assertGreater(res[-1]["score"], res[0]["score"])     # la digestion améliore les réponses
        self.assertTrue(any(x["inutile"] for x in res[1:]))          # et dit quand une étape n'aide pas

    def test_reflexion_et_reconsolidation(self):
        vecs = __import__("noyau.regions.neocortex", fromlist=["x"]).vecteurs(D["notes"], M)
        self.assertIsNone(digestion.reflexion_jour(D["notes"], D["synapses"], vecs, 5))
        self.assertIsNone(digestion.reflexion_jour(D["notes"], D["synapses"], vecs, 30, reglages({"dig_reflexion": False})))
        vieille = {"id": 1, "titre": "Prix", "texte": "La tasse coûte 16 €.", "date": "2026-01-01"}
        self.assertIsNotNone(digestion.reconsolider(vieille, "2026-11-28"))

    def test_commande_sur_un_projet(self):
        with tempfile.TemporaryDirectory() as d:
            projets.creer_projet("Atelier", racine=d)
            projets.creer_note("Atelier", "Prix", "La grande tasse coûte 19 €.", racine=d, validee=True)
            convs = digestion_coffre.lire_export("claude", RACINE / "exemples/imports/claude_conversations.json", "Atelier")
            bilan = digestion_coffre.digerer_projet("Atelier", convs, racine=d)
            self.assertGreater(bilan["notes_ecrites"], 0)
            notes = projets.lister_notes("Atelier", racine=d)
            self.assertTrue(any(n["chemin"].startswith("digestion/") and not n["validee"] for n in notes))
            self.assertIn("19 €", projets.lire_note("Atelier", notes[0]["id"], d))   # la note de Kayd est intacte


if __name__ == "__main__":
    unittest.main()
