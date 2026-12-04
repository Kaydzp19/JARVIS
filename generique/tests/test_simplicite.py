"""G8/G10 — Simplicité et langues, vérifiées sur les DONNÉES (schémas, assistants pas à pas, fichiers de langue, code) :

- chaque réglage a un libellé, une aide d'une phrase (15 mots au plus, avec un exemple), une valeur par défaut valide
  et un exemple valide, en français et en anglais ;
- chaque assistant pas à pas a 7 étapes au plus (résumé compris) et couvre tous les champs utiles ;
- les deux langues ont les mêmes clés et les mêmes variables ; toutes les clés utilisées existent ;
- aucun texte écrit en dur dans l'interface ;
- aucun mot technique dans ce que montre le mode Simple.
"""
import json
import re
import unittest
from pathlib import Path

from noyau.schemas import EDITEURS, SCHEMAS, valider_champ
from noyau.registre import charger as charger_modules

RACINE = Path(__file__).resolve().parent.parent
FR = json.loads((RACINE / "interface" / "i18n" / "fr.json").read_text(encoding="utf-8"))
EN = json.loads((RACINE / "interface" / "i18n" / "en.json").read_text(encoding="utf-8"))
MODULES = charger_modules()
JARGON = ["json", "api", "regex", "token", "llm", "prompt", "webhook", "schema", "cron", "ocr", "booléen", "boolean",
          "payload", "endpoint", "backend", "frontend", "mcp", "oauth", "sdk", "config", "parser", "framework", "pipeline", "null", "id"]
# Champs volontairement absents des assistants pas à pas (gérés ailleurs, avec leur propre bouton).
HORS_ASSISTANT = {("projet", "archive")}


def groupes():
    """(racine i18n, champs) pour tous les réglages : réglages généraux, collections, réglages des modules."""
    for g, ch in SCHEMAS["reglages"].items():
        yield g, ch
    for nom, col in SCHEMAS["collections"].items():
        yield nom, col
    for mid, m in MODULES.items():
        yield f"module_{mid}", m["reglages"]


def mots(t):
    return re.findall(r"[\w’'-]+", t)


class TestChamps(unittest.TestCase):
    def test_chaque_champ_libelle_aide_defaut_exemple(self):
        n = 0
        for racine, champs in groupes():
            for k, c in champs.items():
                n += 1
                cle = f"champ.{racine}.{k}"
                with self.subTest(champ=cle):
                    for L, d, ex in [("fr", FR, "Ex."), ("en", EN, "E.g.")]:
                        self.assertTrue(d.get(cle + ".libelle", "").strip(), f"{L} : libellé manquant")
                        aide = d.get(cle + ".aide", "")
                        self.assertTrue(aide.strip(), f"{L} : aide manquante")
                        self.assertLessEqual(len(mots(aide)), 15, f"{L} : aide trop longue ({len(mots(aide))} mots) : {aide}")
                        self.assertIn(ex, aide, f"{L} : l'aide doit donner un exemple : {aide}")
                    self.assertIn("defaut", c)
                    self.assertIn("exemple", c)
                    self.assertIn(c.get("niveau"), ("simple", "avance"))
                    if c["type"] != "reference":
                        if not c.get("requis"):  # un nom obligatoire est vide au départ : la personne le choisit
                            self.assertEqual(valider_champ(c, c["defaut"], cle), [], "défaut invalide")
                        self.assertEqual(valider_champ(c, c["exemple"], cle), [], "exemple invalide")
                    for op in c.get("options", []) if c["type"] in ("choix", "multi") else []:
                        self.assertTrue(FR.get(f"choix.{racine}.{k}.{op}") and EN.get(f"choix.{racine}.{k}.{op}"), f"option sans texte : {op}")
        self.assertGreater(n, 80)

    def test_aucun_secret_demande_dans_la_version_web(self):
        # la version web ne se connecte à aucun service : aucune clé ni mot de passe n'est jamais demandé
        for nom, col in SCHEMAS["collections"].items():
            for k, c in col.items():
                self.assertFalse(c.get("sensible"), f"{nom}.{k}")


class TestAssistantsPasAPas(unittest.TestCase):
    def test_sept_etapes_au_plus_avec_resume(self):
        for nom, e in EDITEURS.items():
            with self.subTest(editeur=nom):
                self.assertLessEqual(len(e["etapes"]) + 1, 7)
                self.assertGreaterEqual(len(e["etapes"]), 1)
                for et in e["etapes"]:
                    for L in (FR, EN):
                        self.assertIn(f"etape.{nom}.{et['id']}", L)
                for L in (FR, EN):
                    for k in ("creer", "modifier", "nom"):
                        self.assertIn(f"editeur.{nom}.{k}", L)

    def test_tous_les_champs_sont_dans_leur_assistant(self):
        for nom, e in EDITEURS.items():
            champs = SCHEMAS["reglages"]["apparence"] if nom == "theme" else SCHEMAS["collections"][e["schema"]]
            vus = [k for et in e["etapes"] for k in et["champs"] + et.get("avance", [])]
            with self.subTest(editeur=nom):
                self.assertEqual(len(vus), len(set(vus)), "champ en double")
                for k in vus:
                    self.assertIn(k, champs)
                manquants = [k for k in champs if k not in vus and (nom, k) not in HORS_ASSISTANT]
                if nom == "theme":
                    manquants = []  # le thème ne reprend que l'apparence ; le reste est dans Réglages
                self.assertEqual(manquants, [])

    def test_avance_seulement_pour_les_champs_avances(self):
        for nom, e in EDITEURS.items():
            champs = SCHEMAS["reglages"]["apparence"] if nom == "theme" else SCHEMAS["collections"][e["schema"]]
            for et in e["etapes"]:
                for k in et["champs"]:
                    with self.subTest(editeur=nom, champ=k):
                        self.assertEqual(champs[k]["niveau"], "simple", "un champ avancé doit être replié")


class TestLangues(unittest.TestCase):
    def test_memes_cles(self):
        self.assertEqual(sorted(set(FR) - set(EN)), [])
        self.assertEqual(sorted(set(EN) - set(FR)), [])

    def test_aucun_texte_vide_et_memes_variables(self):
        for k in FR:
            with self.subTest(cle=k):
                self.assertTrue(FR[k].strip() and EN[k].strip())
                self.assertEqual(set(re.findall(r"\{(\w+)\}", FR[k])), set(re.findall(r"\{(\w+)\}", EN[k])))

    def test_pas_de_majuscules_forcees_ni_emoji(self):
        emoji = re.compile("[\U0001F300-\U0001FAFF☀-⛿✀-➿]")
        for L in (FR, EN):
            for k, v in L.items():
                with self.subTest(cle=k):
                    self.assertIsNone(emoji.search(v), v)
                    lettres = [c for c in v if c.isalpha()]
                    if len(lettres) > 6:
                        self.assertFalse(all(c.isupper() for c in lettres), "tout en majuscules : " + v)

    def test_toutes_les_cles_utilisees_existent(self):
        code = "\n".join(f.read_text(encoding="utf-8") for f in (RACINE / "interface").rglob("*.js") if "vendor" not in f.parts)
        html = (RACINE / "interface" / "index.html").read_text(encoding="utf-8")
        cles = set(re.findall(r"\bt\(\s*'([a-z_]+(?:\.[a-z0-9_-]+)+)'", code))
        cles |= set(re.findall(r"bouton\(\s*'([a-z_]+\.[a-z0-9_.]+)'", code))
        cles |= set(re.findall(r'data-t(?:-aria)?="([^"]+)"', html))
        self.assertGreater(len(cles), 100)
        manquantes = sorted(k for k in cles if k not in FR)
        self.assertEqual(manquantes, [])
        for f in ["interface/donnees/editeurs.json", "interface/donnees/intentions.json"]:
            json.loads((RACINE / f).read_text(encoding="utf-8"))
        for mid, m in MODULES.items():
            for k in (m["nom"], m["description"]):
                self.assertIn(k, FR)
            for p in m["permissions"]:
                self.assertIn(f"permission.{p}", FR)

    def test_aucun_texte_en_dur_dans_l_interface(self):
        trouve = []
        rx = [re.compile(r"creer\('[a-z0-9]+',\s*'[^']*',\s*'([^']*[A-Za-zÀ-ÿ]{3,}[^']*)'\)"),
              re.compile(r"\.(?:textContent|placeholder|title)\s*=\s*'([^']*[A-Za-zÀ-ÿ]{3,}[^']*)'"),
              re.compile(r"setAttribute\('aria-label',\s*'([^']*[A-Za-zÀ-ÿ]{3,}[^']*)'")]
        for f in sorted((RACINE / "interface" / "js").rglob("*.js")):
            texte = f.read_text(encoding="utf-8")
            for r in rx:
                trouve += [f"{f.name} : {m}" for m in r.findall(texte)]
        html = (RACINE / "interface" / "index.html").read_text(encoding="utf-8")
        corps = re.sub(r"<script.*?</script>|<head>.*?</head>", "", html, flags=re.S)
        trouve += [f"index.html : {m.strip()}" for m in re.findall(r">([^<>]+)<", corps) if re.search(r"[A-Za-zÀ-ÿ]{2,}", m)]
        self.assertEqual(trouve, [])


class TestJargon(unittest.TestCase):
    def textes_simples(self, L):
        out = {}
        for racine, champs in groupes():
            for k, c in champs.items():
                if c.get("niveau") == "simple":
                    for s in ("libelle", "aide"):
                        out[f"champ.{racine}.{k}.{s}"] = L[f"champ.{racine}.{k}.{s}"]
                    for op in c.get("options", []) if c["type"] in ("choix", "multi") else []:
                        out[f"choix.{racine}.{k}.{op}"] = L[f"choix.{racine}.{k}.{op}"]
        for k, v in L.items():
            if k.split(".")[0] in ("accueil", "etape", "pas", "conv", "entretien", "catalogue", "services", "nouveau_projet", "avis",
                                   "erreur", "solution", "depot", "planning", "glossaire", "edition", "reglages", "valider", "app"):
                out[k] = v
        return out

    def test_aucun_mot_technique_en_mode_simple(self):
        for nom, L in (("fr", FR), ("en", EN)):
            for k, v in self.textes_simples(L).items():
                if k in ("app.demo",) or k.startswith("reglages.expert"):
                    continue  # le fichier avancé est par nature avancé
                with self.subTest(langue=nom, cle=k):
                    t = v.lower()
                    for j in JARGON:
                        self.assertIsNone(re.search(r"(?<![\w.])" + re.escape(j) + r"(?![\w])", t), f"« {j} » dans : {v}")


if __name__ == "__main__":
    unittest.main()
