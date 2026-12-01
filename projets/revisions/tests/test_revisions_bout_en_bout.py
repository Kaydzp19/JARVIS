"""Bout en bout (FICTIF) : faux Pronote → plan → calendrier dédié factice → note de séance dans le faux coffre."""

import tempfile
import unittest
from datetime import datetime
from pathlib import Path

from projets.revisions.agenda.source import AgendaFactice
from projets.revisions.pronote.source import FauxPronote
from projets.revisions.reviseur import coffre_revisions as CR
from projets.revisions.planification import planif as P
from projets.revisions.planification.orchestre import Revisions
from projets.revisions.tests.test_coffre_revisions import faux_coffre


class BoutEnBout(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.coffre_dir = Path(self.tmp.name) / "Révisions"
        self.coffre_dir.mkdir()
        faux_coffre(self.coffre_dir)
        self.racine = Path(self.tmp.name) / "jarvis"
        self.t = datetime(2026, 11, 30, 7, 0)
        self.coffre = CR.CoffreRevisions(self.coffre_dir, self.racine, {"machine_ecriture": "PC"}, machine="PC",
                                         horloge=lambda: self.t, dormir=lambda s: None)
        self.agenda = AgendaFactice()
        self.rev = Revisions(self.coffre, FauxPronote(), self.agenda, self.racine)

    def tearDown(self):
        self.tmp.cleanup()

    def test_cycle_complet(self):
        c = self.rev.cycle("2026-11-30T07:00")
        self.assertEqual(c["pronote"], "ok")
        miens = [e for e in self.agenda.evts if e.get("jarvis")]
        self.assertEqual(len(miens), len(c["plan"]["seances"]))
        pr = self.rev.pronote_local()
        self.assertTrue(all(P.controle_sensible(e, pr) == [] for e in miens))
        self.assertTrue((self.coffre_dir / "00_Depot/Mathématiques/Second degré/fiche second degre.md").is_file())
        # la séance de ce soir : sa note est préparée 30 min avant
        s = c["plan"]["seances"][0]
        avant = s["debut"][:11] + P.hhmm(P.instant(s["debut"])[1] - 30)
        self.t = datetime.fromisoformat(avant)
        res = self.rev.preparer_les_seances(avant)
        moi = next(x for x in res if x["id"] == s["id"])
        self.assertEqual(moi["statut"], "ok")
        self.assertEqual(moi["ecriture"], "creee")
        self.assertTrue(moi["chemin"].startswith(s["matiere"] + "/"))
        note = (self.coffre_dir / moi["chemin"]).read_text(encoding="utf-8")
        self.assertIn("## 1. Quiz de rappel", note)
        self.assertNotIn("⚠", note)
        self.assertNotIn("````", note)
        self.assertLess(moi["duree_ms"], 5000)
        self.assertFalse(moi["trop_tard"])
        # le lien de l'événement est mis à jour vers la note
        self.rev.cycle(avant, "avant_seance")
        e = next(x for x in self.agenda.evts if x["uid"] == P.uid_evenement(s["id"]))
        self.assertIn("file=" + P.encoder(moi["chemin"]), e["url"])
        self.assertTrue(self.rev._lire("cartes.json", []))
        # retour « pas fait » → rattrapage au prochain cycle
        self.rev.retour(s["id"], False)
        c2 = self.rev.cycle("2026-11-30T20:00", "manuel")
        prop = [x["id"] for x in self.rev.propositions() if x["id"].startswith("rev-r-")]     # autonomie 2 : à valider
        for sid in prop:
            c2 = self.rev.valider(sid, "2026-11-30T20:05")
        self.assertTrue(any(x["type"] == "rattrapage" for x in c2["plan"]["seances"]))
        seances = [x for x in c2["plan"]["seances"] if x["statut"] == "prevue"]
        self.assertFalse(any(P._chevauche(a, b) for i, a in enumerate(seances) for b in seances[i + 1:]))

    def test_nuit_puis_briefing(self):
        self.rev.cycle("2026-11-30T07:00")
        demain = [s for s in self.rev.plan()["seances"] if s["debut"].startswith("2026-12-01")]
        cr = self.rev.nuit("2026-11-30T23:30")
        self.assertEqual(sorted(x["id"] for x in cr["preparees"]), sorted(s["id"] for s in demain))
        self.assertTrue(all(x["statut"] == "ok" for x in cr["preparees"]))
        self.assertTrue(any(x["genre"] == "doublon" for x in cr["doublons_contradictions"]))
        b = self.rev.briefing("2026-12-01")
        self.assertEqual(b["ecriture"]["chemin"], "_jarvis/briefings/2026-12-01.md")
        self.assertIn("Monsieur", b["notification"]["texte"])
        for interdit in ("Mathématiques", "Second degré", "Entraînement", "13"):
            self.assertNotIn(interdit, b["notification"]["texte"])          # la notification : des nombres seulement
        self.assertIn("## Séances de révision", (self.coffre_dir / "_jarvis/briefings/2026-12-01.md").read_text(encoding="utf-8"))

    def test_agenda_injoignable_mode_degrade(self):
        self.agenda.panne = True
        c = self.rev.cycle("2026-11-30T07:00")
        self.assertTrue(c["plan"]["seances"])
        self.assertTrue(any("agenda injoignable" in a for a in c["alertes"]))

    def test_lecture_seule_ailleurs(self):
        coffre = CR.CoffreRevisions(self.coffre_dir, self.racine, {"machine_ecriture": "PC"}, machine="MAC",
                                    horloge=lambda: self.t, dormir=lambda s: None)
        rev = Revisions(coffre, FauxPronote(), self.agenda, self.racine)
        avant = [dict(e) for e in self.agenda.evts]
        rev.cycle("2026-11-30T07:00")
        self.assertEqual(self.agenda.evts, avant)                     # rien écrit dans le calendrier depuis une autre machine
        self.assertFalse((self.coffre_dir / "00_Depot").exists())


if __name__ == "__main__":
    unittest.main()
