"""
Secrets locaux (identifiants des services des projets, mot de passe d'application Apple, jetons du MCP distant).

Rangement : le GESTIONNAIRE D'IDENTIFIANTS du système (module keyring : Gestionnaire d'identifiants Windows,
Trousseau macOS), service « jarvis ». Repli si keyring est absent : ~/.jarvis/secrets/<nom>.json
(réglage secrets_backend = auto | keyring | fichier).

- droits restreints (dossier 700, fichier 600 ; sous Windows, le dossier de l'utilisateur) ;
- jamais dans le dépôt, jamais dans iCloud, jamais dans un journal (masquer() pour tout affichage) ;
- écriture atomique (fichier temporaire puis remplacement) : un secret n'est jamais à moitié écrit.
"""

import json
import os
from pathlib import Path

from noyau import reglages

DEPOT = Path(__file__).resolve().parent.parent
MOTS_ICLOUD = ("mobile documents", "icloud drive", "iclouddrive", "com~apple~clouddocs")


class EmplacementInterdit(Exception):
    """Le dossier des secrets serait dans le dépôt ou dans iCloud : refusé."""


def dossier(racine=None):
    d = Path(racine) / "secrets" if racine else reglages.dossier_donnees() / "secrets"
    verifier_emplacement(d)
    return d


def verifier_emplacement(d):
    d = Path(d).expanduser().resolve()
    texte = str(d).lower().replace("\\", "/")
    if any(m in texte for m in MOTS_ICLOUD):
        raise EmplacementInterdit(f"les secrets ne vont jamais dans iCloud ({d})")
    try:
        d.relative_to(DEPOT)
    except ValueError:
        return True
    raise EmplacementInterdit(f"les secrets ne vont jamais dans le dépôt ({d})")


SERVICE = "jarvis"


def _keyring(racine=None):
    """Le module keyring si on doit l'utiliser (jamais quand une racine de test est donnée), sinon None."""
    if racine is not None:
        return None
    mode = str(reglages.lire("secrets_backend", "auto")).strip().lower()
    if mode == "fichier":
        return None
    try:
        import keyring
        keyring.get_keyring()
        return keyring
    except Exception:
        if mode == "keyring":
            raise
        return None


def ou(racine=None):
    """Où vivent les secrets : « gestionnaire d'identifiants » ou « fichier (repli) »."""
    return "gestionnaire d'identifiants du système" if _keyring(racine) else "fichier protégé ~/.jarvis/secrets (repli)"


def ecrire(nom, valeur, racine=None):
    k = _keyring(racine)
    if k:
        k.set_password(SERVICE, nom, json.dumps(valeur, ensure_ascii=False))
        return f"keyring:{SERVICE}/{nom}"
    d = dossier(racine)
    d.mkdir(parents=True, exist_ok=True)
    try:
        os.chmod(d, 0o700)
    except OSError:
        pass
    final, tmp = d / f"{nom}.json", d / f".{nom}.json.tmp"
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(valeur, f, ensure_ascii=False)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, final)
    try:
        os.chmod(final, 0o600)
    except OSError:
        pass
    return final


def lire(nom, racine=None):
    k = _keyring(racine)
    if k:
        v = k.get_password(SERVICE, nom)
        if v:
            return json.loads(v)
    f = dossier(racine) / f"{nom}.json"
    if not f.is_file():
        return None
    return json.loads(f.read_text(encoding="utf-8"))


def existe(nom, racine=None):
    return lire(nom, racine) is not None


def oublier(nom, racine=None):
    """Retire un secret (révocation) ; dans le repli fichier, il est remplacé par un fichier vide."""
    k = _keyring(racine)
    if k:
        try:
            k.delete_password(SERVICE, nom)
        except Exception:
            pass
    f = dossier(racine) / f"{nom}.json"
    if f.is_file():
        ecrire_fichier_vide = f.with_name(f".{f.name}.tmp")
        ecrire_fichier_vide.write_text("null", encoding="utf-8")
        os.replace(ecrire_fichier_vide, f)


def masquer(valeur):
    """« ••••ab » : de quoi reconnaître un secret sans jamais l'afficher."""
    v = str(valeur or "")
    return "••••" + v[-2:] if len(v) > 6 else "••••"


def nettoyer(message, secrets_connus=()):
    """Retire d'un message d'erreur tout secret connu et toute longue chaîne qui ressemble à un jeton."""
    import re
    m = str(message)
    for s in secrets_connus:
        if s and len(str(s)) >= 4:
            m = m.replace(str(s), "••••")
    return re.sub(r"[A-Za-z0-9_\-]{24,}", "••••", m)[:300]
