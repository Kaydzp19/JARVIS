"""L'agent Réviseur (B1 à B6) sur les 4 documents FICTIFS à vérité connue du dépôt."""

import json
import unittest
from pathlib import Path

from projets.revisions.reviseur import depot_moteur as DM
from projets.revisions.reviseur import reviseur as RV

FIX = Path(__file__).resolve().parents[3] / "demo" / "projets" / "revisions" / "donnees" / "depot"
NOMS = ["cours-photosynthese.pdf", "cours-photosynthese-enregistrement.m4a", "capture-schema-chloroplaste.png", "photo-cahier-p1.jpg"]
MATIERES = {"Biologie": ["photosynthèse", "chloroplaste", "cellule", "lumière"], "Histoire": ["guerre", "révolution", "roi"],
            "Anglais": ["the", "present", "perfect"]}
CHAPITRES = {"Biologie": ["La photosynthèse", "La respiration cellulaire"]}


def documents():
    dico = json.loads((FIX / "dictionnaire_exemple.json").read_text(encoding="utf-8"))
    res, autres = [], []
    for n in NOMS:
        doc = json.loads((FIX / f"{n}.json").read_text(encoding="utf-8"))
        lec = DM.lire_document(doc, DM.contexte_lecture(doc, ["La photosynthèse"], autres, dico), {}, False, True)
        autres.append(DM.texte_lu(lec))
        res.append({"nom": doc["nom"], "segs": DM.transcrire(doc, lec)})
    return res


class B1File(unittest.TestCase):
    def test_trois_voies_et_doublon(self):
        a = RV.entree("Biologie/00_Depot/photo-cahier-p1.jpg", "a" * 64, "matiere", "2026-12-01T18:00")
        b = RV.entree("depot/cours.pdf", "b" * 64, "general", "2026-12-01T18:05")
        c = RV.entree("capture d'écran.png", "c" * 64, "page", "2026-12-01T18:06")
        self.assertEqual((a["matiere"], a["type"], b["type"], c["type"]), ("Biologie", "photo", "pdf", "capture"))
        f, ok = RV.ajouter([], a)
        f, ok2 = RV.ajouter(f, b)
        f, ok3 = RV.ajouter(f, dict(a, chemin="ailleurs.jpg"))        # même empreinte : jamais deux fois
        self.assertEqual((ok, ok2, ok3, len(f)), (True, True, False, 2))
        with self.assertRaises(ValueError):
            RV.entree("x.pdf", "d" * 64, "mail", "2026-12-01T18:00")
        self.assertEqual(RV.type_de("cours.pptx"), "diaporama")
        self.assertEqual(RV.type_de("devoir.docx"), "word")


class B2Nuit(unittest.TestCase):
    def test_la_nuit_un_a_la_fois_et_sur_demande(self):
        f = [RV.entree(f"{n}", h * 64, "general", t) for n, h, t in
             [("b.pdf", "b", "2026-12-01T18:05"), ("a.pdf", "a", "2026-12-01T18:00"), ("c.pdf", "c", "2026-12-01T19:00")]]
        self.assertEqual(RV.a_traiter(f, "2026-12-01T20:00"), [])                       # le soir : rien
        self.assertEqual(RV.a_traiter(f, "2026-12-02T01:30"), ["aaaaaaaaaaaa"])         # la nuit : le plus ancien, seul
        self.assertEqual(RV.a_traiter(f, "2026-12-01T20:00", force=True), ["aaaaaaaaaaaa"])   # « Traiter maintenant »
        self.assertEqual(RV.a_traiter(f, "2026-12-02T05:45"), [])                       # fin stricte de la fenêtre
        f = RV.passer(f, "aaaaaaaaaaaa", "traite", "2026-12-02T01:40")
        self.assertEqual(RV.a_traiter(f, "2026-12-02T02:00"), ["bbbbbbbbbbbb"])
        self.assertEqual(f[1]["historique"], [{"quand": "2026-12-02T01:40", "statut": "traite"}])


class B3B4B5B6(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.docs = documents()

    def test_b3_transcription_fidele_et_langue(self):
        f = RV.fidelite(self.docs[3]["segs"])
        self.assertGreater(f["a_verifier"], 0)                          # l'illisible reste signalé, jamais deviné
        self.assertEqual(f["langue"], "fr")
        self.assertEqual(RV.langue("The present perfect is used with have and the past participle."), "en")
        self.assertTrue(any("⚠[" in s["texte"] for s in self.docs[3]["segs"]))

    def test_b4_classement_et_a_classer(self):
        e = RV.entree("depot/cours-photosynthese.pdf", "e" * 64, "general", "2026-12-01T18:00")
        c = RV.classer(e, " ".join(s["brut"] for s in self.docs[0]["segs"]), MATIERES, CHAPITRES)
        self.assertEqual((c["matiere"], c["chapitre"], c["a_classer"]), ("Biologie", "La photosynthèse", False))
        flou = RV.classer(RV.entree("notes.txt", "f" * 64, "general", "2026-12-01T18:00"), "quelques mots sans indice", MATIERES, CHAPITRES)
        self.assertEqual((flou["dossier"], flou["a_classer"]), ("À classer/", True))   # le doute ne bloque rien

    def test_b5_une_note_par_chapitre_zero_perte(self):
        note = RV.restructurer_chapitre("Biologie", "La photosynthèse", self.docs)
        self.assertEqual(note["fichiers"], sorted(NOMS))
        self.assertEqual(RV.couverture_chapitre(self.docs, note)["taux"], 1.0)
        self.assertLessEqual(len(note["fiche"]), 15)
        self.assertTrue(note["glossaire"] and note["questions"] and note["carte_mentale"]["branches"])
        self.assertTrue(all("#" in x["source"] for v in note["sections"].values() for x in v))   # tout est cité
        md = RV.md_chapitre(note)
        for morceau in ("> [!info] Définitions", "## Fiche (une page)", "mindmap", "## Questions"):
            self.assertIn(morceau, md)

    def test_b6_validation_moyen(self):
        propre = [dict(s, incertitudes=[], confiance=0.85) for s in self.docs[0]["segs"]]
        self.assertEqual(RV.validation(propre)["statut"], "validée")
        bas = [dict(s, incertitudes=[]) for s in propre]
        bas[0] = dict(bas[0], confiance=0.55)
        self.assertEqual(RV.validation(bas)["statut"], "à relire")                      # un passage < 0,60
        self.assertEqual(RV.validation(propre, {"reviseur_validation": "strict"})["statut"], "à relire")
        v = RV.validation(self.docs[3]["segs"])
        self.assertEqual(v["statut"], "à relire")
        self.assertIn("passage(s) à vérifier", v["raisons"][0])
        rel = RV.a_relire(self.docs)
        self.assertEqual(rel, sorted(rel, key=lambda x: (x["confiance"], x["fichier"], x["segment"], x["mot"])))


class Agent(unittest.TestCase):
    """B1 + B2 sur disque : trois voies, file persistée, la nuit un à la fois, « Traiter maintenant », zéro écriture directe."""

    def test_trois_voies_nuit_et_traiter_maintenant(self):
        import shutil
        import tempfile

        from noyau import extracteurs
        from projets.revisions.reviseur.agent import Reviseur
        with tempfile.TemporaryDirectory() as d:
            d = Path(d)
            (d / "coffre" / "Biologie" / "00_Depot").mkdir(parents=True)
            (d / "general").mkdir()
            (d / "donnees" / "page").mkdir(parents=True)
            shutil.copy(FIX / "photo-cahier-p1.jpg.json", d / "coffre" / "Biologie" / "00_Depot" / "photo-cahier-p1.jpg")
            shutil.copy(FIX / "cours-photosynthese.pdf.json", d / "general" / "cours-photosynthese.pdf")
            shutil.copy(FIX / "capture-schema-chloroplaste.png.json", d / "donnees" / "page" / "capture-schema-chloroplaste.png")
            originaux = {f: f.read_bytes() for f in d.rglob("*") if f.is_file()}
            ecrits = {}
            rv = Reviseur(d / "donnees", d / "coffre", d / "general", extracteurs.extraire,
                          lambda chemin, contenu, raison: ecrits.__setitem__(chemin, contenu), MATIERES, CHAPITRES)
            self.assertEqual(rv.tour("2026-12-01T20:00"), [])                         # le soir : la file attend
            self.assertEqual(sorted(e["voie"] for e in rv.file()), ["general", "matiere", "page"])
            self.assertEqual(len(rv.tour("2026-12-02T01:00")), 1)                     # la nuit : un seul à la fois
            self.assertEqual(len(rv.tour("2026-12-01T21:00", force=True)), 1)         # « Traiter maintenant »
            rv.tour("2026-12-02T02:00")
            statuts = {e["nom"]: e["statut"] for e in rv.file()}
            self.assertNotIn("en_attente", statuts.values())
            self.assertEqual(statuts["photo-cahier-p1.jpg"], "a_relire")             # il reste des passages à vérifier
            self.assertIn("Biologie/La photosynthèse/La photosynthèse.md", ecrits)   # UNE note pour le chapitre
            self.assertEqual(len([c for c in ecrits if "/Transcriptions/" in c]), 3)  # une transcription par fichier
            self.assertEqual(rv.tour("2026-12-02T03:00"), [])                         # rien n'est traité deux fois
            self.assertEqual({f: f.read_bytes() for f in originaux}, originaux)      # originaux intacts
            self.assertTrue(str(rv.donnees).startswith(str(d / "donnees")))


if __name__ == "__main__":
    unittest.main()
