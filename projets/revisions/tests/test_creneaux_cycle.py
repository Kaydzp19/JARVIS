"""V3 lot 4 : le calendrier de révisions EXISTANT est rempli, seul lui est touché, tout s'annule en un clic, rien de sensible."""

import copy
import json
import tempfile
import unittest
from pathlib import Path

from projets.revisions.agenda.source import AgendaCalDAV, AgendaFactice, remplacer_resume
from projets.revisions.planification.creneaux_cycle import CreneauxRevisions
from projets.revisions.planification import creneaux as C
from projets.revisions.planification import planif

ELEVE = Path(__file__).resolve().parents[3] / "demo/projets/revisions/donnees/eleve"


def lire(n):
    return json.loads((ELEVE / n).read_text(encoding="utf-8"))


class TestCreneaux(unittest.TestCase):
    def setUp(self):
        self.t = tempfile.TemporaryDirectory()
        self.agenda = AgendaFactice(lire("agenda.json"))
        self.avant = copy.deepcopy(self.agenda.evts)
        self.pr = lire("pronote.json")
        self.c = CreneauxRevisions(self.agenda, self.t.name, nom_calendrier="Révisions", profils=lire("profils.json")["profils"])

    def tearDown(self):
        self.t.cleanup()

    def test_remplit_seulement_les_creneaux_et_garde_l_heure(self):
        r = self.c.cycle(self.pr, "2026-11-30T07:00")
        self.assertGreater(len(r["operations"]), 10)
        avant = {e["uid"]: e for e in self.avant}
        for e in self.agenda.evts:
            a = avant[e["uid"]]
            self.assertEqual((e["debut"], e["fin"], e["calendrier"]), (a["debut"], a["fin"], a["calendrier"]))      # heure gardée
            if e["calendrier"] != "cal-mes-revisions":
                self.assertEqual(e, a)                                                                            # autres : intacts
        self.assertEqual(len(self.agenda.evts), len(self.avant))                                                  # ni création ni suppression
        remplis = [e for e in self.agenda.evts if e["titre"].startswith("Révision : ")]
        self.assertTrue(all(e["calendrier"] == "cal-mes-revisions" for e in remplis))
        for e in remplis:                                                                                         # rien de sensible
            self.assertEqual(planif.controle_sensible({"titre": e["titre"], "notes": e["notes"]}, self.pr), [])
            self.assertNotRegex(e["notes"], r"\d+([.,]\d+)?\s*/\s*20|moyenne")

    def test_annuler_en_un_clic(self):
        self.c.cycle(self.pr, "2026-11-30T07:00")
        self.assertGreater(self.c.annuler()["restaures"], 10)
        self.assertEqual(sorted(self.agenda.evts, key=lambda e: e["uid"]), sorted(self.avant, key=lambda e: e["uid"]))

    def test_controle_avance_reorganise_et_explique(self):
        self.c.cycle(self.pr, "2026-11-30T07:00")
        pr2 = copy.deepcopy(self.pr)
        for e in pr2["evaluations"]:
            if e["matiere"] == "PHYSIQUE-CHIMIE":
                e["date"] = "2026-12-03"
        r = self.c.cycle(pr2, "2026-11-30T07:05")
        self.assertTrue(r["lignes"])
        self.assertTrue(any("contrôle est avancé" in l for l in r["lignes"]), r["lignes"])
        self.assertTrue(all(l.startswith("J'ai ") and l.endswith(".") and "\n" not in l for l in r["lignes"]))

    def test_garde_refuse_tout_le_reste(self):
        with self.assertRaises(C.HorsCalendrierRevisions):
            self.agenda.remplir_creneaux([{"op": "remplir", "uid": "sport-2026-11-30", "calendrier": "cal-sport", "titre": "x", "notes": ""}], "Révisions")
        with self.assertRaises(C.HorsCalendrierRevisions):
            self.agenda.remplir_creneaux([{"op": "supprimer", "uid": "rev-01", "calendrier": "cal-mes-revisions", "titre": "", "notes": ""}], "Révisions")

    def test_calendrier_introuvable(self):
        from projets.revisions.agenda.source import AgendaIndisponible
        with self.assertRaises(AgendaIndisponible):
            CreneauxRevisions(self.agenda, self.t.name, nom_calendrier="Inexistant").cycle(self.pr, "2026-11-30T07:00")


class FausseCalDAV(AgendaCalDAV):
    def __init__(self):
        self.dedie, self.fuseau, self._cals, self.requetes, self.envoyes = "JARVIS Révisions", "Europe/Paris", None, [], []
        self.base = "https://caldav.exemple.test"

    def calendriers(self):
        return [{"id": "/cal/rev/", "nom": "Révisions", "dedie": False, "base": ""}, {"id": "/cal/sport/", "nom": "Sport", "dedie": False, "base": ""}]

    def lire(self, du, au):
        return [{"uid": "r1", "calendrier": "/cal/rev/", "calendrier_nom": "Révisions", "href": "/cal/rev/abc.ics", "debut": "2026-11-30T17:15",
                 "fin": "2026-11-30T18:15", "titre": "Travail perso", "notes": ""},
                {"uid": "s1", "calendrier": "/cal/sport/", "calendrier_nom": "Sport", "href": "/cal/sport/s1.ics", "debut": "2026-11-30T18:30",
                 "fin": "2026-11-30T20:00", "titre": "Basket", "notes": ""}]

    def _req(self, methode, url, corps=None, entetes=None):
        self.requetes.append((methode, url, dict(entetes or {})))
        if methode == "GET":
            return 200, "BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:r1\r\nSUMMARY:Travail perso\r\nDTSTART:20261130T161500Z\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n", {"ETag": '"v1"'}
        self.envoyes.append(corps)
        return 204, "", {}


class TestCalDAV(unittest.TestCase):
    def test_modifie_le_creneau_existant_avec_if_match(self):
        a = FausseCalDAV()
        a.remplir_creneaux([{"op": "remplir", "uid": "r1", "calendrier": "/cal/rev/", "titre": "Révision : SVT", "notes": "Chapitre : Photosynthèse"}], "Révisions")
        self.assertEqual([m for m, _, _ in a.requetes], ["GET", "PUT"])
        self.assertEqual(a.requetes[1][1], "/cal/rev/abc.ics")
        self.assertEqual(a.requetes[1][2]["If-Match"], '"v1"')
        self.assertIn("SUMMARY:Révision : SVT", a.envoyes[0])
        self.assertIn("DTSTART:20261130T161500Z", a.envoyes[0])                       # l'heure du créneau ne bouge pas
        with self.assertRaises(C.HorsCalendrierRevisions):
            a.remplir_creneaux([{"op": "remplir", "uid": "s1", "calendrier": "/cal/sport/", "titre": "x", "notes": ""}], "Révisions")

    def test_remplacement_ics_garde_les_alarmes(self):
        t = "BEGIN:VEVENT\r\nBEGIN:VALARM\r\nDESCRIPTION:rappel\r\nEND:VALARM\r\nSUMMARY:a\r\nEND:VEVENT\r\n"
        x = remplacer_resume(t, "Révision : NSI", "n")
        self.assertIn("DESCRIPTION:rappel", x)
        self.assertIn("SUMMARY:Révision : NSI", x)


if __name__ == "__main__":
    unittest.main()
