"""Mémoire commune des IA : configuration de Claude, hook de fin de session, observateurs, Takeout Gemini (FICTIF)."""

import json
from pathlib import Path

from noyau import corps_calleux, memoire_ia, projets
from noyau.base_tests import TestTemporaire


class MemoireIA(TestTemporaire):
    def test_configuration_de_claude_sure_et_idempotente(self):
        maison = self.racine / "maison"
        (maison / ".claude").mkdir(parents=True)
        (maison / ".claude.json").write_text(json.dumps({"mcpServers": {"autre": {"command": "x"}}, "theme": "dark"}), encoding="utf-8")
        a_blanc = memoire_ia.configurer(maison, "Darwin", "/usr/bin/python3")
        self.assertEqual(len(a_blanc), 3)
        self.assertFalse((maison / ".claude" / "settings.json").exists())                   # sans appliquer : rien d'écrit
        memoire_ia.configurer(maison, "Darwin", "/usr/bin/python3", appliquer=True)
        code = json.loads((maison / ".claude.json").read_text(encoding="utf-8"))
        self.assertEqual(sorted(code["mcpServers"]), ["autre", "jarvis"])                    # l'existant est gardé
        self.assertEqual(code["theme"], "dark")
        self.assertTrue(list(maison.glob(".claude.json.jarvis-sauvegarde-*")))               # sauvegarde avant modification
        hooks = json.loads((maison / ".claude" / "settings.json").read_text(encoding="utf-8"))["hooks"]["SessionEnd"]
        self.assertTrue(hooks[0]["hooks"][0]["command"].endswith("claude-hook"))
        self.assertTrue((maison / "Library/Application Support/Claude/claude_desktop_config.json").is_file())
        self.assertEqual(memoire_ia.configurer(maison, "Darwin", "/usr/bin/python3", appliquer=True), [])   # idempotent

    def test_hook_fin_de_session_en_quarantaine(self):
        t = self.racine / "session.jsonl"
        lignes = [{"type": "user", "message": {"role": "user", "content": "Ajoute un test pour le calcul du discriminant"}},
                  {"type": "assistant", "message": {"content": [{"type": "text", "text": "C'est fait : le test vérifie Δ = 16."},
                                                                {"type": "tool_use", "name": "Edit"}]}}]
        t.write_text("\n".join(json.dumps(x) for x in lignes), encoding="utf-8")
        r = memoire_ia.hook_fin_session({"transcript_path": str(t), "cwd": "/projets/demo"}, self.racine)
        self.assertEqual(r["importe"], 1)
        notes = projets.lister_notes("Mémoire IA", self.racine)
        self.assertIn("discriminant", projets.lire_note("Mémoire IA", notes[0]["id"], self.racine))
        self.assertFalse(notes[0]["validee"])                                                # quarantaine : non validée

    def test_observateur_importe_seulement_ce_qui_change(self):
        maison = self.racine / "maison"
        mem = maison / ".claude" / "projects" / "demo" / "memory"
        mem.mkdir(parents=True)
        (mem / "preferences.md").write_text("Préférer le français et les tests.", encoding="utf-8")
        self.assertEqual(memoire_ia.observer(maison, self.racine)["quarantaine"], 1)
        self.assertEqual(memoire_ia.observer(maison, self.racine)["nouveaux_ou_modifies"], 0)
        (mem / "preferences.md").write_text("Préférer le français, les tests et les commits courts.", encoding="utf-8")
        self.assertEqual(memoire_ia.observer(maison, self.racine)["nouveaux_ou_modifies"], 1)

    def test_takeout_gemini_sensible(self):
        f = self.racine / "MyActivity.json"
        f.write_text(json.dumps([{"header": "Gemini Apps", "title": "Prompted Comment réviser la Révolution ?", "time": "2026-11-20T18:00:00Z",
                                  "safeHtmlItem": [{"html": "<p>Fais une frise des dates.</p>"}], "products": ["Gemini Apps"]},
                                 {"header": "YouTube", "title": "Watched something"}]), encoding="utf-8")
        r = memoire_ia.importer_takeout(f, self.racine)
        self.assertEqual((r["conversations"], r["sensibles"]), (1, 1))
        n = projets.lister_notes("Mémoire IA", self.racine)[0]
        self.assertTrue(n["sensible"])
        self.assertFalse(any("Révolution" in x.get("extrait", "") for x in corps_calleux.se_souvenir("Mémoire IA", "Révolution",
                                                                                                      racine=self.racine, masquer_sensibles=True)))


class DriveTakeout(TestTemporaire):
    def test_import_automatique_des_nouveaux_exports(self):
        import io
        import zipfile
        from modules.drive import source
        d = self.racine / "drive"
        d.mkdir()
        tampon = io.BytesIO()
        with zipfile.ZipFile(tampon, "w") as z:
            z.writestr("Takeout/Mon activité/Applications Gemini/MyActivity.json",
                       json.dumps([{"header": "Gemini Apps", "title": "Prompted Quiz sur les suites", "time": "2026-11-21T10:00:00Z"}]))
        (d / "takeout-20261201.zip").write_bytes(tampon.getvalue())
        b = source.importer_nouveaux(source.DriveFactice(d), self.racine)
        self.assertEqual(b[0]["quarantaine"], 1)
        self.assertEqual(source.importer_nouveaux(source.DriveFactice(d), self.racine), [])        # pas de doublon


if __name__ == "__main__":
    import unittest
    unittest.main()
