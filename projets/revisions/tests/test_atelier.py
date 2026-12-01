"""L'Atelier (remplace NotebookLM) sur le faux coffre FICTIF : règle d'or, citations, mesures avant/après."""

import json
import unittest
from pathlib import Path

from projets.revisions.atelier import atelier as A
from noyau.regions import langage as L

FICHIERS = json.loads((Path(__file__).resolve().parents[3] / "demo/projets/revisions/donnees/revisions/coffre.json").read_text(encoding="utf-8"))["fichiers"]


class Atelier(unittest.TestCase):
    def setUp(self):
        self.ps = A.passages(FICHIERS)

    def test_regle_d_or_toujours_une_citation(self):
        for q, _ in A.QUESTIONS_CONNUES:
            r = A.repondre(q, self.ps)
            self.assertEqual(r["statut"], "reponse", q)
            self.assertTrue(all(x["citation"] for x in r["reponse"]))
        for q in A.HORS_COURS:
            r = A.repondre(q, self.ps)
            self.assertEqual(r["statut"], "hors_sources", q)
            self.assertNotIn("reponse", r)
            self.assertIn("pas dans tes sources", r["message"])

    def test_page_et_minute(self):
        r = A.repondre("Qu'est-ce que le discriminant ?", self.ps)
        self.assertIn("Mathématiques/Sources/fiche second degre - transcription.md, page 1", [x["citation"] for x in r["reponse"]])
        self.assertNotIn("^p", " ".join(x["texte"] for x in r["reponse"]))
        r = A.repondre("Quand utilise-t-on since ?", self.ps)
        self.assertIn("Anglais/Sources/podcast present perfect - transcription.md, à 00:01:30", [x["citation"] for x in r["reponse"]])
        self.assertTrue(r["avertissement"])                       # le podcast est « à relire »

    def test_non_valide_pese_moins(self):
        p = [x for x in self.ps if "podcast" in x["fichier"]]
        self.assertTrue(all(x["poids"] == 0.8 and x["a_relire"] for x in p))
        sans = A.passages(FICHIERS, r={"atelier_poids_non_valide": False})
        self.assertTrue(all(x["poids"] == (0.85 if x["derive"] else 1.0) for x in sans))

    def test_notes_de_seance_derivees_citent_l_original(self):
        from projets.revisions.seances import seance
        fichiers = list(FICHIERS)
        for mat, chap in [("Mathématiques", "Second degré"), ("Enseignement scientifique", "bilan radiatif"), ("Anglais", "present perfect"),
                          ("Histoire-Géographie", "Révolution française"), ("NSI", "Listes et boucles"), ("Français", "le roman et le récit")]:
            r = seance.preparer(seance.construire_demande(chap, "01/12/2026", None, seance.chapitres_existants(fichiers, mat)), mat, fichiers)
            fichiers.append({"chemin": r["fichier"], "texte": r["note"]})
        ps = A.passages(fichiers)
        self.assertFalse(any(p["derive"] and p["partie"].startswith(("1. Quiz", "3. Exercices")) for p in ps))
        m = A.mesurer(ps)
        self.assertEqual((m["justes"], m["refus"]), (10, 5))

    def test_marqueur_et_conflit_exclus_recherche_limitee(self):
        fichiers = {x["fichier"] for x in self.ps}
        self.assertNotIn("Mathématiques/Géométrie repérée.md", fichiers)
        self.assertNotIn("Français/roman recit 2.md", fichiers)
        self.assertTrue(all(x["matiere"] == "Anglais" for x in A.passages(FICHIERS, "Anglais")))
        self.assertEqual(A.repondre("Qu'est-ce que le discriminant ?", A.passages(FICHIERS, "Anglais"))["statut"], "hors_sources")

    def test_mesure_avant_apres(self):
        apres, avant = A.mesurer(self.ps), A.mesurer(self.ps, A.AVANT)
        self.assertEqual((apres["justes"], apres["refus"]), (10, 5))
        self.assertLess(avant["justes"] + avant["refus"], apres["justes"] + apres["refus"])

    def test_outils_du_chapitre(self):
        r = A.resume("La Révolution française", self.ps, "Histoire-Géographie")
        self.assertEqual([x["partie"] for x in r["parties"]], ["1789, l'année des ruptures", "La fin de la monarchie"])
        self.assertTrue(all(p["citation"] for x in r["parties"] for p in x["phrases"]))
        f = A.frise("La Révolution française", self.ps, "Histoire-Géographie")
        self.assertEqual([x["annee"] for x in f], sorted(x["annee"] for x in f))
        self.assertIn(1792, [x["annee"] for x in f])
        g = A.glossaire("present perfect", self.ps, "Anglais")
        self.assertIn("already", [x["terme"] for x in g])
        self.assertEqual(len(A.quiz("Second degré", self.ps, "Mathématiques")), 8)
        self.assertTrue(A.carte_mentale("Second degré", self.ps, "Mathématiques")["mermaid"].startswith("mindmap\n  root((Second degré))"))
        c = A.comparer("Second degré", "Fonctions de référence", self.ps, "Mathématiques")
        self.assertIn("Discriminant", c["propres_a"])

    def test_dix_ans_sans_mot_invente(self):
        modele = set(L.mots("c'est par exemple attention"))
        for nom, m in (("Second degré", "Mathématiques"), ("La Révolution française", "Histoire-Géographie"), ("bilan radiatif", "Enseignement scientifique")):
            source = set(w for p in A.chapitre(nom, self.ps, m) for w in p["mots"])
            for ph in A.dix_ans(nom, self.ps, m)["phrases"]:
                self.assertTrue(set(L.mots(ph["texte"])) <= source | modele, ph)
                self.assertTrue(ph["citation"])

    def test_audio_desactive_par_defaut(self):
        self.assertFalse(A.script_audio("Second degré", self.ps)["actif"])
        self.assertTrue(A.script_audio("Second degré", self.ps, r={"atelier_audio": True})["local"])

    def test_tableau_notebooklm(self):
        self.assertGreaterEqual(len(A.COMPARAISON), 10)
        self.assertTrue(all(len(x) == 3 for x in A.COMPARAISON))


if __name__ == "__main__":
    unittest.main()
