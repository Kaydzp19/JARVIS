"""
Non-fuite des données SENSIBLES (Pronote, mails, Gemini, agenda, cours personnels, santé), sur données FICTIVES :
jamais vers un service cloud (routeur), jamais dans un événement de calendrier, jamais dans un journal ni dans le
flux d'événements, jamais dans le dépôt. Lancé par la CI à chaque push.
"""

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from noyau.regions import ganglions, planif, seance

RACINE = Path(__file__).resolve().parent.parent
DEMO = RACINE / "demo/donnees/revisions"
MARQUEURS = ["13/20", "11,5", "moyenne", "appréciation", "Des efforts, à poursuivre.", "justifiée"]


def lire(n):
    return json.loads((DEMO / n).read_text(encoding="utf-8"))


class NonFuite(unittest.TestCase):
    def test_routeur_ne_sort_jamais_une_note_sensible(self):
        for difficulte in range(1, 7):
            fiche = {"difficulte": difficulte, "sensible": True, "contexte_jetons": 200000, "type": "resume"}
            permis, _ = ganglions.niveaux_permis(fiche, {"nuit": True, "api_eur": 0, "abonnement": 0})
            self.assertTrue(all(k <= 4 for k in permis), (difficulte, permis))

    def test_calendrier_sans_donnee_scolaire(self):
        pr, ag, co = lire("pronote.json"), lire("agenda.json"), lire("coffre.json")["fichiers"]
        noms = {c["id"]: c["nom"] for c in ag["calendriers"]}
        ev = [dict(e, calendrier_nom=noms[e["calendrier"]]) for e in ag["evenements"]]
        doss = sorted({f["chemin"].split("/")[0] for f in co if "/" in f["chemin"]})
        p = planif.planifier(pr, ev, doss, {d: seance.chapitres_existants(co, d) for d in doss}, [], "2026-11-30T07:00")
        for s in p["seances"]:
            e = planif.contenu_evenement(s, "cal-rev", "Révisions")
            self.assertEqual(planif.controle_sensible(e, pr), [])
            texte = json.dumps(e, ensure_ascii=False)
            for m in MARQUEURS:
                self.assertNotIn(m, texte)

    def test_flux_d_evenements_et_journaux_sans_contenu(self):
        from modules.pronote import synchro
        from modules.pronote.source import FauxPronote
        from noyau import evenements
        with tempfile.TemporaryDirectory() as d:
            synchro.synchroniser(FauxPronote(), "2026-11-30T07:00", "manuel", d)
            tout = json.dumps(evenements.flux(racine=d), ensure_ascii=False)
            base = Path(d) / "pronote" / "pronote.db"
            self.assertTrue(base.is_file())                           # les données restent dans ~/.jarvis (local)
            for m in MARQUEURS:
                self.assertNotIn(m, tout)
        for t in ("pronote", "revisions"):
            self.assertTrue(evenements.valider({"type": t, "donnees": {"action": "synchro" if t == "pronote" else "retour", "texte": "x"}}))

    def test_journal_du_coffre_sans_texte_de_note(self):
        from noyau import coffre_revisions as CR
        from noyau.test_coffre_revisions import faux_coffre
        with tempfile.TemporaryDirectory() as d:
            coffre = Path(d) / "R"
            coffre.mkdir()
            faux_coffre(coffre)
            c = CR.CoffreRevisions(coffre, Path(d) / "j", {"machine_ecriture": "PC"}, machine="PC", dormir=lambda s: None)
            c.ecrire_note("Mathématiques", "24 │ 11 - Note secrète", "CONTENU-TRES-PRIVE\n", "test")
            self.assertNotIn("CONTENU-TRES-PRIVE", (c.etat / "journal.jsonl").read_text(encoding="utf-8"))

    def test_depot_public_sans_secret_ni_donnee_perso(self):
        r = subprocess.run([sys.executable, str(RACINE / "outils/scan_secrets.py"), "--tout"], cwd=RACINE, capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout[-2000:])
        for f in sorted(DEMO.glob("*.json")) + sorted(DEMO.parent.glob("*.json")):
            d = json.loads(f.read_text(encoding="utf-8"))
            if isinstance(d, dict) and "avertissement" in d:
                self.assertIn("FICTI", d["avertissement"].upper(), f.name)


    def test_sante_et_mails_ne_sortent_pas(self):
        """Santé et mails : la notification ne porte que des nombres ; rien de détaillé dans le journal du notifieur."""
        from types import SimpleNamespace

        from modules.messagerie import module as MM
        from modules.notifications.notifieur import CanalFactice, Notifieur
        from modules.revisions import matin
        from modules.sante.source import SanteFactice
        with tempfile.TemporaryDirectory() as d:
            ctx = SimpleNamespace(mode="DEMO", dossier=Path(d))
            res = MM.recevoir("mail_lire", {}, ctx)
            self.assertTrue(all(isinstance(v, int) for v in res.values()), res)
            f = CanalFactice()
            n = Notifieur([f], Path(d) / "n")

            class R:
                def briefing(self, jour, ton, extras):
                    from noyau.regions import briefing
                    return briefing.construire(dict({"date": jour}, **extras), ton)
            matin.au_reveil(R(), n, "2026-11-29", SanteFactice().lire())
            n.notifier("Mail", "Alerte de sécurité sur votre compte", "urgent", sensible=True)
            envoye = json.dumps(f.recus, ensure_ascii=False) + (Path(d) / "n" / "journal.jsonl").read_text(encoding="utf-8")
            for mot in ("sommeil", "cardiaque", "6 h 06", "Alerte de sécurité", "banque"):
                self.assertNotIn(mot, envoye)

    def test_v3_notes_matieres_seances_ne_fuient_pas(self):
        """V3 : créneaux remplis (titre neutre, aucune note ni moyenne), notification de progression (un nombre, sans matière),
        ligne de réorganisation sans note, glossaire sans donnée."""
        from noyau.regions import creneaux as C
        from noyau.regions import progression as P
        base = RACINE / "demo/donnees/eleve"
        lire = lambda n: json.loads((base / n).read_text(encoding="utf-8"))  # noqa: E731
        pr, ag, prof, hist = lire("pronote.json"), lire("agenda.json"), lire("profils.json")["profils"], lire("historique.json")["seances"]
        noms = {c["id"]: c["nom"] for c in ag["calendriers"]}
        ev = [dict(e, calendrier_nom=noms[e["calendrier"]]) for e in ag["evenements"]]
        t = "2026-11-30T07:00"
        plan = C.remplir(C.creneaux_revision(ev, "Révisions", t), C.besoins(pr, prof, hist, t[:10]), prof, pr, t)
        ops = C.operations(plan["affectations"], [e for e in ev if e["calendrier_nom"] == "Révisions"], {}, "Révisions")["operations"]
        notes_eleve = {str(n["note"]).replace(".0", "") for n in pr["notes"]}
        for o in ops:
            self.assertRegex(o["titre"], r"^Révision : [^\d/]+$")
            self.assertNotRegex(o["notes"], r"\d+([.,]\d+)?\s*/\s*20|moyenne|coefficient")
            self.assertEqual(planif.controle_sensible({"titre": o["titre"], "notes": o["notes"]}, pr), [])
        m = P.maitrise(hist, pr["chapitres"], t[:10])
        n = P.ligne_notification(P.predictions(pr, m, plan["affectations"], t[:10]))
        self.assertRegex(n, r"^Préparation du prochain contrôle : \d+ % \(estimation\)\.$")
        for nom in pr["noms_matieres"].values():
            self.assertNotIn(nom.lower(), n.lower())
        pr2 = json.loads(json.dumps(pr))
        pr2["notes"].append({"matiere": "SVT", "date": "2026-11-29", "note": 4.5, "sur": 20, "coefficient": 1})
        lignes = C.expliquer(plan, C.remplir(C.creneaux_revision(ev, "Révisions", t), C.besoins(pr2, prof, hist, t[:10]), prof, pr2, t, precedent=plan),
                             C.causes(pr, pr2, [], []))
        self.assertFalse(any("4,5" in l or "4.5" in l or "/20" in l for l in lignes))
        self.assertTrue(notes_eleve)

if __name__ == "__main__":
    unittest.main()
