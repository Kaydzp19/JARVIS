"""
Tests croisés Python / JavaScript du projet Révisions (déplacés de noyau/regions/croises.py, sans changement).

    python3 -m projets.revisions.tests.croises      écrit projets/revisions/tests/attendus_croises.json

Le test Python (test_croises.py) vérifie que le fichier est à jour ; le test JavaScript
(demo/projets/revisions/tests/croises.test.mjs) recalcule tout avec les jumeaux JS du projet et doit trouver les MÊMES valeurs.
"""

import json
from pathlib import Path

FICHIER = Path(__file__).resolve().parent / "attendus_croises.json"


def calculer():
    return {"depot": depot_croise(), "seance": seance_croisee(), "planif": planif_croise(), "pronote": pronote_croise(),
            "atelier": atelier_croise(), "copies": copies_croise(), "nuit_revisions": nuit_revisions_croise(),
            "reviseur": reviseur_croise(), "creneaux": creneaux_croise(), "cours_visuel": cours_visuel_croise(),
            "progression": progression_croise(), "predictions": predictions_croise()}


SEANCES = [("Mathématiques", "Second degré", None), ("NSI", "Listes et boucles", None),
           ("Enseignement scientifique", "bilan radiatif", {"date": "04/12/2026", "type": "devoir surveillé"}),
           ("Anglais", "present perfect", {"date": "03/12/2026", "type": None}), ("Histoire-Géographie", "Révolution française", None),
           ("Français", "le roman et le récit", None), ("Mathématiques", "la photosynthèse", None)]
DEFAUTS_SEANCE = ["quiz_7", "lien_inexistant", "callout_sans_chevron", "titre_deux_points", "bareme_19", "citation", "omission"]


def seance_croisee():
    """Notes de séance des 6 familles, défauts injectés, demande, rapprochement : mêmes résultats en JS."""
    from projets.revisions.seances import seance
    c = json.loads((Path(__file__).resolve().parents[3] / "demo/projets/revisions/donnees/revisions/coffre.json").read_text(encoding="utf-8"))["fichiers"]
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
    from projets.revisions.reviseur import depot_moteur as depot
    dossier = Path(__file__).resolve().parents[3] / "demo" / "projets" / "revisions" / "donnees" / "depot"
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
def planif_croise():
    """Plans, replanifications, autonomie, calendrier dédié : mêmes résultats en JS."""
    from projets.revisions.planification import planif as P
    from projets.revisions.seances import seance
    base = Path(__file__).resolve().parents[3] / "demo/projets/revisions/donnees/revisions"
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
    from projets.revisions.pronote import pronote_moteur as P
    b = json.loads((Path(__file__).resolve().parents[3] / "demo/projets/revisions/donnees/revisions/pronote.json").read_text(encoding="utf-8"))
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
    from projets.revisions.atelier import atelier as A
    c = json.loads((Path(__file__).resolve().parents[3] / "demo/projets/revisions/donnees/revisions/coffre.json").read_text(encoding="utf-8"))["fichiers"]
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
COPIES = [[{"texte": "Ex 1 : polynôme du second degré, forme canonique d'une fonction", "confiance": 0.9},
           {"texte": "Ex 2 : Δ = 16, racines 4 et 8", "confiance": 0.92}, {"texte": "Ex 3 : je ne sais pas", "confiance": 0.95}],
          [{"texte": "Exercice 2) delta = 15 ; x = 3", "confiance": 0.88}, {"texte": "Ex 4 : discriminant canonique", "confiance": 0.5}],
          []]


def copies_croise():
    from projets.revisions.copies import copies
    from projets.revisions.seances import seance
    c = json.loads((Path(__file__).resolve().parents[3] / "demo/projets/revisions/donnees/revisions/coffre.json").read_text(encoding="utf-8"))["fichiers"]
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
                    {"date": "2026-12-05"}]


def nuit_revisions_croise():
    from noyau.regions import briefing
    from projets.revisions.planification import briefing_revisions
    from projets.revisions.seances import reve_revisions
    base = Path(__file__).resolve().parents[3] / "demo/projets/revisions/donnees/revisions"
    c = json.loads((base / "coffre.json").read_text(encoding="utf-8"))["fichiers"]
    pr = json.loads((base / "pronote.json").read_text(encoding="utf-8"))
    h = [{"matiere": "Mathématiques", "chapitre": "Second degré", "fait": False, "date": "2026-11-29"},
         {"matiere": "Anglais", "chapitre": "Present Perfect", "fait": True, "ressenti": "difficile", "date": "2026-11-29"}]
    plan = {"seances": [{"id": "a", "debut": "2026-12-01T17:00", "statut": "prevue"}, {"id": "b", "debut": "2026-12-01T18:00", "statut": "faite"}]}
    return {"reve": reve_revisions.rever(plan, h, c, pr, MATIERES_DEMO, "2026-12-01"),
            "briefings": [briefing.construire(briefing_revisions.entree(e), t) for e in ENTREES_BRIEFING for t in ("monsieur", "tutoiement")]}


MATIERES_REVISEUR = {"Biologie": ["photosynthèse", "chloroplaste", "cellule", "lumière"], "Histoire": ["guerre", "révolution", "roi"],
                     "Anglais": ["the", "present", "perfect"]}
CHAPITRES_REVISEUR = {"Biologie": ["La photosynthèse", "La respiration cellulaire"], "Anglais": ["Present perfect"]}
TEXTES_LANGUES = ["La photosynthèse est la fabrication de matière par la plante.", "The present perfect is used with have.",
                  "El agua es necesaria para la vida.", "Die Zelle ist die kleinste Einheit des Lebens.", "", "12 = 3 × 4"]


def reviseur_croise():
    """L'agent Réviseur (B1 à B6) : file, nuit, langue, classement, note du chapitre, couverture, validation."""
    from projets.revisions.reviseur import depot_moteur as DM
    from projets.revisions.reviseur import reviseur as RV
    dossier = Path(__file__).resolve().parents[3] / "demo" / "projets" / "revisions" / "donnees" / "depot"
    dico = json.loads((dossier / "dictionnaire_exemple.json").read_text(encoding="utf-8"))
    docs, autres = [], []
    for n in NOMS_DEPOT:
        doc = json.loads((dossier / f"{n}.json").read_text(encoding="utf-8"))
        lec = DM.lire_document(doc, DM.contexte_lecture(doc, ["La photosynthèse"], autres, dico), {}, False, True)
        autres.append(DM.texte_lu(lec))
        docs.append({"nom": doc["nom"], "segs": DM.transcrire(doc, lec)})
    file = []
    for chemin, h, voie, quand in [("Biologie/00_Depot/photo-cahier-p1.jpg", "a", "matiere", "2026-12-01T18:00"),
                                   ("depot/cours.pdf", "b", "general", "2026-12-01T17:00"), ("capture.png", "c", "page", "2026-12-01T19:00"),
                                   ("depot/autre.pdf", "b", "general", "2026-12-01T20:00"), ("Anglais/00_Depot/oral.m4a", "d", "matiere", "2026-12-01T17:00")]:
        file, _ = RV.ajouter(file, RV.entree(chemin, h * 64, voie, quand))
    tours = {t_: RV.a_traiter(file, t_) for t_ in ("2026-12-01T20:00", "2026-12-02T00:00", "2026-12-02T05:44", "2026-12-02T05:45")}
    tours["force"] = RV.a_traiter(file, "2026-12-01T20:00", {"reviseur_par_tour": 2}, True)
    file = RV.passer(file, "dddddddddddd", "traite", "2026-12-02T01:00", dossier="Anglais/")
    textes = [" ".join(s["brut"] for s in d["segs"]) for d in docs]
    classes = [RV.classer(e, x, MATIERES_REVISEUR, CHAPITRES_REVISEUR) for e in file for x in (textes[0], "rien d'utile ici")]
    note = RV.restructurer_chapitre("Biologie", "La photosynthèse", docs)
    propre = [dict(s, incertitudes=[], confiance=0.85) for s in docs[0]["segs"]]
    fc = RV.passer(RV.passer(file, "bbbbbbbbbbbb", "traite", "2026-11-01T01:00"), "aaaaaaaaaaaa", "traite", "2026-11-20T01:00")
    fc = [dict(e, type="photo") if e["id"] == "bbbbbbbbbbbb" else e for e in fc]
    compression = {j: RV.plan_compression(fc, j) for j in ("2026-11-25T08:00", "2026-12-01T08:00", "2026-12-20T08:00")}
    compression["pdf"] = RV.plan_compression([dict(e, type="pdf") for e in fc], "2026-12-20T08:00", {"compression_pdf": True})
    compression["verif"] = [RV.verifier_compression({"taille": 1000, "type": "photo", "dimensions": [10, 20], "duree": None},
                                                    {"taille": t_, "type": "photo", "dimensions": dims, "duree": None})
                            for t_, dims in ((400, [10, 20]), (1200, [10, 20]), (400, [5, 10]))]
    nommage = [RV.nommer(ty, ctx, r_) for ty in ("cours", "transcription", "seance")
               for ctx in ({"chapitre": "La photosynthèse", "fichier": "photo:1.jpg", "date": "2026-12-02", "numero": 3},
                           {"chapitre": "Les « Lumières » ?", "fichier": "sans-extension"})
               for r_ in ({}, {"nommage_notes": "numerote"}, {"nommage_modeles": {"cours": "{matiere}/{chapitre} (cours)"}, "nommage_notes": "x"})]
    return {"file": file, "tours": tours, "langues": [RV.langue(x) for x in TEXTES_LANGUES + textes],
            "fidelite": [RV.fidelite(d["segs"]) for d in docs], "classes": classes, "note": note,
            "couverture": RV.couverture_chapitre(docs, note), "md": RV.md_chapitre(note),
            "un_fichier": RV.md_chapitre(RV.restructurer_chapitre("Biologie", "Schéma", docs[2:3])),
            "validations": [RV.validation(s, r) for s in (propre, docs[3]["segs"], docs[0]["segs"])
                            for r in ({}, {"reviseur_validation": "strict"}, {"reviseur_validation": "aucune"}, {"reviseur_seuil_minimum": 0.9})],
            "a_relire": RV.a_relire(docs), "compression": compression, "nommage": nommage,
            "seances": [RV.seance_depuis_sources(note, d, "2026-12-02") for d in (20, 60, 90)]}


def creneaux_croise():
    """Le calendrier de révisions EXISTANT de l'élève fictif : remplissage, contrôle avancé, note basse, créneau qui saute."""
    import copy
    from projets.revisions.planification import creneaux as C
    base = Path(__file__).resolve().parents[3] / "demo/projets/revisions/donnees/eleve"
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
    from projets.revisions.cours_visuel import cours_visuel as V
    base = Path(__file__).resolve().parents[3] / "demo/projets/revisions/donnees/eleve/cours"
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
    from projets.revisions.planification import creneaux as C
    from projets.revisions.progression import progression as P
    base = Path(__file__).resolve().parents[3] / "demo/projets/revisions/donnees/eleve"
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


def predictions_croise():
    """Prédiction des contrôles : frises, habitudes, séances préparées, vérification, Brier, apprentissage."""
    from projets.revisions.planification.prediction import moteur as P
    d = json.loads((Path(__file__).resolve().parents[3] / "demo/projets/revisions/donnees/eleve/predictions.json").read_text(encoding="utf-8"))
    res = {}
    for jour in ("2026-11-30", "2026-12-07", "2026-10-01"):
        pr, v = P.predire_tout(d, jour), P.verite_semaines(d, jour)
        appr = P.apprendre({}, pr, v)
        res[jour] = {"predictions": pr, "verite": v, "brier": P.brier(pr, v), "reference": P.brier_reference(v), "verifier": P.verifier(pr, v),
                     "seances": P.seances_a_preparer(pr, jour), "apprises": appr, "apres": P.predire_tout(d, jour, appr),
                     "sans_rythme": P.brier(P.predire_tout(d, jour, r={"poids_rythme": 0}), v)}
    res["mediane"] = [P.mediane(x) for x in ([], [3], [4, 1], [5, 1, 3], [2, 2, 9, 1])]
    return res


def ecrire():
    FICHIER.write_text(json.dumps(calculer(), ensure_ascii=False), encoding="utf-8")
    print("Écrit : projets/revisions/tests/attendus_croises.json")


if __name__ == "__main__":
    ecrire()
