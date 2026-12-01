"""
L'agent RÉVISEUR, partie « fichiers » : la file de dépôt persistée, les trois voies, le tour de nuit et
« Traiter maintenant ». La logique est dans reviseur.py (pure, jumeau JS) ; ici, seulement lire, ranger et écrire.

Données à l'exécution (hors dépôt, hors iCloud) : ~/.jarvis/projets/revisions/reviseur/
    file.json                 la file (une entrée par fichier, reconnue par son empreinte)
    transcriptions/<id>.json  les segments transcrits (pour regénérer la note du chapitre)
    page/                     la voie « Déposer un cours » de la page du projet
Les trois voies : <coffre>/<Matière>/00_Depot/, le dossier de dépôt général (réglage), page/.

L'écriture dans le coffre passe TOUJOURS par la fonction `ecrire(chemin_relatif, contenu, raison)` donnée par
l'appelant : en vrai, l'écriture sûre du coffre (fichier temporaire puis renommage, version gardée, journal) ;
dans les tests, un simple dictionnaire. Les originaux ne sont jamais modifiés ni déplacés ici.
"""

import hashlib
import json
import os
from pathlib import Path

from projets.revisions.reviseur import depot_moteur as DM
from projets.revisions.reviseur import reviseur as RV


def dossier_donnees(racine=None):
    from noyau import reglages
    return Path(racine) if racine else reglages.dossier_donnees() / "projets" / "revisions" / "reviseur"


def _empreinte(f):
    return hashlib.sha256(Path(f).read_bytes()).hexdigest()


def _ecrire_json(f, objet):
    f.parent.mkdir(parents=True, exist_ok=True)
    tmp = f.with_name("." + f.name + ".tmp")
    tmp.write_text(json.dumps(objet, ensure_ascii=False, indent=1), encoding="utf-8")
    os.replace(tmp, f)                                     # écriture sûre : jamais un fichier à moitié écrit


class Reviseur:
    def __init__(self, donnees, coffre=None, depot_general=None, extraire=None, ecrire=None, matieres=None, chapitres=None, r=None):
        self.donnees = Path(donnees)
        self.coffre = Path(coffre) if coffre else None
        self.depot_general = Path(depot_general) if depot_general else None
        self.page = self.donnees / "page"
        self.extraire = extraire
        self.ecrire = ecrire
        self.matieres, self.chapitres = matieres or {}, chapitres or {}
        self.r = RV.reglages(r)
        self.f_file = self.donnees / "file.json"

    # ---------------------------------------------------------------- la file
    def file(self):
        return json.loads(self.f_file.read_text(encoding="utf-8")) if self.f_file.is_file() else []

    def _sauver(self, file):
        _ecrire_json(self.f_file, file)

    def voies(self):
        """(dossier, voie, base pour le chemin relatif) des trois voies de dépôt."""
        res = []
        if self.coffre and self.coffre.is_dir():
            res += [(d, "matiere", self.coffre) for d in sorted(self.coffre.glob("*/00_Depot")) if d.is_dir()]
        if self.depot_general and self.depot_general.is_dir():
            res.append((self.depot_general, "general", self.depot_general.parent))
        if self.page.is_dir():
            res.append((self.page, "page", self.page))
        return res

    def scanner(self, maintenant):
        """Ajoute à la file les nouveaux fichiers des trois voies. Renvoie les entrées ajoutées."""
        file, ajoutes = self.file(), []
        for dossier, voie, base in self.voies():
            for f in sorted(x for x in dossier.rglob("*") if x.is_file() and not x.name.startswith(".")):
                e = RV.entree(f.relative_to(base).as_posix(), _empreinte(f), voie, maintenant, f.stat().st_size)
                e["absolu"] = str(f)
                file, ok = RV.ajouter(file, e)
                if ok:
                    ajoutes.append(e)
        self._sauver(file)
        return ajoutes

    # ---------------------------------------------------------------- un document
    def _transcriptions(self, matiere, chapitre):
        d = self.donnees / "transcriptions"
        res = []
        for f in sorted(d.glob("*.json")) if d.is_dir() else []:
            t = json.loads(f.read_text(encoding="utf-8"))
            if t["matiere"] == matiere and t["chapitre"] == chapitre:
                res.append({"nom": t["nom"], "segs": t["segs"]})
        return res

    def traiter_un(self, e, maintenant):
        doc, extracteur = self.extraire(Path(e["absolu"]))
        doc["nom"] = e["nom"]
        lec = DM.lire_document(doc, DM.contexte_lecture(doc, [], [], None), {}, False, False)
        segs = DM.transcrire(doc, lec)
        texte = " ".join(s["brut"] for s in segs)
        c = RV.classer(e, texte, self.matieres, self.chapitres, self.r)
        v = RV.validation(segs, self.r)
        doc.setdefault("chapitre", c["chapitre"])
        md_t = DM.md_transcription(dict(doc, chapitre=c["chapitre"]), segs, c["chapitre"], v["statut"])
        self.ecrire(f"{c['dossier']}Transcriptions/{Path(e['nom']).stem}.md", md_t, f"transcription fidèle de {e['nom']}")
        _ecrire_json(self.donnees / "transcriptions" / f"{e['id']}.json",
                     {"nom": e["nom"], "matiere": c["matiere"], "chapitre": c["chapitre"], "segs": segs, "statut": v["statut"]})
        note = None
        if not c["a_classer"]:                                  # « À classer » : la transcription est rangée, la note attend
            docs = self._transcriptions(c["matiere"], c["chapitre"])
            note = RV.restructurer_chapitre(c["matiere"], c["chapitre"], docs, self.r)
            self.ecrire(f"{c['dossier']}{c['chapitre']}.md", RV.md_chapitre(note), f"note du chapitre ({len(docs)} fichier(s))")
        return {"extracteur": extracteur, "classement": c, "validation": v,
                "couverture": RV.couverture_chapitre(self._transcriptions(c["matiere"], c["chapitre"]), note)["taux"] if note else None}

    # ---------------------------------------------------------------- le tour (nuit ou « Traiter maintenant »)
    def tour(self, maintenant, force=False):
        """Scanne les voies puis traite ce qui doit l'être (la nuit, un à la fois ; ou sur demande)."""
        self.scanner(maintenant)
        file, bilan = self.file(), []
        for ident in RV.a_traiter(file, maintenant, self.r, force):
            e = next(x for x in file if x["id"] == ident)
            file = RV.passer(file, ident, "en_cours", maintenant)
            self._sauver(file)
            try:
                res = self.traiter_un(e, maintenant)
                statut = "a_classer" if res["classement"]["a_classer"] else ("traite" if res["validation"]["statut"] == "validée" else "a_relire")
                file = RV.passer(file, ident, statut, maintenant, dossier=res["classement"]["dossier"],
                                 raisons=res["validation"]["raisons"], couverture=res["couverture"])
                bilan.append({"id": ident, "nom": e["nom"], "statut": statut})
            except Exception as err:                            # une panne n'arrête ni la file ni le service
                file = RV.passer(file, ident, "erreur", maintenant, erreur=type(err).__name__)
                bilan.append({"id": ident, "nom": e["nom"], "statut": "erreur"})
            self._sauver(file)
        return bilan


def depuis_reglages(racine=None):
    """L'agent branché sur le vrai coffre (réglage coffre_revisions_chemin), écriture sûre du coffre seulement."""
    from noyau import reglages
    from projets.revisions.planification.orchestre import depuis_reglages as revisions
    from noyau import extracteurs
    coffre = revisions(racine).coffre
    base = Path(reglages.lire("coffre_revisions_chemin"))
    matieres = {d.name: RV.mots(d.name) for d in sorted(base.iterdir()) if d.is_dir() and not d.name.startswith(("_", ".", "0"))}
    chapitres = {m: sorted(x.name for x in (base / m).iterdir() if x.is_dir() and x.name != "00_Depot") for m in matieres}
    general = reglages.lire("reviseur_depot_general") or None
    return Reviseur(dossier_donnees(racine), base, general, extracteurs.extraire, coffre.ecrire_fichier, matieres, chapitres)
