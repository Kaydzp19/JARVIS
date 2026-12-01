"""Module Pronote (lecture seule) : sources, base locale, synchro, mode dégradé, dépôt, secrets. Données FICTIVES."""

import json
import os
import stat
import sys
import tempfile
import types
import unittest
from datetime import date, datetime
from pathlib import Path
from types import SimpleNamespace as NS

from projets.revisions.pronote import conversion as conv
from projets.revisions.pronote import synchro
from projets.revisions.pronote.source import FauxPronote, PronoteEnregistre, enregistrer
from projets.revisions.pronote.stockage import Base
from noyau import coffre_secrets
from projets.revisions.pronote import pronote_moteur as P

DOSSIERS = ["Mathématiques", "NSI", "Enseignement scientifique", "Anglais", "Histoire-Géographie", "Français"]
RACINE_DEPOT = Path(__file__).resolve().parents[3]


class Temp(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.racine = Path(self.tmp.name) / "jarvis"
        self.boite = Path(self.tmp.name) / "coffre" / "00_Depot"

    def tearDown(self):
        self.tmp.cleanup()

    def sync(self, src, quand, raison="rythme", **k):
        return synchro.synchroniser(src, quand, raison, self.racine, dossiers=DOSSIERS, **k)


class Synchro(Temp):
    def test_premiere_synchro_puis_rythme(self):
        r = self.sync(FauxPronote(), "2026-11-30T07:00")
        self.assertEqual(r["statut"], "ok")
        self.assertTrue(r["replanifier"])
        self.assertEqual(r["compte"]["modifies"], 0)
        self.assertGreater(r["compte"]["nouveaux"], 30)
        self.assertEqual(len(r["donnees"]["evaluations"]), 3)
        self.assertEqual(self.sync(FauxPronote(), "2026-11-30T08:00")["statut"], "attente")            # 3 h
        self.assertEqual(self.sync(FauxPronote(), "2026-11-30T07:05", "manuel")["pourquoi"], "limite : une lecture toutes les 10 min au plus")
        r = self.sync(FauxPronote(), "2026-11-30T07:30", "avant_seance")
        self.assertEqual((r["statut"], r["differences"], r["replanifier"]), ("ok", [], False))
        self.assertEqual(self.sync(FauxPronote(), "2026-11-30T10:31")["statut"], "ok")

    def test_changements_detectes_et_historique(self):
        self.sync(FauxPronote(), "2026-11-30T07:00")
        def change(d):
            d["evaluations"].append({"id": "ev4", "matiere": "NUMERIQUE SC.INFORM.", "date": "2026-12-08", "coefficient": 1,
                                     "libelle": "Interrogation", "type": None, "chapitres": []})
            d["edt"][0]["statut"] = "annulé"
            d["devoirs"] = d["devoirs"][1:]
        r = self.sync(FauxPronote().modifier(change), "2026-11-30T10:30")
        actions = sorted((d["categorie"], d["action"]) for d in r["differences"])
        self.assertEqual(actions, [("devoirs", "supprime"), ("edt", "modifie"), ("evaluations", "nouveau")])
        self.assertTrue(r["replanifier"])
        self.assertIn("cours annulé : MATHEMATIQUES le 30/11 à 08:00", r["raisons"])
        b = Base(self.racine)
        cle_devoir = next(d["cle"] for d in r["differences"] if d["categorie"] == "devoirs")
        self.assertIsNotNone(b.element(cle_devoir)["supprime_le"])          # jamais effacé, seulement marqué
        cle_cours = next(d["cle"] for d in r["differences"] if d["categorie"] == "edt")
        self.assertEqual([h["action"] for h in b.historique(cle_cours)], ["nouveau", "modifie"])
        self.assertEqual(b.element(cle_cours)["origine"], "faux")
        self.assertEqual(b.element(cle_cours)["derniere_synchro"], "2026-11-30T10:30")
        b.fermer()

    def test_resume_sans_donnee_sensible(self):
        self.sync(FauxPronote(), "2026-11-30T07:00")
        r = self.sync(FauxPronote().modifier(lambda d: d["notes"].append(dict(d["notes"][0], date="2026-11-28", note=7.5))),
                      "2026-11-30T10:30")
        txt = json.dumps(r["differences"], ensure_ascii=False)
        self.assertIn("nouvelle note en MATHEMATIQUES", txt)
        self.assertNotIn("7.5", txt)
        self.assertNotIn("7,5", txt)

    def test_mode_degrade(self):
        self.sync(FauxPronote(), "2026-11-30T07:00")
        r = self.sync(FauxPronote(panne=True), "2026-11-30T10:30")
        self.assertEqual(r["statut"], "degrade")
        self.assertIn("données du 30/11 à 07:00", r["message"])
        self.assertEqual(len(r["donnees"]["evaluations"]), 3)          # on continue avec les dernières données
        self.assertEqual(r["donnees"]["_derniere_synchro"], "2026-11-30T07:00")
        r2 = self.sync(FauxPronote(), "2026-11-30T10:35")
        self.assertEqual(r2["statut"], "attente")
        self.assertIn("recul après 1 erreur", r2["pourquoi"])
        self.sync(FauxPronote(panne=True), "2026-11-30T10:41")
        self.sync(FauxPronote(panne=True), "2026-11-30T10:51")          # 3e erreur d'affilée : recul de 20 min
        self.assertEqual(self.sync(FauxPronote(), "2026-11-30T11:05")["statut"], "attente")
        self.assertEqual(self.sync(FauxPronote(), "2026-11-30T11:11")["statut"], "ok")
        self.assertEqual(Base(self.racine).etat()["echecs"], 0)

    def test_degrade_sans_aucune_donnee(self):
        r = self.sync(FauxPronote(panne=True), "2026-11-30T07:00")
        self.assertEqual(r["statut"], "degrade")
        self.assertIn("aucune donnée", r["message"])

    def test_pieces_jointes_et_cours_dans_la_boite(self):
        r = self.sync(FauxPronote(), "2026-11-30T07:00", deposer=synchro.depot_dans(self.boite))
        noms = sorted(str(Path(p).relative_to(self.boite)) for p in r["deposes"])
        self.assertIn("Mathématiques/Second degré/fiche second degre.md", noms)
        self.assertIn("Histoire-Géographie/À trier/frise.md", noms)             # chapitre déduit : ⚠
        self.assertTrue(any("frise" in a and "⚠" in a for a in r["alertes"]))
        self.assertTrue(any(n.startswith("Mathématiques/Second degré/Pronote 24-11") for n in noms))
        texte = (self.boite / "Mathématiques/Second degré/fiche second degre.md").read_text(encoding="utf-8")
        self.assertIn("(cours du 24/11)", texte)
        r2 = self.sync(FauxPronote(), "2026-11-30T10:30", deposer=synchro.depot_dans(self.boite))
        self.assertEqual(r2["deposes"], [])                                     # pas de doublon
        self.assertFalse(any(p.name.startswith(".") for p in self.boite.rglob("*")))

    def test_evenement_pronote_conforme_au_contrat(self):
        from noyau import evenements
        self.sync(FauxPronote(), "2026-11-30T07:00")
        evs = [e for e in evenements.flux(racine=self.racine) if e["type"] == "pronote"]
        self.assertEqual(evs[-1]["donnees"]["action"], "synchro")
        self.assertTrue(evs[-1]["donnees"]["replanifier"])
        self.assertEqual(evenements.valider({"type": "pronote", "donnees": {"action": "synchro", "texte": "x"}})[-1],
                         "pronote : clé interdite « texte » (jamais le texte d'une note)")


class Sources(Temp):
    def test_interface_commune(self):
        f = FauxPronote()
        for m in ("lire_devoirs", "lire_evaluations", "lire_notes", "lire_contenu_cours", "lire_pieces_jointes",
                  "lire_informations", "lire_absences"):
            self.assertIsInstance(getattr(f, m)(), list, m)
        self.assertEqual(len(f.lire_emploi_du_temps("2026-11-30", "2026-12-06")), 14)
        self.assertEqual(f.lire_emploi_du_temps("2026-12-01", "2026-12-01")[0]["jour"], 1)

    def test_enregistrement_rejouable(self):
        d = Path(self.tmp.name) / "enreg"
        f = enregistrer(FauxPronote(), "2026-09-21", "2026-12-21", d)
        rej = PronoteEnregistre(f)
        self.assertEqual(P.normaliser(rej.lire_tout("2026-09-21", "2026-12-21")),
                         P.normaliser(FauxPronote().lire_tout("2026-09-21", "2026-12-21")))
        with self.assertRaises(coffre_secrets.EmplacementInterdit):
            enregistrer(FauxPronote(), "2026-09-21", "2026-12-21", RACINE_DEPOT / "enreg")


class Secrets(Temp):
    def test_droits_atomique_et_emplacements(self):
        f = coffre_secrets.ecrire("pronote", {"password": "jeton-fictif-123456"}, self.racine)
        self.assertEqual(coffre_secrets.lire("pronote", self.racine)["password"], "jeton-fictif-123456")
        if os.name == "posix":
            self.assertEqual(stat.S_IMODE(f.stat().st_mode), 0o600)
            self.assertEqual(stat.S_IMODE(f.parent.stat().st_mode), 0o700)
        self.assertEqual([p.name for p in f.parent.iterdir()], ["pronote.json"])
        with self.assertRaises(coffre_secrets.EmplacementInterdit):
            coffre_secrets.ecrire("x", {}, RACINE_DEPOT / "tmp_secrets")
        with self.assertRaises(coffre_secrets.EmplacementInterdit):
            coffre_secrets.ecrire("x", {}, Path(self.tmp.name) / "Library/Mobile Documents/com~apple~CloudDocs/j")
        self.assertEqual(coffre_secrets.masquer("abcdefghij"), "••••ij")
        self.assertNotIn("A1b2C3d4E5f6G7h8I9j0K1l2", coffre_secrets.nettoyer("erreur jeton=A1b2C3d4E5f6G7h8I9j0K1l2"))
        self.assertNotIn("1234", coffre_secrets.nettoyer("PIN 1234 refusé", ["1234"]))


def _faux_pronotepy(journal):
    """Un faux module pronotepy : mêmes signatures que la 2.15 (lues dans son code), aucune connexion réelle."""
    lundi = datetime(2026, 11, 30, 8, 0)
    piece = NS(id="f1", name="fiche.pdf", type=1, data=b"%PDF-1.4 fictif")
    lecons = [NS(id="l1", start=lundi, end=lundi.replace(hour=10), subject=NS(name="MATHEMATIQUES"), classrooms=["B12"], teacher_names=["M. X"],
                 canceled=False, status=None, test=False, content=NS(title="Second degré", description="Discriminant.", files=[piece])),
              NS(id="l2", start=lundi.replace(month=12, day=3, hour=13, minute=30), end=lundi.replace(month=12, day=3, hour=15, minute=30), subject=NS(name="ANGLAIS LV1"),
                 classrooms=[], teacher_names=[], canceled=False, status=None, test=True, content=None),
              NS(id="l3", start=lundi.replace(month=12, day=2), end=lundi.replace(month=12, day=2, hour=10), subject=NS(name="NSI"), classrooms=[], teacher_names=[],
                 canceled=True, status="Prof. absent", test=False, content=None)]
    devoirs = [NS(id="h1", subject=NS(name="HISTOIRE-GEOGRAPHIE"), date=date(2026, 12, 9), description="Réviser pour le DS", done=False, files=[],
                  set_done=lambda s: journal.append("ECRITURE INTERDITE"))]
    periode = NS(grades=[NS(id="g1", grade="13,5", out_of="20", coefficient="2", average="11,2", min="4", max="18", comment="DS 2",
                            date=date(2026, 11, 20), subject=NS(name="MATHEMATIQUES")),
                         NS(id="g2", grade="Abs", out_of="20", coefficient="1", average="10", min=None, max=None, comment=None,
                            date=date(2026, 11, 21), subject=NS(name="MATHEMATIQUES"))],
                 absences=[NS(id="a1", from_date=lundi.replace(day=5, month=11), to_date=lundi.replace(day=5, month=11, hour=10), justified=True)])

    class Client:
        def __init__(self, n):
            self.logged_in, self.n = True, n
            self.periods = [periode]

        @classmethod
        def token_login(cls, url, user, password, uuid, client_identifier=None, **k):
            journal.append(("token_login", password))
            return cls(int(password.rsplit("-", 1)[1]) + 1)

        @classmethod
        def qrcode_login(cls, qr, pin, uuid, device_name=None, **k):
            journal.append(("qrcode_login", pin))
            return cls(1)

        def export_credentials(self):
            return {"pronote_url": "https://exemple.invalid/pronote/", "username": "eleve-fictif", "password": f"jeton-{self.n}",
                    "client_identifier": "id-fictif", "uuid": "uuid-fictif"}

        def lessons(self, du, au):
            return [l for l in lecons if du <= l.start.date() <= au]

        def homework(self, du, au):
            return [h for h in devoirs if du <= h.date <= au]

        def information_and_surveys(self, *a, **k):
            return [NS(id="i1", creation_date=lundi, title="Info", content="Réunion.")]

    return types.SimpleNamespace(Client=Client)


class Reel(Temp):
    def test_connecteur_reel_avec_faux_pronotepy(self):
        journal = []
        sys.modules["pronotepy"] = _faux_pronotepy(journal)
        try:
            from projets.revisions.pronote import reel
            reel.premiere_connexion_qr({"login": "x", "jeton": "y", "url": "z"}, "0000", self.racine)
            self.assertEqual(coffre_secrets.lire("pronote", self.racine)["password"], "jeton-1")
            src = reel.PronoteReel(self.racine)
            src.aujourdhui = "2026-11-30"
            brut = src.lire_tout("2026-11-01", "2026-12-21")
            self.assertEqual(coffre_secrets.lire("pronote", self.racine)["password"], "jeton-2")   # nouveau jeton ré-enregistré
            self.assertEqual({e["id"]: e["statut"] for e in brut["edt"]}, {"l1": None, "l2": None, "l3": "annulé"})
            self.assertEqual([n["note"] for n in brut["notes"]], [13.5])                             # « Abs » ignorée
            ev = {e["id"]: e for e in brut["evaluations"]}
            self.assertEqual(set(ev), {"cours-l2", "devoir-h1"})
            self.assertTrue(ev["devoir-h1"]["incertain"])
            self.assertTrue(all(e["type"] is None for e in ev.values()))                             # jamais inventé
            self.assertEqual(brut["contenu_cours"][0]["titre"], "Second degré")
            self.assertEqual(src.telecharger(brut["pieces_jointes"][0]), ("fiche.pdf", b"%PDF-1.4 fictif"))
            r = synchro.synchroniser(src, "2026-11-30T07:00", "manuel", self.racine, dossiers=DOSSIERS, deposer=synchro.depot_dans(self.boite))
            self.assertEqual(r["statut"], "ok")
            self.assertTrue((self.boite / "Mathématiques/Second degré/fiche.pdf").is_file())
            self.assertNotIn("ECRITURE INTERDITE", journal)
        finally:
            sys.modules.pop("pronotepy", None)

    def test_lecture_seule_dans_le_code(self):
        code = (RACINE_DEPOT / "projets/revisions/pronote/reel.py").read_text(encoding="utf-8")
        actif = "\n".join(l for l in code.splitlines() if not l.strip().startswith("#") and "Interdit" not in l)
        for interdit in ("set_done(", ".post(", "send_message", "mark_as_read", ".put(", ".delete("):
            self.assertNotIn(interdit, actif)

    def test_demo_n_importe_jamais_le_reel(self):
        for f in list((RACINE_DEPOT / "demo").rglob("*.js")) + [RACINE_DEPOT / "projets/revisions/pronote/source.py",
                                                               RACINE_DEPOT / "projets/revisions/pronote/synchro.py"]:
            t = f.read_text(encoding="utf-8")
            self.assertNotIn("import pronotepy", t, f)
            self.assertNotIn("pronote.reel", t, f)
        import projets.revisions.pronote.reel  # noqa: F401  (s'importe sans pronotepy)
        self.assertNotIn("pronotepy", sys.modules)


class Conversion(unittest.TestCase):
    def test_nombres_et_controles(self):
        self.assertEqual(conv.nombre("13,5"), 13.5)
        self.assertIsNone(conv.nombre("Abs"))
        self.assertTrue(conv.MOTS_CONTROLE.search("DS mardi"))
        self.assertTrue(conv.MOTS_CONTROLE.search("interro de vocabulaire"))
        self.assertFalse(conv.MOTS_CONTROLE.search("exercices 3 et 4 page 12"))


if __name__ == "__main__":
    unittest.main()


class Trousseau(unittest.TestCase):
    """Les secrets vont dans le gestionnaire d'identifiants du système (faux keyring en mémoire ici)."""

    def test_keyring_prioritaire_et_repli(self):
        import types
        coffre = {}
        faux = types.SimpleNamespace(get_keyring=lambda: "faux", set_password=lambda s, n, v: coffre.__setitem__((s, n), v),
                                     get_password=lambda s, n: coffre.get((s, n)), delete_password=lambda s, n: coffre.pop((s, n)))
        with tempfile.TemporaryDirectory() as d:
            ancien = os.environ.get("DOSSIER_DONNEES")
            os.environ["DOSSIER_DONNEES"] = d
            sys.modules["keyring"] = faux
            try:
                self.assertIn("gestionnaire", coffre_secrets.ou())
                coffre_secrets.ecrire("pronote", {"password": "jeton-fictif"})
                self.assertEqual(coffre_secrets.lire("pronote")["password"], "jeton-fictif")
                self.assertFalse((Path(d) / "secrets" / "pronote.json").exists())        # rien sur le disque
                coffre_secrets.oublier("pronote")
                self.assertIsNone(coffre_secrets.lire("pronote"))
            finally:
                sys.modules.pop("keyring", None)
                os.environ.pop("DOSSIER_DONNEES") if ancien is None else os.environ.__setitem__("DOSSIER_DONNEES", ancien)
            self.assertIn("repli", coffre_secrets.ou())


class PlanB(Temp):
    def test_bascule_apres_deux_echecs_puis_retour(self):
        from projets.revisions.pronote.secours import SourceAvecSecours

        class Secours(FauxPronote):
            nom = "pawnote"
        principale = FauxPronote(panne=True)
        s = SourceAvecSecours(principale, Secours(), self.racine)
        for _ in range(2):
            with self.assertRaises(Exception):
                s.lire_tout("2026-11-01", "2026-12-21")
        self.assertEqual(s.nom, "pawnote")
        self.assertTrue(s.lire_tout("2026-11-01", "2026-12-21")["evaluations"])          # le secours répond
        appels = principale.appels
        s.lire_tout("2026-11-01", "2026-12-21")
        self.assertEqual(principale.appels, appels)                                         # pas de tentative en boucle
        principale.panne = False
        d = s.diagnostic("2026-11-01", "2026-12-21")
        self.assertTrue(d["ok"])
        self.assertEqual(s.nom, "faux")
        self.assertEqual(s.diagnostic("2026-11-01", "2026-12-21")["message"], "déjà vérifié aujourd'hui")
        r = synchro.synchroniser(s, "2026-11-30T07:00", "manuel", self.racine)
        self.assertEqual(r["statut"], "ok")

    def test_pont_pawnote_simule(self):
        from projets.revisions.pronote.pawnote import PronotePawnote
        coffre_secrets.ecrire("pronote", {"pronote_url": "https://x.invalid", "username": "u", "password": "jeton-1", "uuid": "u1"}, self.racine)
        vu = {}

        def executer(args, env):
            vu["env"] = json.loads(env["JARVIS_PRONOTE"])
            return json.dumps({"edt": [], "devoirs": [], "evaluations": [{"id": "x", "matiere": "M", "date": "2026-12-04"}],
                               "identifiants": {"pronote_url": "https://x.invalid", "username": "u", "password": "jeton-2", "uuid": "u1"}})
        src = PronotePawnote(self.racine, executer)
        self.assertEqual(src.lire_tout("2026-11-01", "2026-12-21")["evaluations"][0]["id"], "x")
        self.assertEqual(vu["env"]["password"], "jeton-1")
        self.assertEqual(coffre_secrets.lire("pronote_pawnote", self.racine)["password"], "jeton-2")
        self.assertEqual(FauxPronote().controles(), FauxPronote().lire_evaluations())                # noms du cahier des charges
