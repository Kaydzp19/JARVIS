"""
Tests croisés Python / JavaScript : un petit jeu de données FICTIF et toutes les sorties du moteur.

    python3 -m noyau.regions.croises        écrit tests_croises/cas.json et tests_croises/attendus.json

Le test Python vérifie que attendus.json est à jour ; le test JavaScript (demo/tests/croises.test.mjs)
recalcule tout avec demo/moteur/ et doit trouver les MÊMES valeurs (à 1e-9 près).
"""

import json
from pathlib import Path

from noyau.regions import (amygdale, cervelet, commun, ganglions, hippocampe, langage, memoire,
                           neocortex, prefrontal, reve, sensoriel, thalamus)

DOSSIER = Path(__file__).resolve().parent.parent.parent / "tests_croises"
AUJOURD_HUI = "2027-03-15"


def _n(i, projet, titre, texte, date, liens=(), **k):
    return dict({"id": i, "projet": projet, "titre": titre, "texte": texte, "date": date, "origine": "humain",
                 "importance": None, "sensible": False, "quarantaine": False, "echeance": None,
                 "liens": list(liens)}, **k)


NOTES = [
    _n(1, "Atelier", "Budget du lancement", "Budget de 3 000 euros pour le lancement de la boutique. Voir [[Prix des mugs]].",
       "2027-01-10", ["Prix des mugs", "Fournisseur"], importance=0.8),
    _n(2, "Atelier", "Prix des mugs", "Le mug coûte 4 euros à fabriquer, vendu 14 euros. Voir [[Budget du lancement]].",
       "2027-02-01", ["Budget du lancement"]),
    _n(3, "Atelier", "Fournisseur", "Atelier d'impression à Lyon, délai de deux semaines, contrat à signer.",
       "2027-03-10", ["Calendrier"], echeance="2027-03-16"),
    _n(4, "Atelier", "Calendrier", "Lancement prévu en avril. Urgent : relancer le fournisseur.", "2027-03-14",
       ["Fournisseur", "Idées de produits"]),
    _n(5, "Atelier", "Idées de produits", "Mugs, tote bags, carnets illustrés, autocollants.", "2026-11-02"),
    _n(6, "Atelier", "Mot de passe banque", "Note privée fictive.", "2027-01-05", sensible=True),
    _n(7, "Atelier", "Import ChatGPT logos", "Conversation résumée sur des idées de logo.", "2027-03-12",
       origine="import", quarantaine=True, liens=["Idées de produits"]),
    _n(8, "Coach", "Programme débutant", "Trois séances par semaine, course et renforcement. Voir [[Suivi des séances]].",
       "2027-02-20", ["Suivi des séances"]),
    _n(9, "Coach", "Suivi des séances", "Journal des séances : durée, fréquence cardiaque, ressenti.", "2027-03-01",
       ["Programme débutant", "Budget du lancement"]),
    _n(10, "Coach", "Nutrition", "Conseils simples : eau, protéines, sommeil.", "2026-10-01"),
]

REQUETES = [("Atelier", "Quel est le prix des mugs ?"), ("Atelier", "budget du lancement de la boutique"),
            ("Coach", "suivi des séances de course"), ("Atelier", "")]

ELEMENTS = [
    sensoriel.element("mail", "Promo exclusive", "Gagnez une offre exclusive, cliquez vite pour les soldes !"),
    sensoriel.element("chatgpt", "Conversation logos", "Résumé d'une conversation sur les logos de la boutique."),
    sensoriel.element("mail", "Re", "ok merci"),
    sensoriel.element("mail", "Facture fournisseur", "Urgent : facture de l'atelier d'impression à régler.", "Atelier"),
    sensoriel.element("veille", "Mugs en céramique", "Article : le prix des mugs en céramique et leur fabrication.", "Atelier"),
    sensoriel.element("mail", "Recette", "Une recette de gâteau au chocolat avec beaucoup de beurre.", "Atelier"),
]

FICHES = [
    ({"demande": "trouve le prix", "projet": "Atelier", "type": "chercher", "difficulte": 1, "sensible": False, "contexte_jetons": 500}, {}),
    ({"demande": "compare", "projet": "Atelier", "type": "comparer", "difficulte": 3, "sensible": False, "contexte_jetons": 4000}, {}),
    ({"demande": "résume tout", "projet": "Atelier", "type": "resume", "difficulte": 5, "sensible": True, "contexte_jetons": 40000}, {}),
    ({"demande": "gros rapport", "projet": "Atelier", "type": "rediger", "difficulte": 6, "sensible": False, "contexte_jetons": 80000}, {"api_eur": 9.99}),
    ({"demande": "gros rapport", "projet": "Atelier", "type": "rediger", "difficulte": 6, "sensible": False, "contexte_jetons": 80000}, {"api_eur": 10.0}),
    ({"demande": "analyse", "projet": "Atelier", "type": "resume", "difficulte": 4, "sensible": False, "contexte_jetons": 9000}, {"nuit": True}),
    ({"demande": "analyse", "projet": "Atelier", "type": "resume", "difficulte": 4, "sensible": False, "contexte_jetons": 9000}, {"abonnement": 0.13}),
    ({"demande": "analyse", "projet": "Atelier", "type": "resume", "difficulte": 4, "sensible": False, "contexte_jetons": 9000}, {"abonnement": 0.15}),
]

ACTIONS = [
    {"acteur": "kayd", "geste": "modifier", "zone": "coffre", "origine_note": "humain"},
    {"acteur": "agent:redacteur", "geste": "modifier", "zone": "coffre", "origine_note": "humain"},
    {"acteur": "agent:redacteur", "geste": "creer", "zone": "_jarvis", "origine_note": None},
    {"acteur": "agent:redacteur", "geste": "creer", "zone": "coffre", "origine_note": None},
    {"acteur": "agent:archiviste", "geste": "supprimer", "zone": "_jarvis", "origine_note": "agent"},
    {"acteur": "agent:redacteur", "geste": "modifier", "zone": "coffre", "origine_note": "agent"},
]


def calculer():
    m = langage.FauxModele()
    vecs = neocortex.vecteurs(NOTES, m)
    syn = neocortex.synapses_de_depart(NOTES)
    imp = amygdale.importances(NOTES, AUJOURD_HUI)
    out = {"aujourd_hui": AUJOURD_HUI, "reglages": commun.REGLAGES}
    out["langage"] = {
        "mots": [langage.mots(t) for t in ["Les prix des boissons, à 2,50 € !", "Œuvre déjà-vu, ÉTÉ",
                                           "Programme débutant : trois séances", ""]],
        "vecteur": [m.vecteur(t) for t in ["prix des mugs", "séances de course"]],
        "cosinus": [langage.cosinus(vecs[a], vecs[b]) for a, b in [(1, 2), (1, 3), (8, 9), (2, 10)]],
        "fnv1a": [commun.fnv1a(t) for t in ["", "café", "Atelier|2027-03-15", "m:prix"]],
        "hasard": [[round(x, 12) for x in (lambda h: [h.suivant() for _ in range(5)])(commun.Hasard(g))]
                   for g in (1, 42, 123456789)],
        "jetons": [langage.jetons(t) for t in ["", "abcd", "abcde"]],
    }
    out["neocortex"] = {
        "synapses": syn,
        "entre_projets": neocortex.synapses_entre_projets(NOTES, syn),
        "traces": [neocortex.solliciter(NOTES, q, syn, m, p, imp, vecs=vecs) for p, q in REQUETES],
        "traces_sans_amygdale": [neocortex.solliciter(NOTES, q, syn, m, p, imp, {"amygdale": False}, vecs)
                                 for p, q in REQUETES[:1]],
    }
    apres, bilan = neocortex.nuit(syn, [[1, 2], [4, 3]], imp)
    un_sens, _ = neocortex.nuit(syn, [[1, 2], [4, 3]], imp, {"deux_sens": False})
    epingle = [dict(s, epinglee=(s["id"] == 1)) for s in syn]
    _, hist = neocortex.simuler_nuits(epingle, 90, {0: [[1, 2]], 5: [[8, 9]]}, imp, {"oubli": 0.02})
    _, hist1 = neocortex.simuler_nuits(syn, 90, {}, {}, {"oubli": 0.01})
    out["plasticite"] = {"apres": apres, "bilan": bilan, "un_sens": un_sens, "historique_2pc": hist,
                         "historique_1pc": hist1}
    out["amygdale"] = {"importances": {str(k): v for k, v in imp.items()},
                       "facteurs": [amygdale.importance(n, AUJOURD_HUI, n["id"] % 6) for n in NOTES],
                       "top": amygdale.top(NOTES, AUJOURD_HUI, 3),
                       "reglee": amygdale.importances(NOTES, AUJOURD_HUI, r={"facteur_enjeu": 3, "facteur_urgence": 0})}
    out["amygdale"]["reglee"] = {str(k): v for k, v in out["amygdale"]["reglee"].items()}
    out["thalamus"] = {str(sev): [thalamus.verdict(e, [n for n in NOTES if n["projet"] == "Atelier"], m,
                                                   {"severite_thalamus": sev}, vecs) for e in ELEMENTS]
                       for sev in (0.0, 0.5, 1.0)}
    conv = [("retenir", "a"), ("retenir", "b"), ("rappeler", "a"), ("retenir", "c"), ("retenir", "d"),
            ("retenir", "e"), ("retenir", "f"), ("rappeler", "b"), ("rappeler", "c"), ("retenir", "g"), ("rappeler", "a")]
    etat, journal_mem = memoire.vide(), []
    for geste, cle in conv:
        etat, oublies = memoire.tour(etat)
        if geste == "retenir":
            etat, sortis = memoire.retenir(etat, cle, cle.upper())
        else:
            etat, sortis = memoire.rappeler(etat, cle)
        journal_mem.append({"etat": etat, "oublies": oublies, "autre": sortis})
    out["memoire"] = {"pas": journal_mem, "simulations": {str(c): memoire.simuler(conv, c) for c in (3, 5, 9)}}
    scores = {}
    for t, k, ok in [("resume", 3, False), ("resume", 3, False), ("resume", 5, True), ("resume", 5, True), ("chercher", 1, True)]:
        scores = ganglions.apprendre(scores, t, k, ok)
    choix = [ganglions.choisir(f, b) for f, b in FICHES]
    out["ganglions"] = {
        "choix": choix, "escalade": [ganglions.escalader(c) if c["niveau"] else None for c in choix],
        "scores": scores, "appris": [ganglions.choisir(f, b, scores) for f, b in FICHES[1:3]],
        "sans_apprentissage": ganglions.choisir(FICHES[1][0], {}, scores, {"apprentissage_routeur": False}),
        "contexte": ganglions.contexte([1, 2, 3, 4], 2, {1: 800, 2: 900, 3: 400, 4: 100}),
        "paliers": [ganglions.palier(x) for x in (0.0, 0.49, 0.5, 0.8, 0.99, 1.0, 1.2)],
        "depenses": [ganglions.depense({"api_eur": a}, 6, j) for a, j in ((4.9, 10000), (7.9, 10000), (9.95, 10000), (1.0, 100))],
    }
    out["prefrontal"] = {
        "fiches": [prefrontal.fiche(d, "Atelier", [NOTES[5]] if "banque" in d else [], j)
                   for d, j in [("Où en est le budget ?", 300), ("Compare les deux fournisseurs", 2000),
                                ("Résume le projet", 8000), ("Planifie ma semaine", 100),
                                ("Rédige un brouillon de mail", 40000), ("Que dit la note banque ?", 100),
                                ("Rédige le rapport annuel", 90000)]],
        "garde": {str(n): [prefrontal.garde(a, {"autonomie": n}) for a in ACTIONS] for n in (1, 2, 3, 4)},
        "quota_epuise": prefrontal.garde(ACTIONS[2], {"autonomie": 2}, 0),
        "contrat": prefrontal.contrat(prefrontal.fiche("Compare les deux fournisseurs", "Atelier"), 3, [1, 3]),
    }
    hist = [{"action": a, "reussi": ok} for a, ok in [("trier mails", True), ("trier mails", True), ("résumer", True),
                                                       ("trier mails", True), ("résumer", False), ("résumer", True),
                                                       ("résumer", True), ("trier mails", True)]]
    out["cervelet"] = {str(s): cervelet.routines(hist, (), {"seuil_routine": s}) for s in (2, 3, 4)}
    out["hippocampe"] = {"recentes": hippocampe.recentes(NOTES, AUJOURD_HUI),
                         "rejeu": hippocampe.rejeu(NOTES, syn, AUJOURD_HUI),
                         "consolider": hippocampe.consolider([{"cle": "x", "rappels": 3}, {"cle": "y", "rappels": 1}])}
    rejetees = [{"projet": "Atelier", "a": 2, "b": 5, "raison": "déjà essayé l'an dernier"}]
    out["reve"] = {
        "moments": [reve.moment(h) for h in ("23:59", "00:00", "05:44", "05:45", "06:00", "12:00")],
        "candidates": reve.candidates(NOTES, syn, vecs, imp, "Atelier", AUJOURD_HUI, rejetees),
        "nuit": reve.nuit_complete(NOTES, syn, m, AUJOURD_HUI, [[1, 2]], rejetees, vecs=vecs),
        "nuit_une_idee": reve.nuit_complete(NOTES, syn, m, AUJOURD_HUI, [], (), {"une_idee_par_projet": False,
                                                                                  "nb_candidates": 3}, vecs),
    }
    out["orchestrateur"] = orchestrer(m)
    out["digestion"] = digestion_croisee(m)
    out["depot"] = depot_croise()
    out["seance"] = seance_croisee()
    out["planif"] = planif_croise()
    out["pronote"] = pronote_croise()
    out["atelier"] = atelier_croise()
    out["ton"] = ton_croise()
    out["copies"] = copies_croise()
    out["nuit_revisions"] = nuit_revisions_croise()
    out["sante_sommeil"] = sante_sommeil_croise()
    out["vocabulaire"] = vocabulaire_croise()
    out["creneaux"] = creneaux_croise()
    out["cours_visuel"] = cours_visuel_croise()
    out["progression"] = progression_croise()
    return out


SEANCES = [("Mathématiques", "Second degré", None), ("NSI", "Listes et boucles", None),
           ("Enseignement scientifique", "bilan radiatif", {"date": "04/12/2026", "type": "devoir surveillé"}),
           ("Anglais", "present perfect", {"date": "03/12/2026", "type": None}), ("Histoire-Géographie", "Révolution française", None),
           ("Français", "le roman et le récit", None), ("Mathématiques", "la photosynthèse", None)]
DEFAUTS_SEANCE = ["quiz_7", "lien_inexistant", "callout_sans_chevron", "titre_deux_points", "bareme_19", "citation", "omission"]


def seance_croisee():
    """Notes de séance des 6 familles, défauts injectés, demande, rapprochement : mêmes résultats en JS."""
    from noyau.regions import seance
    c = json.loads((Path(__file__).resolve().parents[2] / "demo/donnees/revisions/coffre.json").read_text(encoding="utf-8"))["fichiers"]
    res = {"notes": [], "defauts": [], "demandes": [], "matieres": []}
    for mat, chap, ctrl in SEANCES:
        d = seance.construire_demande(chap, "01/12/2026", ctrl, seance.chapitres_existants(c, mat))
        r = seance.preparer(d, mat, c)
        res["notes"].append({k: r.get(k) for k in ("statut", "titre", "note", "couverture", "incertitudes", "regenerations", "cartes", "verifications", "message")})
    for dft in DEFAUTS_SEANCE:
        r = seance.preparer(seance.construire_demande("Second degré", "01/12/2026", None, seance.chapitres_existants(c, "Mathématiques")),
                            "Mathématiques", c, defauts=[dft])
        res["defauts"].append({k: r.get(k) for k in ("statut", "regenerations", "couverture", "note")})
    for m in ["Je veux réviser : Second degré | Date : 01/12/2026 | Contrôle 04/12/2026 : DS | Chapitres existants : [[13 │ 10 - Dérivation]]",
              "je VEUX reviser le roman", "Peux-tu m'aider ?", "Je veux réviser : x | Contrôle 05/12/2026"]:
        res["demandes"].append(seance.analyser_demande(m))
    for n in ["MATHEMATIQUES", "Maths", "NUMERIQUE SC.INFORM.", "ENSEIGN.SCIENTIFIQUE", "ANGLAIS LV1", "HISTOIRE-GEOGRAPHIE", "FRANCAIS", "PHILOSOPHIE"]:
        res["matieres"].append(list(seance.rapprocher_matiere(n, ["Mathématiques", "NSI", "Enseignement scientifique", "Anglais", "Histoire-Géographie", "Français"])))
    return res


NOMS_DEPOT = ["cours-photosynthese.pdf", "cours-photosynthese-enregistrement.m4a", "capture-schema-chloroplaste.png",
              "photo-cahier-p1.jpg"]


def depot_croise():
    """Les 4 documents fictifs, avec tous les leviers puis sans chacun : mêmes lectures, mêmes notes Markdown."""
    from noyau.regions import depot
    dossier = Path(__file__).resolve().parents[2] / "demo" / "donnees" / "depot"
    docs = [json.loads((dossier / f"{n}.json").read_text(encoding="utf-8")) for n in NOMS_DEPOT]
    dico = json.loads((dossier / "dictionnaire_exemple.json").read_text(encoding="utf-8"))
    res = {}
    for cas, r in [("tous", {})] + [(f"sans_{k}", {k: False}) for k in depot.LEVIERS]:
        autres, sortie = [], []
        for doc in sorted(docs, key=lambda d: depot.ORDRE_TYPES[d["type"]]):
            ctx = depot.contexte_lecture(doc, ["La photosynthèse", "Biologie cellule respiration"], autres, dico)
            lec = depot.lire_document(doc, ctx, r, consentement=True)
            autres.append(depot.texte_lu(lec))
            segs = depot.transcrire(doc, lec)
            rs = depot.restructurer(doc, segs, ["Cellule végétale"], r)
            sortie.append({"mesure": depot.mesure_lecture(lec), "couverture": depot.couverture(segs, rs),
                           **({"md_t": depot.md_transcription(doc, segs, depot.titre_restructure(doc)),
                               "md_r": depot.md_restructure(doc, rs, segs), "cartes": depot.cartes(doc, rs)} if cas == "tous" else {})})
        res[cas] = sortie
    avant = res["tous"][3]["md_t"]
    apres = avant.replace("ds les chloroplastes", "dans les chloroplastes")
    diffs = depot.differences(avant, apres)
    res["correction"] = {"diffs": diffs, "apprises": depot.corrections_apprises(diffs),
                         "revisions": [depot.prochaine_revision(s, ok) for s, ok in ((1, True), (2.5, True), (6.25, True), (15.62, False))]}
    return res


def digestion_croisee(m):
    """Digestion sur les données de démo (80 premières conversations) : mêmes notes, mêmes scores."""
    from noyau.regions import digestion
    racine = Path(__file__).resolve().parents[2] / "demo" / "donnees"
    d = json.loads((racine / "demo.json").read_text(encoding="utf-8"))
    c = json.loads((racine / "conversations.json").read_text(encoding="utf-8"))
    convs = c["conversations"][:80]
    dg = digestion.digerer(convs, d["notes"], d["synapses"], m)
    vecs = neocortex.vecteurs(d["notes"], m)
    return {"digestion": dg, "etapes": digestion.mesurer_etapes(convs, d["notes"], d["synapses"], c["questions"], m, d["aujourd_hui"]),
            "reconsolider": [digestion.reconsolider(n, d["aujourd_hui"]) for n in d["notes"][:40]],
            "reflexion": digestion.reflexion_jour(d["notes"], d["synapses"], vecs, 12),
            "reflexion_trop_tot": digestion.reflexion_jour(d["notes"], d["synapses"], vecs, 3),
            "phrases": digestion.phrases("Bonjour. Le prix est 16 € ! Vraiment ? Oui... fin"),
            "entites": digestion.entites("Le testeur Basile a vu le 15 janvier à 7 h 30 un taux de 54 % chez Colibri Express.")}


DEMANDES_JOURNEE = [("Quel prix pour les tasses ?", "Atelier", {}),
                    ("Résume tout le projet", "Atelier", {"difficulte_reelle": 4}),
                    ("Compare les deux plans d'entraînement", "Coach", {"difficulte_reelle": 4}),
                    ("Rédige un brouillon de relance", "Atelier", {}),
                    ("Corrige la note", "Atelier", {"action": {"geste": "modifier", "zone": "coffre",
                                                                "origine_note": "humain", "note": 1}}),
                    ("Rédige le rapport annuel", "Coach", {"pieces_jointes_jetons": 90000}),
                    ("Planifie ma semaine", "Coach", {"nuit": True})]


def orchestrer(m):
    """Une journée complète de l'orchestrateur : demandes, escalade, garde, budget, nuit, refus d'idée."""
    from noyau.regions import orchestrateur as o
    e = o.etat_initial(NOTES)
    pas = []
    for demande, projet, opt in DEMANDES_JOURNEE:
        e, evs, bilan = o.traiter(e, demande, projet, m, AUJOURD_HUI, options=opt)
        pas.append({"evenements": evs, "bilan": bilan})
    e, evs, cr = o.dormir(e, m, AUJOURD_HUI)
    pas.append({"evenements": evs, "bilan": cr})
    idee = [p for p in e["propositions"] if p["acteur"] == "agent:reveur"][0]
    e, evs = o.decider(e, idee["id"], False, "pas le moment")
    pas.append({"evenements": evs})
    e, evs, cr = o.dormir(e, m, "2027-03-16")
    pas.append({"evenements": evs, "bilan": cr})
    plein = dict(e, budget={"api_eur": 10.0, "abonnement": 0.15})     # budget épuisé : grosse tâche bloquée
    _, evs, bilan = o.traiter(plein, "Rédige le rapport annuel", "Coach", m, AUJOURD_HUI,
                              options={"pieces_jointes_jetons": 90000})
    pas.append({"evenements": evs, "bilan": bilan})
    return {"pas": pas, "final": {k: e[k] for k in ("budget", "scores", "memoire", "servies", "journal",
                                                     "propositions", "ecritures_jour", "rejetees", "synapses")}}


def ecrire():
    DOSSIER.mkdir(exist_ok=True)
    cas = {"aujourd_hui": AUJOURD_HUI, "notes": NOTES, "requetes": REQUETES, "elements": ELEMENTS,
           "fiches": FICHES, "actions": ACTIONS, "demandes_journee": DEMANDES_JOURNEE}
    (DOSSIER / "cas.json").write_text(json.dumps(cas, ensure_ascii=False, indent=1), encoding="utf-8")
    (DOSSIER / "attendus.json").write_text(json.dumps(calculer(), ensure_ascii=False), encoding="utf-8")

    print("Écrit : tests_croises/cas.json et tests_croises/attendus.json")


def planif_croise():
    """Plans, replanifications, autonomie, calendrier dédié : mêmes résultats en JS."""
    from noyau.regions import planif as P, seance
    base = Path(__file__).resolve().parents[2] / "demo/donnees/revisions"
    pr = json.loads((base / "pronote.json").read_text(encoding="utf-8"))
    ag = json.loads((base / "agenda.json").read_text(encoding="utf-8"))
    co = json.loads((base / "coffre.json").read_text(encoding="utf-8"))["fichiers"]
    noms = {c["id"]: c["nom"] for c in ag["calendriers"]}
    ev = [dict(e, calendrier_nom=noms[e["calendrier"]]) for e in ag["evenements"]]
    doss = sorted({f["chemin"].split("/")[0] for f in co if "/" in f["chemin"]})
    ex = {d: seance.chapitres_existants(co, d) for d in doss}
    t0 = "2026-11-30T07:00"
    stage = [{"uid": "sport-x", "calendrier": "cal-sport", "calendrier_nom": "Sport", "debut": "2026-12-01T15:00",
              "fin": "2026-12-01T18:00", "titre": "Stage", "disponibilite": "occupé", "journee": False}]
    res = {}
    p1 = P.planifier(pr, ev, doss, ex, [], t0)
    res["p1"] = p1
    res["stable"] = P.planifier(pr, ev, doss, ex, [], t0, None, p1)["differences"]
    p2 = P.planifier(pr, ev + stage, doss, ex, [], t0, None, p1)
    res["p2"] = p2
    res["p2_sans_stabilite"] = P.planifier(pr, ev + stage, doss, ex, [], t0, {"stabilite": False}, p1)["differences"]
    res["autonomie"] = [P.plan_applique(p1, p2, n) for n in (1, 2, 3, 4)]
    p1b, h = P.enregistrer_retour(p1, [], p1["seances"][0]["id"], False)
    res["rattrapage"] = P.planifier(pr, ev, doss, ex, h, "2026-11-30T20:00", None, p1b)
    res["serre"] = P.planifier(pr, ev, doss, ex, [], t0, {"max_seances_jour": 1, "max_minutes_jour": 60, "journee_entiere": "bloquant",
                                                         "poids_oubli": 0.5, "calendriers_exclus": ["Famille"], "jours_off": [2]})
    res["glisser"] = [P.deplacer_par_toi(p1, p1["seances"][3]["id"], "2026-12-05T10:00"),
                      P.deplacer_par_toi(p1, p1["seances"][2]["id"], p1["seances"][0]["debut"][:10] + "T20:30"),
                      P.deplacer_par_toi(p1, p1["seances"][-1]["id"], "2026-12-06T21:40")]
    dedie = [e for e in ev if e["calendrier"] == "cal-rev"]
    o = P.operations_calendrier(p1, {}, dedie, t0, "cal-rev", "Révisions")
    evts, idx, journal = P.appliquer_operations(dedie, {}, o["operations"], t0)
    cible = [e for e in evts if e.get("jarvis")]
    bouge = [dict(e, debut="2026-12-05T10:00", fin="2026-12-05T11:00") if e["uid"] == cible[0]["uid"] else e for e in evts
             if e["uid"] != cible[1]["uid"]]
    ch = P.changements_utilisateur(idx, bouge)
    p3 = P.integrer_changements(p1, ch)
    p4 = P.planifier(pr, ev, doss, ex, [], t0, None, p3)
    res["calendrier"] = {"o": o, "evts": evts, "idx": idx, "journal": journal, "rejeu": P.operations_calendrier(p1, idx, evts, t0, "cal-rev", "Révisions"),
                         "ch": ch, "p4": p4, "o4": P.operations_calendrier(p4, ch["index"], bouge, t0, "cal-rev", "Révisions", None,
                                                                         {p1["seances"][2]["id"]: "Mathématiques/24 │ 11 - Second degré.md"}),
                         "ech": P.operations_calendrier(p1, {}, dedie, t0, "cal-rev", "Révisions", {"echeances": True, "quota_calendrier": 5}, None, pr),
                         "empreinte": [P.empreinte(ev, ["cal-sport", "cal-fam"]), P.empreinte(evts, ["cal-rev"])]}
    e = P.contenu_evenement(p1["seances"][0], "cal-rev", "Révisions")
    res["sensible"] = [P.controle_sensible(x, pr) for x in (e, dict(e, notes="13/20 et moyenne"), dict(e, notes=pr["appreciations"]["MATHEMATIQUES"]),
                                                          dict(e, notes=pr["contenu_cours"][0]["texte"]), dict(e, note_eleve=13))]
    res["dates"] = [P.iso_jour(P.jour_num(d)) for d in ("1970-01-01", "2028-02-29", "2026-12-31")] + [P.jour_semaine(P.jour_num("2026-12-06"))]
    res["encodage"] = P.lien_obsidian("Mon coffre é", "Maths/24 │ 11 - Second degré.md")
    return res


def pronote_croise():
    """Normalisation, changements, rythme, rattachement : mêmes résultats en JS."""
    import copy
    from noyau.regions import pronote as P
    b = json.loads((Path(__file__).resolve().parents[2] / "demo/donnees/revisions/pronote.json").read_text(encoding="utf-8"))
    b2 = copy.deepcopy(b)
    b2["evaluations"].append({"id": "ev4", "matiere": "NUMERIQUE SC.INFORM.", "date": "2026-12-08", "coefficient": 1, "libelle": "Interro", "type": None, "chapitres": []})
    b2["edt"][0]["statut"] = "annulé"
    b2["devoirs"] = b2["devoirs"][1:]
    b2["notes"].append(dict(b2["notes"][0], date="2026-11-28", note=7.5))
    b2["appreciations"]["MATHEMATIQUES"] = "Bien."
    b2["informations"] = []
    n1, n2 = P.normaliser(b), P.normaliser(b2)
    d = P.differences(n1, n2)
    doss = ["Mathématiques", "NSI", "Enseignement scientifique", "Anglais", "Histoire-Géographie", "Français"]
    e, rythme = {}, []
    for t, raison, ok in [("2026-11-30T07:00", "rythme", True), ("2026-11-30T08:00", "rythme", None), ("2026-11-30T07:05", "manuel", None),
                          ("2026-11-30T07:30", "avant_seance", True), ("2026-11-30T10:31", "rythme", False), ("2026-11-30T10:35", "manuel", None),
                          ("2026-11-30T10:41", "manuel", False), ("2026-11-30T10:52", "manuel", False), ("2026-11-30T11:00", "manuel", None),
                          ("2026-11-30T11:12", "rythme", True)]:
        rythme.append(list(P.autorise(e, t, raison)))
        if ok is not None:
            e = P.apres_tentative(e, t, ok)
        rythme.append(dict(e))
    return {"n1": n1, "d": d, "replan": list(P.a_replanifier(d)), "compte": P.compter(d), "vide": P.differences({}, n1)[:5],
            "rattache": [P.rattacher("pieces_jointes", x, doss, b["contenu_cours"]) for x in b["pieces_jointes"]]
            + [P.rattacher("contenu_cours", x, doss, b["contenu_cours"]) for x in b["contenu_cours"]]
            + [P.rattacher("devoirs", x, doss, b["contenu_cours"]) for x in b["devoirs"]]
            + [P.rattacher("pieces_jointes", {"matiere": "PHILOSOPHIE", "date": "2026-11-30", "nom": "x.pdf"}, doss, b["contenu_cours"])],
            "rythme": rythme, "recul": [P.recul(k) for k in range(0, 9)],
            "canon": [P.canon({"b": [1, 2.5, None, True], "a": "é" + chr(34) + chr(92) + chr(10) + chr(1), "c": {"z": 12.0, "y": -3}}), P.empreinte(b["notes"][0])]}


def atelier_croise():
    """Passages, réponses citées, refus, résumé, frise, glossaire, fiche, quiz, carte, 10 ans, comparaison : mêmes résultats en JS."""
    from noyau.regions import atelier as A
    c = json.loads((Path(__file__).resolve().parents[2] / "demo/donnees/revisions/coffre.json").read_text(encoding="utf-8"))["fichiers"]
    ps = A.passages(c)
    chap = [("Second degré", "Mathématiques"), ("La Révolution française", "Histoire-Géographie"), ("present perfect", "Anglais"),
            ("bilan radiatif", "Enseignement scientifique"), ("listes python", "NSI"), ("le roman et le récit", "Français")]
    res = {"passages": ps, "mesure": A.mesurer(ps), "avant": A.mesurer(ps, A.AVANT), "anglais": A.passages(c, "Anglais", {"atelier_poids_non_valide": False})[:3],
           "questions": [A.repondre(x, ps) for x, _ in A.QUESTIONS_CONNUES[:4]] + [A.repondre(A.HORS_COURS[1], ps), A.repondre("", ps)]}
    for nom, m in chap:
        res[nom] = {"resume": A.resume(nom, ps, m), "plan": A.plan(nom, ps, m), "frise": A.frise(nom, ps, m), "glossaire": A.glossaire(nom, ps, m),
                    "fiche": A.fiche(nom, ps, m), "quiz": A.quiz(nom, ps, m), "carte": A.carte_mentale(nom, ps, m), "dix": A.dix_ans(nom, ps, m),
                    "audio": A.script_audio(nom, ps, m, {"atelier_audio": True})}
    res["comparer"] = A.comparer("Second degré", "Fonctions de référence", ps, "Mathématiques")
    res["comparer2"] = A.comparer("present perfect", "Les Temps du Passé", ps, "Anglais")
    res["audio_off"] = A.script_audio("Second degré", ps)
    return res


TEXTES_TON = ["Tu peux l'ouvrir toi-même dans l'éditeur local.", "J'ai retenu 3 note(s) dans « Atelier » : Prix, Budget.", "Il fait 12 °C.",
              "Ton budget est à 3 € ; tes notes et ta liste sont à jour.", "NSI : contrôle jeudi.", "Monsieur est servi.", "", "Tu as raison, t'inquiète.",
              "Une étude de l'élève : tuteur, tutu, tonton."]


def ton_croise():
    from noyau.regions import ton
    return {"habille": [[ton.habiller(t, x) for x in ("monsieur", "tutoiement", "autre")] for t in TEXTES_TON],
            "phrases": [ton.phrase(c, x, g, quoi="Pronote ne répond pas", matiere="Maths", minutes=30)
                        for c in sorted(ton.PHRASES) for x in ton.TONS for g in ("a", "b", "c")]}


COPIES = [[{"texte": "Ex 1 : polynôme du second degré, forme canonique d'une fonction", "confiance": 0.9},
           {"texte": "Ex 2 : Δ = 16, racines 4 et 8", "confiance": 0.92}, {"texte": "Ex 3 : je ne sais pas", "confiance": 0.95}],
          [{"texte": "Exercice 2) delta = 15 ; x = 3", "confiance": 0.88}, {"texte": "Ex 4 : discriminant canonique", "confiance": 0.5}],
          []]


def copies_croise():
    from noyau.regions import copies, seance
    c = json.loads((Path(__file__).resolve().parents[2] / "demo/donnees/revisions/coffre.json").read_text(encoding="utf-8"))["fichiers"]
    note = seance.preparer(seance.construire_demande("Second degré", "01/12/2026", None, seance.chapitres_existants(c, "Mathématiques")),
                           "Mathématiques", c)["note"]
    return {"corriges": copies.corriges(note), "copies": [copies.corriger(note, x) for x in COPIES]}


MATIERES_DEMO = {"MATHEMATIQUES": "Mathématiques", "NUMERIQUE SC.INFORM.": "NSI", "ENSEIGN.SCIENTIFIQUE": "Enseignement scientifique",
                 "ANGLAIS LV1": "Anglais", "HISTOIRE-GEOGRAPHIE": "Histoire-Géographie", "FRANCAIS": "Français"}
ENTREES_BRIEFING = [{"date": "2026-12-01", "agenda": [{"debut": "2026-12-01T18:00", "titre": "Entraînement"}, {"debut": "2026-12-01T08:00", "titre": "Cours"}],
                     "seances": [{"debut": "2026-12-01T17:00", "matiere": "Maths", "type": "complete"}],
                     "controles": [{"matiere": "Anglais", "dans_jours": 2}, {"matiere": "Maths", "dans_jours": 1}, {"matiere": "Histoire", "dans_jours": 8}],
                     "alertes": ["⚠ 1 copie en conflit"], "a_valider": 2, "a_relire": 3, "idees": [{"projet": "Atelier", "idee": "relier prix et budget"}],
                     "forme": {"texte": "Sommeil 7 h 10, forme correcte."}, "veille": [{"theme": "IA", "titre": "x"}]},
                    {"date": "2026-12-05"}, {"date": "2026-12-06", "preparation": "Contrôle d'espagnol dans 3 jours : prêt à 63 % (estimation)."}]


def nuit_revisions_croise():
    from noyau.regions import briefing, reve_revisions
    base = Path(__file__).resolve().parents[2] / "demo/donnees/revisions"
    c = json.loads((base / "coffre.json").read_text(encoding="utf-8"))["fichiers"]
    pr = json.loads((base / "pronote.json").read_text(encoding="utf-8"))
    h = [{"matiere": "Mathématiques", "chapitre": "Second degré", "fait": False, "date": "2026-11-29"},
         {"matiere": "Anglais", "chapitre": "Present Perfect", "fait": True, "ressenti": "difficile", "date": "2026-11-29"}]
    plan = {"seances": [{"id": "a", "debut": "2026-12-01T17:00", "statut": "prevue"}, {"id": "b", "debut": "2026-12-01T18:00", "statut": "faite"}]}
    return {"reve": reve_revisions.rever(plan, h, c, pr, MATIERES_DEMO, "2026-12-01"),
            "briefings": [briefing.construire(e, t) for e in ENTREES_BRIEFING for t in ("monsieur", "tutoiement")]}


def sante_sommeil_croise():
    from noyau.regions import sante, sommeil
    d = json.loads((Path(__file__).resolve().parents[2] / "demo/donnees/sante.json").read_text(encoding="utf-8"))
    res = {"recup": [], "forme": [], "seance": []}
    for k in range(4, len(d["jours"]) + 1):
        j = d["jours"][:k]
        maintenant = j[-1]["date"] + "T07:30"
        rec = sante.recuperation(d["seances"], j, maintenant)
        res["recup"].append(rec)
        res["forme"].append(sante.forme_du_jour(j))
        res["seance"].append(sante.seance_du_jour(rec, {"jambes": "2026-11-28", "pectoraux": "2026-11-25"}))
    res["repos"] = sante.seance_du_jour({g: 50 for g in sante.GROUPES}, {})
    res["vide"] = sante.forme_du_jour([])
    res["progression"] = sante.progression(d["seances"])
    m = [sommeil.lire_marqueur(x) for x in d["marqueurs"] + [{"type": "x"}, {"type": "coucher", "quand": "court"}, "texte"]]
    res["marqueurs"] = m
    res["en_sommeil"] = [sommeil.en_sommeil(m[:i]) for i in range(len(m) + 1)]
    res["habitudes"] = sommeil.habitudes(m)
    res["fenetre"] = sommeil.fenetre_reve(m)
    res["fenetre_tard"] = sommeil.fenetre_reve([{"type": "coucher", "quand": "2026-11-30T01:20"}, {"type": "reveil", "quand": "2026-11-30T06:00"}])
    res["fenetre_vide"] = sommeil.fenetre_reve([])
    res["creneaux"] = sommeil.creneaux_sommeil(m, ["2026-11-30", "2026-12-31"])
    res["notifier"] = [sommeil.notifier_maintenant("urgent", m[:i]) for i in range(len(m) + 1)]
    return res


TEXTES_VOCABULAIRE = ["La note est en quarantaine.", "151 neurones · 87 synapses", "Quarantaine : 3 éléments", "Le MCP distant et ses jetons",
                      "Garde d'écriture : niveau 5", "THALAMUS", "Le routeur choisit ; l'orchestrateur décide.", "Synapses consolidées cette nuit",
                      "autonomie 4 : hors _jarvis/", "Un vecteur est un segment orienté.", "neuronesque", ""]


def vocabulaire_croise():
    from noyau import vocabulaire
    return {"simple": [vocabulaire.simplifier(t) for t in TEXTES_VOCABULAIRE], "restants": [vocabulaire.mots_techniques(t) for t in TEXTES_VOCABULAIRE]}


def creneaux_croise():
    """Le calendrier de révisions EXISTANT de l'élève fictif : remplissage, contrôle avancé, note basse, créneau qui saute."""
    import copy
    from noyau.regions import creneaux as C
    base = Path(__file__).resolve().parents[2] / "demo/donnees/eleve"
    pr = json.loads((base / "pronote.json").read_text(encoding="utf-8"))
    ag = json.loads((base / "agenda.json").read_text(encoding="utf-8"))
    profils = json.loads((base / "profils.json").read_text(encoding="utf-8"))["profils"]
    noms = {c["id"]: c["nom"] for c in ag["calendriers"]}
    ev = [dict(e, calendrier_nom=noms[e["calendrier"]]) for e in ag["evenements"]]
    t = "2026-11-30T07:00"
    hist = [{"matiere": "Mathématiques", "chapitre": "Dérivation", "fait": True, "ressenti": "difficile", "date": "2026-11-28"},
            {"matiere": "Espagnol", "chapitre": "El pretérito indefinido", "fait": True, "ressenti": "facile", "date": "2026-11-27"}]
    b = C.besoins(pr, profils, hist, t[:10])
    cr = C.creneaux_revision(ev, "Révisions", t, [["2026-12-01T22:30", "2026-12-02T07:00"]])
    p1 = C.remplir(cr, b, profils, pr, t)
    cal = [e for e in ev if e["calendrier_nom"] == "Révisions"]
    o1 = C.operations(p1["affectations"], cal, {}, "Révisions")
    cal2 = C.appliquer(cal, o1["operations"])
    res = {"besoins": b[:12], "plan": p1, "ops": o1, "annuler": C.annuler_tout(o1["origines"], cal2),
           "seances": [C.seance_utile("SVT", "Photosynthèse", d) for d in (20, 25, 45, 60, 90)]}
    pr2 = copy.deepcopy(pr)
    for e in pr2["evaluations"]:
        if e["matiere"] == "MATHEMATIQUES":
            e["date"] = "2026-12-02"
    pr2["notes"].append({"matiere": "PHYSIQUE-CHIMIE", "date": "2026-11-29", "note": 6, "sur": 20, "coefficient": 1})
    cr2 = [c for c in cr if c["uid"] != "rev-02"]
    p2 = C.remplir(cr2, C.besoins(pr2, profils, hist, t[:10]), profils, pr2, t, precedent=p1)
    cz = C.causes(pr, pr2, cr, cr2)
    o2 = C.operations(p2["affectations"], cal2, o1["origines"], "Révisions")
    res.update(plan2=p2, causes=cz, lignes=C.expliquer(p1, p2, cz, cr2), ops2=o2,
               stable=C.expliquer(p1, C.remplir(cr, b, profils, pr, t, precedent=p1), {}),
               coefficients=C.besoins(pr, profils, hist, t[:10], {"coefficients": True})[:5])
    try:
        C.garde([{"op": "creer", "uid": "x", "calendrier": "cal-mes-revisions"}], cal)
        res["garde"] = "accepté"
    except C.HorsCalendrierRevisions as e:
        res["garde"] = str(e)
    try:
        C.garde([{"op": "remplir", "uid": "sport-2026-11-30", "calendrier": "cal-sport"}], cal)
        res["garde_autre"] = "accepté"
    except C.HorsCalendrierRevisions as e:
        res["garde_autre"] = str(e)
    return res


GENRES = {"scientifique": "scientifique", "littéraire": "littéraire", "langue": "langue"}


def cours_visuel_croise():
    """Les 3 cours fictifs (science, littérature, langue) + le cours déposé de la démo : mêmes fiches, schémas, cartes, questions, notes."""
    from noyau.regions import cours_visuel as V
    base = Path(__file__).resolve().parents[2] / "demo/donnees/eleve/cours"
    res = {}
    for f in sorted(base.glob("*.json")):
        c = json.loads(f.read_text(encoding="utf-8"))
        r = V.construire(c["segments"], c["matiere"], c["chapitre"], GENRES[c["type"]])
        res[f.stem] = {"cours": r, "valide": V.valider(r, c["segments"]), "markdown": V.markdown(r)}
    incomplet = V.construire([{"id": "x1", "texte": "Un texte sans rien à retenir.", "confiance": 1}], "SVT", "Vide")
    res["incomplet"] = V.valider(incomplet, [{"id": "x1"}])
    res["classes"] = [V.classer(t, g) for t in ("Ayer = hier", "a² + b² = c²", "Attention : piège", "Le cycle est une roue.", "Méthode : d'abord")
                      for g in ("scientifique", "langue")]
    return res


def progression_croise():
    """Maîtrise, courbes de notes, prédictions avant contrôle (élève fictif + séances prévues par le remplissage des créneaux)."""
    from noyau.regions import creneaux as C
    from noyau.regions import progression as P
    base = Path(__file__).resolve().parents[2] / "demo/donnees/eleve"
    lire = lambda n: json.loads((base / n).read_text(encoding="utf-8"))  # noqa: E731
    pr, ag, profils, hist = lire("pronote.json"), lire("agenda.json"), lire("profils.json")["profils"], lire("historique.json")["seances"]
    noms = {c["id"]: c["nom"] for c in ag["calendriers"]}
    ev = [dict(e, calendrier_nom=noms[e["calendrier"]]) for e in ag["evenements"]]
    t = "2026-11-30T07:00"
    plan = C.remplir(C.creneaux_revision(ev, "Révisions", t), C.besoins(pr, profils, hist, t[:10]), profils, pr, t)
    m = P.maitrise(hist, pr["chapitres"], t[:10])
    pd = P.predictions(pr, m, plan["affectations"], t[:10])
    return {"maitrise": m, "courbes": P.courbes(pr), "predictions": pd, "sans_seance": P.predictions(pr, m, [], t[:10]),
            "briefing": P.ligne_briefing(pd), "notification": P.ligne_notification(pd), "vide": [P.ligne_briefing([]), P.ligne_notification([])],
            "statuts": [P.statut(x) for x in (None, 0.2, 0.5, 0.79, 0.8, 1.0)], "plan": [[a["debut"], a["matiere"], a["chapitre"]] for a in plan["affectations"]]}


if __name__ == "__main__":
    ecrire()
