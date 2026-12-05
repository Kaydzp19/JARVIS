"""W3 — Ce qui est publié en ligne : SEULEMENT le dossier interface/, sans test ni document de développeur.

- vercel.json publie interface/ (pas de construction, aucun framework) avec les en-têtes de sécurité et une CSP stricte ;
- la liste des fichiers publiés ne contient ni test, ni démo, ni document de développeur ;
- les DONNÉES FICTIVES de la première ouverture (choix de la personne qui publie) tiennent dans DEUX fichiers
  (donnees/fictif.json, js/noyau/fictif.js), marquées « jarvis-fictif » et signalées à l'écran (« Données fictives ») ;
  ailleurs, aucun mot de démo ou de faux (code, textes, modules, schémas) ;
- aucune ressource extérieure (polices, scripts, images locales), aucun script dans la page ;
- le cache hors ligne connaît exactement les fichiers publiés ;
- titre, description et icône neutres : aucun nom de personne.
"""
import json
import re
import unittest
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
PUBLIE = RACINE / "interface"
TIERS = {"vendor", "polices"}  # moteur 3D et polices, copiés tels quels avec leur licence
EXTENSIONS = {".html", ".css", ".js", ".json", ".svg", ".woff2", ".webmanifest", ".txt"}
# Mots qui trahiraient une donnée de démonstration ou un faux dans l'application publiée.
# Les données fictives : seulement ces fichiers, et le mot « fictif » seulement pour les charger et les signaler.
FICTIF = {"donnees/fictif.json", "js/noyau/fictif.js"}
INTERDITS = ["démo", "demo", "fictitious", "exemple-api", "exemple-demo", "%scan", "bac à sable",
             "sandbox", "simulé", "simulée", "simulated", "faux service", "fake", "[illisible]", "[inaudible]", "lorem"]


def publies():
    return sorted(p for p in PUBLIE.rglob("*") if p.is_file() and "__pycache__" not in p.parts)


def relatif(p):
    return p.relative_to(PUBLIE).as_posix()


class TestPublication(unittest.TestCase):
    def test_vercel_publie_seulement_interface(self):
        v = json.loads((RACINE / "vercel.json").read_text(encoding="utf-8"))
        self.assertEqual(v["outputDirectory"], "interface")
        self.assertIsNone(v["framework"])
        self.assertIsNone(v["buildCommand"])
        self.assertNotIn("redirects", v, "plus de redirection vers /interface/ : interface/ EST la racine")
        entetes = {h["key"]: h["value"] for r in v["headers"] if r["source"] == "/(.*)" for h in r["headers"]}
        self.assertEqual(entetes["X-Content-Type-Options"], "nosniff")
        self.assertEqual(entetes["Referrer-Policy"], "no-referrer")
        self.assertIn("microphone=()", entetes["Permissions-Policy"])
        csp = dict(x.strip().split(" ", 1) for x in entetes["Content-Security-Policy"].split(";") if x.strip())
        self.assertEqual(csp["default-src"], "'self'")
        self.assertEqual(csp["script-src"], "'self'", "aucun script en ligne ni extérieur")
        self.assertEqual(csp["connect-src"], "'self'", "aucun envoi vers un autre domaine")
        for d, val in csp.items():
            self.assertNotIn("unsafe", val, d)
            self.assertNotRegex(val, r"https?:|\*", f"{d} : aucune source extérieure")

    def test_aucun_fichier_de_test_demo_ou_donnee(self):
        for p in publies():
            r = relatif(p)
            with self.subTest(fichier=r):
                self.assertIn(p.suffix, EXTENSIONS, "type de fichier inattendu dans la publication")
                if r in FICTIF:
                    continue
                self.assertNotRegex(r.lower(), r"test|demo|démo|exemple|example|fixture|fictif|sample|\.py$|\.md$|\.ics$|\.csv$|\.pdf$")
                if p.suffix == ".txt":
                    self.assertTrue(p.name.startswith("LICENCE"), "seuls les textes de licence")

    def test_aucun_mot_de_demo_ou_de_faux(self):
        trouve = []
        for p in publies():
            if TIERS & set(p.relative_to(PUBLIE).parts) or p.suffix == ".woff2":
                continue
            texte = p.read_text(encoding="utf-8").lower()
            for m in INTERDITS:
                if re.search(r"(?<![\w-])" + re.escape(m) + r"(?![\w-])", texte):
                    trouve.append(f"{relatif(p)} : « {m} »")
        self.assertEqual(trouve, [])

    def test_donnees_fictives_marquees_et_signalees(self):
        f = json.loads((PUBLIE / "donnees" / "fictif.json").read_text(encoding="utf-8"))
        self.assertEqual((f["format"], f["version"]), ("jarvis-fictif", 1))
        html = (PUBLIE / "index.html").read_text(encoding="utf-8")
        self.assertIn('id="fictif"', html, "l'étiquette « Données fictives » est dans la page")
        for langue in ("fr", "en"):
            textes = json.loads((PUBLIE / "i18n" / f"{langue}.json").read_text(encoding="utf-8"))
            self.assertTrue(textes["fictif.etiquette"] and textes["fictif.aide"])
        etat = (PUBLIE / "js" / "etat.js").read_text(encoding="utf-8")
        self.assertIn("jarvis-generique-vide", etat, "« Tout effacer » empêche le retour des données fictives")

    def test_aucune_ressource_exterieure(self):
        html = (PUBLIE / "index.html").read_text(encoding="utf-8")
        self.assertNotRegex(html, r"<script(?![^>]*\bsrc=)[^>]*>", "aucun script écrit dans la page (CSP stricte)")
        self.assertNotRegex(html, r"\sstyle=|\son[a-z]+=", "aucun style ni gestionnaire en ligne")
        for p in publies():
            if p.suffix not in (".html", ".css", ".js", ".json", ".webmanifest") or TIERS & set(p.relative_to(PUBLIE).parts):
                continue
            texte = p.read_text(encoding="utf-8")
            urls = [u for u in re.findall(r"https?://[^\s'\")]+", texte) if not u.startswith("http://www.w3.org/")]
            self.assertEqual(urls, [], relatif(p))
            self.assertNotRegex(texte, r"(?<![\w.])(fetch|XMLHttpRequest|sendBeacon|WebSocket)\(\s*['\"`]https?:", relatif(p))

    def test_cache_hors_ligne_complet(self):
        sw = (PUBLIE / "sw.js").read_text(encoding="utf-8")
        liste = set(re.findall(r"^\s+'([^']+)',$", sw, re.M)) - {"./"}
        attendus = {relatif(p) for p in publies() if p.name != "sw.js" and not p.name.startswith("LICENCE")}
        self.assertEqual(liste, attendus, "mettre à jour la liste FICHIERS de sw.js")

    def test_titre_description_icone_neutres(self):
        html = (PUBLIE / "index.html").read_text(encoding="utf-8")
        self.assertIn("<title>JARVIS</title>", html)
        desc = re.search(r'<meta name="description" content="([^"]*)"', html).group(1)
        self.assertTrue(desc.strip())
        m = json.loads((PUBLIE / "manifest.webmanifest").read_text(encoding="utf-8"))
        self.assertEqual((m["name"], m["short_name"]), ("JARVIS", "JARVIS"))
        self.assertIn("description", m)

    def test_le_code_ne_va_pas_chercher_hors_de_interface(self):
        for p in (PUBLIE / "js").rglob("*.js"):
            texte = p.read_text(encoding="utf-8")
            for u in re.findall(r"fetch\(\s*[`'\"]([^`'\"]+)", texte):
                with self.subTest(fichier=relatif(p), url=u):
                    self.assertTrue(u.startswith("./") or u.startswith("../api/"), "lu hors du dossier publié")


if __name__ == "__main__":
    unittest.main()
