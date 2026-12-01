import json
import unittest
from pathlib import Path

from projets.revisions.seances import seance

C = json.loads((Path(__file__).resolve().parents[3] / "demo/projets/revisions/donnees/revisions/coffre.json").read_text(encoding="utf-8"))["fichiers"]
CHAPITRES = [("Mathématiques", "Second degré"), ("NSI", "Listes et boucles"), ("Enseignement scientifique", "bilan radiatif"),
             ("Anglais", "present perfect"), ("Histoire-Géographie", "Révolution française"), ("Français", "le roman et le récit")]


def demande(mat, chap, ctrl=None):
    return seance.construire_demande(chap, "01/12/2026", ctrl, seance.chapitres_existants(C, mat))


class TestDemande(unittest.TestCase):
    def test_activation_stricte(self):
        self.assertTrue(seance.est_demande("je veux REVISER : x"))
        self.assertTrue(seance.est_demande("Je veux réviser le second degré"))
        self.assertFalse(seance.est_demande("Peux-tu m'aider à réviser ?"))
        self.assertEqual(seance.preparer("Bonjour", "NSI", C)["statut"], "conversation")

    def test_lire_et_construire(self):
        m = seance.construire_demande("Second degré", "01/12/2026", {"date": "04/12/2026", "type": "devoir surveillé"}, ["13 │ 10 - Dérivation"])
        self.assertEqual(m, "Je veux réviser : Second degré | Date : 01/12/2026 | Contrôle 04/12/2026 : devoir surveillé | Chapitres existants : [[13 │ 10 - Dérivation]]")
        d = seance.analyser_demande(m)
        self.assertEqual((d["chapitre"], d["date"], d["controle"], d["existants"]),
                         ("Second degré", "01/12/2026", {"date": "04/12/2026", "type": "devoir surveillé"}, ["13 │ 10 - Dérivation"]))
        sans_type = seance.construire_demande("x", "01/12/2026", {"date": "04/12/2026", "type": None})
        self.assertNotIn(":", sans_type.split("Contrôle")[1])          # type omis, jamais inventé

    def test_matieres_rapprochees_sans_doublon(self):
        dossiers = ["Mathématiques", "NSI", "Enseignement scientifique", "Anglais", "Histoire-Géographie", "Français"]
        for nom, attendu in [("MATHEMATIQUES", "Mathématiques"), ("Maths", "Mathématiques"), ("NUMERIQUE SC.INFORM.", "NSI"),
                             ("ENSEIGN.SCIENTIFIQUE", "Enseignement scientifique"), ("ANGLAIS LV1", "Anglais"),
                             ("HISTOIRE-GEOGRAPHIE", "Histoire-Géographie"), ("FRANCAIS", "Français")]:
            self.assertEqual(seance.rapprocher_matiere(nom, dossiers)[0], attendu, nom)
        self.assertIsNone(seance.rapprocher_matiere("PHILOSOPHIE", dossiers)[0])     # nouvelle matière : ⚠ à valider
        self.assertEqual({seance.famille(d) for d in dossiers}, {"maths", "nsi", "sciences", "langues", "hgses", "francais"})


class TestSeance(unittest.TestCase):
    def test_six_familles_valides_du_premier_coup_couverture_100(self):
        for mat, chap in CHAPITRES:
            r = seance.preparer(demande(mat, chap, {"date": "04/12/2026", "type": "devoir"}), mat, C)
            self.assertEqual(r["statut"], "ok", (mat, r.get("erreurs")))
            self.assertTrue(r["premier_coup"], mat)
            self.assertEqual(r["couverture"]["taux"], 1.0, mat)
            self.assertNotIn("````", r["note"])
            self.assertTrue(r["note"].startswith("---\ndate: 01/12/2026\n"))
            self.assertEqual(len(r["cartes"]), 8)
            for x in r["tracabilite"]:                                   # la traçabilité est à part, pas dans la note
                self.assertNotIn(x["source"], r["note"])

    def test_liens_seulement_vers_chapitres_existants(self):
        r = seance.preparer(demande("Anglais", "present perfect"), "Anglais", C)
        import re
        cibles = [c for c in re.findall(r"\[\[([^\]]+)\]\]", r["note"]) if seance.TITRE_CHAPITRE.match(c)]
        self.assertTrue(cibles and set(cibles) <= set(seance.chapitres_existants(C, "Anglais")))
        self.assertIn("[[already]] : déjà", r["note"])                   # vocabulaire avec traduction

    def test_chapitre_introuvable(self):
        r = seance.preparer(demande("Mathématiques", "la photosynthèse"), "Mathématiques", C)
        self.assertEqual(r["statut"], "introuvable")
        self.assertIn("il te manque le cours", r["message"])

    def test_defauts_regeneres_section_par_section(self):
        for defaut, section in [("quiz_7", "quiz"), ("lien_inexistant", "liens"), ("callout_sans_chevron", "cours"),
                                ("titre_deux_points", "entete"), ("bareme_19", "exercices"), ("citation", "fiche")]:
            r = seance.preparer(demande("Mathématiques", "Second degré"), "Mathématiques", C, defauts=(defaut,))
            self.assertEqual(r["statut"], "ok", defaut)
            self.assertEqual([x["section"] for x in r["regenerations"]], [section], defaut)

    def test_refus_si_echec_persistant(self):
        r = seance.preparer(demande("Mathématiques", "Second degré"), "Mathématiques", C, defauts=("quiz_7",), max_regenerations=0)
        self.assertEqual(r["statut"], "refusee")
        self.assertNotIn("note", r)

    def test_couverture_incomplete_regeneree_ou_refusee(self):
        r = seance.preparer(demande("Mathématiques", "Second degré"), "Mathématiques", C, defauts=("omission",))
        self.assertEqual((r["statut"], r["couverture"]["taux"]), ("ok", 1.0))
        self.assertIn("couverture incomplète", r["regenerations"][0]["erreurs"][-1])
        r = seance.preparer(demande("Mathématiques", "Second degré"), "Mathématiques", C, defauts=("omission",), max_regenerations=0)
        self.assertEqual(r["statut"], "refusee")
        r = seance.preparer(demande("Mathématiques", "Second degré"), "Mathématiques", C, defauts=("omission",),
                            r={"refuser_si_couverture_incomplete": False})
        self.assertLess(r["couverture"]["taux"], 1.0)
        self.assertEqual(r["couverture"]["manquants"][0]["type"], "exemple")
        self.assertIn("statut: à relire", r["note"])                     # réglage : garder, à relire

    def test_gabarit_complet_et_sources_citees(self):
        r = seance.preparer(demande("Enseignement scientifique", "bilan radiatif"), "Enseignement scientifique", C)
        for h in seance.EN_TETES_COMPLETS:
            self.assertIn(h, r["note"])
        self.assertIn("- [[bilan radiatif]]", r["note"])
        self.assertTrue(r["fichier"].startswith("Enseignement scientifique/Seances/"))
        r = seance.preparer(demande("Mathématiques", "Second degré"), "Mathématiques", C, defauts=("sans_sources",), max_regenerations=0)
        self.assertEqual(r["statut"], "refusee")
        self.assertIn("aucune source", " ".join(r["erreurs"]["suites"]))

    def test_cours_et_seances_dans_leurs_dossiers(self):
        f = [{"chemin": "Maths/Cours/second degre.md", "texte": "# Second degré\n\nDiscriminant : le nombre b² − 4ac.\n"},
             {"chemin": "Maths/Seances/24 │ 11 - Second degré.md", "texte": "x"}, {"chemin": "Maths/Sources/x.md", "texte": "Second degré"}]
        self.assertEqual([s["fichier"] for s in seance.trouver_sources("Second degré", "Maths", f)[0]], ["second degre.md"])
        self.assertEqual(seance.chapitres_existants(f, "Maths"), ["24 │ 11 - Second degré"])

    def test_icloud_marqueur_et_conflit_jamais_lus(self):
        r = seance.preparer(demande("Français", "le roman et le récit"), "Français", C)
        self.assertNotIn("roman recit 2.md", r["sources"])
        self.assertTrue(any(i["type"] == "icloud" and "conflit" in i["texte"] for i in r["incertitudes"]))
        r = seance.preparer(demande("Mathématiques", "Second degré"), "Mathématiques", C)
        self.assertTrue(any("pas encore téléchargé" in i["texte"] for i in r["incertitudes"]))

    def test_corrige_maths_verifie_par_le_calcul(self):
        r = seance.preparer(demande("Mathématiques", "Second degré"), "Mathématiques", C)
        self.assertTrue(r["verifications"][0]["verifie"])
        r = seance.preparer(demande("Enseignement scientifique", "bilan radiatif"), "Enseignement scientifique", C)
        self.assertIn("238,175", r["note"])                               # 1361 × (1 − 0,3) / 4, calculé exactement
        self.assertEqual(seance.evaluer("S × (1 − A) / 4", {"S": "1361", "A": "0,3"}), seance.Fraction(9527, 40))


if __name__ == "__main__":
    unittest.main()
