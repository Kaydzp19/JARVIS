"""
Tests des régions du cerveau (moteur pur) : chaque règle de JARVIS, vérifiée.
Les tests croisés Python / JavaScript utilisent tests_croises/attendus.json, qui doit être à jour.
"""

import json
import unittest

from noyau.regions import (amygdale, cervelet, croises, ganglions, hippocampe, langage, memoire, neocortex,
                           prefrontal, reve, sensoriel, thalamus)
from noyau.regions.croises import AUJOURD_HUI, NOTES

M = langage.FauxModele()
SYN = neocortex.synapses_de_depart(NOTES)


class TestCroises(unittest.TestCase):

    def test_attendus_a_jour(self):
        frais = json.loads(json.dumps(croises.calculer(), ensure_ascii=False))
        fichier = json.loads((croises.DOSSIER / "attendus.json").read_text(encoding="utf-8"))
        self.assertEqual(frais, fichier, "Relance : python3 -m noyau.regions.croises")


class TestNeocortex(unittest.TestCase):

    def test_synapses_de_depart_jamais_entre_projets(self):
        self.assertTrue(all(s["poids"] == 0.1 for s in SYN))
        self.assertEqual(neocortex.synapses_entre_projets(NOTES, SYN), [])
        # « Suivi des séances » (Coach) cite [[Budget du lancement]] (Atelier) : ignoré.
        self.assertFalse(any(s["a"] == 9 and s["b"] == 1 for s in SYN))

    def test_trace_sans_contenu_et_dans_un_seul_projet(self):
        t = neocortex.solliciter(NOTES, "Quel est le prix des mugs ?", SYN, M, "Atelier")
        self.assertEqual(t["retenues"][0]["id"], 2)
        self.assertTrue({x["id"] for x in t["notation"]} <= {n["id"] for n in NOTES if n["projet"] == "Atelier"})
        brut = json.dumps(t, ensure_ascii=False)
        for n in NOTES:
            self.assertNotIn(n["texte"][:30], brut)
        self.assertEqual(list(t), ["projet", "requete", "modele", "appel_ia", "notation", "graines",
                                   "synapses_traversees", "retenues", "intermediaires"])

    def test_quarantaine_cherchable_sans_effet_sur_les_synapses(self):
        t = neocortex.solliciter(NOTES, "idées de logo", SYN, M, "Atelier")
        self.assertIn(7, [x["id"] for x in t["notation"]])
        self.assertFalse(any(7 in (s["de"], s["vers"]) for s in t["synapses_traversees"]))
        self.assertNotIn(7, t["graines"])

    def test_formule_de_la_nuit(self):
        s = [{"id": 1, "a": 1, "b": 2, "poids": 0.5, "epinglee": False, "archivee": False},
             {"id": 2, "a": 2, "b": 1, "poids": 0.5, "epinglee": False, "archivee": False},
             {"id": 3, "a": 3, "b": 4, "poids": 0.051, "epinglee": False, "archivee": False},
             {"id": 4, "a": 4, "b": 5, "poids": 0.051, "epinglee": True, "archivee": False},
             {"id": 5, "a": 1, "b": 2, "poids": 0.95, "epinglee": False, "archivee": False}]
        apres, bilan = neocortex.nuit(s, [[1, 2]], {}, {"amygdale": False})
        self.assertAlmostEqual(apres[0]["poids"], 0.98 * 0.5 + 0.10)
        self.assertAlmostEqual(apres[1]["poids"], 0.98 * 0.5 + 0.10)      # deux sens
        self.assertTrue(apres[2]["archivee"])                               # 0,051 × 0,98 < 0,05
        self.assertFalse(apres[3]["archivee"])
        self.assertEqual(apres[3]["poids"], 0.051)                          # épinglée : ne s'estompe jamais
        self.assertEqual(apres[4]["poids"], 1.0)                            # plafond
        un_sens, _ = neocortex.nuit(s, [[1, 2]], {}, {"amygdale": False, "deux_sens": False})
        self.assertAlmostEqual(un_sens[1]["poids"], 0.98 * 0.5)
        sans_pin, _ = neocortex.nuit(s, [], {}, {"amygdale": False, "epinglage": False})
        self.assertTrue(sans_pin[3]["archivee"])
        self.assertEqual(bilan["archivees"], [3])

    def test_amygdale_ralentit_l_oubli(self):
        s = [{"id": 1, "a": 1, "b": 2, "poids": 0.5, "epinglee": False, "archivee": False}]
        avec, _ = neocortex.nuit(s, [], {1: 1.0})
        sans, _ = neocortex.nuit(s, [], {1: 1.0}, {"amygdale": False})
        self.assertAlmostEqual(avec[0]["poids"], 0.5 * (1 - 0.02 * 0.5))
        self.assertAlmostEqual(sans[0]["poids"], 0.5 * 0.98)


class TestAmygdaleThalamus(unittest.TestCase):

    def test_importance(self):
        cal = amygdale.importance(NOTES[3], AUJOURD_HUI)          # « Urgent : relancer le fournisseur »
        self.assertGreater(cal["facteurs"]["urgence"], 0)
        four = amygdale.importance(NOTES[2], AUJOURD_HUI)         # échéance demain
        self.assertEqual(four["facteurs"]["echeance"], 1.0)
        self.assertEqual(amygdale.importance(NOTES[0], AUJOURD_HUI)["score"], 0.8)   # marquage de Kayd
        self.assertEqual(amygdale.importance(NOTES[3], AUJOURD_HUI, r={"amygdale": False})["score"], 0.0)
        self.assertEqual(amygdale.top(NOTES, AUJOURD_HUI, 1)[0]["id"], 1)

    def test_thalamus(self):
        atelier = [n for n in NOTES if n["projet"] == "Atelier"]
        v = [thalamus.verdict(e, atelier, M)["verdict"] for e in croises.ELEMENTS]
        self.assertEqual(v, ["ignorer", "quarantaine", "ignorer", "transmettre", "transmettre", "ignorer"])
        self.assertEqual(thalamus.verdict(croises.ELEMENTS[4], atelier, M, {"severite_thalamus": 1.0})["verdict"],
                         "archiver")
        with self.assertRaises(ValueError):
            sensoriel.element("pigeon", "x", "y")


class TestMemoire(unittest.TestCase):

    def test_capacite_et_oubli_rapide(self):
        e = memoire.vide({"memoire_capacite": 3})
        for c in "abcd":
            e, sortis = memoire.retenir(e, c, c)
        self.assertEqual([x["cle"] for x in e["elements"]], ["b", "c", "d"])
        for _ in range(5):
            e, oublies = memoire.tour(e)
        self.assertEqual(e["elements"], [])                 # 0,7^5 < 0,2 : tout est oublié
        conv = [("retenir", c) for c in "abcdefg"] + [("rappeler", "a"), ("rappeler", "g")]
        self.assertLess(memoire.simuler(conv, 3)["taux"], memoire.simuler(conv, 9)["taux"] + 1e-9)
        self.assertEqual(memoire.simuler(conv, 9)["reussis"], 1)       # « a » est déjà oublié, « g » non


class TestGanglions(unittest.TestCase):

    def fiche(self, **k):
        return dict({"demande": "x", "projet": "A", "type": "resume", "difficulte": 3, "sensible": False,
                     "contexte_jetons": 1000}, **k)

    def test_sensible_jamais_hors_machine(self):
        c = ganglions.choisir(self.fiche(sensible=True, difficulte=5), {})
        self.assertIsNone(c["niveau"])
        self.assertIn("sensible", c["refus"][5])
        self.assertEqual(ganglions.choisir(self.fiche(sensible=True, difficulte=4), {"nuit": True})["niveau"], 4)

    def test_budget_bloquant_et_paliers(self):
        grosse = self.fiche(difficulte=6, contexte_jetons=80000)
        self.assertEqual(ganglions.choisir(grosse, {"api_eur": 9.0})["niveau"], 6)
        self.assertIsNone(ganglions.choisir(grosse, {"api_eur": 10.0})["niveau"])
        b, alerte = ganglions.depense({"api_eur": 7.9}, 6, 10000)
        self.assertEqual(alerte, 80)
        self.assertEqual(ganglions.palier(1.0), 100)

    def test_abonnement_coupures(self):
        f = self.fiche(difficulte=4)
        self.assertEqual(ganglions.choisir(f, {"abonnement": 0.07})["niveau"], 5)        # 47 %
        self.assertIsNone(ganglions.choisir(f, {"abonnement": 0.13})["niveau"])           # 87 % : tâche difficile seulement
        self.assertEqual(ganglions.choisir(self.fiche(difficulte=5), {"abonnement": 0.13})["niveau"], 5)
        self.assertIsNone(ganglions.choisir(self.fiche(difficulte=5), {"abonnement": 0.15})["niveau"])

    def test_escalade_une_fois_et_apprentissage(self):
        c = ganglions.choisir(self.fiche(), {})
        self.assertEqual((c["niveau"], ganglions.escalader(c)), (3, 5))
        scores = {}
        for _ in range(4):
            scores = ganglions.apprendre(scores, "resume", 3, False)
            scores = ganglions.apprendre(scores, "resume", 5, True)
        self.assertEqual(ganglions.choisir(self.fiche(), {}, scores)["niveau"], 5)
        self.assertEqual(ganglions.choisir(self.fiche(), {}, scores, {"apprentissage_routeur": False})["niveau"], 3)


class TestPrefrontal(unittest.TestCase):

    def test_garde_quatre_niveaux(self):
        humain = {"acteur": "agent:x", "geste": "modifier", "zone": "coffre", "origine_note": "humain"}
        jarvis = {"acteur": "agent:x", "geste": "creer", "zone": "_jarvis", "origine_note": None}
        ailleurs = {"acteur": "agent:x", "geste": "creer", "zone": "coffre", "origine_note": None}
        attendu = {1: ("proposer", "proposer"), 2: ("ecrire", "proposer"), 3: ("ecrire", "ecrire"),
                   4: ("ecrire_revue", "proposer")}
        for n, (dj, da) in attendu.items():
            self.assertEqual(prefrontal.garde(humain, {"autonomie": n})["decision"], "proposer")   # toujours
            self.assertEqual(prefrontal.garde(jarvis, {"autonomie": n})["decision"], dj, n)
            self.assertEqual(prefrontal.garde(ailleurs, {"autonomie": n})["decision"], da, n)
        self.assertEqual(prefrontal.garde(jarvis, {"autonomie": 3}, 0)["decision"], "proposer")  # quota épuisé

    def test_fiche_et_contrat(self):
        f = prefrontal.fiche("Compare les deux fournisseurs", "Atelier")
        self.assertEqual((f["type"], f["difficulte"]), ("comparer", 3))
        c = prefrontal.contrat(f, 3, [1])
        self.assertEqual(set(c), {"quoi", "pourquoi", "ou", "comment", "fin", "apres"})


class TestCerveletHippocampeReve(unittest.TestCase):

    def test_routine_apres_trois_reussites(self):
        h = [{"action": "trier", "reussi": True}] * 3
        self.assertEqual(len(cervelet.routines(h)), 1)
        self.assertEqual(cervelet.routines(h, deja=("trier",)), [])
        self.assertEqual(cervelet.routines(h[:2]), [])

    def test_hippocampe(self):
        self.assertEqual(hippocampe.recentes(NOTES, AUJOURD_HUI), [3, 4])
        self.assertEqual(hippocampe.rejeu(NOTES, SYN, AUJOURD_HUI, {"rejeu_renforce": False}), [])
        self.assertEqual(len(hippocampe.consolider([{"cle": "a", "rappels": 3}])), 1)

    def test_reve(self):
        self.assertEqual([reve.moment(h) for h in ("00:00", "05:44", "05:45", "06:00")],
                         ["nuit", "nuit", "reveil", "veille"])
        r = reve.nuit_complete(NOTES, SYN, M, AUJOURD_HUI)
        idees = r["compte_rendu"]["reveil"]["idees"]
        self.assertLessEqual(len({i["projet"] for i in idees}), 2)
        self.assertEqual(len(idees), len({i["projet"] for i in idees}))      # une par projet
        sources = {s for i in idees for s in i["sources"]}
        self.assertFalse(sources & {6, 7})                                    # ni sensible, ni quarantaine
        une = reve.nuit_complete(NOTES, SYN, M, AUJOURD_HUI, r={"une_idee_par_projet": False})
        self.assertLessEqual(len(une["compte_rendu"]["reveil"]["idees"]), 1)
        cands = reve.candidates(NOTES, SYN, neocortex.vecteurs(NOTES, M), {}, "Atelier", AUJOURD_HUI)
        rejet = [{"projet": "Atelier", "a": cands[0]["a"], "b": cands[0]["b"], "raison": "pas maintenant"}]
        apres = reve.candidates(NOTES, SYN, neocortex.vecteurs(NOTES, M), {}, "Atelier", AUJOURD_HUI, rejet)
        self.assertAlmostEqual(apres[0]["score"], cands[0]["score"] - 0.5)
        self.assertEqual(apres[0]["raison_penalite"], "pas maintenant")
