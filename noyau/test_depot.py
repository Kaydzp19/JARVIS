import json
import shutil
import tempfile
import unittest
import zipfile
from pathlib import Path

from noyau import corps_calleux, depot, extracteurs, projets

FIX = Path(__file__).resolve().parent.parent / "demo" / "donnees" / "depot"
NOMS = ["cours-photosynthese.pdf", "cours-photosynthese-enregistrement.m4a", "capture-schema-chloroplaste.png", "photo-cahier-p1.jpg"]


class TestDepot(unittest.TestCase):
    def setUp(self):
        self._d = tempfile.TemporaryDirectory()
        self.d = self._d.name
        projets.creer_projet("Révisions", racine=self.d)
        projets.creer_note("Révisions", "Cellule végétale", "La cellule végétale a une paroi et des chloroplastes.",
                           racine=self.d, validee=True)
        self.b = depot.boite("Révisions", self.d)
        for n in NOMS:                                   # les fixtures FICTIVES, déposées sous leur vrai nom
            shutil.copy(FIX / f"{n}.json", self.b / n)

    def tearDown(self):
        self._d.cleanup()

    def note(self, nid):
        return projets.lire_note("Révisions", nid, self.d)

    def test_trois_elements_et_couverture(self):
        bilan = depot.traiter("Révisions", self.d)
        self.assertEqual(len(bilan), 4)
        for x in bilan:
            self.assertEqual(x["couverture"]["taux"], 1.0, x["nom"])          # zéro perte
            self.assertEqual(x["couverture"]["orphelins"], [])
            self.assertTrue(x["rangement"].startswith("Revisions/Biologie/La photosynthèse"))
        sources = projets.dossier_ecriture("Révisions", self.d) / "Sources"
        for n in NOMS:
            self.assertEqual((sources / n).read_bytes(), (self.b / n).read_bytes())   # original intact
            self.assertTrue((self.b / n).exists())                                     # rien n'est supprimé
        photo = next(x for x in bilan if x["type"] == "photo")
        t = self.note(photo["transcription"])
        self.assertIn("^p1-l3", t)
        self.assertIn("~~photolyse~~", t)
        self.assertIn("> Marge :", t)
        self.assertIn("statut: à relire", t)
        r = self.note(photo["restructure"])
        self.assertIn("(^p1-l4)", r)
        self.assertIn("## Éléments non intégrés", r)
        self.assertEqual(photo["lecture"]["silencieuses"], 0)

    def test_note_comprendre_v3(self):
        """V3 : chaque cours déposé reçoit aussi sa note « Comprendre », sourcée et validée (ou refusée, jamais à moitié)."""
        bilan = depot.traiter("Révisions", self.d)
        pdf = next(x for x in bilan if x["type"] == "pdf")
        self.assertIsNotNone(pdf["comprendre"], pdf["refus_comprendre"])
        c = self.note(pdf["comprendre"])
        for attendu in ("## 1. Explication simple", "## 2. Fiche d'une page", "```mermaid", "## 4. Carte mentale", "> [!question]-",
                        "[!jarvis-definition]", "⚠ à vérifier", "^[p1-l"):
            self.assertIn(attendu, c)
        for x in bilan:
            self.assertTrue(x["comprendre"] or x["refus_comprendre"], x["nom"])

    def test_anti_doublon(self):
        depot.traiter("Révisions", self.d)
        self.assertEqual(depot.traiter("Révisions", self.d), [])

    def test_accord_cloud_demande_une_fois_par_matiere(self):
        depot.traiter("Révisions", self.d)
        props = corps_calleux.lister_propositions("Révisions", "en attente", racine=self.d)
        self.assertTrue(any("Accord demandé" in p["titre"] for p in props))
        depot.regler_consentement("Révisions", "Biologie", True, self.d)
        self.assertTrue(depot.consentement("Révisions", "Biologie", self.d))

    def test_kayd_corrige_la_transcription(self):
        bilan = depot.traiter("Révisions", self.d)
        photo = next(x for x in bilan if x["type"] == "photo")
        chemin = depot._chemin_note("Révisions", photo["transcription"], self.d)
        avant = chemin.read_text(encoding="utf-8")
        import re
        corrige = re.sub(r"(?m)^.*\^p1-l3$", "dans les chloroplastes des feuilles ^p1-l3", avant)
        self.assertNotEqual(corrige, avant)
        chemin.write_text(corrige, encoding="utf-8")                     # Kayd corrige la ligne, dans Obsidian
        rapport = depot.verifier_modifications("Révisions", self.d)
        self.assertEqual(rapport[0]["role"], "transcription")
        apres = chemin.read_text(encoding="utf-8")
        self.assertIn("dans les chloroplastes", apres)                 # sa correction est gardée
        self.assertIn("modifiee_par_kayd: oui", apres)
        self.assertIn("statut: validée", apres)
        versions = list((projets.dossier_ecriture("Révisions", self.d) / ".versions").glob("*.md"))
        self.assertEqual(len(versions), 2)                               # la version de JARVIS et celle de Kayd
        self.assertTrue(any(c["segment"] == "p1-l3" and c["correct"] == "dans" for c in rapport[0]["corrections"]))
        dico = depot.lire_dictionnaire("Révisions", self.d)
        self.assertEqual(dico["corrections"][0]["zone"], [30, 130, 560, 170])
        props = corps_calleux.lister_propositions("Révisions", "en attente", racine=self.d)
        self.assertTrue(any("Mettre à jour le Restructuré" in p["titre"] for p in props))
        self.assertEqual(depot.verifier_modifications("Révisions", self.d), [])        # plus rien à signaler
        sortie, n = depot.exporter_paires("Révisions", Path(self.d) / "export", self.d)
        self.assertGreaterEqual(n, 1)
        self.assertIn('"texte": "dans"', sortie.read_text(encoding="utf-8"))

    def test_validation_automatique_desactivee_par_defaut(self):
        bilan = depot.traiter("Révisions", self.d, r={"validation_auto": True})
        pdf = next(x for x in bilan if x["type"] == "pdf")
        self.assertEqual(pdf["statut"], "validée")                        # zéro ⚠ et confiance élevée
        self.assertEqual(next(x for x in bilan if x["type"] == "photo")["statut"], "à relire")


class TestExtracteurs(unittest.TestCase):
    def test_types(self):
        self.assertEqual(extracteurs.type_de("capture-ecran.png"), "capture")
        self.assertEqual(extracteurs.type_de("cahier.jpg"), "photo")
        self.assertEqual(extracteurs.type_de("cours.m4a"), "audio")

    def test_docx_et_pptx_reels(self):
        with tempfile.TemporaryDirectory() as d:
            docx = Path(d) / "cours.docx"
            with zipfile.ZipFile(docx, "w") as z:
                z.writestr("word/document.xml", '<w:document><w:body><w:p><w:r><w:t>La mitose</w:t></w:r></w:p>'
                                                '<w:p><w:r><w:t>Quatre phases.</w:t></w:r></w:p></w:body></w:document>')
            doc, nom = extracteurs.extraire(docx)
            self.assertEqual([s["id"] for s in doc["pages"][0]], ["p1-l1", "p1-l2"])
            pptx = Path(d) / "diapo.pptx"
            with zipfile.ZipFile(pptx, "w") as z:
                z.writestr("ppt/slides/slide1.xml", "<p:sld><a:t>Titre</a:t><a:t>Une ligne</a:t></p:sld>")
            doc, _ = extracteurs.extraire(pptx)
            self.assertEqual(len(doc["pages"][0]), 2)

    def test_extracteur_absent_message_clair(self):
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / "vrai.m4a"
            f.write_bytes(b"\x00\x01pas une fixture")
            try:
                import faster_whisper  # noqa: F401
                self.skipTest("faster-whisper présent")
            except ImportError:
                with self.assertRaises(extracteurs.ExtracteurIndisponible):
                    extracteurs.extraire(f)

    def test_file_attente_un_modele_a_la_fois(self):
        with tempfile.TemporaryDirectory() as d:
            petit, gros = Path(d) / "a.jpg", Path(d) / "b.m4a"
            petit.write_bytes(b"x" * 10)
            gros.write_bytes(b"x" * (2 * 1024 * 1024))
            fa = extracteurs.FileAttente(seuil_petit_mo=1)
            self.assertEqual((fa.ajouter(petit), fa.ajouter(gros)), ("maintenant", "nuit"))
            self.assertEqual(fa.suivants(), [petit])
            self.assertEqual(fa.suivants(de_nuit=True), [gros])
            self.assertFalse(fa.charger("vision"))
            self.assertTrue(fa.charger("whisper"))


if __name__ == "__main__":
    unittest.main()
