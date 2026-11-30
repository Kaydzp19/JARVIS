"""
L'ORCHESTRATEUR (cortex préfrontal au travail) : il relie toutes les régions pour UNE demande,
et pour UNE nuit, et ne renvoie que des ÉVÉNEMENTS du contrat (demo/contrat/evenements.json).

Une demande :
  mémoire de travail (un tour) → néocortex (notation, propagation, sélection ; la trace) →
  fiche de tâche (type, difficulté 1-6, sensible, taille de contexte) → chemin d'agent →
  ganglions (niveau le moins cher suffisant, budget, UNE escalade) → contexte à la bonne taille →
  garde d'écriture (si l'agent veut écrire) → réponse → notes servies (pour la nuit).
Les 4 chemins d'agents : planifier, proposer (rédiger, résumer), comparer, vérifier ; une simple
question (« chercher ») est traitée par l'orchestrateur lui-même. Extensible (chercheur,
développeur, secrétaire, archiviste, rêveur) : il suffit d'ajouter une entrée à AGENTS.

Pur et déterministe (aucune date, aucun réseau) ; identique en JavaScript :
demo/moteur/orchestrateur.js. Le noyau (noyau/cerveau.py) y ajoute la mémoire sur disque.
"""

from noyau.regions import amygdale, ganglions, langage, memoire, neocortex, prefrontal, reve
from noyau.regions.commun import reglages

AGENTS = {"chercher": None, "planifier": "planifier", "rediger": "proposer", "resume": "proposer",
          "comparer": "comparer", "verifier": "verifier"}
AGENTS_EN_PLUS = ("chercheur", "developpeur", "secretaire", "archiviste", "reveur")
MOTS_COMPLET = ("tout le projet", "complet", "complete", "toutes les notes", "l'ensemble")


def etat_initial(notes, synapses=None, r=None):
    return {"notes": notes, "synapses": synapses if synapses is not None else neocortex.synapses_de_depart(notes, r),
            "budget": {"api_eur": 0.0, "abonnement": 0.0}, "scores": {}, "memoire": memoire.vide(r),
            "servies": [], "journal": [], "propositions": [], "ecritures_jour": 0, "rejetees": [],
            "prochain_id": 1}


def longueur(note):
    return langage.jetons(note["titre"] + "\n" + note["texte"])


def _ev(type_, **donnees):
    return {"type": type_, "donnees": donnees}


def _proposition(etat, projet, titre, notes_ids, raison, acteur):
    p = {"projet": projet, "id": etat["prochain_id"], "titre": titre, "statut": "en attente",
         "notes": list(notes_ids), "raison": raison, "acteur": acteur}
    etat["propositions"].append(p)
    etat["prochain_id"] += 1
    return p


def traiter(etat, demande, projet, modele, aujourd_hui, r=None, options=None):
    """
    Une demande de Kayd dans UN projet. options : {"nuit": bool, "difficulte_reelle": int, "pieces_jointes_jetons": int,
    "action": {geste, zone, origine_note, note}} (un agent qui veut écrire).
    Renvoie (nouvel état, événements, bilan).
    """
    r = reglages(r)
    o = options or {}
    e = dict(etat, budget=dict(etat["budget"]), scores=dict(etat["scores"]), servies=list(etat["servies"]),
             journal=list(etat["journal"]), propositions=list(etat["propositions"]))
    evs = [_ev("etat", etat="ECOUTE"), _ev("etat", etat="ANALYSE")]
    mem, _ = memoire.tour(e["memoire"], r)
    mem, _ = memoire.retenir(mem, "projet", projet, r)
    mem, _ = memoire.retenir(mem, "demande", demande, r)
    e["memoire"] = mem

    imp = amygdale.importances(e["notes"], aujourd_hui, r=r)
    trace = neocortex.solliciter(e["notes"], demande, e["synapses"], modele, projet, imp, r)
    par_id = {n["id"]: n for n in e["notes"]}
    ids = [x["id"] for x in trace["retenues"]]
    for i in ids[:2]:                                   # les 2 meilleures notes restent « en tête »
        mem, _ = memoire.retenir(mem, f"note:{i}", par_id[i]["titre"], r)
    e["memoire"] = mem
    du_projet = [n for n in e["notes"] if n["projet"] == projet and not n.get("quarantaine")]
    if any(m in langage.normaliser(demande) for m in MOTS_COMPLET):
        ids = ids + [n["id"] for n in sorted(du_projet, key=lambda x: x["id"]) if n["id"] not in ids]
    concernees = [par_id[i] for i in ids]
    longueurs = {i: longueur(par_id[i]) for i in ids}
    pj = int(o.get("pieces_jointes_jetons", 0))      # documents joints à la demande (taille en jetons)
    fiche = prefrontal.fiche(demande, projet, concernees, sum(longueurs.values()) + pj)
    agent = AGENTS.get(fiche["type"])
    budget = dict(e["budget"], nuit=bool(o.get("nuit")))
    choix = ganglions.choisir(fiche, budget, e["scores"], r)
    bilan = {"fiche": fiche, "agent": agent, "choix": choix, "essais": [], "garde": None, "contrat": None}

    if choix["niveau"] is None:
        part = e["budget"]["api_eur"] / r["budget_api_eur"]
        evs.append(_ev("trace", **dict(trace, niveau=0)))
        evs.append(_ev("depense", niveau=0, cout_eur=0.0, api_eur=e["budget"]["api_eur"], plafond_eur=r["budget_api_eur"],
                       palier=ganglions.palier(part), abonnement=e["budget"]["abonnement"] / r["part_abonnement"],
                       bloque=True, raison="aucun niveau permis"))
        motif = "; ".join(f"niveau {k} : {v}" for k, v in sorted(choix["refus"].items()) if k >= fiche["difficulte"])
        evs += [_ev("etat", etat="REPONSE"),
                _ev("parole", texte=f"Je bloque cette demande : {motif}.", fin=True, projet=projet),
                _ev("etat", etat="VEILLE")]
        e["journal"].append({"evenement": "demande bloquée", "raison": motif, "projet": projet})
        return e, evs, bilan

    reelle = o.get("difficulte_reelle", fiche["difficulte"])
    niveau, ok, essais = choix["niveau"], False, []
    for tentative in range(2):
        ctx = ganglions.contexte(ids, niveau, longueurs)
        ok = niveau >= reelle
        jetons = 200 + ctx["jetons"] + pj
        e["budget"], alerte = ganglions.depense(e["budget"], niveau, jetons, r)
        e["scores"] = ganglions.apprendre(e["scores"], fiche["type"], niveau, ok)
        essais.append({"niveau": niveau, "ok": ok, "jetons": jetons, "contexte_ids": ctx["ids"], "alerte": alerte})
        evs.append(_ev("depense", niveau=niveau, cout_eur=ganglions.cout(niveau, jetons), api_eur=e["budget"]["api_eur"],
                       plafond_eur=r["budget_api_eur"], palier=ganglions.palier(e["budget"]["api_eur"] / r["budget_api_eur"]),
                       abonnement=e["budget"]["abonnement"] / r["part_abonnement"], bloque=False))
        if ok or tentative == 1:
            break
        suivant = ganglions.escalader(dict(choix, niveau=niveau))
        permis, _ = ganglions.niveaux_permis(fiche, dict(e["budget"], nuit=budget["nuit"]), r)
        if suivant is None or suivant not in permis:
            break
        e["journal"].append({"evenement": f"escalade {niveau} → {suivant}", "raison": "échec au premier essai",
                             "projet": projet})
        niveau = suivant
    bilan["essais"] = essais
    # niveau 1 (code seul) : aucune IA ne lit rien, la réponse est la liste des notes retenues
    utilises = essais[-1]["contexte_ids"] if niveau >= 2 else [x["id"] for x in trace["retenues"]]
    bilan["contrat"] = prefrontal.contrat(fiche, niveau, utilises)
    evs.insert(2, _ev("trace", **dict(trace, niveau=niveau, appel_ia=niveau >= 2, modele=modele.nom)))

    # Garde d'écriture : l'agent « proposer » écrit une synthèse ; une action explicite est contrôlée aussi
    action = o.get("action")
    if action is None and agent == "proposer" and ok:
        action = {"geste": "creer", "zone": "_jarvis", "origine_note": None}
    if action is not None:
        g = prefrontal.garde(dict(action, acteur=f"agent:{agent or 'orchestrateur'}"), r,
                             r["quota_ecritures"] - e["ecritures_jour"])
        bilan["garde"] = g
        if g["decision"] == "proposer":
            cible = action.get("note")
            titre = (f"Modifier « {par_id[cible]['titre']} »" if cible in par_id else f"Synthèse : {demande[:60]}")
            p = _proposition(e, projet, titre, [cible] if cible in par_id else utilises, g["raison"],
                             f"agent:{agent or 'orchestrateur'}")
            evs.append(_ev("proposition", **p))
        else:
            e["ecritures_jour"] += 1
        e["journal"].append({"evenement": f"garde : {g['decision']}", "raison": g["raison"], "projet": projet})

    titres = [par_id[i]["titre"] for i in utilises[:3]]
    if ok:
        texte = (f"D'après {len(utilises)} note(s) du projet {projet} : " + ", ".join(f"« {t} »" for t in titres)
                 + f". (niveau {niveau} — {ganglions.NIVEAUX[niveau - 1]['nom']})") if utilises else \
            f"Je n'ai rien trouvé dans le projet {projet}. (niveau {niveau})"
        if fiche["sensible"]:
            texte += " Note sensible : tout est resté sur la machine."
    else:
        plus_haut = [v for k, v in sorted(choix["refus"].items()) if k > niveau]
        texte = (f"Je n'y arrive pas au niveau {niveau}"
                 + (", même après une escalade" if len(essais) > 1 else
                    (f", et je ne peux pas monter plus haut ({plus_haut[0]})" if plus_haut else ""))
                 + ". Je le note pour la nuit.")
    evs += [_ev("etat", etat="REPONSE"), _ev("parole", texte=texte, fin=True, projet=projet), _ev("etat", etat="VEILLE")]
    if ok and utilises:
        e["servies"].append(utilises)
    e["journal"].append({"evenement": f"demande traitée ({fiche['type']}, niveau {niveau})",
                         "raison": choix["raison"], "projet": projet})
    return e, evs, bilan


def dormir(etat, modele, aujourd_hui, r=None):
    """Une nuit complète (pure). Les idées du matin deviennent des propositions (en jaune)."""
    r = reglages(r)
    e = dict(etat, propositions=list(etat["propositions"]), journal=list(etat["journal"]))
    evs = [_ev("nuit", phase="debut")]
    res = reve.nuit_complete(e["notes"], e["synapses"], modele, aujourd_hui, e["servies"], e["rejetees"], r)
    cr = res["compte_rendu"]
    evs += [_ev("nuit", phase="tri", progression=0.25), _ev("nuit", phase="analyse", progression=0.5),
            _ev("nuit", phase="reve", progression=0.75), _ev("nuit", phase="reveil", progression=1.0)]
    for idee in cr["reveil"]["idees"]:
        p = _proposition(e, idee["projet"], idee["idee"], idee["sources"], "idée du rêve", "agent:reveur")
        evs.append(_ev("proposition", **p))
    resume = {"renforcees": cr["tri"]["renforcees"], "archivees": cr["tri"]["archivees"],
              "rejouees": cr["tri"]["rejouees"], "candidates": cr["reve"]["candidates"],
              "idees": len(cr["reveil"]["idees"])}
    evs.append(_ev("nuit", phase="fin", compte_rendu=resume))
    e["synapses"], e["servies"] = res["synapses"], []
    e["journal"].append({"evenement": "nuit terminée", "raison": f"{resume['renforcees']} renforcée(s), "
                                                               f"{resume['idees']} idée(s)", "projet": None})
    return e, evs, cr


def decider(etat, proposition_id, garder, raison=""):
    """Kayd valide ou refuse une proposition. Une idée de rêve refusée : sa raison est retenue."""
    e = dict(etat, propositions=[dict(p) for p in etat["propositions"]], rejetees=list(etat["rejetees"]))
    p = next(x for x in e["propositions"] if x["id"] == proposition_id)
    p["statut"] = "validée" if garder else "refusée"
    if not garder and raison:
        p["raison"] = raison
    if not garder and p.get("acteur") == "agent:reveur" and len(p["notes"]) == 2:
        e["rejetees"].append({"projet": p["projet"], "a": p["notes"][0], "b": p["notes"][1], "raison": raison or "refusée"})
    return e, [_ev("proposition", **p)]
