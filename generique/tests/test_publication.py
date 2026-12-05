"""W3 — Ce qui est publié en ligne : le dossier interface/ à la racine, sans aucune donnée, démo ni test.

- vercel.json publie interface/ à la racine (copie simple, aucun framework) avec les en-têtes de sécurité et une CSP
  stricte ; la démo (dossier generique-demo/, À CÔTÉ de generique/) est copiée dans /demo/ si elle existe : elle a son
  propre stockage et son propre cache, rien n'est mélangé ;
- la liste des fichiers publiés ne contient ni test, ni démo, ni donnée, ni document de développeur ;
- aucun mot de démo ou de faux dans ce qui est publié (code, textes, modules, schémas) ;
- aucune ressource extérieure (polices, scripts, images locales), aucun script dans la page ;
- le cache hors ligne connaît exactement les fichiers publiés ;
- titre, description et icône neutres : aucun nom de personne.
"""
import json
import re
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
PUBLIE = RACINE / "interface"
TIERS = {"vendor", "polices"}  # moteur 3D et polices, copiés tels quels avec leur licence
EXTENSIONS = {".html", ".css", ".js", ".json", ".svg", ".woff2", ".webmanifest", ".txt"}
# Mots qui trahiraient une donnée de démonstration ou un faux dans l'application publiée.
INTERDITS = ["démo", "demo", "fictif", "fictive", "fictitious", "exemple-api", "exemple-demo", "%scan", "bac à sable",
             "sandbox", "simulé", "simulée", "simulated", "faux service", "fake", "[illisible]", "[inaudible]", "lorem"]


CONSTRUCTION = ("rm -rf publie && cp -R interface publie && "
                "if [ -d ../generique-demo/site ]; then cp -R ../generique-demo/site publie/demo; fi")


def publies():
    return sorted(p for p in PUBLIE.rglob("*") if p.is_file() and "__pycache__" not in p.parts)


def relatif(p):
    return p.relative_to(PUBLIE).as_posix()


class TestPublication(unittest.TestCase):
    def test_vercel_publie_interface_et_demo_a_part(self):
        v = json.loads((RACINE / "vercel.json").read_text(encoding="utf-8"))
        self.assertEqual(v["outputDirectory"], "publie")
        self.assertIsNone(v["framework"])
        self.assertIsNone(v["installCommand"])
        self.assertEqual(v["buildCommand"], CONSTRUCTION, "copie simple : interface/ à la racine, la démo dans /demo/")
        self.assertEqual(v["redirects"], [{"source": "/demo", "destination": "/demo/", "permanent": False}])
        sans_cache = {r["source"] for r in v["headers"] if r["headers"] == [{"key": "Cache-Control", "value": "no-cache"}]}
        self.assertEqual(sans_cache, {"/sw.js", "/demo/sw.js"})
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

    @unittest.skipUnless(shutil.which("bash") and shutil.which("cp"), "bash et cp requis (comme sur Vercel)")
    def test_construction_vercel(self):
        demo = RACINE.parent / "generique-demo" / "site"
        with tempfile.TemporaryDirectory() as t:
            g = Path(t) / "generique"
            shutil.copytree(PUBLIE, g / "interface")
            sans_demo = subprocess.run(["bash", "-c", CONSTRUCTION], cwd=g, capture_output=True, text=True)
            self.assertEqual(sans_demo.returncode, 0, sans_demo.stderr)
            self.assertFalse((g / "publie" / "demo").exists(), "sans le dossier de la démo : seulement la version générique")
            if demo.is_dir():
                shutil.copytree(demo, Path(t) / "generique-demo" / "site")
                r = subprocess.run(["bash", "-c", CONSTRUCTION], cwd=g, capture_output=True, text=True)
                self.assertEqual(r.returncode, 0, r.stderr)
                self.assertFalse((g / "publie" / "demo" / "demo").exists(), "relancer ne doit rien imbriquer")
                self.assertEqual(sorted(relatif(p) for p in publies()),
                                 sorted(p.relative_to(g / "publie").as_posix() for p in (g / "publie").rglob("*")
                                        if p.is_file() and "demo" not in p.relative_to(g / "publie").parts[:1]))
                self.assertEqual((g / "publie" / "index.html").read_bytes(), (PUBLIE / "index.html").read_bytes())
                self.assertEqual((g / "publie" / "demo" / "index.html").read_bytes(), (demo / "index.html").read_bytes())

    def test_aucun_fichier_de_test_demo_ou_donnee(self):
        for p in publies():
            r = relatif(p)
            with self.subTest(fichier=r):
                self.assertIn(p.suffix, EXTENSIONS, "type de fichier inattendu dans la publication")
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
