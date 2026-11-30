"""
Scan de secrets et de données personnelles, AVANT chaque commit (dépôt public).

    python3 outils/scan_secrets.py            fichiers prêts à être commités (git add)
    python3 outils/scan_secrets.py --tout     tous les fichiers suivis par Git
    python3 outils/scan_secrets.py --historique  tout l'historique Git (toutes les branches, lignes ajoutées)

Cherche : clés d'API (Anthropic, OpenAI, Google, GitHub, Slack), clés privées,
mots de passe écrits en clair, adresses e-mail personnelles, chemins de ton
ordinateur (/Users/…, C:\\Users\\…, /home/…). Code de sortie 1 = commit bloqué.
Uniquement la bibliothèque standard ; marche sur Mac et Windows.
"""

import re
import subprocess
import sys
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent

MOTIFS = [
    ("clé Anthropic", re.compile(r"sk-ant-[A-Za-z0-9_\-]{20,}")),
    ("clé OpenAI", re.compile(r"\bsk-(?:proj-)?[A-Za-z0-9]{32,}")),
    ("clé Google", re.compile(r"AIza[0-9A-Za-z_\-]{35}")),
    ("jeton GitHub", re.compile(r"\b(?:ghp|gho|ghs|ghu)_[A-Za-z0-9]{36}\b")),
    ("jeton Slack", re.compile(r"\bxox[abprs]-[A-Za-z0-9\-]{10,}")),
    ("clé privée", re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----")),
    ("mot de passe en clair", re.compile(r"(?i)\b(?:password|mot_de_passe|passwd|secret)\s*[:=]\s*['\"][^'\"\s]{6,}['\"]")),
    ("clé écrite dans un réglage", re.compile(r"(?m)^\s*(?:CLE_API_\w+|COCKPIT_JETON)\s*=\s*\S{8,}")),
    ("adresse e-mail personnelle", re.compile(r"\b[\w.+\-]+@(?:gmail|icloud|me|mac|outlook|hotmail|live|yahoo|orange|free|laposte|sfr|wanadoo)\.[a-z.]{2,6}\b", re.I)),
    # Noms génériques permis dans les exemples : exemple, example, utilisateur, user, toi, nom…
    ("chemin de ton ordinateur", re.compile(
        r"(?:/Users/(?!(?:exemple|example|utilisateur|user|toi|nom|moi|shared)\b)[A-Za-z][\w.\-]+/"
        r"|[A-Za-z]:\\\\?Users\\\\?(?!(?:exemple|example|utilisateur|user|toi|nom|moi|Public)\b)[A-Za-z][\w.\-]+"
        r"|/home/(?!(?:user|exemple|example|utilisateur)\b)[a-z][\w.\-]+/)")),
]
EXTENSIONS_BINAIRES = {".png", ".jpg", ".jpeg", ".gif", ".ico", ".pdf", ".zip", ".db", ".sqlite"}
# Fichiers qui DÉCRIVENT les motifs (ce scan et ses tests) : ignorés.
IGNORES = {"outils/scan_secrets.py", "outils/test_scan_secrets.py"}


def fichiers(tout=False):
    args = ["git", "ls-files"] if tout else ["git", "diff", "--cached", "--name-only", "--diff-filter=ACMR"]
    sortie = subprocess.run(args, cwd=RACINE, capture_output=True, text=True, check=True).stdout
    return [l for l in sortie.splitlines() if l and l not in IGNORES]


def scanner_texte(texte):
    """Renvoie [(nom du motif, extrait)] pour un texte."""
    trouves = []
    for nom, motif in MOTIFS:
        for m in motif.finditer(texte):
            trouves.append((nom, m.group(0)[:40]))
    return trouves


def scanner(liste):
    problemes = []
    for rel in liste:
        f = RACINE / rel
        if not f.is_file() or f.suffix.lower() in EXTENSIONS_BINAIRES:
            continue
        try:
            texte = f.read_text(encoding="utf-8")
        except (UnicodeDecodeError, OSError):
            continue
        for nom, extrait in scanner_texte(texte):
            problemes.append(f"{rel} : {nom} ({extrait}…)")
    return problemes


def scanner_historique():
    """Les lignes AJOUTÉES dans tout l'historique (toutes les branches) : un secret effacé depuis reste visible."""
    sortie = subprocess.run(["git", "log", "--all", "-p", "--no-color", "-U0", "--format=commit %h"], cwd=RACINE,
                            capture_output=True, text=True, errors="replace").stdout
    problemes, commit, fichier = [], "?", ""
    for ligne in sortie.splitlines():
        if ligne.startswith("commit "):
            commit = ligne[7:]
        elif ligne.startswith("+++ b/"):
            fichier = ligne[6:]
        elif ligne.startswith("+") and not ligne.startswith("+++") and fichier not in IGNORES \
                and Path(fichier).suffix.lower() not in EXTENSIONS_BINAIRES and not fichier.startswith("archive/"):
            for nom, extrait in scanner_texte(ligne[1:]):
                problemes.append(f"{commit} {fichier} : {nom} ({extrait}…)")
    return sorted(set(problemes))


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    problemes = scanner_historique() if "--historique" in argv else scanner(fichiers(tout="--tout" in argv))
    if problemes:
        print("COMMIT BLOQUÉ : possible secret ou donnée personnelle :")
        for p in problemes:
            print("  - " + p)
        print("Retire-le (les secrets vont dans ~/.jarvis/reglages.local), puis recommence.")
        return 1
    print("Scan de secrets : rien trouvé.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
