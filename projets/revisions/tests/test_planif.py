"""Planificateur des révisions et calendrier dédié (données FICTIVES de demo/projets/revisions/donnees/revisions)."""

import json
import unittest
from pathlib import Path

from projets.revisions.planification import planif as P
from projets.revisions.seances import seance as S

BASE = Path(__file__).resolve().parents[3] / "demo/projets/revisions/donnees/revisions"
MAINTENANT = "2026-11-30T07:00"
CAL = "cal-rev"


def donnees():
    pr = json.loads((BASE / "pronote.json").read_text(encoding="utf-8"))
    ag = json.loads((BASE / "agenda.json").read_text(encoding="utf-8"))
    co = json.loads((BASE / "coffre.json").read_text(encoding="utf-8"))["fichiers"]
    noms = {c["id"]: c["nom"] for c in ag["calendriers"]}
    ev = [dict(e, calendrier_nom=noms[e["calendrier"]]) for e in ag["evenements"]]
    doss = sorted({f["chemin"].split("/")[0] for f in co if "/" in f["chemin"]})
    ex = {d: S.chapitres_existants(co, d) for d in doss}
    return pr, ev, doss, ex


def plan(r=None, historique=(), precedent=None, evenements=None, maintenant=MAINTENANT):
    pr, ev, doss, ex = donnees()
    return P.planifier(pr, ev if evenements is None else evenements, doss, ex, list(historique), maintenant, r, precedent)


class Dates(unittest.TestCase):
    def test_aller_retour(self):
        for iso in ["1970-01-01", "2026-11-30", "2028-02-29", "2026-12-31"]:
            self.assertEqual(P.iso_jour(P.jour_num(iso)), iso)
        self.assertEqual(P.jour_semaine(P.jour_num("2026-11-30")), 0)   # lundi
        self.assertEqual(P.jour_semaine(P.jour_num("2026-12-06")), 6)   # dimanche


class Besoin(unittest.TestCase):
    def test_controles_d_abord_et_raison(self):
        p = plan()
        top = p["besoins"][0]
        self.assertEqual((top["matiere"], top["chapitre"]), ("Mathématiques", "Second degré"))
        self.assertIn("contrôle dans 4 jours", top["raison"])
        self.assertEqual(len({(b["matiere"], S.norm(b["chapitre"])) for b in p["besoins"]}), len(p["besoins"]))
        self.assertEqual(sum(1 for b in p["besoins"] if b["matiere"] == "Histoire-Géographie"), 1)

    def test_poids_reglables(self):
        r = {k: 0.0 for k in P.PLANIF if k.startswith("poids_")}
        r["poids_couverture"] = 1.0
        p = plan(r)
        self.assertTrue(all(b["score"] in (0.3, 1.0) for b in p["besoins"]))

    def test_oubli_et_ressenti(self):
        h = [{"id": "x", "matiere": "Mathématiques", "chapitre": "Second degré", "date": "2026-11-29", "fait": True, "ressenti": "facile"}]
        b = {x["matiere"]: x for x in plan(historique=h)["besoins"]}["Mathématiques"]
        self.assertEqual(b["facteurs"]["oubli"], 0.0)
        h[0]["ressenti"] = "difficile"
        b = {x["matiere"]: x for x in plan(historique=h)["besoins"]}["Mathématiques"]
        self.assertAlmostEqual(b["facteurs"]["oubli"], 8 / 15)


class Placement(unittest.TestCase):
    def setUp(self):
        self.r = P.reglages_planif()
        self.p = plan()
        self.pr, self.ev, _, _ = donnees()

    def test_toutes_les_contraintes(self):
        s = self.p["seances"]
        self.assertGreaterEqual(len(s), 8)
        self.assertTrue(all(x["raison"] for x in self.p["refus"]))           # 1 h en semaine : des refus, toujours expliqués
        par_jour = {}
        for x in s:
            par_jour.setdefault(x["debut"][:10], []).append(x)
            j, m = P.instant(x["debut"])
            self.assertLessEqual(m + x["duree"], P.mn(self.r["coucher"]) - self.r["marge_sommeil"], "garde de sommeil")
            blocs, _ = P.occupations(j, self.pr, self.ev, self.r)
            for a, b, lib in blocs:
                self.assertFalse(a < m + x["duree"] and b > m, f"{x['debut']} chevauche {lib}")
            if x["controle"]:
                self.assertLess(x["debut"][:10], x["controle"]["date"], "séance avant le contrôle")
            self.assertEqual(sum(d for _, d in x["deroule"]), x["duree"])
        for jour, xs in par_jour.items():
            xs.sort(key=lambda x: x["debut"])
            self.assertLessEqual(len(xs), self.r["max_seances_jour"])
            self.assertLessEqual(sum(x["duree"] for x in xs), P.minutes_max(P.jour_num(jour), self.r))
            for a, b in zip(xs, xs[1:]):
                self.assertNotEqual(a["matiere"], b["matiere"], "deux fois la même matière d'affilée")
            self.assertEqual(len({x["chapitre"] for x in xs}), len(xs))

    def test_complete_est_10_10_40(self):
        c = next(x for x in self.p["seances"] if x["type"] == "complete")
        self.assertEqual(c["deroule"], [["quiz", 10], ["lecture", 10], ["exercices", 40]])

    def test_derniere_ligne_droite_la_veille(self):
        dld = [x for x in self.p["seances"] if x["type"] == "derniere_ligne_droite"]
        self.assertEqual({x["matiere"] for x in dld}, {"Mathématiques", "Anglais"})
        for x in dld:
            self.assertEqual(P.jour_num(x["controle"]["date"]) - P.jour_num(x["debut"][:10]), 1)

    def test_cours_annule_libere_le_creneau(self):
        self.assertTrue(any(x["debut"].startswith("2026-12-03T13:30") for x in self.p["seances"]))

    def test_evenement_libre_ne_bloque_pas_et_journee_souple(self):
        blocs, _ = P.occupations(P.jour_num("2026-12-01"), self.pr, self.ev, self.r)
        self.assertFalse(any("Famille" in lib for _, _, lib in blocs))
        self.assertIn("2026-12-06", self.p["souples"])
        self.assertLessEqual(sum(1 for x in self.p["seances"] if x["debut"].startswith("2026-12-06")), 1)
        p = plan({"journee_entiere": "bloquant"})
        self.assertFalse(any(x["debut"].startswith("2026-12-06") for x in p["seances"]))

    def test_blocs_de_travail_remplis_en_premier(self):
        # « Révision perso » (mercredi 17 h) est un bloc de travail : la séance y va en premier
        self.assertTrue(any(x["debut"].startswith("2026-12-02T17") for x in self.p["seances"]))
        self.assertEqual(P.blocs_travail(P.jour_num("2026-12-02"), self.ev, self.r), [[1020, 1080]])
        sans = plan({"blocs_travail": ""})                                   # réglage vide : l'événement redevient occupé
        self.assertFalse(any(x["debut"].startswith("2026-12-02T17") for x in sans["seances"]))

    def test_charge_1h_semaine_3h_week_end_et_forme(self):
        self.assertEqual(P.minutes_max(P.jour_num("2026-12-01"), self.r), 60)
        self.assertEqual(P.minutes_max(P.jour_num("2026-12-05"), self.r), 180)
        self.assertEqual(P.minutes_max(P.jour_num("2026-12-05"), P.reglages_planif({"forme": {"2026-12-05": 0.5}})), 90)

    def test_jamais_pendant_le_mode_sommeil(self):
        p = plan({"sommeil": [["2026-12-05T00:00", "2026-12-05T12:00"]]})
        self.assertFalse(any("2026-12-05T00:00" <= x["debut"] < "2026-12-05T12:00" for x in p["seances"]))

    def test_calendrier_exclu(self):
        p = plan({"calendriers_exclus": ["Sport"]})
        blocs, _ = P.occupations(P.jour_num("2026-11-30"), self.pr, self.ev, P.reglages_planif({"calendriers_exclus": ["Sport"]}))
        self.assertFalse(any("Sport" in lib for _, _, lib in blocs))
        self.assertTrue(p["seances"])

    def test_garde_de_charge_refuse_et_explique(self):
        p = plan({"max_seances_jour": 1, "max_minutes_jour": 60})
        self.assertTrue(p["refus"])
        self.assertTrue(all(r["raison"] for r in p["refus"]))
        jours = [x["debut"][:10] for x in p["seances"]]
        self.assertEqual(len(jours), len(set(jours)))

    def test_jours_off(self):
        p = plan({"jours_off": [2]})   # mercredi
        self.assertFalse(any(x["debut"].startswith("2026-12-02") for x in p["seances"]))


class Replanification(unittest.TestCase):
    def test_stable_si_rien_ne_change(self):
        p1 = plan()
        p2 = plan(precedent=p1)
        self.assertEqual(p2["differences"], [])
        self.assertEqual([x["debut"] for x in p1["seances"]], [x["debut"] for x in p2["seances"]])

    def test_nouvel_evenement_deplace_peu_avec_raison(self):
        p1 = plan()
        pr, ev, _, _ = donnees()
        ev2 = ev + [{"uid": "sport-x", "calendrier": "cal-sport", "calendrier_nom": "Sport", "debut": "2026-12-01T15:00",
                     "fin": "2026-12-01T18:00", "titre": "Stage", "disponibilite": "occupé", "journee": False}]
        p2 = plan(precedent=p1, evenements=ev2)
        dep = [d for d in p2["differences"] if d["action"] == "deplacement"]
        self.assertTrue(dep)
        self.assertTrue(all("agenda Sport" in d["raison"] for d in dep if d["avant"].startswith("2026-12-01")))
        self.assertLessEqual(len(p2["differences"]), 4)
        sans = plan(precedent=p1, evenements=ev2, r={"stabilite": False})
        self.assertGreaterEqual(len(sans["differences"]), len(p2["differences"]))

    def test_verrou_garde_sa_place(self):
        p1 = plan()
        sid = p1["seances"][3]["id"]
        p1b, err = P.deplacer_par_toi(p1, sid, "2026-12-06T10:00")
        self.assertEqual(err, "")
        p2 = plan(precedent=p1b)
        s = next(x for x in p2["seances"] if x["id"] == sid)
        self.assertEqual((s["debut"], s["verrou"]), ("2026-12-06T10:00", True))

    def test_glisser_deposer_refuse_si_charge_ou_sommeil(self):
        p1 = plan()
        jour = p1["seances"][0]["debut"][:10]
        autre = next(x for x in p1["seances"] if x["debut"][:10] != jour)
        _, err = P.deplacer_par_toi(p1, autre["id"], jour + "T20:30")
        self.assertIn("garde de charge", err)
        _, err = P.deplacer_par_toi(p1, p1["seances"][-1]["id"], "2026-12-06T21:50")
        self.assertIn("garde de sommeil", err)

    def test_pas_fait_donne_un_rattrapage(self):
        p1 = plan()
        s = p1["seances"][0]
        p1b, h = P.enregistrer_retour(p1, [], s["id"], False)
        self.assertEqual(next(x for x in p1b["seances"] if x["id"] == s["id"])["statut"], "pas_faite")
        p2 = plan(historique=h, precedent=p1b, maintenant="2026-11-30T20:00")
        r = [x for x in p2["seances"] if x["type"] == "rattrapage"]
        self.assertEqual(len(r), 1)
        self.assertIn("rattrapage", r[0]["raison"])
        _, h2 = P.enregistrer_retour(p1, [], s["id"], True, "correct")
        self.assertEqual(h2[0]["ressenti"], "correct")

    def test_plan_applique_sans_chevauchement(self):
        for niveau in (1, 2, 3, 4):
            p1 = plan()
            p1b, h = P.enregistrer_retour(p1, [], p1["seances"][0]["id"], False)
            p2 = plan(historique=h, precedent=p1b)
            a = P.plan_applique(p1b, p2, niveau)
            s = [x for x in a["seances"] if x["statut"] == "prevue"]
            for i, x in enumerate(s):
                for y in s[i + 1:]:
                    self.assertFalse(P._chevauche(x, y), f"niveau {niveau} : {x['debut']} {y['debut']}")
            par_jour = {}
            for x in a["seances"]:
                par_jour.setdefault(x["debut"][:10], []).append(x)
            self.assertTrue(all(len(v) <= 3 and sum(x["duree"] for x in v if x["statut"] == "prevue") <= P.minutes_max(P.jour_num(k), P.reglages_planif())
                                for k, v in par_jour.items()), niveau)

    def test_seance_proche_ou_passee_jamais_deplacee(self):
        p1 = plan()
        s = p1["seances"][0]
        pr, ev, _, _ = donnees()
        ev2 = ev + [{"uid": "x", "calendrier": "cal-fam", "calendrier_nom": "Famille", "debut": s["debut"], "fin": s["fin"],
                     "titre": "Imprévu", "disponibilite": "occupé", "journee": False}]
        moins_1h = s["debut"][:11] + P.hhmm(P.instant(s["debut"])[1] - 30)
        p2 = plan(precedent=p1, evenements=ev2, maintenant=moins_1h)
        self.assertEqual(next(x for x in p2["seances"] if x["id"] == s["id"])["debut"], s["debut"])

    def test_autonomie(self):
        p1 = plan()
        pr, ev, _, _ = donnees()
        ev2 = ev + [{"uid": "x", "calendrier": "cal-sport", "calendrier_nom": "Sport", "debut": "2026-12-01T15:00",
                     "fin": "2026-12-01T18:00", "titre": "Stage", "disponibilite": "occupé", "journee": False}]
        p2 = plan(precedent=p1, evenements=ev2)
        for n in (1, 2, 3, 4):
            auto, attente = P.appliquer_autonomie(p2["differences"], n)
            self.assertEqual(len(auto) + len(attente), len(p2["differences"]))
        self.assertEqual(P.appliquer_autonomie(p2["differences"], 1)[0], [])
        a2 = P.plan_applique(p1, p2, 2)
        self.assertTrue(all(d["action"] != "ajout" for d in a2["propositions"]))
        dep = [d for d in p2["differences"] if d["action"] == "deplacement"]
        if dep:
            s = next(x for x in a2["seances"] if x["id"] == dep[0]["id"])
            self.assertEqual(s["debut"], dep[0]["avant"])   # niveau 2 : le déplacement attend ta validation
        self.assertEqual(P.plan_applique(None, p1, 1)["seances"], [])


class Calendrier(unittest.TestCase):
    def setUp(self):
        self.pr, self.ev, _, _ = donnees()
        self.p = plan()
        self.dedie = [e for e in self.ev if e["calendrier"] == CAL]

    def _ops(self, p=None, index=None, dedie=None, maintenant=MAINTENANT, r=None):
        return P.operations_calendrier(p or self.p, index or {}, self.dedie if dedie is None else dedie, maintenant, CAL, "Révisions", r)

    def test_creation_puis_rejeu_sans_doublon(self):
        o = self._ops()
        self.assertEqual({x["op"] for x in o["operations"]}, {"creer"})
        self.assertTrue(P.garde_proprietaire(o["operations"], {}, self.dedie, CAL))
        evts, idx, journal = P.appliquer_operations(self.dedie, {}, o["operations"], MAINTENANT)
        self.assertEqual(len(journal), len(o["operations"]))
        o2 = self._ops(index=idx, dedie=evts)
        self.assertEqual(o2["operations"], [])
        self.assertEqual(len({e["uid"] for e in evts}), len(evts))

    def test_contenu_sans_donnee_sensible(self):
        for s in self.p["seances"]:
            e = P.contenu_evenement(s, CAL, "Révisions")
            self.assertEqual(P.controle_sensible(e, self.pr), [], e)
            self.assertEqual(e["titre"], f"Révision : {s['matiere']}")                # titre neutre : ni chapitre ni note
            self.assertEqual(e["alerte_min"], 15)
            self.assertTrue(e["url"].startswith("obsidian://open?vault=R%C3%A9visions&file="))
        e = P.contenu_evenement(self.p["seances"][0], CAL, "Révisions")
        self.assertTrue(P.controle_sensible(dict(e, notes=e["notes"] + "\nDernière note : 13/20"), self.pr))
        self.assertTrue(P.controle_sensible(dict(e, notes="moyenne de la classe 11,5"), self.pr))
        self.assertTrue(P.controle_sensible(dict(e, notes=self.pr["appreciations"]["MATHEMATIQUES"]), self.pr))
        self.assertTrue(P.controle_sensible(dict(e, notes=self.pr["contenu_cours"][0]["texte"]), self.pr))
        self.assertTrue(P.controle_sensible(dict(e, note_eleve=13), self.pr))

    def test_autres_calendriers_intacts(self):
        autres = ["cal-sport", "cal-fam"]
        avant = P.empreinte(self.ev, autres)
        o = self._ops()
        evts, _, _ = P.appliquer_operations(self.dedie, {}, o["operations"], MAINTENANT)
        tout = [e for e in self.ev if e["calendrier"] != CAL] + evts
        self.assertEqual(P.empreinte(tout, autres), avant)
        self.assertIn("rev-kayd", {e["uid"] for e in evts})   # ton événement perso est intact

    def test_garde_proprietaire(self):
        o = self._ops()["operations"]
        with self.assertRaises(P.HorsCalendrierDedie):
            P.garde_proprietaire([dict(o[0], evenement=dict(o[0]["evenement"], calendrier="cal-sport"))], {}, self.dedie, CAL)
        with self.assertRaises(P.HorsCalendrierDedie):
            P.garde_proprietaire([{"op": "supprimer", "id": "x", "evenement": {"uid": "rev-kayd", "calendrier": CAL}}], {}, self.dedie, CAL)
        with self.assertRaises(P.HorsCalendrierDedie):
            P.garde_proprietaire([{"op": "deplacer", "id": "x", "evenement": {"uid": "jarvis-x", "calendrier": CAL}}], {}, self.dedie, CAL)

    def test_tu_deplaces_donc_verrou(self):
        o = self._ops()
        evts, idx, _ = P.appliquer_operations(self.dedie, {}, o["operations"], MAINTENANT)
        cible = next(e for e in evts if e.get("jarvis"))
        evts2 = [dict(e, debut="2026-12-05T10:00", fin="2026-12-05T11:00") if e["uid"] == cible["uid"] else e for e in evts]
        ch = P.changements_utilisateur(idx, evts2)
        self.assertEqual(len(ch["deplacees"]), 1)
        p2 = P.integrer_changements(self.p, ch)
        s = next(x for x in p2["seances"] if P.uid_evenement(x["id"]) == cible["uid"])
        self.assertTrue(s["verrou"])
        self.assertEqual(s["debut"], "2026-12-05T10:00")
        p3 = plan(precedent=p2)
        self.assertEqual(next(x for x in p3["seances"] if x["id"] == s["id"])["debut"], "2026-12-05T10:00")
        self.assertEqual(self._ops(p3, ch["index"], evts2)["operations"], [x for x in self._ops(p3, ch["index"], evts2)["operations"]
                                                                          if x["id"] != s["id"]])

    def test_tu_supprimes_donc_pas_recree_et_une_proposition(self):
        o = self._ops()
        evts, idx, _ = P.appliquer_operations(self.dedie, {}, o["operations"], MAINTENANT)
        cible = next(e for e in evts if e.get("jarvis"))
        evts2 = [e for e in evts if e["uid"] != cible["uid"]]
        ch = P.changements_utilisateur(idx, evts2)
        self.assertEqual(len(ch["supprimees"]), 1)
        o2 = self._ops(index=ch["index"], dedie=evts2)
        self.assertEqual(o2["operations"], [])
        self.assertTrue(o2["ignores"])
        sid = ch["supprimees"][0]
        ailleurs = dict(self.p, seances=[dict(x, debut=x["debut"][:11] + "21:00", fin=x["debut"][:11] + "21:30") if x["id"] == sid else x
                                         for x in self.p["seances"]])
        o3 = self._ops(ailleurs, ch["index"], evts2)
        self.assertEqual(len(o3["propositions"]), 1)
        idx2 = P.marquer_proposition(ch["index"], sid)
        self.assertEqual(self._ops(ailleurs, idx2, evts2)["propositions"], [])

    def test_quota_fenetre_et_passe(self):
        o = self._ops(r={"quota_calendrier": 3})
        self.assertEqual(len(o["operations"]), 3)
        self.assertTrue(o["reportees"])
        tard = self._ops(maintenant="2026-12-10T07:00")
        self.assertEqual(tard["operations"], [])

    def test_retrait_d_une_seance_supprime_son_evenement(self):
        o = self._ops()
        evts, idx, _ = P.appliquer_operations(self.dedie, {}, o["operations"], MAINTENANT)
        sid = self.p["seances"][-1]["id"]
        p2 = dict(self.p, seances=[x for x in self.p["seances"] if x["id"] != sid])
        o2 = self._ops(p2, idx, evts)
        self.assertEqual([(x["op"], x["id"]) for x in o2["operations"]], [("supprimer", sid)])
        P.garde_proprietaire(o2["operations"], idx, evts, CAL)

    def test_lien_mis_a_jour_quand_la_note_existe(self):
        o = self._ops()
        evts, idx, _ = P.appliquer_operations(self.dedie, {}, o["operations"], MAINTENANT)
        s = self.p["seances"][0]
        o2 = P.operations_calendrier(self.p, idx, evts, MAINTENANT, CAL, "Révisions", None, {s["id"]: f"{s['matiere']}/24 │ 11 - Second degré.md"})
        self.assertEqual([x["op"] for x in o2["operations"]], ["deplacer"])
        self.assertIn("%E2%94%82", o2["operations"][0]["evenement"]["url"])

    def test_echeances_option(self):
        self.assertFalse(any(x["id"].startswith("ech-") for x in self._ops()["operations"]))
        o = P.operations_calendrier(self.p, {}, self.dedie, MAINTENANT, CAL, "Révisions", {"echeances": True, "quota_calendrier": 50},
                                    pronote=self.pr)
        ech = [x for x in o["operations"] if x["id"].startswith("ech-")]
        self.assertEqual(len(ech), 2)   # le contrôle du 09/12 est hors de la fenêtre de 7 jours
        for x in ech:
            self.assertEqual(P.controle_sensible(x["evenement"], self.pr), [])


if __name__ == "__main__":
    unittest.main()
