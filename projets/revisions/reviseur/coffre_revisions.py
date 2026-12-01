"""
L'écrivain SÛR du coffre de révisions (Obsidian, synchronisé par iCloud).

Règles (toutes testées dans noyau/test_coffre_revisions.py) :
- une seule machine écrit (réglage machine_ecriture) ; ailleurs, lecture seule ;
- fichiers iCloud « à la demande » (marqueurs) : jamais lus comme une note vide, signalés ⚠ ;
- copies en conflit : jamais fusionnées ni supprimées, comptées et signalées ⚠ ;
- sauvegarde VÉRIFIÉE (zip relu, empreintes comparées) dans ~/.jarvis/sauvegardes/ avant toute écriture,
  sinon RIEN n'est écrit (SauvegardeImpossible) ; plus une sauvegarde nocturne (7 emplacements tournants) ;
- écriture atomique (fichier temporaire caché dans le même dossier, puis remplacement) ;
- jamais d'écrasement : une note régénérée devient une PROPOSITION à côté de l'ancienne ;
  une note que tu as modifiée n'est jamais réécrite ; tes modifications gagnent toujours ;
- historique de chaque note (~/.jarvis, hors iCloud), restauration à l'octet près ;
- exclusion « jarvis: ne-pas-toucher » (dans la note, ou dans _dossier.md pour tout un dossier) ;
- quotas par jour, journal (qui, quoi, pourquoi), revue du matin avec annulation ;
- réécriture d'une note brute SUR PLACE : réglage désactivé par défaut, 7 garde-fous ;
  les 7 premiers jours, toujours « je propose, j'applique après ta validation ».
Rien n'est jamais effacé : une annulation déplace le fichier dans ~/.jarvis/corbeille/.
"""

import hashlib
import json
import os
import platform
import re
import shutil
import time
import zipfile
from datetime import datetime, timedelta
from pathlib import Path

from noyau import reglages
from projets.revisions.seances import seance

DEFAUTS = {
    "machine_ecriture": "", "laboratoire_jarvis": False, "quota_jour": 20, "reecriture_sur_place": False,
    "autonomie": 5, "respecter_mes_modifs": True, "debut": None, "delai_edition_s": 120, "attente_stable_s": 1.0, "emplacements_avant_ecriture": 20,
    "nuits_gardees": 7, "telecharger_marqueurs": True, "attente_telechargement_s": 20,
}
TEMPORAIRES = (".jarvis-tmp", ".tmp", ".swp", ".part", ".crdownload")
ATTR_WINDOWS_A_LA_DEMANDE = 0x400000 | 0x40000 | 0x1000   # RECALL_ON_DATA_ACCESS | RECALL_ON_OPEN | OFFLINE
NE_PAS_TOUCHER = "jarvis: ne-pas-toucher"


class SauvegardeImpossible(Exception):
    """La sauvegarde du coffre a échoué ou n'est pas vérifiable : aucune écriture."""


class EcritureRefusee(Exception):
    pass


def sha(octets):
    return hashlib.sha256(octets).hexdigest()


def attributs(p):
    return getattr(os.stat(p), "st_file_attributes", 0)


def est_temporaire(nom):
    return nom.startswith("~$") or nom.endswith(TEMPORAIRES) or nom in (".DS_Store", "Thumbs.db", "desktop.ini")


def marqueur_mac(nom):
    """« .Cours.md.icloud » → « Cours.md » (le fichier n'est pas encore téléchargé sur ce Mac)."""
    if nom.startswith(".") and nom.endswith(".icloud"):
        return nom[1:-len(".icloud")]
    return None


class CoffreRevisions:
    def __init__(self, chemin, racine=None, r=None, machine=None, horloge=None, dormir=time.sleep, attributs_fichier=attributs, systeme=None):
        self.coffre = Path(chemin).expanduser()
        self.r = dict(DEFAUTS, **(r or {}))
        self.machine = machine or platform.node()
        from noyau.machine_adaptateur import machine_actuelle
        self.systeme = systeme or machine_actuelle()
        self.horloge = horloge or datetime.now
        self.dormir = dormir
        self.attributs = attributs_fichier
        base = Path(racine) if racine else reglages.dossier_donnees()
        cle = hashlib.sha256(str(self.coffre.resolve()).encode("utf-8")).hexdigest()[:10]
        self.etat = base / "coffre_revisions" / cle
        self.sauvegardes = base / "sauvegardes" / "coffre_revisions" / cle
        self.corbeille = base / "corbeille" / "coffre_revisions" / cle
        for d in (self.etat, self.sauvegardes, self.corbeille):
            d.mkdir(parents=True, exist_ok=True)
        self._lot = None

    # ------------------------------------------------------------ état local (hors iCloud)
    def _lire(self, nom, defaut):
        f = self.etat / nom
        return json.loads(f.read_text(encoding="utf-8")) if f.is_file() else defaut

    def _ecrire_etat(self, nom, valeur):
        f = self.etat / nom
        tmp = self.etat / f".{nom}.tmp"
        tmp.write_text(json.dumps(valeur, ensure_ascii=False, indent=1), encoding="utf-8")
        os.replace(tmp, f)

    def index(self):
        return self._lire("index.json", {})

    def journal(self):
        f = self.etat / "journal.jsonl"
        if not f.is_file():
            return []
        return [json.loads(l) for l in f.read_text(encoding="utf-8").splitlines() if l.strip()]

    def _noter(self, quoi, chemin, pourquoi, **extra):
        e = {"id": f"j{len(self.journal()) + 1:05d}", "quand": self.horloge().isoformat(timespec="seconds"), "qui": "JARVIS",
             "machine": self.machine, "quoi": quoi, "chemin": chemin, "pourquoi": pourquoi, **extra}
        with open(self.etat / "journal.jsonl", "a", encoding="utf-8") as f:
            f.write(json.dumps(e, ensure_ascii=False) + "\n")
        return e

    # ------------------------------------------------------------ lecture prudente
    def est_marqueur(self, p):
        try:
            return bool(self.attributs(p) & ATTR_WINDOWS_A_LA_DEMANDE)
        except OSError:
            return False

    def _stable(self, p):
        try:
            age = time.time() - p.stat().st_mtime
        except OSError:
            return False
        if age > 5:
            return True
        t1 = p.stat().st_size
        self.dormir(self.r["attente_stable_s"])
        return p.exists() and p.stat().st_size == t1

    def lister(self, extensions=(".md",)):
        """Les fichiers du coffre pour le moteur (chemin relatif, texte, mtime, marqueur_icloud, conflit)."""
        res, vus = [], set()
        for p in sorted(self.coffre.rglob("*")):
            rel_parts = p.relative_to(self.coffre).parts
            if any(x.startswith(".") for x in rel_parts[:-1]):          # .obsidian, .trash, .git…
                continue
            nom = p.name
            m = marqueur_mac(nom)
            if m and self.r["telecharger_marqueurs"] and self._telecharger(p, p.parent / m):
                vrai = p.parent / m                                    # téléchargé : on le lit normalement
                rel = "/".join(rel_parts[:-1] + (m,))
                if rel.endswith(extensions) and rel not in vus:
                    vus.add(rel)
                    res.append({"chemin": rel, "texte": vrai.read_text(encoding="utf-8", errors="replace"), "mtime": vrai.stat().st_mtime,
                                "marqueur_icloud": False, "telecharge": True})
                continue
            if m:
                rel = "/".join(rel_parts[:-1] + (m,))
                if rel.endswith(extensions) and rel not in vus:
                    vus.add(rel)
                    res.append({"chemin": rel, "texte": "", "mtime": None, "marqueur_icloud": True})
                continue
            if not p.is_file() or nom.startswith(".") or est_temporaire(nom) or not nom.endswith(extensions):
                continue
            rel = "/".join(rel_parts)
            if self.est_marqueur(p) and not (self.r["telecharger_marqueurs"] and self._telecharger(p, p)):
                res.append({"chemin": rel, "texte": "", "mtime": None, "marqueur_icloud": True})
                vus.add(rel)
                continue
            if not self._stable(p):
                res.append({"chemin": rel, "texte": "", "mtime": None, "marqueur_icloud": True, "instable": True})
                continue
            vus.add(rel)
            res.append({"chemin": rel, "texte": p.read_text(encoding="utf-8", errors="replace"), "mtime": p.stat().st_mtime,
                        "marqueur_icloud": False})
        chemins = {f["chemin"] for f in res}
        for f in res:
            f["conflit"] = seance.est_conflit(f["chemin"], chemins)
        return res

    def _telecharger(self, declencheur, vrai):
        """Demande à iCloud de télécharger le fichier, puis attend qu'il soit là (jamais lu vide entre-temps)."""
        try:
            self.systeme.declencher_telechargement(declencheur)
        except Exception:
            return False
        for _ in range(int(self.r["attente_telechargement_s"])):
            if vrai.is_file() and not self.est_marqueur(vrai) and not (vrai.parent / f".{vrai.name}.icloud").exists():
                return self._stable(vrai)
            self.dormir(1)
            try:
                self.systeme.declencher_telechargement(declencheur)
            except Exception:
                pass
        return False

    def amorcer(self, matieres):
        """Crée la structure du coffre de révisions (sans rien toucher à l'existant)."""
        self._garde_machine()
        crees = []
        dossiers = [f"{m}/{x}" for m in matieres for x in ("00_Depot", "Cours", "Seances", "Sources")]
        dossiers += [f"_jarvis/{x}" for x in ("quarantaine", "journal", "versions", "conflits", "briefings")]
        for d in dossiers:
            p = self.coffre / d
            if not p.is_dir():
                p.mkdir(parents=True)
                crees.append(d)
        if crees:
            self._noter("amorcer", ", ".join(matieres), f"structure créée : {len(crees)} dossier(s)", annulable=False)
        return crees

    def ranger_conflits(self):
        """Copies en conflit iCloud : les deux versions copiées dans _jarvis/conflits/<date>/ (rien n'est écrasé ni effacé)."""
        self._garde_machine()
        ranges = []
        jour = self.horloge().date().isoformat()
        for rel in self.conflits():
            m = re.match(r"^(.*) \d\.md$", rel)
            orig = m.group(1) + ".md" if m else None
            for x in [y for y in (orig, rel) if y and (self.coffre / y).is_file()]:
                dest = self.coffre / "_jarvis" / "conflits" / jour / x
                if dest.is_file() and dest.read_bytes() == (self.coffre / x).read_bytes():
                    continue
                dest.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(self.coffre / x, dest)
                ranges.append(str(dest.relative_to(self.coffre)).replace("\\", "/"))
        if ranges:
            self._noter("conflits", "_jarvis/conflits/" + jour, f"{len(ranges)} version(s) gardée(s) côte à côte", annulable=False)
        return ranges

    def conflits(self):
        return [f["chemin"] for f in self.lister() if f["conflit"] and not f["chemin"].startswith("_jarvis/")]

    def marqueurs(self):
        return [f["chemin"] for f in self.lister() if f["marqueur_icloud"]]

    def alertes_premiere_connexion(self):
        a = []
        m = self.marqueurs()
        if m:
            a.append(f"⚠ {len(m)} fichier(s) du coffre ne sont pas sur ce PC (iCloud « à la demande ») : dans l'Explorateur ou le Finder, "
                     "clic droit sur le dossier du coffre › « Toujours conserver sur cet appareil ». En attendant, je les ignore.")
        c = self.conflits()
        if c:
            a.append(f"⚠ {len(c)} copie(s) en conflit iCloud : je n'y touche pas, regarde-les dans la revue du matin.")
        ok, pourquoi = self.peut_ecrire()
        if not ok:
            a.append("ℹ " + pourquoi)
        return a

    def dossiers_matieres(self):
        return sorted(p.name for p in self.coffre.iterdir() if p.is_dir() and not p.name.startswith((".", "_", "00_")))

    def dossier_matiere(self, nom):
        """(dossier existant ou None, ⚠) : jamais de doublon (« Maths » = « Mathématiques »)."""
        d, score = seance.rapprocher_matiere(nom, self.dossiers_matieres())
        if d is None:
            return None, f"⚠ aucun dossier pour « {nom} » : je propose de créer « {nom} » (à valider), sinon rien n'est écrit"
        return d, None

    def creer_dossier_matiere(self, nom, valide=False):
        if not valide:
            raise EcritureRefusee("nouveau dossier de matière : il faut ta validation (⚠ dans la revue du matin)")
        self._garde_machine()
        d = self.coffre / nom
        d.mkdir(exist_ok=True)
        self._noter("creer_dossier", nom, "nouvelle matière validée")
        return d

    # ------------------------------------------------------------ gardes
    def peut_ecrire(self):
        m = self.r["machine_ecriture"]
        if not m:
            return False, "aucune machine d'écriture choisie : je lis seulement (réglage machine_ecriture)"
        if m != self.machine:
            return False, f"cette machine ({self.machine}) n'est pas la machine d'écriture ({m}) : lecture seule"
        return True, ""

    def _garde_machine(self):
        ok, pourquoi = self.peut_ecrire()
        if not ok:
            raise EcritureRefusee(pourquoi)

    def exclu(self, rel):
        """« jarvis: ne-pas-toucher » dans la note, ou dans un _dossier.md de son dossier (ou d'un parent)."""
        p = self.coffre / rel
        if p.is_file() and not self.est_marqueur(p) and NE_PAS_TOUCHER in _front_matter(p.read_text(encoding="utf-8", errors="replace")):
            return True
        d = p.parent
        while True:
            f = d / "_dossier.md"
            if f.is_file() and NE_PAS_TOUCHER in _front_matter(f.read_text(encoding="utf-8", errors="replace")):
                return True
            if d == self.coffre or self.coffre not in d.parents:
                return False
            d = d.parent

    def _quota(self):
        jour = self.horloge().date().isoformat()
        n = sum(1 for e in self.journal() if e["quand"].startswith(jour) and e["quoi"] in ("creer", "proposer", "reecrire", "deposer", "accepter", "remplacer"))
        if n >= self.r["quota_jour"]:
            raise EcritureRefusee(f"quota du jour atteint ({self.r['quota_jour']} écritures) : la suite attend demain")

    def en_cours_d_edition(self, p):
        try:
            return (self.horloge().timestamp() - p.stat().st_mtime) < self.r["delai_edition_s"]
        except OSError:
            return False

    def premiers_jours(self):
        debut = self.r.get("debut")
        if not debut:
            return True
        return self.horloge().date() < datetime.fromisoformat(debut).date() + timedelta(days=7)

    # ------------------------------------------------------------ sauvegardes vérifiées
    def sauvegarder(self, sorte="avant-ecriture"):
        """Zip de toutes les notes LOCALES du coffre, relu et vérifié ; sinon SauvegardeImpossible."""
        if sorte == "nuit":
            nom = f"nuit-{self.horloge().date().toordinal() % self.r['nuits_gardees'] + 1}.zip"
        else:
            n = self._lire("compteur.json", {"n": 0})["n"] + 1
            self._ecrire_etat("compteur.json", {"n": n})
            nom = f"avant-ecriture-{n % self.r['emplacements_avant_ecriture'] + 1}.zip"
        cible, tmp = self.sauvegardes / nom, self.sauvegardes / f".{nom}.tmp"
        attendu, absents = {}, []
        try:
            with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as z:
                for f in self.lister():
                    if f["marqueur_icloud"]:
                        absents.append(f["chemin"])
                        continue
                    octets = (self.coffre / f["chemin"]).read_bytes()
                    attendu[f["chemin"]] = sha(octets)
                    z.writestr(f["chemin"], octets)
                z.writestr("_manifeste.json", json.dumps({"date": self.horloge().isoformat(timespec="seconds"), "fichiers": attendu,
                                                          "non_sauvegardes_pas_sur_ce_pc": absents}, ensure_ascii=False))
            with zipfile.ZipFile(tmp) as z:
                if z.testzip() is not None:
                    raise SauvegardeImpossible("archive abîmée")
                for chemin, h in attendu.items():
                    if sha(z.read(chemin)) != h:
                        raise SauvegardeImpossible(f"empreinte différente pour {chemin}")
            os.replace(tmp, cible)
        except SauvegardeImpossible:
            raise
        except Exception as e:
            raise SauvegardeImpossible(f"{type(e).__name__} : {e}") from e
        self._noter("sauvegarde", str(cible.name), f"sauvegarde {sorte} vérifiée ({len(attendu)} notes)", annulable=False)
        return {"fichier": cible, "notes": len(attendu), "non_sauvegardes": absents}

    def lot(self):
        """Un lot d'écritures : UNE sauvegarde vérifiée, puis toutes les écritures du lot."""
        coffre = self

        class Lot:
            def __enter__(self):
                coffre._garde_machine()
                coffre._lot = coffre.sauvegarder()
                return coffre

            def __exit__(self, *exc):
                coffre._lot = None
                return False
        return Lot()

    def _avant_ecriture(self):
        self._garde_machine()
        if self._lot is None:
            self.sauvegarder()

    # ------------------------------------------------------------ écriture atomique + historique
    def _ecrire_atomique(self, rel, octets):
        p = self.coffre / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        tmp = p.parent / f".{p.name}.jarvis-tmp"
        with open(tmp, "wb") as f:
            f.write(octets)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, p)
        if p.read_bytes() != octets:
            raise EcritureRefusee(f"relecture différente après écriture : {rel}")
        return p

    def _versionner(self, rel, octets, raison):
        d = self.etat / "historique" / hashlib.sha256(rel.encode("utf-8")).hexdigest()[:16]
        d.mkdir(parents=True, exist_ok=True)
        idx = json.loads((d / "versions.json").read_text(encoding="utf-8")) if (d / "versions.json").is_file() else {"chemin": rel, "versions": []}
        n = len(idx["versions"]) + 1
        (d / f"{n:04d}.bin").write_bytes(octets)
        idx["versions"].append({"n": n, "date": self.horloge().isoformat(timespec="seconds"), "empreinte": sha(octets), "raison": raison})
        (d / "versions.json").write_text(json.dumps(idx, ensure_ascii=False, indent=1), encoding="utf-8")
        return n

    def historique(self, rel):
        d = self.etat / "historique" / hashlib.sha256(rel.encode("utf-8")).hexdigest()[:16]
        return json.loads((d / "versions.json").read_text(encoding="utf-8"))["versions"] if (d / "versions.json").is_file() else []

    def version(self, rel, n):
        return (self.etat / "historique" / hashlib.sha256(rel.encode("utf-8")).hexdigest()[:16] / f"{n:04d}.bin").read_bytes()

    def _retenir(self, rel, octets, **extra):
        idx = self.index()
        idx[rel] = dict(idx.get(rel, {}), empreinte=sha(octets), date=self.horloge().isoformat(timespec="seconds"), auteur="JARVIS", **extra)
        self._ecrire_etat("index.json", idx)

    def modifiee_par_toi(self, rel):
        """Vrai si le fichier n'est plus celui que JARVIS a écrit (ou vu) en dernier."""
        ent = self.index().get(rel)
        p = self.coffre / rel
        if not ent or not p.is_file() or self.est_marqueur(p):
            return False
        return sha(p.read_bytes()) != ent["empreinte"]

    # ------------------------------------------------------------ notes de chapitre
    def chemin_note(self, matiere, titre):
        nom = "".join(c for c in titre if c not in '\\/:*?"<>|#^[]').strip()
        if self.r["laboratoire_jarvis"]:
            return f"{matiere}/_jarvis/{nom}.md"
        sous = self.r.get("dossier_seances", "Seances")
        return f"{matiere}/{sous}/{nom}.md" if sous else f"{matiere}/{nom}.md"

    def _nom_proposition(self, rel):
        p = Path(rel)
        jour = self.horloge().strftime("%d-%m")
        for suffixe in [""] + [f" ({c})" for c in "bcdefghijklmnopqrstuvwxyz"]:
            cand = str(p.with_name(f"{p.stem} · proposition {jour}{suffixe}{p.suffix}")).replace("\\", "/")
            if not (self.coffre / cand).exists():
                return cand
        raise EcritureRefusee("trop de propositions en attente pour cette note")

    def ecrire_note(self, matiere, titre, texte, pourquoi):
        """Crée la note de chapitre ; si elle existe déjà : PROPOSITION à côté (jamais d'écrasement)."""
        self._garde_machine()
        if self.r["autonomie"] <= 1:
            return self._mettre_en_attente("creer", self.chemin_note(matiere, titre), texte, pourquoi)
        rel = self.chemin_note(matiere, titre)
        if not (self.coffre / matiere).is_dir():
            raise EcritureRefusee(f"le dossier « {matiere} » n'existe pas : je ne crée pas de matière sans ta validation")
        if self.exclu(rel):
            return {"statut": "refusee", "chemin": rel, "raison": "« jarvis: ne-pas-toucher » : je n'écris rien ici"}
        self._quota()
        octets = texte.encode("utf-8")
        p = self.coffre / rel
        marqueur = self.est_marqueur(p) or (p.parent / f".{p.name}.icloud").exists()
        if not p.exists() and not marqueur:
            self._avant_ecriture()
            self._ecrire_atomique(rel, octets)
            self._versionner(rel, octets, "création par JARVIS")
            self._retenir(rel, octets)
            e = self._noter("creer", rel, pourquoi, empreinte=sha(octets))
            return {"statut": "creee", "chemin": rel, "journal": e["id"]}
        modifiee = self.modifiee_par_toi(rel)
        if (self.r["autonomie"] >= 5 and not marqueur and not self.en_cours_d_edition(p)
                and not (modifiee and self.r["respecter_mes_modifs"])):
            # MAXIMUM : on remplace, avec sauvegarde vérifiée, version précédente gardée, journal, annulation
            self._avant_ecriture()
            self._versionner(rel, p.read_bytes(), "avant remplacement par JARVIS")
            self._ecrire_atomique(rel, octets)
            self._versionner(rel, octets, "remplacée par JARVIS")
            self._retenir(rel, octets)
            e = self._noter("remplacer", rel, pourquoi + " (garde maximum : version précédente restaurable)", empreinte=sha(octets))
            return {"statut": "remplacee", "chemin": rel, "journal": e["id"]}
        prop = self._nom_proposition(rel)
        raison = ("pas encore téléchargée sur ce PC (iCloud)" if marqueur else "tu l'as modifiée" if self.modifiee_par_toi(rel)
                  else "en cours d'édition" if self.en_cours_d_edition(p) else "elle existe déjà")
        self._avant_ecriture()
        self._ecrire_atomique(prop, octets)
        self._versionner(prop, octets, "proposition de JARVIS")
        self._retenir(prop, octets, proposition_de=rel)
        e = self._noter("proposer", prop, f"{pourquoi} ; la note existe ({raison}) : nouvelle version proposée à côté", pour=rel,
                        empreinte=sha(octets))
        return {"statut": "proposee", "chemin": prop, "pour": rel, "raison": raison, "journal": e["id"]}

    def accepter_proposition(self, prop):
        """Tu acceptes une proposition : l'ancienne note va dans l'historique, la proposition la remplace."""
        idx = self.index()
        rel = idx.get(prop, {}).get("proposition_de")
        if not rel:
            raise EcritureRefusee("ce n'est pas une proposition de JARVIS")
        self._avant_ecriture()
        nouveau = (self.coffre / prop).read_bytes()
        p = self.coffre / rel
        if p.is_file():
            self._versionner(rel, p.read_bytes(), "avant acceptation d'une proposition")
        self._ecrire_atomique(rel, nouveau)
        self._versionner(rel, nouveau, "proposition acceptée")
        self._retenir(rel, nouveau)
        self._mettre_a_la_corbeille(prop, "proposition acceptée (son texte est maintenant dans la note)")
        return self._noter("accepter", rel, "tu as accepté la proposition", depuis=prop, empreinte=sha(nouveau))

    def ecrire_fichier(self, rel, texte, pourquoi):
        """Écriture générique sûre (briefing, compte rendu…) : crée, ou remplace avec version gardée et annulation."""
        self._garde_machine()
        if self.exclu(rel):
            return {"statut": "refusee", "chemin": rel, "raison": "« jarvis: ne-pas-toucher »"}
        self._quota()
        octets = texte.encode("utf-8")
        p = self.coffre / rel
        self._avant_ecriture()
        if p.is_file() and not self.est_marqueur(p):
            if p.read_bytes() == octets:
                return {"statut": "identique", "chemin": rel}
            self._versionner(rel, p.read_bytes(), "avant remplacement")
            quoi = "remplacer"
        else:
            quoi = "creer"
        self._ecrire_atomique(rel, octets)
        self._versionner(rel, octets, pourquoi)
        self._retenir(rel, octets)
        e = self._noter(quoi, rel, pourquoi, empreinte=sha(octets))
        return {"statut": "creee" if quoi == "creer" else "remplacee", "chemin": rel, "journal": e["id"]}

    # ------------------------------------------------------------ réécriture sur place (7 garde-fous)
    def reecrire_sur_place(self, rel, nouveau, pourquoi, valide=False):
        if not (self.r["reecriture_sur_place"] or self.r["autonomie"] >= 5):
            return {"statut": "refusee", "raison": "réécriture sur place désactivée (réglage reecriture_sur_place)"}
        p = self.coffre / rel
        if not p.is_file() or self.est_marqueur(p):
            return {"statut": "refusee", "raison": "note absente ou pas encore téléchargée (iCloud)"}
        if self.exclu(rel):                                                           # garde-fou 5
            return {"statut": "refusee", "raison": "« jarvis: ne-pas-toucher »"}
        ancien = p.read_bytes()
        vu = self.index().get(rel, {}).get("vu") or self.index().get(rel, {}).get("empreinte")
        if vu and sha(ancien) != vu:                                                   # garde-fou 4
            return {"statut": "refusee", "raison": "tu as modifié la note depuis le dernier passage de JARVIS : je n'y touche pas"}
        if self.en_cours_d_edition(p):
            return {"statut": "refusee", "raison": "note en cours d'édition : je repasserai"}
        perdu = sens_perdu(ancien.decode("utf-8", errors="replace"), nouveau)          # garde-fou 3
        if perdu:
            return {"statut": "refusee", "raison": "le sens changerait : " + " ; ".join(perdu[:3])}
        if not valide and self.r["autonomie"] < 5 and (self.premiers_jours() or self.r["autonomie"] < 4):   # garde-fou 7
            return self._mettre_en_attente("reecrire", rel, nouveau, pourquoi, empreinte_avant=sha(ancien))
        self._quota()                                                                  # garde-fou 6
        self._avant_ecriture()                                                         # garde-fou 1
        self._versionner(rel, ancien, "avant réécriture sur place")                    # garde-fou 2
        octets = nouveau.encode("utf-8")
        self._ecrire_atomique(rel, octets)
        self._versionner(rel, octets, "réécriture sur place")
        self._retenir(rel, octets, vu=sha(octets))
        e = self._noter("reecrire", rel, pourquoi, empreinte=sha(octets))
        return {"statut": "appliquee", "chemin": rel, "journal": e["id"]}

    def vu(self, rel):
        """JARVIS a lu cette note brute : point de comparaison pour « modifiée depuis » (garde-fou 4)."""
        p = self.coffre / rel
        if p.is_file() and not self.est_marqueur(p):
            idx = self.index()
            idx[rel] = dict(idx.get(rel, {}), vu=sha(p.read_bytes()))
            self._ecrire_etat("index.json", idx)

    # ------------------------------------------------------------ propositions en attente (hors coffre)
    def _mettre_en_attente(self, quoi, rel, texte, pourquoi, **extra):
        att = self._lire("en_attente.json", [])
        ident = f"a{len(att) + 1:04d}"
        (self.etat / "attente").mkdir(exist_ok=True)
        (self.etat / "attente" / f"{ident}.md").write_bytes(texte.encode("utf-8"))      # à l'octet près (fins de ligne Windows gardées)
        att.append({"id": ident, "quoi": quoi, "chemin": rel, "pourquoi": pourquoi, "quand": self.horloge().isoformat(timespec="seconds"),
                    "statut": "en_attente", **extra})
        self._ecrire_etat("en_attente.json", att)
        return {"statut": "en_attente", "id": ident, "chemin": rel,
                "raison": "les 7 premiers jours (ou autonomie basse) : je propose, j'applique après ta validation"}

    def en_attente(self):
        return [a for a in self._lire("en_attente.json", []) if a["statut"] == "en_attente"]

    def valider(self, ident):
        att = self._lire("en_attente.json", [])
        a = next(x for x in att if x["id"] == ident and x["statut"] == "en_attente")
        texte = (self.etat / "attente" / f"{ident}.md").read_bytes().decode("utf-8")
        if a["quoi"] == "reecrire":
            res = self.reecrire_sur_place(a["chemin"], texte, a["pourquoi"] + " (validé)", valide=True)
        else:
            mat, nom = a["chemin"].split("/", 1)
            autonomie, self.r["autonomie"] = self.r["autonomie"], max(2, self.r["autonomie"])
            try:
                res = self.ecrire_note(mat, Path(nom).stem, texte, a["pourquoi"] + " (validé)")
            finally:
                self.r["autonomie"] = autonomie
        a["statut"] = "validee" if res["statut"] in ("appliquee", "creee", "proposee") else "refusee"
        self._ecrire_etat("en_attente.json", att)
        return res

    # ------------------------------------------------------------ restauration, annulation, corbeille
    def restaurer(self, rel, n):
        """Remet la version n d'une note, à l'octet près (la version actuelle est gardée d'abord)."""
        self._avant_ecriture()
        p = self.coffre / rel
        if p.is_file():
            self._versionner(rel, p.read_bytes(), f"avant restauration de la version {n}")
        octets = self.version(rel, n)
        self._ecrire_atomique(rel, octets)
        self._retenir(rel, octets, vu=sha(octets))
        return self._noter("restaurer", rel, f"version {n} restaurée", empreinte=sha(octets))

    def _mettre_a_la_corbeille(self, rel, pourquoi):
        src = self.coffre / rel
        dest = self.corbeille / self.horloge().strftime("%Y%m%d-%H%M%S") / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        octets = src.read_bytes()
        shutil.move(str(src), str(dest))                    # le fichier quitte le coffre, rien n'est effacé
        if dest.read_bytes() != octets:
            raise EcritureRefusee(f"corbeille : contenu différent, vérifie {dest}")
        self._noter("corbeille", rel, pourquoi, vers=str(dest))
        return dest

    def annuler(self, ident):
        """Annule une action du journal (bouton de la revue du matin)."""
        e = next(x for x in self.journal() if x["id"] == ident)
        rel = e["chemin"]
        p = self.coffre / rel
        if e["quoi"] in ("creer", "proposer", "deposer"):
            if not p.is_file():
                return {"statut": "deja", "raison": "le fichier n'est plus là"}
            if sha(p.read_bytes()) != e.get("empreinte"):
                return {"statut": "refusee", "raison": "tu l'as modifié depuis : je n'y touche pas"}
            self._avant_ecriture()
            self._mettre_a_la_corbeille(rel, f"annulation de {ident}")
            return {"statut": "annulee", "chemin": rel}
        if e["quoi"] in ("reecrire", "accepter", "restaurer", "remplacer"):
            versions = self.historique(rel)
            avant = [v for v in versions if v["empreinte"] != e.get("empreinte")]
            if not avant:
                return {"statut": "refusee", "raison": "aucune version précédente"}
            self.restaurer(rel, avant[-1]["n"])
            return {"statut": "annulee", "chemin": rel}
        return {"statut": "refusee", "raison": "action non annulable"}

    # ------------------------------------------------------------ dépôt (Pronote → boîte de dépôt)
    def deposeur(self, boite="00_Depot"):
        def deposer(nom, octets, rat):
            propre = lambda s: "".join(c for c in (s or "") if c not in '\\/:*?"<>|#^[]').strip(" .") or "À trier"
            dossier = f"{boite}/{propre(rat['dossier'])}/{propre(rat['chapitre']) if rat['certain'] else 'À trier'}"
            rel = f"{dossier}/{propre(nom)}"
            if self.exclu(rel):
                return None
            p = self.coffre / rel
            if p.exists():
                if p.read_bytes() == octets:
                    return None
                rel = self._nom_proposition(rel)
            self._quota()
            self._avant_ecriture()
            self._ecrire_atomique(rel, octets)
            self._retenir(rel, octets)
            self._noter("deposer", rel, "pièce jointe ou cours lu sur Pronote", empreinte=sha(octets))
            return self.coffre / rel
        return deposer

    # ------------------------------------------------------------ veilleur et revue du matin
    def changements(self):
        """Ce qui a bougé depuis le dernier passage (fichiers stables seulement) ; tes modifications gagnent."""
        avant = self._lire("vu.json", {})
        maintenant, res = {}, {"nouveaux": [], "modifies": [], "disparus": [], "ignores": [], "modifies_par_toi": []}
        for f in self.lister():
            if f["marqueur_icloud"]:
                res["ignores"].append(f["chemin"])
                if f["chemin"] in avant:
                    maintenant[f["chemin"]] = avant[f["chemin"]]
                continue
            h = sha(f["texte"].encode("utf-8"))
            maintenant[f["chemin"]] = h
            if f["chemin"] not in avant:
                res["nouveaux"].append(f["chemin"])
            elif avant[f["chemin"]] != h:
                res["modifies"].append(f["chemin"])
        res["disparus"] = sorted(set(avant) - set(maintenant))
        idx = self.index()
        for rel in res["modifies"]:
            if rel in idx and self.modifiee_par_toi(rel):
                idx[rel]["modifiee_par_toi"] = True
                res["modifies_par_toi"].append(rel)
        self._ecrire_etat("index.json", idx)
        self._ecrire_etat("vu.json", maintenant)
        return res

    def revue_du_matin(self, depuis=None):
        depuis = depuis or (self.horloge() - timedelta(days=1)).isoformat(timespec="seconds")
        actions = [e for e in self.journal() if e["quand"] >= depuis and e["quoi"] != "sauvegarde"]
        f = self.lister()
        return {"actions": actions, "annulables": [e["id"] for e in actions if e["quoi"] in ("creer", "proposer", "deposer", "reecrire", "accepter", "remplacer")],
                "en_attente": self.en_attente(), "conflits": [x["chemin"] for x in f if x["conflit"]],
                "marqueurs": [x["chemin"] for x in f if x["marqueur_icloud"]],
                "alertes": ([f"⚠ {sum(1 for x in f if x['conflit'])} copie(s) en conflit iCloud"] if any(x["conflit"] for x in f) else [])
                + ([f"⚠ {sum(1 for x in f if x['marqueur_icloud'])} fichier(s) pas encore sur ce PC"] if any(x["marqueur_icloud"] for x in f) else [])}


def _front_matter(texte):
    if not texte.startswith("---"):
        return ""
    fin = texte.find("\n---", 3)
    return texte[3:fin] if fin > 0 else ""


def sens_perdu(ancien, nouveau):
    """Les lignes de l'ancienne note dont le contenu n'est plus dans la nouvelle (garde-fou 3)."""
    n = seance.norm(nouveau.replace("[[", "").replace("]]", "").replace("**", "").replace("$", ""))
    perdu = []
    for l in ancien.splitlines():
        k = seance.norm(l.lstrip("#>-* ").replace("[[", "").replace("]]", "").replace("**", "").replace("$", ""))
        if k and k not in n:
            perdu.append(f"« {seance.couper(l.strip(), 8)} » disparaîtrait")
    return perdu
