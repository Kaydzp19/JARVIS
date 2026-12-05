"""G1 à G9 — Comportement du noyau Python : projets étanches, registre de modules, dossier de données et historique,
export / import sans secrets, palette lisible, garde, traitement, planificateur,
objectifs, conversation et entretien.
"""
import copy
import json
import shutil
import tempfile
import unittest
from pathlib import Path

from noyau import cerveau, entretien, garde, intentions, modeles, objectifs, operations, planificateur, registre, traitement, widgets
from noyau.depot import GARDER, Depot
from noyau.schemas import (COLLECTIONS, SCHEMAS, config_vide, contraste, corriger, defauts, schema_collection, valider_config,
                           verifier_palette)
from noyau.textes import langues, traducteur

ICI = Path(__file__).resolve().parent
RACINE = ICI.parent
DONNEES = ICI / "fixtures"
t = traducteur("fr")


def projet_complet():
    c = config_vide()
    c, p = operations.ajouter(c, "projets", {"nom": "Étude", "ecriture": True})
    c, a = operations.ajouter(c, "assistants", {"nom": "Relecteur", "projet": p})
    c, m = operations.ajouter(c, "modeles_sortie", {"nom": "Séance", "projet": p})
    c, _ = operations.ajouter(c, "traitements", {"nom": "Dépôt", "projet": p, "assistant": a, "modele": m})
    c, _ = operations.ajouter(c, "widgets", {"titre": "Pages", "projet": p})
    c, _ = operations.ajouter(c, "services", {"nom": "Mesures", "type": "csv", "contenu": "date,v\n2026-01-01,3", "projet": p})
    return c, p


class TestVersionVide(unittest.TestCase):
    def test_tout_est_vide_et_coupe_sauf_le_cerveau(self):
        c = config_vide()
        self.assertEqual(valider_config(c), [])
        for nom in COLLECTIONS:
            if nom == "widgets":  # seuls les widgets de base de l'accueil, avec leur état vide expliqué
                self.assertEqual([w["base"] for w in c[nom]], SCHEMAS["accueil_defaut"])
                self.assertTrue(all(w["projet"] is None for w in c[nom]))
                continue
            self.assertEqual(c[nom], [], nom)
        actifs = [m for m, e in c["modules"].items() if e["actif"]]
        self.assertEqual(actifs, ["cerveau"])
        self.assertEqual(c["accueil"], {"projet": False, "widgets": False, "service": False})
        self.assertFalse(c["reglages"]["autorisations"]["cloud"] if "cloud" in c["reglages"]["autorisations"] else False)


class TestProjets(unittest.TestCase):
    def test_creer_renommer_archiver_supprimer(self):
        c, p = projet_complet()
        self.assertEqual(p, "etude")
        self.assertEqual(valider_config(c), [])
        c2, p2 = operations.ajouter(c, "projets", {"nom": "Étude"})
        self.assertEqual(p2, "etude-2")
        c = operations.renommer_projet(c, p, "Étude du soir")
        self.assertEqual(c["projets"][0]["nom"], "Étude du soir")
        self.assertEqual(c["projets"][0]["id"], p, "renommer garde l'identifiant (les liens restent bons)")
        c = operations.archiver_projet(c, p)
        self.assertTrue(c["projets"][0]["archive"])
        c3, e = operations.supprimer_projet(c, p)
        self.assertTrue(e and e[0]["code"] == "confirmation", "supprimer demande toujours une confirmation")
        self.assertEqual(c3, c)
        c4, e = operations.supprimer_projet(c, p, confirmation=True)
        self.assertEqual(e, [])
        for nom in COLLECTIONS:
            reste = [x for x in c4[nom] if not (nom == "widgets" and x.get("base") and x.get("projet") is None)]
            self.assertEqual(reste, [], f"tout ce qui appartient au projet part avec lui : {nom}")

    def test_etancheite(self):
        c, p = projet_complet()
        c, q = operations.ajouter(c, "projets", {"nom": "Autre"})
        c, a2 = operations.ajouter(c, "assistants", {"nom": "Ailleurs", "projet": q})
        x = copy.deepcopy(c)
        x["traitements"][0]["assistant"] = a2  # un traitement du projet 1 ne peut pas utiliser l'assistant du projet 2
        self.assertIn("autre_projet", [e["code"] for e in valider_config(x)])
        self.assertEqual(sorted(operations.elements_du_projet(c, q)["assistants"][0].items()),
                         sorted(next(a for a in c["assistants"] if a["id"] == a2).items()))
        self.assertEqual(operations.elements_du_projet(c, p)["assistants"][0]["nom"], "Relecteur")

    def test_assistant_ne_depasse_pas_les_droits_du_projet(self):
        c, p = projet_complet()
        a = {**c["assistants"][0], "outils": ["lire_notes", "ecrire_notes"], "ecriture": "ecrire_projet"}
        proj = {**c["projets"][0], "ecriture": False}
        self.assertEqual(garde.outils_permis(a, proj), ["lire_notes"])
        self.assertFalse(garde.peut_ecrire(a, proj))
        self.assertTrue(garde.peut_ecrire(a, c["projets"][0]))
        self.assertEqual(schema_collection("assistant")["ecriture"]["defaut"], "lecture_seule")


class TestRegistre(unittest.TestCase):
    def test_modules_presents_et_valides(self):
        m = registre.charger()
        self.assertEqual(len(m), 10)
        for mid, man in m.items():
            self.assertEqual(registre.verifier_manifeste(man), [], mid)
        self.assertTrue(m["cerveau"]["toujours_actif"])
        for d in ("voix", "mails", "veille", "controle_pc", "agenda", "briefing"):
            self.assertFalse(m[d]["disponible_web"], d)
            self.assertEqual((m[d]["reglages"], m[d]["widgets"], m[d]["pages"]), ({}, [], []), "aucun réglage simulé")
            self.assertEqual(registre.activer(config_vide(), d, True)[1][0]["code"], "indisponible")
            c = config_vide()
            c["modules"][d].update(actif=True, permissions_acceptees=True)
            self.assertIn("indisponible", [e["code"] for e in valider_config(c)])

    def test_permissions_avant_activation(self):
        c = config_vide()
        c2, e = registre.activer(c, "planificateur", False)
        self.assertEqual(e[0]["code"], "permissions_a_accepter")
        self.assertTrue(e[0]["params"]["permissions"])
        c3, e = registre.activer(c, "planificateur", True)
        self.assertEqual(e, [])
        self.assertTrue(c3["modules"]["planificateur"]["actif"])
        c3, _ = operations.ajouter_widget_base(c3, "taches")[0], None
        c4, e = registre.desactiver(c3, "planificateur")
        self.assertFalse(c4["modules"]["planificateur"]["actif"])
        self.assertFalse(any(w.get("base") == "taches" for w in c4["widgets"]), "ses widgets quittent l'accueil")
        self.assertEqual(registre.desactiver(c, "cerveau")[1][0]["code"], "toujours_actif")

    def test_ajouter_et_retirer_un_module_sans_toucher_au_noyau(self):
        with tempfile.TemporaryDirectory() as d:
            d = Path(d)
            shutil.copytree(RACINE / "interface" / "modules", d / "modules")
            nouveau = {"id": "meteo", "nom": "module.meteo.nom", "description": "module.meteo.description", "disponible_web": True,
                       "toujours_actif": False, "permissions": ["notifier"], "reglages": {}, "widgets": [], "pages": [], "connecteurs": []}
            (d / "modules" / "meteo").mkdir()
            (d / "modules" / "meteo" / "module.json").write_text(json.dumps(nouveau), encoding="utf-8")
            m = registre.charger(d / "modules")
            self.assertIn("meteo", m)
            c, e = registre.activer(config_vide(), "meteo", True, m)
            self.assertEqual(e, [])
            shutil.rmtree(d / "modules" / "meteo")
            self.assertNotIn("meteo", registre.charger(d / "modules"))

    def test_manifeste_invalide_ignore(self):
        self.assertTrue(registre.verifier_manifeste({"id": "x"}))


class TestDepot(unittest.TestCase):
    def test_dossier_hors_depot_projets_separes_historique_et_sauvegardes(self):
        with tempfile.TemporaryDirectory() as d:
            dep = Depot(d)
            self.assertEqual(dep.charger(), config_vide())
            c, p = projet_complet()
            self.assertEqual(dep.enregistrer(c, "création"), [])
            self.assertTrue((Path(d) / "projets" / p / "projet.json").is_file())
            self.assertTrue((Path(d) / "projets" / p / "donnees").is_dir())
            proj = json.loads((Path(d) / "projets" / p / "projet.json").read_text(encoding="utf-8"))
            self.assertEqual(len(proj["assistants"]), 1)
            self.assertEqual(dep.charger(), c)
            for i in range(GARDER + 5):
                c = operations.renommer_projet(c, p, f"Étude {i}")
                self.assertEqual(dep.enregistrer(c, f"renommer {i}"), [])
            self.assertEqual(len(dep.historique()), GARDER)
            self.assertEqual(len(dep.sauvegardes()), GARDER)
            self.assertEqual(dep.charger()["projets"][0]["nom"], f"Étude {GARDER + 4}")
            self.assertEqual(dep.restaurer(dep.sauvegardes()[-1]), [])
            self.assertEqual(dep.charger()["projets"][0]["nom"], f"Étude {GARDER + 3}")
            mauvaise = copy.deepcopy(c); next(w for w in mauvaise["widgets"] if not w.get("base"))["type"] = "camembert"
            self.assertTrue(dep.enregistrer(mauvaise, "x"), "une configuration invalide n'est jamais écrite")

    def test_suppression_de_projet(self):
        with tempfile.TemporaryDirectory() as d:
            dep = Depot(d)
            c, p = projet_complet()
            dep.enregistrer(c, "a")
            c2, _ = operations.supprimer_projet(c, p, True)
            dep.enregistrer(c2, "b")
            self.assertFalse((Path(d) / "projets" / p / "projet.json").exists())
            self.assertEqual(dep.charger()["projets"], [])


class TestEchange(unittest.TestCase):
    def test_export_sans_secret_et_aller_retour(self):
        c, p = projet_complet()
        doc = operations.exporter(c)
        texte = json.dumps(doc, ensure_ascii=False)
        self.assertNotIn("fictive-123", texte, "aucune clé de service exportée")
        c2, e = operations.importer(json.loads(texte), valider_config)
        self.assertEqual(e, [])
        self.assertEqual(c2, operations.sans_secrets(c))
        self.assertEqual(operations.exporter(c2), doc)

    def test_import_invalide_message_simple(self):
        for doc in [None, {"format": "autre"}, {"format": "jarvis-generique-export", "config": {**config_vide(), "widgets": [{"id": "x"}]}}]:
            c, e = operations.importer(doc, valider_config)
            self.assertIsNone(c)
            self.assertTrue(e)
            for err in e:
                self.assertIn(f"erreur.{err['code']}", json.loads((RACINE / "interface" / "i18n" / "fr.json").read_text(encoding="utf-8")))


class TestApparence(unittest.TestCase):
    def test_contraste_garde_45(self):
        app = defauts(json.loads((RACINE / "interface" / "donnees" / "schemas.json").read_text(encoding="utf-8"))["reglages"]["apparence"])
        self.assertEqual(verifier_palette(app), [])
        mauvais = {**app, "palette_accent": "#0a0f16"}
        e = verifier_palette(mauvais)
        self.assertEqual(e[0]["code"], "contraste")
        propose = e[0]["params"]["propose"]
        self.assertGreaterEqual(contraste(propose, app["palette_fond"]), 4.5)
        self.assertGreaterEqual(contraste(corriger("#808080", "#7f7f7f"), "#7f7f7f"), 4.5)
        for fond in ("#ffffff", "#000000", "#123456", "#f0e68c"):
            self.assertGreaterEqual(max(contraste("#f1f8ff", fond), contraste("#0b1220", fond)), 4.5)


class TestVerrous(unittest.TestCase):
    def test_quatre_verrous_jamais_modifiables(self):
        self.assertEqual(len(garde.VERROUS), 4)
        for v in garde.VERROUS:
            self.assertFalse(garde.autoriser(v, "ia", True)[0])
            self.assertFalse(garde.autoriser(v, "personne", False)[0])
            self.assertTrue(garde.autoriser(v, "personne", True)[0])
        self.assertFalse(garde.modifier_verrous([])[0])


class TestTraitementEtModeles(unittest.TestCase):
    def test_chaine_complete(self):
        c, p = projet_complet()
        mod = {"nom": "Séance", "sections": [{"type": "quiz", "titre": "", "consigne": "", "n": 8}, {"type": "fiche", "titre": "", "consigne": "", "n": 0},
                                             {"type": "explication", "titre": "", "consigne": "", "n": 0}, {"type": "exercices", "titre": "", "consigne": "", "n": 0}],
               "nommage": "{date}-{sujet}"}
        tr = {**c["traitements"][0], "etapes": ["extraire", "classer", "restructurer", "verifier", "valider", "ranger"]}
        f = {"nom": "cours_fictif.txt", "contenu": (DONNEES / "cours_fictif.txt").read_text(encoding="utf-8")}
        r = traitement.executer(tr, f, {"date": "2026-01-05", "projet": "Étude", "assistant": c["assistants"][0], "modele": mod}, t)
        self.assertEqual((r["couverture"], r["douteux"]), (1.0, []), "un vrai lecteur lit tout, rien n'est deviné")
        self.assertEqual((r["statut"], r["raison"]), ("a_valider", "a_completer"), "sans IA : gabarit à compléter, à valider")
        note = r["note"]["contenu"]
        for s in ("Quiz", "Fiche", "Explication", "Exercices", t("rendu.sans_ia"), t("rendu.attendu.quiz", n=8), t("rendu.source")):
            self.assertIn(s, note)
        self.assertIn(f["contenu"].splitlines()[0], note, "le texte source est recopié tel quel")
        self.assertNotIn("____", note, "aucune question inventée")
        self.assertEqual(r["note"]["fichier"], "Rangé/2026-01-05-Cours-fictif.md")
        r2 = traitement.executer(tr, {"nom": "x.zip", "contenu": ""}, {}, t)
        self.assertEqual((r2["statut"], r2["raison"]), ("a_classer", "type_inconnu"))

    def test_types_non_lus_ranges_sans_faux_contenu(self):
        tr = {"etapes": ["extraire", "verifier", "valider", "ranger"], "dossier": "Cours"}
        for nom in ("document_fictif.pdf", "photo.jpg", "voix.m4a", "diapos.pptx", "texte.docx"):
            r = traitement.executer(tr, {"nom": nom, "contenu": "%PDF n'importe quoi"}, {}, t)
            self.assertEqual((r["statut"], r["raison"], r["note"], r["dossier"]), ("non_lu", "lecture_indisponible", None, "Cours"), nom)

    def test_vrais_lecteurs(self):
        ext = traitement.extraire
        self.assertEqual([s["texte"] for s in ext("a.csv", "date;pages\n2026-01-02;12\n")["segments"]], ["date · pages", "2026-01-02 · 12"])
        self.assertEqual([s["texte"] for s in ext("a.json", '{"livre": {"titre": "A", "pages": [3, 4.0]}, "fini": true}')["segments"]],
                         ["livre.titre : A", "livre.pages.1 : 3", "livre.pages.2 : 4", "fini : true"])
        ics = (DONNEES / "agenda_fictif.ics").read_text(encoding="utf-8")
        self.assertEqual(len(ext("a.ics", ics)["segments"]), len(planificateur.lire_ics(ics)))
        self.assertTrue(ext("a.json", "pas du json")["mal_forme"])
        self.assertEqual(traitement.executer({"etapes": ["extraire"]}, {"nom": "a.json", "contenu": "{"}, {}, t)["raison"], "mal_forme")

    def test_quatre_modeles_fournis_neutres(self):
        for langue in langues():
            fournis = modeles.modeles_fournis(traducteur(langue))
            self.assertEqual(len(fournis), 4)
            for m in fournis:
                out = modeles.rendre(m, {"sujet": "S", "date": "2026-01-05", "projet": "P", "sources": ["Une phrase assez longue ici."]}, traducteur(langue))
                self.assertTrue(out.startswith("# "))

    def test_variables(self):
        self.assertEqual(modeles.variables("{sujet} {date} {projet} {inconnu}", {"sujet": "A", "date": "D", "projet": "P"}), "A D P {inconnu}")


class TestPlanificateur(unittest.TestCase):
    def setUp(self):
        self.blocs = planificateur.lire_ics((DONNEES / "agenda_fictif.ics").read_text(encoding="utf-8"))
        self.regle = {"id": "r", "nom": "Séances", "duree": 60, "frequence": 3, "jours": ["lun", "mar", "mer", "jeu", "ven"], "priorite": 2, "charge_max": 120}

    def test_seances_dans_les_blocs_et_hors_occupe(self):
        occ = [{"debut": "2026-01-05T17:00", "fin": "2026-01-05T19:00", "titre": "occupé"}]
        plan = planificateur.planifier([self.regle], self.blocs, occ, "2026-01-05")
        self.assertEqual(len(plan), 3)
        for s in plan:
            self.assertFalse(s["debut"].startswith("2026-01-05"))
            self.assertTrue(any(b["debut"] <= s["debut"] and s["fin"] <= b["fin"] for b in self.blocs))

    def test_deplacement_manuel_respecte(self):
        plan = planificateur.planifier([self.regle], self.blocs, [], "2026-01-05")
        manuel = [{**plan[0], "debut": "2026-01-07T15:00", "fin": "2026-01-07T16:00", "manuel": True}]
        nouveau = planificateur.planifier([self.regle], self.blocs, [], "2026-01-05", manuel)
        self.assertIn(manuel[0], nouveau)
        self.assertEqual(len(nouveau), 3)


class TestObjectifsEtCerveau(unittest.TestCase):
    def test_un_seul_scenario_realiste(self):
        s = objectifs.scenario({"depart": 0, "actuel": 4, "cible": 20, "rythme": 2})
        self.assertEqual(s["score"], 20)
        a, b = s["fourchette_semaines"]
        self.assertLessEqual(a, 8)
        self.assertGreaterEqual(b, 8)
        self.assertEqual([j["horizon"] for j in s["jalons"]], ["court", "moyen", "long"])

    def test_reve_et_idee(self):
        notes = [{"id": "a", "projet": "p", "titre": "A", "contenu": "rivières océans nuages"},
                 {"id": "b", "projet": "p", "titre": "B", "contenu": "rivières océans pluie"},
                 {"id": "c", "projet": "q", "titre": "C", "contenu": "rivières océans pluie"}]
        r = cerveau.rever(notes)
        self.assertTrue(r["liens"])
        for l in r["liens"]:
            self.assertNotIn("c", l[:2], "pas de lien entre projets différents")
        self.assertIn(cerveau.idee(notes, "2026-01-05"), {"a", "b", "c"})


class TestConversation(unittest.TestCase):
    def test_intentions(self):
        self.assertEqual(intentions.reconnaitre("Crée un projet")["id"], "creer_projet")
        w = intentions.reconnaitre("Ajoute un widget qui affiche mes pages lues")
        self.assertEqual((w["id"], w["widget"]["titre"]), ("ajouter_widget", "Mes pages lues"))
        self.assertEqual(intentions.reconnaitre("Renomme l'assistant en Nova")["argument"], "Nova")
        self.assertEqual(intentions.reconnaitre("Que fait l'heure du rêve ?", {"module_cerveau.reve_heure": "Heure du rêve"})["cle"],
                         "module_cerveau.reve_heure")
        self.assertEqual(intentions.reconnaitre("bonjour")["id"], "inconnu")

    def test_entretien_cinq_questions_vers_a_valider(self):
        self.assertEqual(len(entretien.QUESTIONS), 5)
        prop = entretien.construire({"but": "Je veux un projet pour lire plus de livres", "sources": "des photos de pages",
                                     "widgets": "ma progression", "assistants": "un résumé", "rythme": "3 fois 30 minutes"}, t, "agenda")
        c, pid = operations.appliquer_proposition(config_vide(), prop)
        c["calendriers"].append({"id": "agenda", "nom": "A", "contenu": "", "cible": True})
        self.assertEqual(valider_config(c), [])
        self.assertTrue(pid)
        self.assertTrue(c["widgets"] and c["assistants"])


class TestWidgets(unittest.TestCase):
    def test_huit_types_et_six_sources(self):
        w = schema_collection("widget")
        # huit types à choisir ; « hologramme » n'existe que par une scène épinglée (caché dans l'éditeur)
        self.assertEqual(len([o for o in w["type"]["options"] if o not in w["type"].get("caches", [])]), 8)
        self.assertEqual(w["type"]["caches"], ["hologramme"])
        self.assertEqual(len(w["source"]["options"]), 6)
        self.assertEqual(widgets.valeur({"type": "courbe", "source": "fichier", "valeur": (DONNEES / "progression.csv").read_text(encoding="utf-8")})["serie"],
                         [8, 11, 12, 14, 15])
        self.assertEqual(widgets.valeur({"type": "jauge", "valeur": "42", "seuil": 40})["etat"], "alerte")
        self.assertIsNone(widgets.calculer("10/0"))


if __name__ == "__main__":
    unittest.main()
