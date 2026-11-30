import tempfile
import unittest
from pathlib import Path
from unittest import mock

from noyau import ingestion, projets, serveur_mcp, synapses

EX = Path(__file__).resolve().parent.parent / "exemples" / "imports"


class TestIngestion(unittest.TestCase):
    def setUp(self):
        self._d = tempfile.TemporaryDirectory()
        self.d = self._d.name
        for p in ("Atelier", "Coach", "Veille"):
            projets.creer_projet(p, racine=self.d)

    def tearDown(self):
        self._d.cleanup()

    def test_claude_tout_en_quarantaine_sauf_pub(self):
        b = ingestion.importer_source("Atelier", "claude", EX / "claude_conversations.json", racine=self.d)
        self.assertEqual((b["quarantaine"], b["ignores"]), (2, 1))
        q = ingestion.quarantaine("Atelier", self.d)
        self.assertEqual(len(q), 2)
        self.assertTrue(all(n["chemin"].startswith("quarantaine/") for n in q))
        texte = projets.lire_note("Atelier", q[0]["id"], self.d)
        self.assertIn("origine: import", texte)
        self.assertIn("**Kayd** :", texte)
        # aucun effet sur les synapses tant que ce n'est pas validé
        self.assertFalse(synapses.note_validee("Atelier", q[0]["id"], self.d))

    def test_chatgpt_suit_la_branche(self):
        b = ingestion.importer_source("Coach", "chatgpt", EX / "chatgpt_conversations.json", racine=self.d)
        self.assertEqual(b["quarantaine"], 2)
        n = ingestion.quarantaine("Coach", self.d)[0]
        texte = projets.lire_note("Coach", n["id"], self.d)
        self.assertIn("**ChatGPT** : Semaine 1", texte)
        self.assertIn("date_source: 2025-07-13", texte)

    def test_gemini_et_claude_code(self):
        self.assertEqual(ingestion.importer_source("Veille", "gemini", EX / "GEMINI.md", racine=self.d)["quarantaine"], 4)
        self.assertEqual(ingestion.importer_source("Coach", "claude-code", EX / "claude-code-memoire",
                                                   racine=self.d)["quarantaine"], 2)
        chemin = ingestion.dossier_memoire_claude_code("coach", maison=Path("maison"))
        self.assertEqual(chemin.parts[-4:], (".claude", "projects", "coach", "memory"))

    def test_claude_md(self):
        b = ingestion.importer_source("Veille", "claude-md", EX / "GEMINI.md", racine=self.d)
        self.assertEqual(b["quarantaine"], 4)
        self.assertTrue(all(x["titre"].startswith("CLAUDE.md") for x in b["details"]))

    def test_doublons_ecartes(self):
        ingestion.importer_source("Atelier", "claude", EX / "claude_conversations.json", racine=self.d)
        b = ingestion.importer_source("Atelier", "claude", EX / "claude_conversations.json", racine=self.d)
        self.assertEqual((b["quarantaine"], b["doublons"]), (0, 3))

    def test_secret_masque_et_sensible(self):
        cle = "sk-ant-" + "x" * 30              # fausse clé fabriquée ici, jamais écrite dans le dépôt
        b = ingestion.importer("Atelier", [ingestion.element_mcp("Config", f"Ma clé : {cle} pour le site.")],
                               racine=self.d)
        self.assertEqual(b["secrets"], 1)
        n = ingestion.quarantaine("Atelier", self.d)[0]
        self.assertTrue(n["sensible"])
        self.assertNotIn(cle, projets.lire_note("Atelier", n["id"], self.d))

    def test_mots_sensibles(self):
        ingestion.importer("Coach", [ingestion.element_mcp("Suivi", "Rendez-vous chez le médecin pour le genou.")],
                           racine=self.d)
        self.assertTrue(ingestion.quarantaine("Coach", self.d)[0]["sensible"])

    def test_mcp_recevoir_derriere_un_drapeau(self):
        noms = [o["name"] for o in serveur_mcp._outils(self.d)]
        self.assertEqual(noms, ["se_souvenir", "proposer", "activer", "journal"])   # 4 messages par défaut
        with mock.patch.object(serveur_mcp, "_recevoir_permis", lambda: True):
            self.assertIn("recevoir", [o["name"] for o in serveur_mcp._outils(self.d)])
            r = serveur_mcp.appeler_outil("recevoir", {"projet": "Veille", "titre": "Idée reçue",
                                                       "texte": "Comparer trois outils d'envoi de lettres."}, self.d)
            self.assertEqual(r["quarantaine"], 1)
        with self.assertRaises(ValueError):
            serveur_mcp.appeler_outil("recevoir", {"projet": "Veille", "titre": "x", "texte": "y"}, self.d)


if __name__ == "__main__":
    unittest.main()
