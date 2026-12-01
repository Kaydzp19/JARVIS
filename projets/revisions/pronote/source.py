"""
Les sources Pronote : une seule interface, trois branchements.

- FauxPronote     : données FICTIVES (demo/projets/revisions/donnees/revisions/pronote.json) ; c'est la démo et les tests ;
- PronoteEnregistre : rejoue une lecture enregistrée (fichier JSON local, ~/.jarvis/pronote/enregistrements) ;
- PronoteReel     : le vrai Pronote via pronotepy (projets/revisions/pronote/reel.py), jamais importé par la démo.

Lecture seule : aucune méthode d'écriture n'existe, ni ici ni dans les sous-classes.
"""

import copy
import json
from datetime import date, datetime, timedelta
from pathlib import Path

DONNEES_DEMO = Path(__file__).resolve().parents[3] / "demo/projets/revisions/donnees/revisions/pronote.json"
METHODES = ("lire_devoirs", "lire_evaluations", "lire_notes", "lire_emploi_du_temps", "lire_contenu_cours",
            "lire_pieces_jointes", "lire_informations", "lire_absences")


class PronoteInjoignable(Exception):
    """Pronote ne répond pas (réseau, serveur, session expirée) : on passe en mode dégradé."""


def _j(d):
    return d if isinstance(d, str) else d.isoformat()[:10]


class SourcePronote:
    """L'interface commune. du / au : dates « AAAA-MM-JJ » (ou date)."""
    nom = "source"

    def lire_devoirs(self, du=None, au=None):
        raise NotImplementedError

    def lire_evaluations(self, du=None, au=None):
        raise NotImplementedError

    def lire_notes(self):
        raise NotImplementedError

    def lire_emploi_du_temps(self, du, au):
        raise NotImplementedError

    def lire_contenu_cours(self, du=None, au=None):
        raise NotImplementedError

    def lire_pieces_jointes(self, du=None, au=None):
        raise NotImplementedError

    def lire_informations(self):
        raise NotImplementedError

    def lire_absences(self):
        raise NotImplementedError

    def lire_appreciations(self):
        return {}

    def lire_matieres(self):
        return []

    def telecharger(self, piece):
        """(nom de fichier, octets) d'une pièce jointe."""
        raise NotImplementedError

    # les noms du cahier des charges (mêmes données)
    def devoirs(self, du=None, au=None):
        return self.lire_devoirs(du, au)

    def controles(self, du=None, au=None):
        return self.lire_evaluations(du, au)

    def notes(self):
        return self.lire_notes()

    def emploi_du_temps(self, du, au):
        return self.lire_emploi_du_temps(du, au)

    def contenu_des_cours(self, du=None, au=None):
        return self.lire_contenu_cours(du, au)

    def lire_tout(self, du, au):
        """Une lecture complète, au format « brut » commun (celui de pronote.json)."""
        du, au = _j(du), _j(au)
        return {"matieres": self.lire_matieres(), "edt": self.lire_emploi_du_temps(du, au), "evaluations": self.lire_evaluations(du, au),
                "devoirs": self.lire_devoirs(du, au), "notes": self.lire_notes(), "appreciations": self.lire_appreciations(),
                "contenu_cours": self.lire_contenu_cours(du, au), "pieces_jointes": self.lire_pieces_jointes(du, au),
                "informations": self.lire_informations(), "absences": self.lire_absences()}


def _dans(d, du, au):
    return (du is None or d >= _j(du)) and (au is None or d <= _j(au))


class FauxPronote(SourcePronote):
    """Pronote FICTIF. panne=True simule un Pronote injoignable ; modifier(f) change les données (scénarios)."""
    nom = "faux"

    def __init__(self, donnees=None, chemin=None, panne=False):
        self.d = copy.deepcopy(donnees) if donnees is not None else json.loads(Path(chemin or DONNEES_DEMO).read_text(encoding="utf-8"))
        self.panne = panne
        self.appels = 0

    def _verifier(self):
        self.appels += 1
        if self.panne:
            raise PronoteInjoignable("Pronote (fictif) ne répond pas")

    def modifier(self, fonction):
        fonction(self.d)
        return self

    def lire_matieres(self):
        self._verifier()
        return list(self.d.get("matieres", []))

    def lire_devoirs(self, du=None, au=None):
        self._verifier()
        return [dict(x) for x in self.d.get("devoirs", []) if _dans(x["pour_le"], du, au)]

    def lire_evaluations(self, du=None, au=None):
        self._verifier()
        return [dict(x) for x in self.d.get("evaluations", []) if _dans(x["date"], du, None)]

    def lire_notes(self):
        self._verifier()
        return [dict(x) for x in self.d.get("notes", [])]

    def lire_emploi_du_temps(self, du, au):
        self._verifier()
        lundi = date.fromisoformat(self.d["semaine"])
        res = []
        for c in self.d.get("edt", []):
            jour = (lundi + timedelta(days=c["jour"])).isoformat()
            if _dans(jour, du, au):
                res.append(dict(c))      # la semaine type garde son numéro de jour (répétée chaque semaine)
        return res

    def lire_contenu_cours(self, du=None, au=None):
        self._verifier()
        return [dict(x) for x in self.d.get("contenu_cours", []) if _dans(x["date"], None, au)]

    def lire_pieces_jointes(self, du=None, au=None):
        self._verifier()
        return [dict(x) for x in self.d.get("pieces_jointes", []) if _dans(x["date"], None, au)]

    def lire_informations(self):
        self._verifier()
        return [dict(x) for x in self.d.get("informations", [])]

    def lire_absences(self):
        self._verifier()
        return [dict(x) for x in self.d.get("absences", [])]

    def lire_appreciations(self):
        self._verifier()
        return dict(self.d.get("appreciations", {}))

    def lire_tout(self, du, au):
        b = super().lire_tout(du, au)
        b["semaine"] = self.d.get("semaine")
        return b

    def telecharger(self, piece):
        """Le faux Pronote n'a pas de vrai PDF : on dépose le texte de la pièce en Markdown (FICTIF)."""
        self._verifier()
        nom = piece["nom"].rsplit(".", 1)[0] + ".md"
        return nom, f"# {piece['nom']} (cours du {piece['date'][8:10]}/{piece['date'][5:7]})\n\n{piece.get('texte', '')}\n".encode("utf-8")


class PronoteEnregistre(SourcePronote):
    """Rejoue une lecture enregistrée (même format que lire_tout). Utile pour rejouer un bug sans Pronote."""
    nom = "enregistrement"

    def __init__(self, chemin):
        self.chemin = Path(chemin)
        self.brut = json.loads(self.chemin.read_text(encoding="utf-8"))

    def _l(self, cle):
        return [dict(x) for x in self.brut.get(cle, [])]

    def lire_matieres(self):
        return list(self.brut.get("matieres", []))

    def lire_devoirs(self, du=None, au=None):
        return self._l("devoirs")

    def lire_evaluations(self, du=None, au=None):
        return self._l("evaluations")

    def lire_notes(self):
        return self._l("notes")

    def lire_emploi_du_temps(self, du, au):
        return self._l("edt")

    def lire_contenu_cours(self, du=None, au=None):
        return self._l("contenu_cours")

    def lire_pieces_jointes(self, du=None, au=None):
        return self._l("pieces_jointes")

    def lire_informations(self):
        return self._l("informations")

    def lire_absences(self):
        return self._l("absences")

    def lire_appreciations(self):
        return dict(self.brut.get("appreciations", {}))

    def lire_tout(self, du, au):
        b = super().lire_tout(du, au)
        if self.brut.get("semaine"):
            b["semaine"] = self.brut["semaine"]
        return b

    def telecharger(self, piece):
        nom = piece["nom"].rsplit(".", 1)[0] + ".md"
        return nom, f"# {piece['nom']}\n\n{piece.get('texte', '')}\n".encode("utf-8")


def enregistrer(source, du, au, dossier):
    """Enregistre une lecture complète dans un fichier local (données réelles : ~/.jarvis seulement)."""
    from noyau.coffre_secrets import verifier_emplacement
    d = Path(dossier)
    verifier_emplacement(d)          # même règle que les secrets : jamais dans le dépôt ni dans iCloud
    d.mkdir(parents=True, exist_ok=True)
    f = d / f"lecture-{datetime.now().strftime('%Y%m%d-%H%M%S')}.json"
    f.write_text(json.dumps(source.lire_tout(du, au), ensure_ascii=False, indent=1), encoding="utf-8")
    return f
