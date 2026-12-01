"""
Non-fuite des données SENSIBLES, sur données FICTIVES : jamais vers un service cloud (routeur), jamais dans le dépôt.
Les cas propres au projet Révisions (calendrier, flux, journal du coffre, briefing) sont dans
projets/revisions/tests/test_non_fuite_revisions.py. Lancé par la CI à chaque push.
"""

import subprocess
import sys
import unittest
from pathlib import Path

from noyau.regions import ganglions

RACINE = Path(__file__).resolve().parent.parent


class NonFuite(unittest.TestCase):
    def test_routeur_ne_sort_jamais_une_note_sensible(self):
        for difficulte in range(1, 7):
            fiche = {"difficulte": difficulte, "sensible": True, "contexte_jetons": 200000, "type": "resume"}
            permis, _ = ganglions.niveaux_permis(fiche, {"nuit": True, "api_eur": 0, "abonnement": 0})
            self.assertTrue(all(k <= 4 for k in permis), (difficulte, permis))

    def test_depot_public_sans_secret_ni_donnee_perso(self):
        r = subprocess.run([sys.executable, str(RACINE / "outils/scan_secrets.py"), "--tout"], cwd=RACINE, capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout[-2000:])


    def test_sante_et_mails_ne_sortent_pas_du_noyau(self):
        """Santé et mails (modules généraux) : la notification du briefing ne porte que des nombres."""
        import json
        import tempfile
        from types import SimpleNamespace

        from modules.messagerie import module as MM
        from modules.notifications.notifieur import CanalFactice, Notifieur
        from modules.sante.source import SanteFactice
        from noyau.regions import briefing, sante
        with tempfile.TemporaryDirectory() as d:
            res = MM.recevoir("mail_lire", {}, SimpleNamespace(mode="DEMO", dossier=Path(d)))
            self.assertTrue(all(isinstance(v, int) for v in res.values()), res)
            f = CanalFactice()
            n = Notifieur([f], Path(d) / "n")
            jours = [j for j in SanteFactice().lire()["jours"] if j["date"] <= "2026-11-29"]
            b = briefing.construire({"date": "2026-11-29", "forme": sante.forme_du_jour(jours)})
            n.notifier("JARVIS · briefing", b["notification"]["texte"], b["notification"]["niveau"])
            n.notifier("Mail", "Alerte de sécurité sur votre compte", "urgent", sensible=True)
            envoye = json.dumps(f.recus, ensure_ascii=False) + (Path(d) / "n" / "journal.jsonl").read_text(encoding="utf-8")
            self.assertIn("Forme", b["note"])
            for mot in ("sommeil", "cardiaque", "6 h 06", "Alerte de sécurité", "banque"):
                self.assertNotIn(mot, envoye)


if __name__ == "__main__":
    unittest.main()
