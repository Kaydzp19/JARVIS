"""
Générateur des données de DÉMO (toutes FICTIVES) : python3 exemples/demo_max/generer.py

Sources (écrites à la main) : atelier.txt, veille.txt, coach.txt, imports.py.
Produit, de façon déterministe (deux lancements = mêmes fichiers) :
  exemples/demo_max/coffres/<Projet>/…      trois coffres Obsidian (front matter, liens [[ ]])
  demo/donnees/demo.json                    tout ce que la démo en ligne affiche
L'historique (6 mois de questions, de nuits, de dépenses) est REJOUÉ sur le vrai moteur
(noyau/regions/orchestrateur.py) : les chiffres de tous les écrans sont donc cohérents entre eux.
"""

import json
import re
import sys
from datetime import date, timedelta
from pathlib import Path

ICI = Path(__file__).resolve().parent
RACINE = ICI.parent.parent
sys.path.insert(0, str(RACINE))
sys.path.insert(0, str(ICI))

from imports import IMPORTS  # noqa: E402
from noyau.regions import amygdale, cervelet, langage, neocortex, orchestrateur, reve  # noqa: E402
from noyau.regions.commun import Hasard, graine  # noqa: E402

PROJETS = [("Atelier", "atelier.txt", "Boutique en ligne de goodies imprimés à la main", "#FF8A3D"),
           ("Veille", "veille.txt", "Lettre d'information hebdomadaire sur l'artisanat", "#4CC9FF"),
           ("Coach", "coach.txt", "Application de suivi sportif, données locales", "#7DE3A0"),
           ("Révisions", "revisions.txt", "Coffre de révisions (cours fictifs de biologie et d'économie)", "#B08CFF")]
DEBUT, AUJOURD_HUI = date(2026, 6, 1), date(2026, 11, 28)
QUESTIONS = {
    "Atelier": ["Quel prix pour une tasse ?", "Où en est la collection d'hiver ?", "Quel fournisseur pour l'émail ?",
                "Combien coûte l'expédition ?", "Que disent les clients ?", "Compare les fournisseurs",
                "Quel stock pour le salon ?", "Où en est la trésorerie ?", "Résume les retours clients",
                "Planifie la séance photo", "Quel devis pour l'entreprise ?", "Vérifie la grille des prix"],
    "Veille": ["Quels sujets pour mardi ?", "Quel taux d'ouverture ce mois-ci ?", "Quelles sources garder ?",
               "Résume les statistiques", "Compare les deux outils d'envoi", "Planifie la rédaction de lundi",
               "Quelles accroches marchent ?", "Combien d'abonnés ?", "Vérifie le modèle de lettre",
               "Prépare le numéro spécial fêtes"],
    "Coach": ["Quel programme pour débuter ?", "Où sont stockées les séances ?", "Que disent les testeurs ?",
              "Compare les programmes 5 km et 10 km", "Planifie la semaine de récupération", "Résume la bêta",
              "Comment marche le graphique ?", "Quand partent les rappels ?", "Vérifie l'accessibilité",
              "Quelles statistiques pour la bêta ?"],
    "Révisions": ["Quelles sont les phases de la mitose ?", "Qu'est-ce que l'inflation ?", "Où a lieu la respiration ?",
                  "Que mesure le PIB ?", "Quel planning de révisions ?", "Résume les erreurs fréquentes en biologie"],
}
GROSSES_TACHES = {  # une grosse tâche par mois (rédaction longue, pièces jointes) : niveau 6, payant
    "2026-06-24": ("Atelier", "Rédige le dossier de présentation complet", 70000),
    "2026-07-21": ("Veille", "Rédige le bilan du trimestre", 65000),
    "2026-08-26": ("Coach", "Rédige la documentation de l'application", 80000),
    "2026-09-22": ("Atelier", "Rédige le catalogue d'automne", 75000),
    "2026-10-27": ("Veille", "Rédige le guide des sources", 70000),
    "2026-11-03": ("Coach", "Rédige le rapport de la bêta", 90000),
    "2026-11-17": ("Atelier", "Rédige le dossier pour le salon", 85000),
    "2026-11-24": ("Veille", "Rédige le numéro spécial fêtes", 80000),
}


def lire_source(projet, fichier, premier_id):
    notes = []
    for bloc in re.split(r"(?m)^=== ", (ICI / fichier).read_text(encoding="utf-8"))[1:]:
        lignes = bloc.strip("\n").splitlines()
        titre, meta, corps = lignes[0].strip(), {}, []
        for l in lignes[1:]:
            m = re.match(r"^(date|importance|sensible|origine|echeance): (.+)$", l)
            if m and not corps:
                meta[m.group(1)] = m.group(2).strip()
            else:
                corps.append(l)
        texte = "\n".join(corps).strip()
        notes.append({"id": premier_id + len(notes), "projet": projet, "titre": titre, "texte": texte,
                      "date": meta["date"], "origine": meta.get("origine", "humain"),
                      "importance": float(meta["importance"]) if "importance" in meta else None,
                      "sensible": meta.get("sensible") == "oui", "quarantaine": False,
                      "echeance": meta.get("echeance"), "liens": re.findall(r"\[\[([^\]]+)\]\]", texte)})
    return notes


def notes_imports(projet, premier_id):
    return [{"id": premier_id + k, "projet": projet, "titre": titre, "date": d, "origine": "import",
             "source": source, "importance": None, "sensible": False, "quarantaine": True, "echeance": None,
             "liens": [], "texte": f"**Kayd** : (question)\n\n**{ {'claude': 'Claude', 'chatgpt': 'ChatGPT', 'gemini': 'Gemini', 'claude-code': 'Claude Code'}[source] }** : {texte}"}
            for k, (source, titre, d, texte) in enumerate(IMPORTS.get(projet, []))]


def verifier_liens(notes):
    titres = {(n["projet"], n["titre"]) for n in notes}
    casses = [(n["projet"], n["titre"], l) for n in notes for l in n["liens"] if (n["projet"], l) not in titres]
    if casses:
        raise SystemExit(f"Liens cassés : {casses}")


def rejouer(notes):
    """Six mois d'usage rejoués jour par jour sur le moteur pur."""
    m = langage.FauxModele()
    toutes_syn = neocortex.synapses_de_depart(notes)
    e = orchestrateur.etat_initial([], [])
    h = Hasard(graine("demo-max", 2026))
    nuits, mois, journal, cumul = [], {}, [], {"demandes": 0, "propositions_traitees": 0}
    j = DEBUT
    while j < AUJOURD_HUI:
        js = j.isoformat()
        presentes = [n for n in notes if n["date"] <= js]
        ids = {n["id"] for n in presentes}
        connues = {s["id"] for s in e["synapses"]}
        nouvelles = [dict(s) for s in toutes_syn if s["id"] not in connues and s["a"] in ids and s["b"] in ids]
        e = dict(e, notes=presentes, synapses=e["synapses"] + nouvelles)
        cle_mois = js[:7]
        if cle_mois not in mois:
            if mois:                                           # nouveau mois : le compteur repart
                e = dict(e, budget={"api_eur": 0.0, "abonnement": 0.0})
            mois[cle_mois] = {"mois": cle_mois, "appels": {str(k): 0 for k in range(1, 7)}, "api_eur": 0.0,
                              "abonnement": 0.0, "bloques": 0}
        demandes = []
        for projet in ("Atelier", "Veille", "Coach", "Révisions"):
            if any(n["projet"] == projet for n in presentes):
                for _ in range(int(h.suivant() * 3)):        # 0 à 2 questions par projet et par jour
                    q = QUESTIONS[projet][int(h.suivant() * len(QUESTIONS[projet]))]
                    # les comparaisons sont plus dures qu'elles n'en ont l'air : échec puis escalade
                    demandes.append((projet, q, {"difficulte_reelle": 4} if q.startswith("Compare") else {}))
        if js in GROSSES_TACHES:
            p, q, pj = GROSSES_TACHES[js]
            demandes.append((p, q, {"pieces_jointes_jetons": pj}))
        for projet, q, opt in demandes:
            e, evs, bilan = orchestrateur.traiter(e, q, projet, m, js, options=opt)
            cumul["demandes"] += 1
            for essai in bilan["essais"]:
                mois[cle_mois]["appels"][str(essai["niveau"])] += 1
            if bilan["choix"]["niveau"] is None:
                mois[cle_mois]["bloques"] += 1
            journal.append({"date": js, "projet": projet, "evenement": f"demande : « {q} »",
                            "raison": f"niveau {bilan['essais'][-1]['niveau'] if bilan['essais'] else '—'}"})
        mois[cle_mois]["api_eur"] = round(e["budget"]["api_eur"], 6)
        mois[cle_mois]["abonnement"] = round(e["budget"]["abonnement"] / 0.15, 6)
        # les propositions du jour ont été traitées par Kayd (l'historique ne garde que leur nombre)
        cumul["propositions_traitees"] += len(e["propositions"])
        e = dict(e, propositions=[], ecritures_jour=0)
        # la nuit (plasticité seulement : les idées du rêve sont posées à la main plus bas)
        imp = amygdale.importances(e["notes"], js)
        syn, b = neocortex.nuit(e["synapses"], e["servies"], imp)
        actives = [s for s in syn if not s["archivee"]]
        nuits.append({"date": (j + timedelta(days=1)).isoformat(), "renforcees": len(b["renforcees"]),
                      "archivees": len(b["archivees"]), "actives": len(actives),
                      "poids_moyen": round(sum(s["poids"] for s in actives) / len(actives), 6) if actives else 0.0})
        if b["renforcees"] or b["archivees"]:
            journal.append({"date": nuits[-1]["date"], "projet": None, "evenement": "nuit",
                            "raison": f"{len(b['renforcees'])} synapse(s) renforcée(s), {len(b['archivees'])} archivée(s)"})
        e = dict(e, synapses=syn, servies=[])
        j += timedelta(days=1)
    e = dict(e, notes=notes)
    return e, nuits, list(mois.values()), journal, cumul


def propositions_et_reves(e, notes):
    """3 propositions en attente et 2 idées de rêve refusées (avec leur raison)."""
    par_titre = {(n["projet"], n["titre"]): n["id"] for n in notes}
    m = langage.FauxModele()
    vecs = neocortex.vecteurs(notes, m)
    imp = amygdale.importances(notes, AUJOURD_HUI.isoformat())
    rejetees = []
    for projet, raison in (("Atelier", "déjà essayé au printemps : trop cher à produire"),
                           ("Coach", "hors du sujet de l'application")):
        c = reve.candidates(notes, e["synapses"], vecs, imp, projet, "2026-11-20")[0]
        rejetees.append({"projet": projet, "a": c["a"], "b": c["b"], "raison": raison, "idee": c["idee"],
                         "date": "2026-11-21"})
    routine = cervelet.routines([{"action": "trier les sources du lundi", "reussi": True}] * 3)[0]
    props = [
        {"projet": "Atelier", "id": 1, "titre": "Modifier « Grille des prix »", "statut": "en attente",
         "notes": [par_titre[("Atelier", "Grille des prix")]], "acteur": "agent:verifier",
         "raison": "note écrite par Kayd : l'agent propose, il ne modifie jamais",
         "detail": "Ajouter la grande tasse 40 cl à 19 € (idée des retours clients de l'été)."},
        {"projet": "Veille", "id": 2, "titre": "Synthèse : sujets les plus lus de l'automne", "statut": "en attente",
         "notes": [par_titre[("Veille", t)] for t in ("Statistiques de rentrée", "Sujet prix et marges", "Désabonnements")],
         "acteur": "agent:proposer", "raison": "autonomie 1 : tout en proposition",
         "detail": "Trois sujets ressortent : prix et marges, photos, frais de port."},
        {"projet": "Coach", "id": 3, "titre": "Routine : préparer le résumé hebdomadaire des séances", "statut": "en attente",
         "notes": [par_titre[("Coach", t)] for t in ("Statistiques de la bêta", "Graphique de progression")],
         "acteur": "agent:cervelet", "raison": routine["raison"],
         "detail": "Réussi 3 fois de suite : le faire chaque dimanche soir, automatiquement après validation."},
    ]
    return props, rejetees


def front_matter(n, ident):
    lignes = ["---", f"id: {ident}", f"projet: {n['projet']}", f"origine: {n['origine']}",
              f"date: {n['date']}"]
    if n["importance"] is not None:
        lignes.append(f"importance: {n['importance']}")
    lignes.append(f"sensible: {'true' if n['sensible'] else 'false'}")
    if n.get("echeance"):
        lignes.append(f"echeance: {n['echeance']}")
    if n["quarantaine"]:
        lignes += [f"source: {n['source']}", "quarantaine: true"]
    return "\n".join(lignes + ["---", ""])


def ecrire_coffres(notes, props, rejetees):
    base = ICI / "coffres"
    for n in notes:
        ident = f"{n['projet'].lower()}-{n['id']:03d}"
        n["ident"] = ident
        dossier = base / n["projet"]
        if n["quarantaine"]:
            dossier = dossier / "_jarvis" / "quarantaine"
        elif n["origine"] == "agent":
            dossier = dossier / "_jarvis" / "notes"
        dossier.mkdir(parents=True, exist_ok=True)
        nom = re.sub(r'[\\/:*?"<>|#^\[\]]', "", n["titre"]).strip(" .")
        (dossier / f"{nom}.md").write_text(front_matter(n, ident) + f"\n# {n['titre']}\n\n{n['texte']}\n", encoding="utf-8")
    for p in props:
        d = base / p["projet"] / "_jarvis" / "propositions"
        d.mkdir(parents=True, exist_ok=True)
        (d / f"proposition-{p['id']}.md").write_text(
            f"---\nstatut: {p['statut']}\nacteur: {p['acteur']}\n---\n\n# {p['titre']}\n\n{p['detail']}\n\n"
            f"_Raison : {p['raison']}_\n", encoding="utf-8")
    for k, r in enumerate(rejetees, 1):
        d = base / r["projet"] / "_jarvis" / "reves"
        d.mkdir(parents=True, exist_ok=True)
        (d / f"idee-refusee-{k}.md").write_text(
            f"---\nstatut: rejetée\ndate: {r['date']}\n---\n\n# {r['idee']}\n\n_Raison du refus : {r['raison']}_\n",
            encoding="utf-8")


def main():
    notes, ident = [], 1
    for projet, fichier, _, _ in PROJETS:
        du = lire_source(projet, fichier, ident)
        ident += len(du)
        imp = notes_imports(projet, ident)
        ident += len(imp)
        notes += du + imp
    verifier_liens(notes)
    e, nuits, mois, journal, cumul = rejouer(notes)
    if neocortex.synapses_entre_projets(notes, e["synapses"]):
        raise SystemExit("Une synapse relie deux projets : interdit.")
    props, rejetees = propositions_et_reves(e, notes)
    ecrire_coffres(notes, props, rejetees)
    donnees = {
        "avertissement": "Données entièrement FICTIVES, générées par exemples/demo_max/generer.py.",
        "aujourd_hui": AUJOURD_HUI.isoformat(),
        "projets": [{"nom": p, "description": d, "couleur": c,
                     "notes": sum(1 for n in notes if n["projet"] == p and not n["quarantaine"]),
                     "quarantaine": sum(1 for n in notes if n["projet"] == p and n["quarantaine"])}
                    for p, _, d, c in PROJETS],
        "notes": [{k: v for k, v in n.items() if k != "source" or n["quarantaine"]} for n in notes],
        "synapses": e["synapses"],
        "propositions": props,
        "rejetees": [{k: r[k] for k in ("projet", "a", "b", "raison", "idee", "date")} for r in rejetees],
        "budget": e["budget"], "scores": e["scores"],
        "historique": {"nuits": nuits, "mois": mois, "journal": journal[-80:], "cumul": cumul},
    }
    sortie = RACINE / "demo" / "donnees" / "demo.json"
    sortie.parent.mkdir(exist_ok=True)
    sortie.write_text(json.dumps(donnees, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    actives = sum(1 for s in e["synapses"] if not s["archivee"])
    print(f"{len(notes)} notes ({sum(n['quarantaine'] for n in notes)} en quarantaine), "
          f"{len(e['synapses'])} synapses ({actives} actives), {cumul['demandes']} demandes rejouées, "
          f"API ce mois-ci : {e['budget']['api_eur']:.2f} €, fichier : {sortie.stat().st_size // 1024} Ko")


if __name__ == "__main__":
    main()
