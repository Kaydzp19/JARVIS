"""
Une synchro Pronote : rythme (3 h, avant chaque séance), limite, recul après erreur, mode dégradé,
détection des changements → événement « pronote » (+ « replanifier ») ; pièces jointes et contenus
de cours → boîte de dépôt du Réviseur, rattachés à leur matière et chapitre (⚠ si incertain).
"""

from datetime import date, timedelta

from projets.revisions.pronote.source import PronoteInjoignable
from projets.revisions.pronote.stockage import Base
from noyau import coffre_secrets
from projets.revisions.pronote import pronote_moteur as P

FENETRE_PASSE, FENETRE_FUTUR = 70, 21     # deux mois de notes et de cours, trois semaines à venir


def _emettre(racine, **donnees):
    try:
        from noyau import evenements
        evenements.creer("pronote", racine=racine, **donnees)
    except Exception:          # le flux d'événements ne doit jamais casser une synchro
        pass


def synchroniser(source, maintenant, raison="rythme", racine=None, r=None, dossiers=(), deposer=None, emettre=True):
    """Renvoie {statut: ok | attente | degrade, donnees (brut), differences, replanifier, raisons, message, ⚠…}."""
    base = Base(racine)
    try:
        etat = base.etat()
        ok, attente, pourquoi = P.autorise(etat, maintenant, raison, r)
        if not ok:
            if emettre:
                _emettre(racine, action="attente", attente_min=attente, message=pourquoi)
            return {"statut": "attente", "attente_min": attente, "pourquoi": pourquoi, "donnees": base.instantane(),
                    "differences": [], "replanifier": False, "raisons": []}
        jour = date.fromisoformat(maintenant[:10])
        du, au = (jour - timedelta(days=FENETRE_PASSE)).isoformat(), (jour + timedelta(days=FENETRE_FUTUR)).isoformat()
        if hasattr(source, "aujourdhui"):
            source.aujourdhui = maintenant[:10]
        try:
            brut = source.lire_tout(du, au)
        except Exception as e:
            base.ecrire_etat(P.apres_tentative(etat, maintenant, False))
            message = coffre_secrets.nettoyer(f"{type(e).__name__} : {e}")
            base.journal(maintenant, raison, "echec", source.nom, message=message)
            depuis = etat.get("derniere")
            texte = (f"⚠ Pronote injoignable : je travaille avec les données du {depuis[8:10]}/{depuis[5:7]} à {depuis[11:16]}"
                     if depuis else "⚠ Pronote injoignable et aucune donnée encore : rien à planifier pour l'instant")
            if emettre:
                _emettre(racine, action="degrade", message=texte, origine=source.nom)
            return {"statut": "degrade", "donnees": base.instantane(), "differences": [], "replanifier": False, "raisons": [],
                    "message": texte, "erreur": message, "injoignable": isinstance(e, PronoteInjoignable)}
        avant, apres = base.normalise(), P.normaliser(brut)
        diff = P.differences(avant, apres)
        base.enregistrer(apres, diff, maintenant, source.nom, brut.get("semaine"))
        base.ecrire_etat(P.apres_tentative(etat, maintenant, True))
        n = P.compter(diff)
        base.journal(maintenant, raison, "ok", source.nom, n)
        alertes, deposes = [], []
        cours = brut.get("contenu_cours") or []
        for d in diff:
            if d["action"] == "supprime" or d["categorie"] not in ("pieces_jointes", "contenu_cours"):
                continue
            e = apres[d["categorie"]][d["cle"]]
            rat = P.rattacher(d["categorie"], e, list(dossiers), cours)
            base.rattacher(d["cle"], rat)
            if not rat["certain"]:
                alertes.append(f"⚠ {e.get('nom') or e.get('titre')} : {rat['raison']}")
            if deposer and rat["dossier"]:
                try:
                    if d["categorie"] == "pieces_jointes":
                        nom, octets = source.telecharger(e)
                    else:
                        nom = f"Pronote {e['date'][8:10]}-{e['date'][5:7]} - {e.get('titre') or 'cours'}.md"
                        octets = (f"# {e.get('titre') or 'Cours'} (cours du {e['date'][8:10]}/{e['date'][5:7]})\n\n{e.get('texte', '')}\n").encode("utf-8")
                    chemin = deposer(nom, octets, rat)
                    if chemin:
                        base.marquer_depose(d["cle"], str(chemin))
                        deposes.append(str(chemin))
                except Exception as ex:
                    alertes.append(f"⚠ dépôt impossible pour {e.get('nom') or e.get('titre')} : {coffre_secrets.nettoyer(ex)}")
        replan, raisons = P.a_replanifier(diff)
        if emettre:
            _emettre(racine, action="synchro", origine=source.nom, replanifier=replan,
                     categories=sorted({d["categorie"] for d in diff}), **n)
        return {"statut": "ok", "donnees": base.instantane(), "differences": diff, "replanifier": replan, "raisons": raisons,
                "compte": n, "alertes": alertes, "deposes": deposes, "message": f"Pronote à jour ({n['nouveaux']} nouveaux, "
                f"{n['modifies']} modifiés, {n['supprimes']} retirés)"}
    finally:
        base.fermer()


def depot_dans(boite):
    """Un « déposeur » qui range dans <boite>/<matière>/<chapitre ou À trier>/ sans jamais écraser.

    Pour le vrai coffre (iCloud), c'est l'écrivain sûr du coffre qui fournit ce déposeur (sauvegarde, écriture atomique).
    """
    import os
    from pathlib import Path

    def deposer(nom, octets, rat):
        propre = lambda s: "".join(c for c in (s or "") if c not in '\\/:*?"<>|#^[]').strip(" .") or "À trier"
        d = Path(boite) / propre(rat["dossier"]) / (propre(rat["chapitre"]) if rat["certain"] else "À trier")
        d.mkdir(parents=True, exist_ok=True)
        f = d / propre(nom)
        if f.exists():
            if f.read_bytes() == octets:
                return None                     # déjà déposé, identique
            base, ext = os.path.splitext(f.name)
            k = 2
            while (d / f"{base} ({k}){ext}").exists():
                k += 1
            f = d / f"{base} ({k}){ext}"
        tmp = d / f".{f.name}.jarvis-tmp"
        tmp.write_bytes(octets)
        os.replace(tmp, f)
        return f
    return deposer
