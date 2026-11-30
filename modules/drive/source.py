"""
Source Drive (lecture seule) : les exports Google Takeout des conversations Gemini, déposés automatiquement sur Drive
par un export PROGRAMMÉ (Takeout › Mon activité › Applications Gemini, JSON, tous les 2 mois).

- DriveFactice : un dossier local qui imite le dossier Takeout (démo et tests) ;
- DriveReel    : l'API Google Drive avec une autorisation OAuth UNIQUE (jeton dans le gestionnaire d'identifiants).
                 🔌 À brancher le jour 1 (docs/AUTORISATIONS_UNIQUES.md) : non testé ici, sans compte.
"""

import io
import json
import zipfile
from pathlib import Path

from noyau import coffre_secrets


class SourceDrive:
    def nouveaux_exports(self, deja_vus):
        """[(identifiant, nom)] des archives Takeout pas encore importées."""
        raise NotImplementedError

    def telecharger(self, identifiant):
        raise NotImplementedError


class DriveFactice(SourceDrive):
    def __init__(self, dossier):
        self.dossier = Path(dossier)

    def nouveaux_exports(self, deja_vus):
        return [(f.name, f.name) for f in sorted(self.dossier.glob("takeout-*.zip")) if f.name not in deja_vus]

    def telecharger(self, identifiant):
        return (self.dossier / identifiant).read_bytes()


class DriveReel(SourceDrive):
    API = "https://www.googleapis.com/drive/v3/files"

    def __init__(self, racine=None):
        self.jeton = (coffre_secrets.lire("drive", racine) or {}).get("access_token")
        if not self.jeton:
            raise RuntimeError("Drive pas encore autorisé : autorisation unique à donner (docs/AUTORISATIONS_UNIQUES.md)")

    def _get(self, url):
        import urllib.request
        rq = urllib.request.Request(url, headers={"Authorization": f"Bearer {self.jeton}"})
        with urllib.request.urlopen(rq, timeout=120) as r:
            return r.read()

    def nouveaux_exports(self, deja_vus):
        import urllib.parse
        q = urllib.parse.quote("name contains 'takeout-' and mimeType = 'application/zip' and trashed = false")
        d = json.loads(self._get(f"{self.API}?q={q}&fields=files(id,name)"))
        return [(f["id"], f["name"]) for f in d.get("files", []) if f["id"] not in deja_vus]

    def telecharger(self, identifiant):
        return self._get(f"{self.API}/{identifiant}?alt=media")


def extraire_activite_gemini(octets):
    """Le fichier « MyActivity.json » des Applications Gemini, dans une archive Takeout."""
    with zipfile.ZipFile(io.BytesIO(octets)) as z:
        for nom in z.namelist():
            if nom.endswith("MyActivity.json") and "Gemini" in nom:
                return z.read(nom)
    return None


def importer_nouveaux(drive, racine=None):
    """Tâche automatique : importe en quarantaine chaque nouvel export (aucun geste manuel)."""
    from noyau import memoire_ia, reglages
    etat_f = (Path(racine) if racine else reglages.dossier_donnees()) / "drive_takeout.json"
    vus = json.loads(etat_f.read_text(encoding="utf-8")) if etat_f.is_file() else []
    bilan = []
    for ident, nom in drive.nouveaux_exports(vus):
        contenu = extraire_activite_gemini(drive.telecharger(ident))
        if contenu:
            tmp = etat_f.parent / f".{nom}.json"
            tmp.write_bytes(contenu)
            bilan.append(dict(memoire_ia.importer_takeout(tmp, racine), archive=nom))
            tmp.replace(etat_f.parent / f"gemini-{nom}.json")        # gardé localement (sensible), jamais dans le dépôt
        vus.append(ident)
    etat_f.parent.mkdir(parents=True, exist_ok=True)
    etat_f.write_text(json.dumps(vus), encoding="utf-8")
    return bilan
