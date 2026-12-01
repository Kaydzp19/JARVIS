"""
Mesures V5 du projet Révisions, sur les données FICTIVES à vérité connue (déterministes, sans horodatage) :
    python3 projets/revisions/outils/mesures_v5.py   →   demo/projets/revisions/donnees/mesures_v5.json

- transcription : erreurs, erreurs SILENCIEUSES (les pires), passages « à vérifier », par document (réglages par défaut,
  sans accord « modèle plus fort ») ;
- couverture : chaque segment repris dans la note du chapitre ou listé « non intégré » ;
- compression : ce qui serait compressé, et les protections (jamais avec un passage à vérifier, jamais un PDF par défaut) ;
- prédiction des contrôles : score de Brier contre une prédiction naïve, justes, fausses alertes, manques ;
- non-fuite : aucune note, moyenne ou appréciation dans les événements d'agenda, les lignes de séances préparées et la
  note de chapitre.
Les données ont été écrites pour la démo : ces chiffres montrent que le moteur fait ce qu'il doit sur des cas connus,
pas sa justesse sur tes vrais cours (mesure réelle sur le PC : projets/revisions/docs/JOUR1_REVISIONS.md).
"""

import json
import sys
from pathlib import Path

RACINE = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(RACINE))
DEMO = RACINE / "demo" / "projets" / "revisions" / "donnees"
SORTIE = DEMO / "mesures_v5.json"
NOMS = ["cours-photosynthese.pdf", "cours-photosynthese-enregistrement.m4a", "capture-schema-chloroplaste.png", "photo-cahier-p1.jpg"]
MARQUEURS = ["13/20", "11,5", "moyenne", "appréciation", "/20"]


def calculer():
    from projets.revisions.planification import creneaux as C
    from projets.revisions.planification.prediction import moteur as P
    from projets.revisions.reviseur import depot_moteur as DM
    from projets.revisions.reviseur import reviseur as RV
    lire = lambda f: json.loads((DEMO / f).read_text(encoding="utf-8"))  # noqa: E731
    dico, docs, autres, transcription = lire("depot/dictionnaire_exemple.json"), [], [], {}
    for n in NOMS:
        doc = lire(f"depot/{n}.json")
        lec = DM.lire_document(doc, DM.contexte_lecture(doc, ["La photosynthèse"], autres, dico), {}, False, False)
        autres.append(DM.texte_lu(lec))
        m = DM.mesure_lecture(lec)
        transcription[n] = {k: m[k] for k in ("mots", "erreurs", "silencieuses", "incertains")}
        docs.append({"nom": doc["nom"], "segs": DM.transcrire(doc, lec)})
    mots = sum(x["mots"] for x in transcription.values())
    note = RV.restructurer_chapitre("Biologie", "La photosynthèse", docs)
    cov = RV.couverture_chapitre(docs, note)

    file = [RV.entree(f"page/{n}", chr(97 + i) * 64, "page", "2026-11-01T18:00") for i, n in enumerate(NOMS)]
    for d, e in zip(docs, file):
        v = RV.validation(d["segs"])
        file = RV.passer(file, e["id"], "traite" if v["statut"] == "validée" else "a_relire", "2026-11-02T01:00", a_verifier=v["mesure"]["a_verifier"])
    plan = RV.plan_compression(file, "2026-12-15T03:00")
    compression = {"documents": len(file), "a_compresser": [x["nom"] for x in plan if x["etat"] == "a_compresser"],
                   "jamais_avec_passage_a_verifier": not any(x["nom"] == "photo-cahier-p1.jpg" for x in plan),
                   "pdf_exclus_par_defaut": not any(x["nom"].endswith(".pdf") for x in plan)}

    dp = lire("eleve/predictions.json")
    pr, v = P.predire_tout(dp), P.verite_semaines(dp)
    ver = P.verifier(pr, v)
    prediction = {"brier": P.brier(pr, v), "brier_naif": P.brier_reference(v), "justes": sum(x["justes"] for x in ver),
                  "fausses_alertes": sum(x["fausses_alertes"] for x in ver), "manques": sum(x["manques"] for x in ver)}

    pronote, agenda, profils = lire("eleve/pronote.json"), lire("eleve/agenda.json"), lire("eleve/profils.json")["profils"]
    hist = lire("eleve/historique.json")["seances"]
    noms = {c["id"]: c["nom"] for c in agenda["calendriers"]}
    ev = [dict(e, calendrier_nom=noms[e["calendrier"]]) for e in agenda["evenements"]]
    t = "2026-11-30T07:00"
    plan_c = C.remplir(C.creneaux_revision(ev, "Révisions", t), C.besoins(pronote, profils, hist, t[:10]), profils, pronote, t)
    cal = [e for e in ev if e["calendrier_nom"] == "Révisions"]
    ops = C.operations(plan_c["affectations"], cal, {}, "Révisions")["operations"]
    textes = [json.dumps(o, ensure_ascii=False) for o in ops] + [s["ligne"] for s in P.seances_a_preparer(pr, dp["aujourd_hui"])] + [RV.md_chapitre(note)]
    fuites = sorted({m for x in textes for m in MARQUEURS if m in x})
    return {"avertissement": "Mesures sur données FICTIVES (vérité connue) ; la vraie mesure se fait sur le PC.",
            "transcription": {"documents": transcription, "taux_erreur": round(sum(x["erreurs"] for x in transcription.values()) / mots, 4),
                              "silencieuses": sum(x["silencieuses"] for x in transcription.values()),
                              "a_verifier": sum(x["incertains"] for x in transcription.values())},
            "couverture": {"chapitre": cov["taux"], "segments": cov["segments"], "manquants": cov["manquants"]},
            "compression": compression, "prediction": prediction,
            "non_fuite": {"textes_verifies": len(textes), "marqueurs_trouves": fuites}}


if __name__ == "__main__":
    SORTIE.write_text(json.dumps(calculer(), ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(json.dumps(calculer(), ensure_ascii=False, indent=1))
