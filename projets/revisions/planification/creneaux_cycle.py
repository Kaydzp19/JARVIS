"""
V3 · lot 4 : JARVIS remplit le calendrier de révisions EXISTANT de l'élève (noyau/regions/creneaux.py).

    cycle(pronote, agenda, maintenant)  → lit les créneaux, choisit quoi réviser, remplit les créneaux,
                                          explique en UNE ligne ce qui a bougé (« J'ai décalé… car … »)
    annuler()                            → chaque créneau retrouve son titre et sa description d'origine (un clic)

État local (~/.jarvis/projets/revisions/creneaux.json, jamais dans le dépôt) : le dernier plan, les titres/descriptions d'origine,
les données Pronote et les créneaux du dernier passage (pour expliquer les changements). Réglages : calendrier_revisions
(nom du calendrier, choisi au premier lancement), repli_calendrier_dedie (ancien calendrier « JARVIS Révisions », désactivé).
"""

import json
import os
from pathlib import Path

from noyau import reglages
from projets.revisions.planification import creneaux as C


class CreneauxRevisions:
    def __init__(self, agenda, racine=None, coffre="Révisions", nom_calendrier=None, profils=None, r=None, rp=None):
        self.agenda, self.coffre = agenda, coffre
        self.nom = nom_calendrier or str(reglages.lire("calendrier_revisions", C.CRENEAUX["calendrier_revisions"]))
        self.profils, self.r, self.rp = profils or {}, r, rp
        self.dossier = (Path(racine) if racine else reglages.dossier_donnees()) / "projets" / "revisions"
        self.dossier.mkdir(parents=True, exist_ok=True)
        self.fichier = self.dossier / "creneaux.json"

    def etat(self):
        return json.loads(self.fichier.read_text(encoding="utf-8")) if self.fichier.is_file() else {}

    def _sauver(self, e):
        tmp = self.fichier.with_name(".creneaux.json.tmp")
        tmp.write_text(json.dumps(e, ensure_ascii=False, indent=1), encoding="utf-8")
        os.replace(tmp, self.fichier)

    def _calendrier(self, maintenant):
        cal = self.agenda.id_calendrier(self.nom)
        noms = {c["id"]: c["nom"] for c in self.agenda.calendriers()}
        fin = maintenant[:10][:4] + "-12-31" if maintenant[:4] else "2100-01-01"
        evts = [dict(e, calendrier_nom=noms.get(e["calendrier"], e.get("calendrier_nom"))) for e in self.agenda.lire(maintenant[:10], "2100-01-01")]
        return cal, evts, fin

    def cycle(self, pronote, maintenant, historique=(), sommeil=()):
        e = self.etat()
        cal, evts, _ = self._calendrier(maintenant)
        creneaux = C.creneaux_revision(evts, self.nom, maintenant, [list(x) for x in sommeil], self.r)
        plan = C.remplir(creneaux, C.besoins(pronote, self.profils, list(historique), maintenant[:10], self.r), self.profils, pronote,
                         maintenant, self.r, self.rp, e.get("plan"))
        du_calendrier = [x for x in evts if x["calendrier"] == cal]
        ops = C.operations(plan["affectations"], du_calendrier, e.get("origines", {}), self.coffre)
        lignes = []
        if e.get("plan"):
            causes = C.causes(e.get("pronote", pronote), pronote, e.get("creneaux", creneaux), creneaux)
            lignes = C.expliquer(e["plan"], plan, causes, creneaux)
        journal = self.agenda.remplir_creneaux(ops["operations"], self.nom) if ops["operations"] else []
        self._sauver({"plan": plan, "origines": ops["origines"], "pronote": pronote, "creneaux": creneaux, "dernier": maintenant,
                      "lignes": lignes, "avant": e.get("plan")})
        return {"plan": plan, "operations": ops["operations"], "lignes": lignes, "journal": journal}

    def annuler(self):
        """Un clic : tous les créneaux remplis retrouvent leur titre et leur description d'origine."""
        e = self.etat()
        if not e.get("origines"):
            return {"restaures": 0}
        cal = self.agenda.id_calendrier(self.nom)
        du_calendrier = [x for x in self.agenda.lire("1970-01-01", "2100-01-01") if x["calendrier"] == cal]
        ops = C.annuler_tout(e["origines"], du_calendrier)
        self.agenda.remplir_creneaux(ops, self.nom)
        e["origines"], e["plan"] = {}, None
        self._sauver(e)
        return {"restaures": len(ops)}
