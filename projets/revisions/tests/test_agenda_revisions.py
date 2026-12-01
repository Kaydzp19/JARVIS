"""Agenda des révisions : factice, Mac (scripts), CalDAV contre un FAUX serveur local ; réglages par matière. Données FICTIVES."""

import json
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from projets.revisions.agenda import source as S
from projets.revisions.seances import reglages_matieres as RM
from projets.revisions.planification import planif as P
from projets.revisions.seances import seance

DEMO = Path(__file__).resolve().parents[3] / "demo/projets/revisions/donnees/revisions"
T0 = "2026-11-30T07:00"


def plan_demo(evenements):
    pr = json.loads((DEMO / "pronote.json").read_text(encoding="utf-8"))
    co = json.loads((DEMO / "coffre.json").read_text(encoding="utf-8"))["fichiers"]
    doss = sorted({f["chemin"].split("/")[0] for f in co if "/" in f["chemin"]})
    ex = {d: seance.chapitres_existants(co, d) for d in doss}
    return P.planifier(pr, evenements, doss, ex, [], T0)


class Factice(unittest.TestCase):
    def test_cycle_complet_et_gardes(self):
        a = S.AgendaFactice()
        evts = a.lire("2026-11-30", "2026-12-07")
        avant = P.empreinte(evts, ["cal-sport", "cal-fam"])
        p = plan_demo(evts)
        dedie = a.id_dedie()
        ops = P.operations_calendrier(p, {}, [e for e in evts if e["calendrier"] == dedie], T0, dedie, "Révisions")["operations"]
        with self.assertRaises(P.HorsCalendrierDedie):
            a.appliquer(ops, {}, peut_ecrire=False)
        journal = a.appliquer(ops, {})
        self.assertEqual(len(journal), len(ops))
        apres = a.lire("2026-11-30", "2026-12-07")
        self.assertEqual(P.empreinte(apres, ["cal-sport", "cal-fam"]), avant)
        self.assertIn("rev-kayd", {e["uid"] for e in apres})
        _, idx, _ = P.appliquer_operations([e for e in evts if e["calendrier"] == dedie], {}, ops, T0)
        self.assertEqual(P.operations_calendrier(p, idx, [e for e in apres if e["calendrier"] == dedie], T0, dedie, "Révisions")["operations"], [])
        with self.assertRaises(P.HorsCalendrierDedie):
            a.appliquer([{"op": "supprimer", "id": "x", "evenement": {"uid": "sport-1", "calendrier": "cal-sport"}}], idx)

    def test_panne(self):
        a = S.AgendaFactice()
        a.panne = True
        with self.assertRaises(S.AgendaIndisponible):
            a.lire("2026-11-30", "2026-12-07")


class Mac(unittest.TestCase):
    def test_ecrit_seulement_dans_le_calendrier_dedie(self):
        m = S.AgendaMac(executer=lambda s: "")
        e = P.contenu_evenement({"id": "rev-1", "matiere": "Mathématiques", "chapitre": "Second degré", "debut": "2026-12-01T17:00",
                                 "fin": "2026-12-01T18:00", "duree": 60, "type": "complete"}, "Révisions", "Révisions")
        for op in ("creer", "deplacer", "supprimer"):
            sc = m.script_ecriture({"op": op, "id": "rev-1", "evenement": e})
            self.assertIn('tell calendar "JARVIS Révisions"', sc)
            self.assertEqual(sc.count("tell calendar"), 1)
        self.assertIn("trigger interval:-15", m.script_ecriture({"op": "creer", "id": "rev-1", "evenement": e}))

    def test_lecture_et_marqueur(self):
        sortie = ("JARVIS Révisions\x1fA1\x1fRévision - Maths : X\x1f2026-12-01T17:00\x1f2026-12-01T18:00\x1ffalse\x1fSéance\n[jarvis-id:jarvis-rev-1]\x1e"
                  "Sport\x1fB2\x1fCopie\x1f2026-12-01T19:00\x1f2026-12-01T20:00\x1ffalse\x1f[jarvis-id:jarvis-rev-2]\x1e"
                  "JARVIS Révisions\x1fC3\x1fRévision perso\x1f2026-12-02T17:00\x1f2026-12-02T18:00\x1ffalse\x1f\x1e")
        e = {x["uid_apple"]: x for x in S.AgendaMac(executer=lambda s: sortie).lire("2026-11-30", "2026-12-07")}
        self.assertEqual((e["A1"]["uid"], e["A1"]["jarvis"]), ("jarvis-rev-1", True))
        self.assertFalse(e["B2"]["jarvis"])                 # un marqueur dans un autre calendrier ne donne aucun droit
        self.assertFalse(e["C3"]["jarvis"])


class Ics(unittest.TestCase):
    def test_aller_retour(self):
        e = {"uid": "jarvis-rev-1", "titre": "Révision - Histoire-Géographie : La Révolution française, 1789", "debut": "2026-12-01T17:00",
             "fin": "2026-12-01T18:00", "notes": "Séance complète (60 min)\nobsidian://open?vault=R%C3%A9visions&file=Histoire", "url": "obsidian://x",
             "alerte_min": 15, "disponibilite": "occupé"}
        ics = S.vers_ics(e)
        self.assertTrue(all(len(l.encode()) <= 75 for l in ics.split("\r\n")))
        self.assertIn("TRIGGER:-PT15M", ics)
        r = S.depuis_ics(ics)[0]
        for k in ("uid", "titre", "debut", "fin", "notes", "url"):
            self.assertEqual(r[k], e[k], k)
        self.assertTrue(r["jarvis"])
        libre = S.depuis_ics("BEGIN:VEVENT\r\nUID:x\r\nSUMMARY:Appel\r\nDTSTART;VALUE=DATE:20261206\r\nDTEND;VALUE=DATE:20261207\r\nTRANSP:TRANSPARENT\r\nEND:VEVENT\r\n")[0]
        self.assertEqual((libre["journee"], libre["disponibilite"], libre["debut"]), (True, "libre", "2026-12-06T00:00"))


class FauxICloud(BaseHTTPRequestHandler):
    """Un serveur CalDAV minimal (FICTIF) : découverte, REPORT, PUT, DELETE ; il note chaque requête."""
    cals = {}
    journal = []

    def log_message(self, *a):
        pass

    def _rep(self, code, corps="", entetes=None):
        self.send_response(code)
        for k, v in (entetes or {}).items():
            self.send_header(k, v)
        b = corps.encode("utf-8")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def _auth_ok(self):
        if self.headers.get("Authorization") != "Basic " + __import__("base64").b64encode(b"eleve@exemple.invalid:abcd-efgh-ijkl-mnop").decode():
            self._rep(401)
            return False
        return True

    def do_PROPFIND(self):
        self.journal.append(("PROPFIND", self.path))
        if not self._auth_ok():
            return
        self.rfile.read(int(self.headers.get("Content-Length", 0)))
        ms = '<?xml version="1.0"?><d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">'
        if self.path == "/":
            ms += "<d:response><d:href>/</d:href><d:propstat><d:prop><d:current-user-principal><d:href>/123/principal/</d:href></d:current-user-principal></d:prop></d:propstat></d:response>"
        elif self.path == "/123/principal/":
            ms += "<d:response><d:href>/123/principal/</d:href><d:propstat><d:prop><c:calendar-home-set><d:href>/123/calendars/</d:href></c:calendar-home-set></d:prop></d:propstat></d:response>"
        else:
            ms += "<d:response><d:href>/123/calendars/</d:href><d:propstat><d:prop><d:resourcetype><d:collection/></d:resourcetype></d:prop></d:propstat></d:response>"
            for href, (nom, _) in self.cals.items():
                ms += (f"<d:response><d:href>{href}</d:href><d:propstat><d:prop><d:displayname>{nom}</d:displayname>"
                       "<d:resourcetype><d:collection/><c:calendar/></d:resourcetype></d:prop></d:propstat></d:response>")
        self._rep(207, ms + "</d:multistatus>")

    def do_REPORT(self):
        self.journal.append(("REPORT", self.path))
        if not self._auth_ok():
            return
        self.rfile.read(int(self.headers.get("Content-Length", 0)))
        ms = '<?xml version="1.0"?><d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">'
        from xml.sax.saxutils import escape
        for nom_f, ics in sorted(self.cals[self.path][1].items()):
            ms += f"<d:response><d:href>{self.path}{nom_f}</d:href><d:propstat><d:prop><c:calendar-data>{escape(ics)}</c:calendar-data></d:prop></d:propstat></d:response>"
        self._rep(207, ms + "</d:multistatus>")

    def do_PUT(self):
        self.journal.append(("PUT", self.path, self.headers.get("If-None-Match")))
        if not self._auth_ok():
            return
        cal, nom_f = self.path.rsplit("/", 1)
        corps = self.rfile.read(int(self.headers.get("Content-Length", 0))).decode("utf-8")
        if self.headers.get("If-None-Match") == "*" and nom_f in self.cals[cal + "/"][1]:
            return self._rep(412)
        self.cals[cal + "/"][1][nom_f] = corps
        self._rep(201)

    def do_DELETE(self):
        self.journal.append(("DELETE", self.path))
        if not self._auth_ok():
            return
        cal, nom_f = self.path.rsplit("/", 1)
        self.cals[cal + "/"][1].pop(nom_f, None)
        self._rep(204)


class CalDAV(unittest.TestCase):
    def setUp(self):
        ag = json.loads((DEMO / "agenda.json").read_text(encoding="utf-8"))
        href = {"cal-rev": "/123/calendars/revisions/", "cal-sport": "/123/calendars/sport/", "cal-fam": "/123/calendars/famille/"}
        FauxICloud.cals = {href[c["id"]]: (c["nom"], {}) for c in ag["calendriers"]}
        FauxICloud.journal = []
        for e in ag["evenements"]:
            FauxICloud.cals[href[e["calendrier"]]][1][e["uid"] + ".ics"] = S.vers_ics(e).replace("X-JARVIS:1\r\n", "")
        self.srv = ThreadingHTTPServer(("127.0.0.1", 0), FauxICloud)
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()
        self.base = f"http://127.0.0.1:{self.srv.server_address[1]}"

    def tearDown(self):
        self.srv.shutdown()
        self.srv.server_close()

    def agenda(self, mdp="abcd-efgh-ijkl-mnop"):
        return S.AgendaCalDAV("eleve@exemple.invalid", mdp, base=self.base)

    def test_lecture_decouverte(self):
        a = self.agenda()
        self.assertEqual(a.id_dedie(), "/123/calendars/revisions/")
        evts = {e["uid"]: e for e in a.lire("2026-11-30", "2026-12-07")}
        self.assertEqual(evts["fam-3"]["disponibilite"], "libre")
        self.assertTrue(evts["fam-2"]["journee"])
        self.assertEqual(evts["sport-1"]["debut"], "2026-11-30T18:00")
        self.assertFalse(evts["rev-kayd"]["jarvis"])

    def test_cycle_complet_sans_toucher_aux_autres(self):
        a = self.agenda()
        avant = {h: dict(c[1]) for h, c in FauxICloud.cals.items() if "revisions" not in h}
        evts = a.lire("2026-11-30", "2026-12-07")
        dedie = a.id_dedie()
        p = plan_demo(evts)
        ops = P.operations_calendrier(p, {}, [e for e in evts if e["calendrier"] == dedie], T0, dedie, "Révisions")["operations"]
        a.appliquer(ops, {})
        ecritures = [j for j in FauxICloud.journal if j[0] in ("PUT", "DELETE")]
        self.assertEqual(len(ecritures), len(ops))
        self.assertTrue(all(j[1].startswith("/123/calendars/revisions/jarvis-") and j[2] == "*" for j in ecritures))
        apres = a.lire("2026-11-30", "2026-12-07")
        miens = [e for e in apres if e["jarvis"]]
        self.assertEqual(len(miens), len(ops))
        _, idx, _ = P.appliquer_operations([e for e in evts if e["calendrier"] == dedie], {}, ops, T0)
        self.assertEqual(P.operations_calendrier(p, idx, [e for e in apres if e["calendrier"] == dedie], T0, dedie, "Révisions")["operations"], [])
        sid = p["seances"][-1]["id"]
        p2 = dict(p, seances=[s for s in p["seances"] if s["id"] != sid])
        o2 = P.operations_calendrier(p2, idx, [e for e in apres if e["calendrier"] == dedie], T0, dedie, "Révisions")["operations"]
        a.appliquer(o2, idx)
        self.assertEqual(FauxICloud.journal[-1], ("DELETE", f"/123/calendars/revisions/jarvis-{sid}.ics"))
        self.assertEqual({h: c[1] for h, c in FauxICloud.cals.items() if "revisions" not in h}, avant)   # autres calendriers intacts
        self.assertIn("rev-kayd.ics", FauxICloud.cals["/123/calendars/revisions/"][1])

    def test_refus_hors_calendrier_dedie_avant_toute_requete(self):
        a = self.agenda()
        a.lire("2026-11-30", "2026-12-07")
        n = len(FauxICloud.journal)
        for op in ({"op": "creer", "id": "x", "evenement": {"uid": "jarvis-x", "calendrier": "/123/calendars/sport/"}},
                   {"op": "supprimer", "id": "x", "evenement": {"uid": "rev-kayd", "calendrier": "/123/calendars/revisions/"}}):
            with self.assertRaises(P.HorsCalendrierDedie):
                a.appliquer([op], {})
        self.assertFalse([j for j in FauxICloud.journal[n:] if j[0] in ("PUT", "DELETE")])

    def test_mauvais_mot_de_passe(self):
        with self.assertRaises(S.AgendaIndisponible):
            self.agenda("faux").calendriers()


class ConnexionICloud(CalDAV):
    def test_test_ecriture_contre_le_faux_serveur(self):
        from unittest import mock
        from projets.revisions.agenda import connexion_icloud as CI
        with mock.patch.object(CI, "agenda", lambda: self.agenda()):
            self.assertEqual(CI.lire(), 0)
            avant = {h: dict(c[1]) for h, c in FauxICloud.cals.items()}
            self.assertEqual(CI.test_ecriture(), 0)
            self.assertEqual({h: dict(c[1]) for h, c in FauxICloud.cals.items()}, avant)          # tout est revenu comme avant
            self.assertTrue(all(j[1].startswith("/123/calendars/revisions/jarvis-test-") for j in FauxICloud.journal if j[0] in ("PUT", "DELETE")))
        with mock.patch.object(CI, "agenda", lambda: self.agenda("faux")):
            self.assertEqual(CI.lire(), 1)
        self.assertIn("mot de passe d'application", CI.conseil("iCloud refuse l'identifiant ou le mot de passe d'application"))


class Matieres(unittest.TestCase):
    def test_type_jamais_invente_demande_une_fois(self):
        with tempfile.TemporaryDirectory() as d:
            self.assertEqual(RM.type_epreuve("Histoire-Géographie", {"date": "2026-12-09", "type": None}, d), (None, True))
            RM.repondre_type("Histoire-Géographie", "composition (2 h)", d)
            self.assertEqual(RM.type_epreuve("Histoire-Géographie", {"date": "2026-12-09", "type": None}, d), ("composition (2 h)", False))
            self.assertEqual(RM.type_epreuve("Anglais", {"type": "compréhension écrite"}, d), ("compréhension écrite", False))
            RM.repondre_type("Français", None, d)
            self.assertEqual(RM.type_epreuve("Français", {"type": None}, d), (None, False))       # « je ne sais pas » : plus redemandé
            self.assertTrue((Path(d) / "matieres" / "histoire-geographie.json").is_file())


if __name__ == "__main__":
    unittest.main()
