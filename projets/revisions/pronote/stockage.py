"""
La base Pronote LOCALE (~/.jarvis/pronote/pronote.db, jamais dans iCloud ni dans le dépôt).

Chaque élément garde son origine (faux, pronote, enregistrement), sa date de première vue, la date
de sa dernière synchro, et un historique de toutes ses versions. Rien n'est jamais effacé : un élément
disparu de Pronote est marqué « supprime_le ».
"""

import json
import sqlite3
from pathlib import Path

from noyau import reglages
from noyau.coffre_secrets import verifier_emplacement
from projets.revisions.pronote import pronote_moteur as P

TABLES = [
    """CREATE TABLE IF NOT EXISTS elements (categorie TEXT NOT NULL, cle TEXT PRIMARY KEY, empreinte TEXT NOT NULL,
        donnees TEXT NOT NULL, origine TEXT NOT NULL, premiere_vue TEXT NOT NULL, derniere_synchro TEXT NOT NULL,
        supprime_le TEXT, dossier TEXT, chapitre TEXT, certain INTEGER, depose TEXT)""",
    """CREATE TABLE IF NOT EXISTS historique (id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, categorie TEXT NOT NULL,
        cle TEXT NOT NULL, action TEXT NOT NULL, empreinte TEXT, donnees TEXT)""",
    """CREATE TABLE IF NOT EXISTS synchros (id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, raison TEXT NOT NULL,
        statut TEXT NOT NULL, origine TEXT, nouveaux INTEGER, modifies INTEGER, supprimes INTEGER, message TEXT)""",
    """CREATE TABLE IF NOT EXISTS etat (cle TEXT PRIMARY KEY, valeur TEXT NOT NULL)""",
]


class Base:
    def __init__(self, racine=None):
        d = Path(racine) / "pronote" if racine else reglages.dossier_donnees() / "pronote"
        verifier_emplacement(d)
        d.mkdir(parents=True, exist_ok=True)
        self.chemin = d / "pronote.db"
        self.c = sqlite3.connect(self.chemin)
        self.c.row_factory = sqlite3.Row
        for t in TABLES:
            self.c.execute(t)
        self.c.commit()

    def fermer(self):
        self.c.close()

    # --- état du rythme
    def etat(self):
        r = self.c.execute("SELECT valeur FROM etat WHERE cle='rythme'").fetchone()
        return json.loads(r["valeur"]) if r else {}

    def ecrire_etat(self, e):
        with self.c:
            self.c.execute("INSERT OR REPLACE INTO etat (cle, valeur) VALUES ('rythme', ?)", (json.dumps(e),))

    # --- lecture
    def normalise(self):
        res = {c: {} for c in P.CATEGORIES + ["appreciations"]}
        for r in self.c.execute("SELECT categorie, cle, donnees FROM elements WHERE supprime_le IS NULL"):
            res.setdefault(r["categorie"], {})[r["cle"]] = json.loads(r["donnees"])
        return res

    def instantane(self):
        """Les dernières données connues au format brut (mode dégradé), avec la date de la dernière synchro."""
        n = self.normalise()
        brut = {c: [n[c][k] for k in sorted(n[c])] for c in P.CATEGORIES}
        brut["appreciations"] = {e["matiere"]: e["texte"] for e in n.get("appreciations", {}).values()}
        brut["matieres"] = sorted({e["matiere"] for c in ("edt", "notes", "evaluations", "contenu_cours") for e in brut[c] if e.get("matiere")})
        s = self.c.execute("SELECT valeur FROM etat WHERE cle='semaine'").fetchone()
        if s:
            brut["semaine"] = json.loads(s["valeur"])
        brut["_derniere_synchro"] = self.etat().get("derniere")
        return brut

    def element(self, cle):
        r = self.c.execute("SELECT * FROM elements WHERE cle=?", (cle,)).fetchone()
        return dict(r) if r else None

    def historique(self, cle):
        return [dict(r) for r in self.c.execute("SELECT * FROM historique WHERE cle=? ORDER BY id", (cle,))]

    def synchros(self, n=20):
        return [dict(r) for r in self.c.execute("SELECT * FROM synchros ORDER BY id DESC LIMIT ?", (n,))]

    # --- écriture
    def enregistrer(self, apres, diff, maintenant, origine, semaine=None):
        par_cle = {d["cle"]: d for d in diff}
        with self.c:
            for c, elems in apres.items():
                for k, e in elems.items():
                    emp, txt = P.empreinte(e), json.dumps(e, ensure_ascii=False)
                    if self.c.execute("SELECT 1 FROM elements WHERE cle=?", (k,)).fetchone():
                        self.c.execute("UPDATE elements SET empreinte=?, donnees=?, origine=?, derniere_synchro=?, supprime_le=NULL WHERE cle=?",
                                       (emp, txt, origine, maintenant, k))
                    else:
                        self.c.execute("INSERT INTO elements (categorie, cle, empreinte, donnees, origine, premiere_vue, derniere_synchro) "
                                       "VALUES (?,?,?,?,?,?,?)", (c, k, emp, txt, origine, maintenant, maintenant))
                    if k in par_cle:
                        self.c.execute("INSERT INTO historique (date, categorie, cle, action, empreinte, donnees) VALUES (?,?,?,?,?,?)",
                                       (maintenant, c, k, par_cle[k]["action"], emp, txt))
            for d in diff:
                if d["action"] == "supprime":
                    self.c.execute("UPDATE elements SET supprime_le=? WHERE cle=?", (maintenant, d["cle"]))
                    self.c.execute("INSERT INTO historique (date, categorie, cle, action) VALUES (?,?,?,?)",
                                   (maintenant, d["categorie"], d["cle"], "supprime"))
            if semaine:
                self.c.execute("INSERT OR REPLACE INTO etat (cle, valeur) VALUES ('semaine', ?)", (json.dumps(semaine),))

    def rattacher(self, cle, r):
        with self.c:
            self.c.execute("UPDATE elements SET dossier=?, chapitre=?, certain=? WHERE cle=?", (r["dossier"], r["chapitre"], int(r["certain"]), cle))

    def marquer_depose(self, cle, chemin):
        with self.c:
            self.c.execute("UPDATE elements SET depose=? WHERE cle=?", (chemin, cle))

    def journal(self, maintenant, raison, statut, origine, n=None, message=None):
        n = n or {}
        with self.c:
            self.c.execute("INSERT INTO synchros (date, raison, statut, origine, nouveaux, modifies, supprimes, message) VALUES (?,?,?,?,?,?,?,?)",
                           (maintenant, raison, statut, origine, n.get("nouveaux"), n.get("modifies"), n.get("supprimes"), message))
