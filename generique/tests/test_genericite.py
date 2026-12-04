"""G0 — Généricité : aucune donnée personnelle, aucun service, sujet ou nom réel, aucun secret dans generique/.

La liste des mots interdits vient de l'inventaire des données personnelles de la version d'origine (voir ETAT_GENERIQUE.md).
Comparaison sans accents ni majuscules. Les fichiers tiers (moteur 3D, polices) sont exclus.
"""
import re
import unicodedata
import unittest
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
EXCLUS = {"interface/vendor", "interface/polices", "tests/test_genericite.py"}
EXTENSIONS = {".py", ".js", ".mjs", ".json", ".md", ".html", ".css", ".txt", ".csv", ".ics", ".pdf", ".svg", ".webmanifest", ".yml", ".toml"}

# Mots entiers interdits (noms, services, matériel, sujets de la version personnelle).
INTERDITS = [
    "kayd", "kaydzp19", "pronote", "pawnote", "revisions", "revision", "reviseur", "maxxing", "crypto",
    "rtx", "ryzen", "nvidia", "icloud", "caldav", "obsidian", "monsieur", "lycee", "brevet", "baccalaureat",
    "mathematiques", "maths", "physique-chimie", "atelier", "coach", "strava", "garmin", "whoop", "hevy",
    "claude", "gemini", "openai", "anthropic", "ollama", "gmail", "outlook", "google",
]
# Le scénario central recrée exactement l'exemple du cahier des charges : « Réviseur » y est permis.
PERMIS = {"reviseur": {"tests/navigateur/scenario_central.mjs", "docs/RECREER_UN_PROJET.md", "docs/RECREER_UN_PROJET.en.md"}}
CHEMINS = [re.compile(r"/Users/[A-Za-z]"), re.compile(r"[A-Za-z]:\\\\?Users\\\\?[A-Za-z]", re.I), re.compile(r"/home/[a-z]+/", re.I)]
SECRETS = [
    re.compile(r"sk-[A-Za-z0-9_-]{16,}"), re.compile(r"sk-ant-[A-Za-z0-9_-]{10,}"), re.compile(r"AKIA[0-9A-Z]{16}"),
    re.compile(r"gh[pousr]_[A-Za-z0-9]{30,}"), re.compile(r"xox[abpr]-[A-Za-z0-9-]{10,}"), re.compile(r"AIza[0-9A-Za-z_-]{30,}"),
    re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----"), re.compile(r"eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\."),
    re.compile(r"(?i)(api[_-]?key|secret|password|mot_de_passe|token)\s*[:=]\s*['\"][A-Za-z0-9/+_-]{12,}['\"]"),
]
COURRIEL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}")
COURRIELS_PERMIS = {"noreply@exemple.org", "vous@exemple.org", "you@example.org"}


def sans_accents(t):
    return "".join(c for c in unicodedata.normalize("NFD", t) if unicodedata.category(c) != "Mn").lower()


def fichiers():
    for f in sorted(RACINE.rglob("*")):
        rel = f.relative_to(RACINE).as_posix()
        if not f.is_file() or "__pycache__" in rel or any(rel == e or rel.startswith(e + "/") for e in EXCLUS):
            continue
        if f.suffix.lower() in EXTENSIONS:
            yield rel, f.read_text(encoding="utf-8", errors="replace")


class TestGenericite(unittest.TestCase):
    def test_aucun_mot_interdit(self):
        motifs = {m: re.compile(r"(?<![a-z0-9])" + re.escape(m) + r"(?![a-z0-9])") for m in INTERDITS}
        trouve = []
        for rel, texte in fichiers():
            t = sans_accents(texte)
            for m, rx in motifs.items():
                if rx.search(t) and rel not in PERMIS.get(m, set()):
                    trouve.append(f"{rel} : « {m} »")
        self.assertEqual(trouve, [], "mots interdits :\n" + "\n".join(trouve))

    def test_aucun_chemin_personnel(self):
        trouve = [f"{rel} : {rx.pattern}" for rel, texte in fichiers() for rx in CHEMINS if rx.search(texte)]
        self.assertEqual(trouve, [])

    def test_aucun_secret(self):
        trouve = [f"{rel} : {rx.pattern}" for rel, texte in fichiers() for rx in SECRETS if rx.search(texte)]
        self.assertEqual(trouve, [])

    def test_aucune_adresse_courriel_reelle(self):
        trouve = [f"{rel} : {m}" for rel, texte in fichiers() for m in COURRIEL.findall(texte)
                  if m.lower() not in COURRIELS_PERMIS and not m.lower().endswith(("@exemple.org", "@example.org", "@example.com"))]
        self.assertEqual(trouve, [])

    def test_la_liste_detecte_bien(self):
        # garde-fou : le détecteur trouve un mot interdit glissé dans un texte
        self.assertTrue(re.search(r"(?<![a-z0-9])pronote(?![a-z0-9])", sans_accents("Connexion à PRONOTE")))
        self.assertTrue(any(rx.search('api_key = "abcdefghijklmnop"') for rx in SECRETS))


if __name__ == "__main__":
    unittest.main()
