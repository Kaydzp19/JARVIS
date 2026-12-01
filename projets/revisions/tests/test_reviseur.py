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

            # B9 · séance depuis les sources : elle coexiste avec la note du chapitre, autre nom
            s = rv.seance("Biologie", "La photosynthèse", "2026-12-02")
            self.assertEqual((s["quiz"], s["exercices_min"]), (10, 50))
            self.assertIn("Biologie/La photosynthèse/Séances/2026-12-02 La photosynthèse (depuis les sources).md", ecrits)
            self.assertIn("Biologie/La photosynthèse/La photosynthèse.md", ecrits)

            # B7 · compression : rien avant 30 jours, jamais s'il reste un passage à vérifier, copie de sécurité vérifiée
            def compresseur(src, dst):
                dst.write_bytes(src.read_bytes()[: len(src.read_bytes()) // 2])
                return {"taille": dst.stat().st_size, "type": "pdf" if src.suffix == ".pdf" else "capture" if "capture" in src.name else "photo",
                        "dimensions": [10, 10], "dimensions_source": [10, 10]}
            self.assertEqual(rv.compresser("2026-12-10T03:00", compresseur), [])
            bilan = rv.compresser("2027-01-15T03:00", compresseur)
            self.assertNotIn("photo-cahier-p1.jpg", [b["nom"] for b in bilan])            # passages à vérifier : jamais
            self.assertNotIn("cours-photosynthese.pdf", [b["nom"] for b in bilan])        # PDF : pas par défaut
            self.assertTrue(any((rv.donnees / "originaux").glob("*")) or bilan == [])

    def test_b7_compresseur_en_panne_rien_ne_change(self):
        import tempfile

        from projets.revisions.reviseur.agent import Reviseur
        with tempfile.TemporaryDirectory() as d:
            d = Path(d)
            f = d / "page" / "capture.png"
            f.parent.mkdir(parents=True)
            f.write_bytes(b"x" * 1000)
            rv = Reviseur(d, ecrire=lambda *a: None)
            e = RV.entree("capture.png", "c" * 64, "page", "2026-11-01T18:00")
            e = dict(e, absolu=str(f), empreinte=__import__("hashlib").sha256(f.read_bytes()).hexdigest())
            rv._sauver(RV.passer([e], e["id"], "traite", "2026-11-01T19:00"))

            def panne(src, dst):
                dst.write_bytes(b"moitie")
                raise OSError("compresseur absent")
            self.assertEqual(rv.compresser("2026-12-15T03:00", panne)[0]["etat"], "gardé tel quel")
            self.assertEqual(f.read_bytes(), b"x" * 1000)                                  # original intact
            self.assertFalse(any(x.name.endswith(".compresse") for x in f.parent.iterdir()))
            rv.garder(e["id"])
            self.assertEqual(rv.compresser("2026-12-15T03:00", panne), [])                # « garder » : jamais compressé


class B7Reussite(unittest.TestCase):
    def test_compression_verifiee_avec_copie_de_securite(self):
        import hashlib
        import tempfile

        from projets.revisions.reviseur.agent import Reviseur
        with tempfile.TemporaryDirectory() as d:
            d = Path(d)
            f = d / "page" / "photo.jpg"
            f.parent.mkdir(parents=True)
            f.write_bytes(b"y" * 1000)
            rv = Reviseur(d, ecrire=lambda *a: None)
            e = dict(RV.entree("photo.jpg", hashlib.sha256(f.read_bytes()).hexdigest(), "page", "2026-11-01T18:00"), absolu=str(f))
            rv._sauver(RV.passer([e], e["id"], "traite", "2026-11-01T19:00"))

            def moitie(src, dst):
                dst.write_bytes(src.read_bytes()[:500])
                return {"taille": 500, "type": "photo", "dimensions": [4, 3], "dimensions_source": [4, 3]}
            b = rv.compresser("2026-12-15T03:00", moitie)
            self.assertEqual((b[0]["etat"], b[0]["gain"]), ("compressé", 0.5))
            self.assertEqual(f.stat().st_size, 500)
            self.assertEqual((d / "originaux" / f"{e['id']}.jpg").read_bytes(), b"y" * 1000)   # l'original est gardé hors iCloud
            self.assertEqual(rv.compresser("2026-12-16T03:00", moitie), [])                     # jamais deux fois


class B7B8B9Purs(unittest.TestCase):
    def test_nommage_reglable(self):
        self.assertEqual(RV.nommer("cours", {"chapitre": "La photosynthèse"}), "La photosynthèse")
        self.assertEqual(RV.nommer("cours", {"chapitre": "Dérivation", "numero": "03"}, {"nommage_notes": "numerote"}), "03 │ Dérivation — Cours")
        self.assertEqual(RV.nommer("transcription", {"fichier": "a:b.jpg"}), "Transcriptions/a-b")          # caractères interdits
        self.assertEqual(RV.nommer("cours", {"chapitre": "X", "matiere": "M"}, {"nommage_modeles": {"cours": "{matiere} - {chapitre}"}}), "M - X")

    def test_compression_plan(self):
        e = RV.passer([RV.entree("p.jpg", "p" * 64, "page", "2026-11-01T18:00")], "pppppppppppp", "traite", "2026-11-02T01:00")
        self.assertEqual(RV.plan_compression(e, "2026-11-20T00:00")[0]["etat"], "annulable")
        self.assertEqual(RV.plan_compression(e, "2026-12-02T00:00")[0]["etat"], "a_compresser")
        self.assertEqual(RV.plan_compression([dict(e[0], a_verifier=1)], "2026-12-20T00:00"), [])
        self.assertFalse(RV.verifier_compression({"taille": 10, "type": "photo"}, {"taille": 12, "type": "photo"})["ok"])


if __name__ == "__main__":
    unittest.main()
