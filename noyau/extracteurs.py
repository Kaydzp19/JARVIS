"""
Les EXTRACTEURS (cortex sensoriels) : un fichier déposé → du texte par segments identifiés.

Interface standard :  extraire(chemin) -> document
  {"nom", "type": pdf|audio|capture|photo|texte, "pages": [[segment]] ou "minutes": [segment],
   + les métadonnées du projet qui a déposé le fichier ...}  avec segment = {"id": "p1-l3" | "t00-01-00", "mots": [[mot, confiance, lectures]]}
Le noyau ne dépend d'aucun extracteur : on les choisit par type de fichier.

- FauxExtracteur : fichiers de test et de démo dont le contenu est une fixture JSON (vérité connue).
- Texte (txt, md), Word (docx), PowerPoint (pptx) : RÉELS, bibliothèque standard seulement.
- PDF (PyMuPDF), OCR (Tesseract via pytesseract), audio (faster-whisper), vision (modèle local via
  Ollama) : RÉELS mais FACULTATIFS, à installer sur le PC (scripts/windows/installer_outils.ps1).
  Absents → erreur claire « extracteur indisponible », le document reste dans la boîte.
"""

import json
import re
import zipfile
from pathlib import Path

TYPES = {".pdf": "pdf", ".m4a": "audio", ".mp3": "audio", ".wav": "audio", ".ogg": "audio",
         ".png": "image", ".jpg": "image", ".jpeg": "image", ".heic": "image", ".webp": "image",
         ".txt": "texte", ".md": "texte", ".docx": "texte", ".pptx": "texte"}


class ExtracteurIndisponible(RuntimeError):
    pass


def type_de(chemin):
    """Type d'après l'extension ; une image est « capture » si son nom le dit, sinon « photo »."""
    p = Path(chemin)
    t = TYPES.get(p.suffix.lower())
    if t == "image":
        n = p.name.lower()
        return "capture" if any(x in n for x in ("capture", "screenshot", "ecran", "écran")) else "photo"
    return t


def _lignes(textes, prefixe="p1"):
    return [{"id": f"{prefixe}-l{k + 1}", "mots": [[m, 1.0, []] for m in t.split()]} for k, t in enumerate(textes) if t.strip()]


def fixture(chemin):
    """Le contenu est-il une fixture JSON de test ? (jamais pour un vrai document)."""
    try:
        d = json.loads(Path(chemin).read_text(encoding="utf-8"))
    except (UnicodeDecodeError, ValueError, OSError):
        return None
    return d if isinstance(d, dict) and ("pages" in d or "minutes" in d) else None


class FauxExtracteur:
    nom = "faux (fixture)"

    def extraire(self, chemin):
        d = fixture(chemin)
        if d is None:
            raise ExtracteurIndisponible("pas une fixture de test")
        return dict(d, nom=Path(chemin).name)


class TexteExtracteur:
    nom = "texte (bibliothèque standard)"

    def extraire(self, chemin):
        p = Path(chemin)
        if p.suffix.lower() == ".docx":
            with zipfile.ZipFile(p) as z:
                xml = z.read("word/document.xml").decode("utf-8")
            textes = [re.sub(r"<[^>]+>", "", x) for x in re.findall(r"<w:p[ >].*?</w:p>", xml, re.S)]
            pages = [_lignes(textes)]
        elif p.suffix.lower() == ".pptx":
            with zipfile.ZipFile(p) as z:
                diapos = sorted((n for n in z.namelist() if re.match(r"ppt/slides/slide\d+\.xml$", n)),
                                key=lambda n: int(re.findall(r"\d+", n)[-1]))
                pages = []
                for k, n in enumerate(diapos):
                    xml = z.read(n).decode("utf-8")
                    pages.append(_lignes(re.findall(r"<a:t>([^<]*)</a:t>", xml), f"p{k + 1}"))
        else:
            pages = [_lignes(p.read_text(encoding="utf-8").splitlines())]
        return {"nom": p.name, "type": "pdf", "pages": pages}


class PdfExtracteur:
    nom = "PDF avec texte (PyMuPDF)"

    def extraire(self, chemin):
        try:
            import fitz
        except ImportError as e:
            raise ExtracteurIndisponible("PyMuPDF non installé (pip install pymupdf)") from e
        pages = []
        with fitz.open(chemin) as pdf:
            for k, page in enumerate(pdf):
                pages.append(_lignes(page.get_text().splitlines(), f"p{k + 1}"))
        if not any(pages):
            raise ExtracteurIndisponible("PDF sans texte (scanné) : passer par l'OCR")
        return {"nom": Path(chemin).name, "type": "pdf", "pages": pages}


class OcrExtracteur:
    nom = "OCR Tesseract (français)"

    def extraire(self, chemin):
        try:
            import pytesseract
            from PIL import Image
        except ImportError as e:
            raise ExtracteurIndisponible("Tesseract non installé (voir JOUR1.md)") from e
        d = pytesseract.image_to_data(Image.open(chemin), lang="fra", output_type=pytesseract.Output.DICT)
        lignes = {}
        for i, mot in enumerate(d["text"]):
            if mot.strip():
                cle_ligne = (d["block_num"][i], d["par_num"][i], d["line_num"][i])
                lignes.setdefault(cle_ligne, []).append([mot, max(0.0, float(d["conf"][i])) / 100, []])
        segs = [{"id": f"p1-l{k + 1}", "mots": m} for k, (_, m) in enumerate(sorted(lignes.items()))]
        return {"nom": Path(chemin).name, "type": "capture", "pages": [segs]}


class AudioExtracteur:
    nom = "audio faster-whisper (français, horodaté)"

    def extraire(self, chemin):
        try:
            from faster_whisper import WhisperModel
        except ImportError as e:
            raise ExtracteurIndisponible("faster-whisper non installé (voir JOUR1.md)") from e
        modele = WhisperModel("small", device="auto")
        segments, _ = modele.transcribe(str(chemin), language="fr", word_timestamps=True)
        minutes = {}
        for s in segments:
            for w in s.words or []:
                m = int(w.start // 60)
                minutes.setdefault(m, []).append([w.word.strip(), float(w.probability), []])
        return {"nom": Path(chemin).name, "type": "audio",
                "minutes": [{"id": f"t{m // 60:02d}-{m % 60:02d}-00", "mots": mots} for m, mots in sorted(minutes.items())]}


class VisionExtracteur:
    """Photo de cahier : modèle de vision LOCAL (Ollama). Branché sur le PC, jamais testé ici."""
    nom = "vision locale (Ollama)"

    def __init__(self, modele="qwen2.5vl:7b", adresse="http://127.0.0.1:11434"):
        self.modele, self.adresse = modele, adresse

    def extraire(self, chemin):
        import base64
        import urllib.request
        image = base64.b64encode(Path(chemin).read_bytes()).decode()
        corps = json.dumps({"model": self.modele, "stream": False, "images": [image],
                            "prompt": "Transcris ce cahier ligne par ligne, mot à mot, sans rien corriger. "
                                      "Écris [?] pour un mot illisible."}).encode()
        try:
            with urllib.request.urlopen(urllib.request.Request(self.adresse + "/api/generate", data=corps), timeout=600) as r:
                texte = json.loads(r.read().decode())["response"]
        except OSError as e:
            raise ExtracteurIndisponible("Ollama ne répond pas (voir JOUR1.md)") from e
        segs = [{"id": f"p1-l{k + 1}", "mots": [[m, 0.3 if m == "[?]" else 0.7, []] for m in t.split()]}
                for k, t in enumerate(x for x in texte.splitlines() if x.strip())]
        return {"nom": Path(chemin).name, "type": "photo", "pages": [segs]}


PAR_TYPE = {"pdf": [PdfExtracteur, OcrExtracteur], "texte": [TexteExtracteur], "audio": [AudioExtracteur],
            "capture": [OcrExtracteur], "photo": [VisionExtracteur]}


def extraire(chemin):
    """Le premier extracteur qui fonctionne (la fixture de test d'abord, si c'en est une)."""
    if fixture(chemin) is not None:
        return FauxExtracteur().extraire(chemin), FauxExtracteur.nom
    t = type_de(chemin)
    if t is None:
        raise ExtracteurIndisponible(f"type de fichier non pris en charge : {Path(chemin).suffix}")
    erreurs = []
    for classe in PAR_TYPE[t]:
        try:
            doc = classe().extraire(chemin)
            doc.setdefault("type", t)
            return doc, classe.nom
        except ExtracteurIndisponible as e:
            erreurs.append(f"{classe.nom} : {e}")
    raise ExtracteurIndisponible(" ; ".join(erreurs))


class FileAttente:
    """Un seul modèle chargé à la fois (12 Go de VRAM) ; petits dépôts tout de suite, gros lots la nuit."""

    def __init__(self, seuil_petit_mo=20):
        self.seuil = seuil_petit_mo * 1024 * 1024
        self.maintenant, self.nuit, self.modele_charge = [], [], None

    def ajouter(self, chemin):
        taille = Path(chemin).stat().st_size
        (self.maintenant if taille <= self.seuil else self.nuit).append(Path(chemin))
        return "maintenant" if taille <= self.seuil else "nuit"

    def suivants(self, de_nuit=False):
        """Les fichiers à traiter, regroupés par type (donc par modèle) : on ne charge chaque modèle qu'une fois."""
        liste = self.maintenant + (self.nuit if de_nuit else [])
        if de_nuit:
            self.nuit = []
        self.maintenant = []
        return sorted(liste, key=lambda p: (str(type_de(p)), p.name))

    def charger(self, nom_modele):
        """Change de modèle seulement si nécessaire ; renvoie True s'il a fallu décharger l'ancien."""
        change = self.modele_charge not in (None, nom_modele)
        self.modele_charge = nom_modele
        return change
