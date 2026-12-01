"""
Le chef d'orchestre des révisions (mode RÉEL ou démo locale) : Pronote → plan → calendrier dédié → note de séance.

    r = Revisions(coffre, source_pronote, source_agenda, racine)
    r.cycle(maintenant)            synchro Pronote (rythme), relecture du calendrier dédié, replanification, calendrier
    r.preparer_les_seances(maintenant)  les notes « Je veux réviser » de la veille au soir et/ou 30 min avant
    r.retour(id, fait, ressenti)   après la séance : Fait / Pas fait + ressenti en un geste

L'état vit dans ~/.jarvis/revisions/ (plan, historique, index du calendrier, cartes, incertitudes) : jamais dans iCloud.
Les ⚠ (calculs non vérifiés, éléments absents) vont dans l'index, JAMAIS dans la note.
"""

import json
import os
from datetime import datetime, timedelta
from pathlib import Path

from noyau import reglages
from projets.revisions.seances import reglages_matieres
from projets.revisions.planification import planif as P
from projets.revisions.seances import seance as S

DEFAUTS = {"preparer_veille": True, "heure_veille": "19:00", "preparer_avant_min": 30, "nom_coffre": "Révisions", "autonomie": 2}


class Revisions:
    def __init__(self, coffre, pronote, agenda, racine=None, r=None, rp=None):
        self.coffre, self.pronote, self.agenda = coffre, pronote, agenda
        self.r = dict(DEFAUTS, **(r or {}))
        self.rp = P.reglages_planif(dict({"autonomie": self.r["autonomie"]}, **(rp or {})))
        self.racine = racine
        self.dossier = (Path(racine) if racine else reglages.dossier_donnees()) / "revisions"
        self.dossier.mkdir(parents=True, exist_ok=True)

    # ---------------------------------------------------------------- état local
    def _lire(self, nom, defaut):
        f = self.dossier / nom
        return json.loads(f.read_text(encoding="utf-8")) if f.is_file() else defaut

    def _ecrire(self, nom, v):
        tmp = self.dossier / f".{nom}.tmp"
        tmp.write_text(json.dumps(v, ensure_ascii=False, indent=1), encoding="utf-8")
        os.replace(tmp, self.dossier / nom)

    def plan(self):
        return self._lire("plan.json", None)

    def _emettre(self, **d):
        try:
            from noyau import evenements
            evenements.creer("revisions", racine=self.racine, **d)
        except Exception:
            pass

    # ---------------------------------------------------------------- cycle
    def cycle(self, maintenant, raison="rythme"):
        from projets.revisions.pronote import synchro
        dossiers = self.coffre.dossiers_matieres()
        s = synchro.synchroniser(self.pronote, maintenant, raison, self.racine, dossiers=dossiers,
                                 deposer=self.coffre.deposeur() if self.coffre.peut_ecrire()[0] else None)
        pronote = s["donnees"]
        alertes = [s["message"]] if s["statut"] == "degrade" else []
        if self.coffre.peut_ecrire()[0]:
            ranges = self.coffre.ranger_conflits()
            if ranges:
                alertes.append(f"⚠ {len(ranges) // 2 or 1} copie(s) en conflit iCloud gardée(s) dans _jarvis/conflits/ : à regarder")
        jour = maintenant[:10]
        au = (datetime.fromisoformat(jour) + timedelta(days=self.rp["horizon_jours"] + 1)).date().isoformat()
        try:
            evts = self.agenda.lire(jour, au)
            dedie = self.agenda.id_dedie()
            agenda_ok = True
        except Exception as e:
            evts, dedie, agenda_ok = [], None, False
            alertes.append(f"⚠ agenda injoignable ({type(e).__name__}) : plan interne seulement, calendrier non mis à jour")
        index = self._lire("index_calendrier.json", {})
        precedent = self.plan()
        if agenda_ok and precedent:
            ch = P.changements_utilisateur(index, [e for e in evts if e["calendrier"] == dedie])
            index, precedent = ch["index"], P.integrer_changements(precedent, ch)
        fichiers = self.coffre.lister()
        existants = {d: S.chapitres_existants(fichiers, d) for d in dossiers}
        nouveau = P.planifier(pronote, evts, dossiers, existants, self._lire("historique.json", []), maintenant, self.rp, precedent)
        applique = P.plan_applique(precedent, nouveau, self.rp["autonomie"], self.rp)
        refusees = self._lire("refusees.json", [])
        applique["propositions"] = [x for x in applique.get("propositions", []) if f"{x['id']}|{x['action']}|{x.get('apres')}" not in refusees]
        self._ecrire("plan.json", applique)
        self._ecrire("nouveau.json", nouveau)
        ops = {"operations": [], "reportees": [], "propositions": [], "ignores": []}
        if agenda_ok:
            ops = P.operations_calendrier(applique, index, [e for e in evts if e["calendrier"] == dedie], maintenant, dedie,
                                          self.r["nom_coffre"], self.rp, self._lire("notes.json", {}), pronote)
            for o in ops["operations"]:
                pb = P.controle_sensible(o["evenement"], pronote)
                if pb:
                    raise P.HorsCalendrierDedie("donnée scolaire sensible dans un événement : " + ", ".join(pb))
            if ops["operations"] and self.coffre.peut_ecrire()[0]:
                self.agenda.appliquer(ops["operations"], index)
                _, index, _ = P.appliquer_operations([e for e in evts if e["calendrier"] == dedie], index, ops["operations"], maintenant)
            for pr in ops["propositions"]:
                index = P.marquer_proposition(index, pr["id"])
            self._ecrire("index_calendrier.json", index)
        n = {a: sum(1 for d in nouveau["differences"] if d["action"] == a) for a in ("ajout", "deplacement", "suppression")}
        self._emettre(action="replanification", seances=len(applique["seances"]), ajouts=n["ajout"], deplacements=n["deplacement"],
                      suppressions=n["suppression"], refus=len(nouveau["refus"]), propositions=len(applique.get("propositions", [])),
                      operations=len(ops["operations"]))
        return {"pronote": s["statut"], "plan": applique, "operations": ops, "alertes": alertes + nouveau["alertes"],
                "replanifier": s.get("replanifier")}

    # ---------------------------------------------------------------- préparation des notes
    def a_preparer(self, maintenant):
        plan, faites = self.plan() or {"seances": []}, self._lire("notes.json", {})
        t = datetime.fromisoformat(maintenant)
        res = []
        for s in plan["seances"]:
            if s["statut"] != "prevue" or s["id"] in faites:
                continue
            debut = datetime.fromisoformat(s["debut"])
            veille = datetime.fromisoformat(f"{(debut - timedelta(days=1)).date().isoformat()}T{self.r['heure_veille']}")
            if (self.r["preparer_veille"] and t >= veille) or t >= debut - timedelta(minutes=self.r["preparer_avant_min"]):
                if t < debut + timedelta(minutes=s["duree"]):
                    res.append(s)
        return res

    def preparer(self, s, maintenant):
        """La note « Je veux réviser » d'une séance : demande construite, sources du chapitre, validation, écriture sûre."""
        pronote = self.pronote_local()
        fichiers = self.coffre.lister()
        type_, demander = reglages_matieres.type_epreuve(s["matiere"], s.get("controle"), self.racine)
        ctrl = {"date": S.jjmmaaaa(s["controle"]["date"]), "type": type_} if s.get("controle") else None
        demande = S.construire_demande(s["chapitre"], S.jjmmaaaa(s["debut"][:10]), ctrl, S.chapitres_existants(fichiers, s["matiere"]))
        cours = [{"titre": c["titre"], "texte": c["texte"], "date": c["date"], "matiere_dossier": self.coffre.dossier_matiere(c["matiere"])[0]}
                 for c in pronote.get("contenu_cours", []) if c.get("titre")]
        t0 = datetime.now()
        r = S.preparer(demande, s["matiere"], fichiers, cours)
        duree_ms = int((datetime.now() - t0).total_seconds() * 1000)
        info = {"demande": demande, "statut": r["statut"], "duree_ms": duree_ms, "demander_type": demander,
                "trop_tard": datetime.fromisoformat(maintenant) > datetime.fromisoformat(s["debut"]) - timedelta(minutes=5)}
        if r["statut"] != "ok":
            info["message"] = r["message"]
            self._emettre(action="seance_refusee", matiere=s["matiere"], chapitre=s["chapitre"], statut=r["statut"], message=r["message"][:200])
            return info
        e = self.coffre.ecrire_note(s["matiere"], r["titre"], r["note"], f"séance du {S.jjmmaaaa(s['debut'][:10])} ({s['type']})")
        info.update(ecriture=e["statut"], chemin=e.get("chemin"), premier_coup=r["premier_coup"], couverture=r["couverture"]["taux"],
                    regenerations=len(r["regenerations"]))
        if e["statut"] in ("creee", "proposee"):
            notes = self._lire("notes.json", {})
            notes[s["id"]] = e["chemin"]
            self._ecrire("notes.json", notes)
            cartes = self._lire("cartes.json", [])
            cartes += [dict(c, matiere=s["matiere"], chapitre=s["chapitre"], seance=s["id"], prochaine=s["debut"][:10], intervalle=1)
                       for c in r["cartes"]]
            self._ecrire("cartes.json", cartes)
            inc = self._lire("incertitudes.json", {})
            inc[e["chemin"]] = r["incertitudes"]           # ⚠ ici, jamais dans la note
            self._ecrire("incertitudes.json", inc)
        self._emettre(action="seance_preparee", matiere=s["matiere"], chapitre=s["chapitre"], statut=e["statut"])
        return info

    def preparer_les_seances(self, maintenant):
        return [dict(self.preparer(s, maintenant), id=s["id"]) for s in self.a_preparer(maintenant)]

    def pronote_local(self):
        from projets.revisions.pronote.stockage import Base
        b = Base(self.racine)
        try:
            return b.instantane()
        finally:
            b.fermer()

    # ---------------------------------------------------------------- la nuit et le matin
    def nuit(self, maintenant, matieres=None):
        """Pendant le rêve : compte rendu (points faibles, liens manquants, doublons) + notes des séances de demain prêtes."""
        from projets.revisions.seances import reve_revisions
        pronote = self.pronote_local()
        matieres = matieres or {m: self.coffre.dossier_matiere(m)[0] for m in pronote.get("matieres", []) if self.coffre.dossier_matiere(m)[0]}
        demain = (datetime.fromisoformat(maintenant[:10]) + timedelta(days=1)).date().isoformat()
        cr = reve_revisions.rever(self.plan() or {"seances": []}, self._lire("historique.json", []), self.coffre.lister(), pronote, matieres, demain)
        prets = []
        for s in (self.plan() or {"seances": []})["seances"]:
            if s["id"] in cr["a_preparer"] and s["id"] not in self._lire("notes.json", {}):
                prets.append(dict(self.preparer(s, maintenant), id=s["id"]))
        cr["preparees"] = prets
        self._ecrire(f"reve-{maintenant[:10]}.json", cr)
        return cr

    def briefing(self, jour, ton="monsieur", extras=None):
        """Le briefing du jour, écrit dans _jarvis/briefings/ (local) ; renvoie aussi la notification (des nombres seulement)."""
        from noyau.regions import briefing
        from projets.revisions.planification import briefing_revisions
        plan = self.plan() or {"seances": []}
        pronote = self.pronote_local()
        controles = [{"matiere": self.coffre.dossier_matiere(e["matiere"])[0] or e["matiere"],
                      "dans_jours": (datetime.fromisoformat(e["date"]) - datetime.fromisoformat(jour)).days}
                     for e in pronote.get("evaluations", []) if e["date"] >= jour]
        e = dict({"date": jour, "seances": [s for s in plan["seances"] if s["debut"].startswith(jour) and s["statut"] == "prevue"],
                  "controles": controles, "a_valider": len(plan.get("propositions", [])),
                  "alertes": [f"⚠ {len(self.coffre.conflits())} copie(s) en conflit iCloud"] if self.coffre.conflits() else []},
                 **(extras or {}))
        b = briefing.construire(briefing_revisions.entree(e), ton)
        if self.coffre.peut_ecrire()[0]:
            b["ecriture"] = self.coffre.ecrire_fichier(f"_jarvis/briefings/{jour}.md", b["note"], "briefing du matin")
        return b

    def propositions(self):
        return (self.plan() or {}).get("propositions", [])

    def valider(self, sid, maintenant):
        """Tu valides une proposition (autonomie 1 à 3) : elle s'applique, puis le planning se recale autour."""
        plan, nouveau = self.plan(), self._lire("nouveau.json", None)
        d = next(x for x in plan.get("propositions", []) if x["id"] == sid)
        n = next((x for x in (nouveau or {}).get("seances", []) if x["id"] == sid), None)
        seances = [x for x in plan["seances"] if x["id"] != sid] + ([n] if d["action"] != "suppression" and n else [])
        self._ecrire("plan.json", dict(plan, seances=sorted(seances, key=lambda x: (x["debut"], x["id"])),
                                       propositions=[x for x in plan["propositions"] if x["id"] != sid]))
        return self.cycle(maintenant, "manuel")

    def refuser(self, sid):
        """Tu refuses : rien ne change, et la même proposition ne revient pas."""
        plan = self.plan()
        d = next(x for x in plan.get("propositions", []) if x["id"] == sid)
        self._ecrire("refusees.json", self._lire("refusees.json", []) + [f"{d['id']}|{d['action']}|{d.get('apres')}"])
        self._ecrire("plan.json", dict(plan, propositions=[x for x in plan["propositions"] if x is not d and x["id"] != sid]))

    def retour(self, sid, fait, ressenti=None):
        plan, h = P.enregistrer_retour(self.plan(), self._lire("historique.json", []), sid, fait, ressenti)
        self._ecrire("plan.json", plan)
        self._ecrire("historique.json", h)
        self._emettre(action="retour", statut="faite" if fait else "pas_faite")
        return plan


def depuis_reglages(racine=None):
    """Branche tout d'après ~/.jarvis/reglages.local (mode réel) ; sans réglage, tout reste FICTIF et en lecture seule."""
    from projets.revisions.reviseur.coffre_revisions import CoffreRevisions
    from projets.revisions.pronote.source import FauxPronote
    from projets.revisions.agenda.source import AgendaFactice, AgendaMac, AgendaCalDAV
    chemin = reglages.lire("coffre_revisions_chemin")
    if not chemin:
        raise SystemExit("Réglage manquant : coffre_revisions_chemin (le dossier de ton coffre de révisions). Voir projets/revisions/docs/JOUR1_COFFRE.md.")
    r = {"machine_ecriture": reglages.lire("machine_ecriture"), "laboratoire_jarvis": reglages.lire_booleen("coffre_revisions_laboratoire"),
         "reecriture_sur_place": reglages.lire_booleen("coffre_revisions_reecriture"), "debut": reglages.lire("coffre_revisions_debut") or None,
         "autonomie": int(reglages.lire_nombre("revisions_autonomie", 2))}
    coffre = CoffreRevisions(chemin, racine, r)
    if reglages.lire("pronote_mode") == "REEL":
        from projets.revisions.pronote.pawnote import PronotePawnote
        from projets.revisions.pronote.reel import PronoteReel
        from projets.revisions.pronote.secours import SourceAvecSecours
        pronote = SourceAvecSecours(PronoteReel(racine), PronotePawnote(racine), racine)      # plan B automatique
    else:
        pronote = FauxPronote()
    dedie = reglages.lire("agenda_dedie") or "JARVIS Révisions"
    mode = reglages.lire("agenda_mode") or "factice"
    agenda = (AgendaCalDAV.depuis_secrets(racine, dedie=dedie) if mode == "caldav" else AgendaMac(dedie) if mode == "mac"
              else AgendaFactice(dedie=dedie))
    return Revisions(coffre, pronote, agenda, racine, {"nom_coffre": Path(chemin).name, "autonomie": r["autonomie"]})
