"""
Plan B Pronote, choisi AUTOMATIQUEMENT.

pronotepy est en mode maintenance et des erreurs de chiffrement sont signalées avec certaines versions de Pronote.
SourceAvecSecours enveloppe la source principale (pronotepy) et une source de secours (pont Pawnote, JavaScript)
derrière la MÊME interface :
- après 2 échecs DE SUITE de la principale, on passe au secours (état gardé dans ~/.jarvis/pronote/secours.json) ;
- le diagnostic quotidien réessaie la principale UNE fois par jour ; si elle remarche, on y revient ;
- jamais de boucle de tentatives : chaque lecture n'essaie qu'une source (le rythme et le recul sont dans synchro.py).
"""

import json
from datetime import datetime
from pathlib import Path

from projets.revisions.pronote.source import PronoteInjoignable, SourcePronote
from noyau import reglages

SEUIL_ECHECS = 2


class SourceAvecSecours(SourcePronote):
    def __init__(self, principale, secours, racine=None, seuil=SEUIL_ECHECS, horloge=datetime.now):
        self.principale, self.secours, self.seuil, self.horloge = principale, secours, seuil, horloge
        d = (Path(racine) if racine else reglages.dossier_donnees()) / "pronote"
        d.mkdir(parents=True, exist_ok=True)
        self.fichier = d / "secours.json"

    @property
    def nom(self):
        return self.active().nom

    def etat(self):
        return json.loads(self.fichier.read_text(encoding="utf-8")) if self.fichier.is_file() else {"echecs": 0, "sur_secours": False}

    def _ecrire(self, e):
        tmp = self.fichier.with_name(".secours.json.tmp")
        tmp.write_text(json.dumps(e, ensure_ascii=False), encoding="utf-8")
        tmp.replace(self.fichier)

    def active(self):
        return self.secours if self.etat()["sur_secours"] else self.principale

    def lire_tout(self, du, au):
        e = self.etat()
        if e["sur_secours"]:
            return self.secours.lire_tout(du, au)
        try:
            brut = self.principale.lire_tout(du, au)
        except Exception as ex:
            e["echecs"] += 1
            e["derniere_erreur"] = type(ex).__name__
            if e["echecs"] >= self.seuil:
                e.update(sur_secours=True, depuis=self.horloge().isoformat(timespec="seconds"))
            self._ecrire(e)
            raise PronoteInjoignable(f"source principale en échec ({e['echecs']} de suite)"
                                     + (" : bascule sur le plan B (Pawnote) au prochain passage" if e["sur_secours"] else "")) from ex
        if e["echecs"]:
            self._ecrire({"echecs": 0, "sur_secours": False})
        return brut

    def telecharger(self, piece):
        return self.active().telecharger(piece)

    def diagnostic(self, du, au):
        """Une fois par jour : la principale remarche-t-elle ? Renvoie {ok, source, message} (pour l'alerte)."""
        e, jour = self.etat(), self.horloge().date().isoformat()
        if e.get("diagnostic") == jour:
            return {"ok": not e["sur_secours"], "source": self.active().nom, "message": "déjà vérifié aujourd'hui"}
        e["diagnostic"] = jour
        try:
            self.principale.lire_tout(du, au)
            ok, msg = True, "connexion Pronote principale : OK"
            e.update(echecs=0, sur_secours=False)
        except Exception as ex:
            ok, msg = False, f"connexion Pronote principale cassée ({type(ex).__name__}) : plan B {'actif' if e['sur_secours'] else 'prêt'}"
        self._ecrire(e)
        return {"ok": ok, "source": self.active().nom, "message": msg}
