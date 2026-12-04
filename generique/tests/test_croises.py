"""Tests croisés : le noyau Python et son jumeau JavaScript donnent EXACTEMENT les mêmes résultats.

Couvre : validation de la configuration, palette (contraste), rendu des modèles de sortie, traitement d'un fichier,
planificateur, score et scénario d'objectif, intentions de la conversation, entretien, widgets, opérations, rêve, garde.
Lance Node sur tests/js/croise.mjs ; ignoré proprement si Node est absent.
"""
import copy
import json
import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

from noyau import cerveau, entretien, garde, intentions, modeles, objectifs, operations, planificateur, traitement, widgets
from noyau.schemas import config_vide, contraste, corriger, valider_config, verifier_palette
from noyau.textes import traducteur

ICI = Path(__file__).resolve().parent
DONNEES = ICI / "fixtures"
NODE = shutil.which("node")

PY = {
    "valider_config": lambda c: valider_config(c),
    "valider_palette": verifier_palette,
    "contraste": contraste,
    "corriger": corriger,
    "rendre": lambda m, ctx, l: modeles.rendre(m, ctx, traducteur(l)),
    "nom_fichier": modeles.nom_fichier,
    "modeles_fournis": lambda l: modeles.modeles_fournis(traducteur(l)),
    "executer": lambda tr, f, ctx, l: traitement.executer(tr, f, ctx, traducteur(l)),
    "lire_ics": planificateur.lire_ics,
    "planifier": planificateur.planifier,
    "comparer": planificateur.comparer,
    "lundi": planificateur.lundi,
    "scenario": objectifs.scenario,
    "radar": objectifs.radar,
    "reconnaitre": intentions.reconnaitre,
    "construire": lambda r, l, c: entretien.construire(r, traducteur(l), c),
    "valeur": widgets.valeur,
    "calculer": widgets.calculer,
    "slug": operations.slug,
    "ajouter": operations.ajouter,
    "supprimer_projet": operations.supprimer_projet,
    "exporter": operations.exporter,
    "appliquer_proposition": operations.appliquer_proposition,
    "deplacer_widget": operations.deplacer_widget,
    "rever": cerveau.rever,
    "idee": cerveau.idee,
    "autoriser": garde.autoriser,
    "outils_permis": garde.outils_permis,
}


def config_complete():
    """Une configuration fictive complète, construite avec les opérations du noyau."""
    c = config_vide()
    c, p = operations.ajouter(c, "projets", {"nom": "Étude", "ecriture": True})
    c, a = operations.ajouter(c, "assistants", {"nom": "Relecteur", "projet": p, "ecriture": "ecrire_projet", "outils": ["lire_notes", "ecrire_notes"]})
    c, m = operations.ajouter(c, "modeles_sortie", {"nom": "Séance", "projet": p, "sections": [
        {"type": "quiz", "titre": "", "consigne": "", "n": 8}, {"type": "fiche", "titre": "", "consigne": "", "n": 0},
        {"type": "explication", "titre": "", "consigne": "", "n": 0}, {"type": "exercices", "titre": "", "consigne": "", "n": 0}]})
    c, _ = operations.ajouter(c, "traitements", {"nom": "Dépôt", "projet": p, "assistant": a, "modele": m,
                                                  "etapes": ["extraire", "classer", "restructurer", "verifier", "valider", "ranger"]})
    c, k = operations.ajouter(c, "calendriers", {"nom": "Agenda", "contenu": (DONNEES / "agenda_fictif.ics").read_text(encoding="utf-8"), "cible": True})
    c, _ = operations.ajouter(c, "regles", {"nom": "Séances", "projet": p, "calendrier": k})
    c, _ = operations.ajouter(c, "widgets", {"titre": "Pages", "type": "courbe", "valeur": "1, 2, 3", "projet": p})
    c, _ = operations.ajouter(c, "services", {"nom": "Mesures", "type": "csv", "contenu": "date,v\n2026-01-01,3", "projet": p})
    c, _ = operations.ajouter(c, "objectifs", {"nom": "Lire", "domaine": "Lecture", "depart": 0, "actuel": 4, "cible": 20, "rythme": 2})
    return c


def cas():
    c = config_complete()
    p = c["projets"][0]["id"]
    tr = c["traitements"][0]
    mod = c["modeles_sortie"][0]
    ass = c["assistants"][0]
    cours = (DONNEES / "cours_fictif.txt").read_text(encoding="utf-8")
    ics = (DONNEES / "agenda_fictif.ics").read_text(encoding="utf-8")
    blocs = planificateur.lire_ics(ics)
    invalides = []
    x = copy.deepcopy(c); x["traitements"][0]["assistant"] = "inconnu"; invalides.append(x)
    x = copy.deepcopy(c); x["reglages"]["apparence"]["palette_accent"] = "#0a0f16"; invalides.append(x)
    x = copy.deepcopy(c); x["widgets"][0]["type"] = "camembert"; invalides.append(x)
    x = copy.deepcopy(c); x["projets"][0]["nom"] = ""; invalides.append(x)
    x = copy.deepcopy(c); x["traitements"][0]["cloud"] = True; invalides.append(x)
    x = copy.deepcopy(c); x["regles"][0]["duree"] = 5000; invalides.append(x)
    x = copy.deepcopy(c); x["format"] = "autre"; invalides.append(x)
    x = copy.deepcopy(c); x["assistants"][0]["projet"] = None; invalides.append(x)
    regle = c["regles"][0]
    L = []
    for cfg in [config_vide(), c] + invalides:
        L.append(("valider_config", [cfg]))
    for app in [c["reglages"]["apparence"], {**c["reglages"]["apparence"], "palette_fond": "#ffffff"},
                {**c["reglages"]["apparence"], "palette_accent": "#777777", "palette_fond": "#888888"}]:
        L.append(("valider_palette", [app]))
    for a, b in [("#4cc9ff", "#05080d"), ("#777777", "#888888"), ("#ffffff", "#000000")]:
        L += [("contraste", [a, b]), ("corriger", [a, b])]
    ctx = {"sujet": "Le cycle", "date": "2026-01-05", "projet": "Étude", "sources": [cours]}
    for langue in ["fr", "en"]:
        L.append(("rendre", [mod, ctx, langue]))
        L.append(("modeles_fournis", [langue]))
        for mf in modeles.modeles_fournis(traducteur(langue)):
            L.append(("rendre", [mf, ctx, langue]))
        for f in [{"nom": "cours_fictif.txt", "contenu": cours}, {"nom": "note.md", "contenu": "Une note simple. Elle parle du sol et des racines."},
                  {"nom": "document_fictif.pdf", "contenu": "%PDF-1.4"}, {"nom": "image.png", "contenu": ""},
                  {"nom": "mesures.csv", "contenu": "date;pages\r\n2026-01-02;12\r\n\"2026-01-03\";8"},
                  {"nom": "d.json", "contenu": '{"livre": {"titre": "A", "pages": [3, 4.5, null]}, "fini": false, "liste": []}'},
                  {"nom": "mal.json", "contenu": "{"}, {"nom": "agenda.ics", "contenu": ics},
                  {"nom": "inconnu.xyz", "contenu": "x"}, {"nom": "vide.txt", "contenu": "  \n"}]:
            for a in [ass, {**ass, "ecriture": "lecture_seule"}, None]:
                L.append(("executer", [tr, f, {"date": "2026-01-05", "projet": "Étude", "assistant": a, "modele": mod}, langue]))
        L.append(("executer", [{**tr, "classer_mode": "assistant", "classer_regles": "eau: Sciences\nsol: Terre"},
                               {"nom": "c.md", "contenu": cours}, {"date": "2026-01-05", "projet": "Étude", "assistant": ass, "modele": mod}, langue]))
        L.append(("construire", [{"but": "Je veux un projet pour lire plus de livres", "sources": "des photos de pages",
                                  "widgets": "ma progression", "assistants": "un résumé", "rythme": "3 fois 30 minutes"}, langue, "agenda"]))
        L.append(("construire", [{"but": "jardin", "sources": "non", "widgets": "rien", "assistants": "aucun", "rythme": "non"}, langue, None]))
    for n in ["dans 2 jours", "2026-01-05-Le cycle.md", "{date}-{sujet}-{projet}"]:
        L.append(("nom_fichier", [n, ctx]))
    L.append(("lire_ics", [ics]))
    L.append(("lundi", ["2026-01-08"]))
    occupes = [{"debut": "2026-01-06T17:00", "fin": "2026-01-06T18:00", "titre": "x"}]
    for r in [regle, {**regle, "duree": 90, "frequence": 5, "jours": ["lun", "mer"]}, {**regle, "charge_max": 30}]:
        L.append(("planifier", [[r], blocs, occupes, "2026-01-05", []]))
    plan = planificateur.planifier([regle], blocs, [], "2026-01-05")
    manuel = [{**plan[0], "debut": "2026-01-07T15:00", "fin": "2026-01-07T16:00", "manuel": True}]
    L.append(("planifier", [[regle], blocs, [], "2026-01-05", manuel]))
    L.append(("comparer", [plan, plan[1:]]))
    for o in c["objectifs"] + [{"nom": "x", "domaine": "y", "depart": 10, "actuel": 10, "cible": 10, "rythme": 1},
                               {"nom": "x", "domaine": "y", "depart": 100, "actuel": 80, "cible": 50, "rythme": 3}]:
        L.append(("scenario", [o, 3, 3, 6]))
    L.append(("radar", [c["objectifs"] + [{"nom": "b", "domaine": "Sport", "depart": 0, "actuel": 5, "cible": 10, "rythme": 1}]]))
    lib = {"apparence.taille_texte": "Taille du texte", "module_cerveau.reve_heure": "Heure du rêve"}
    for phrase in ["Crée un projet", "Ajoute un widget qui affiche mes pages lues", "Renomme l'assistant en Nova",
                   "Que fait l'heure du rêve ?", "aide", "bonjour", "Add a widget that shows my steps", "rename the assistant to Max", "Appelle-toi Nova !", "call yourself Zed",
                   "ajoute un widget courbe qui affiche mon poids", "Ajoute un widget"]:
        L.append(("reconnaitre", [phrase, lib]))
    donnees = {"notes": [{"titre": "N", "contenu": "1\n2\n3"}], "a_valider": [1, 2], "plan": [{"titre": "S", "debut": "2026-01-05T17:00"}],
               "services": {"s": [{"valeur": "4"}, {"valeur": "6"}]}}
    for w in [{"type": "nombre", "source": "calcul", "valeur": "somme(1;2;3) * 2"}, {"type": "jauge", "valeur": "42", "seuil": 40},
              {"type": "courbe", "source": "fichier", "valeur": (DONNEES / "progression.csv").read_text(encoding="utf-8")},
              {"type": "liste", "valeur": "- a\n- b"}, {"type": "radar", "valeur": "A: 3\nB: 5\nC: x"},
              {"type": "texte", "source": "module", "valeur": "prochaine"}, {"type": "nombre", "source": "module", "valeur": "a_valider"},
              {"type": "compteur", "source": "note", "valeur": "N"}, {"type": "courbe", "source": "service", "valeur": "s"},
              {"type": "nombre", "valeur": "nan"}, {"type": "nombre", "valeur": "1e3", "seuil": 5, "sens": "au_dessous"},
              {"type": "courbe", "valeur": '[{"a": 1}, {"a": 2.5}]'}]:
        L.append(("valeur", [w, donnees]))
    for e in ["2+3*4", "(2+3)*4", "10/0", "moyenne(2;4;9)", "max(1;7)", "2 +", "abc", "-3--2"]:
        L.append(("calculer", [e]))
    for n in ["Étude du soir !", "  ", "Ça & là", "x" * 80]:
        L.append(("slug", [n]))
    L.append(("ajouter", [c, "projets", {"nom": "Étude"}]))
    L.append(("supprimer_projet", [c, p, False]))
    L.append(("supprimer_projet", [c, p, True]))
    L.append(("exporter", [c]))
    prop = entretien.construire({"but": "lire", "sources": "photos", "widgets": "progression", "assistants": "résumé", "rythme": "2 fois"},
                                traducteur("fr"), c["calendriers"][0]["id"])
    L.append(("appliquer_proposition", [c, prop]))
    L.append(("appliquer_proposition", [c, {"objectifs": [{"nom": "Marcher", "domaine": "Sport", "depart": 0, "actuel": 1, "cible": 5, "rythme": 1}]}]))
    L.append(("deplacer_widget", [c, c["widgets"][0]["id"], -1]))
    notes = [{"id": f"n{i}", "projet": "a" if i % 2 else "b", "titre": f"Note {i}", "contenu": "rivières océans nuages " + ("planète" if i % 3 else "racines")}
             for i in range(7)]
    L += [("rever", [notes, 100]), ("rever", [notes, 3]), ("idee", [notes, "2026-01-05"]), ("idee", [[], "2026-01-05"])]
    for action in ["argent", "lire_notes"]:
        for acteur in ["ia", "personne"]:
            for conf in [False, True]:
                L.append(("autoriser", [action, acteur, conf]))
    L.append(("outils_permis", [ass, c["projets"][0]]))
    L.append(("outils_permis", [ass, {**c["projets"][0], "ecriture": False}]))
    return [{"f": f, "args": a} for f, a in L]


def normal(x):
    """Forme comparable : JSON (tuples → listes, 1.0 == 1)."""
    return json.loads(json.dumps(x, ensure_ascii=False, sort_keys=True))


@unittest.skipUnless(NODE, "Node absent")
class TestsCroises(unittest.TestCase):
    def test_python_egal_js(self):
        L = cas()
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as f:
            json.dump(L, f, ensure_ascii=False)
            chemin = f.name
        try:
            r = subprocess.run([NODE, str(ICI / "js" / "croise.mjs"), chemin], capture_output=True, text=True, encoding="utf-8", timeout=120)
        finally:
            os.unlink(chemin)
        self.assertEqual(r.returncode, 0, r.stderr)
        js = json.loads(r.stdout)
        self.assertEqual(len(js), len(L))
        self.assertGreaterEqual(len(L), 100)
        for i, c in enumerate(L):
            with self.subTest(i=i, f=c["f"]):
                self.assertNotIn("erreur", js[i], js[i].get("erreur"))
                self.assertEqual(normal(js[i]["ok"]), normal(PY[c["f"]](*copy.deepcopy(c["args"]))))


if __name__ == "__main__":
    unittest.main()
