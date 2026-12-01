"""Écrit demo/projets/revisions/donnees/revisions/*.json depuis les sources FICTIVES (python3 projets/revisions/demo/revisions_demo/generer.py)."""

import json
import sys
from pathlib import Path

ICI = Path(__file__).resolve().parent
sys.path.insert(0, str(ICI))
import agenda  # noqa: E402
import coffre  # noqa: E402
import pronote  # noqa: E402

SORTIE = ICI.parents[3] / "demo" / "projets" / "revisions" / "donnees" / "revisions"


def note_chapitre(matiere, titre):
    """Une ancienne note de chapitre (déjà au format), courte : elle sert de cible de liens."""
    j, m = titre[:2], titre[5:7]
    return (f"---\ndate: {j}/{m}/2026\nmatiere: {matiere}\ntags: [revision]\nstatut: optimisé\n---\n\n# {titre}\n\n"
            f"Note de chapitre déjà présente (FICTIVE).\n")


def main():
    SORTIE.mkdir(parents=True, exist_ok=True)
    fichiers = []
    for matiere, titres in coffre.EXISTANTS.items():
        for t in titres:
            fichiers.append({"chemin": f"{matiere}/{t}.md", "texte": note_chapitre(matiere, t), "mtime": "2026-10-20T18:00"})
        for nom, texte in coffre.VRAC.get(matiere, {}).items():
            fichiers.append({"chemin": f"{matiere}/{nom}", "texte": texte + "\n", "mtime": "2026-11-26T19:00"})
    for chemin, texte in coffre.SOURCES.items():
        fichiers.append({"chemin": chemin, "texte": texte, "mtime": "2026-11-25T18:00"})
    for matiere, nom in coffre.MARQUEURS.items():
        fichiers.append({"chemin": f"{matiere}/{nom}", "marqueur_icloud": True, "texte": "", "mtime": "2026-11-27T08:00"})
    for matiere, (orig, copie) in coffre.CONFLITS.items():
        base = next(f for f in fichiers if f["chemin"] == f"{matiere}/{orig}")
        fichiers.append({"chemin": f"{matiere}/{copie}", "texte": base["texte"].replace("Analepse", "Analepse (retour en arrière)"),
                         "mtime": "2026-11-27T09:00"})
    (SORTIE / "coffre.json").write_text(json.dumps({"avertissement": "Coffre FICTIF.", "fichiers": fichiers},
                                                    ensure_ascii=False, indent=1), encoding="utf-8")
    p = {"avertissement": "Pronote FICTIF.", "semaine": pronote.SEMAINE, "matieres": pronote.MATIERES,
         "edt": [dict(zip(["jour", "debut", "fin", "matiere", "salle", "prof", "statut"], x)) for x in pronote.EDT],
         "evaluations": [dict(zip(["id", "matiere", "date", "coefficient", "libelle", "type", "chapitres"], x)) for x in pronote.EVALUATIONS],
         "devoirs": [dict(zip(["id", "matiere", "pour_le", "description", "fait"], x)) for x in pronote.DEVOIRS],
         "notes": [dict(zip(["matiere", "date", "note", "sur", "coefficient", "moyenne_classe", "min", "max"], x)) for x in pronote.NOTES],
         "appreciations": pronote.APPRECIATIONS,
         "contenu_cours": [dict(zip(["matiere", "date", "titre", "texte"], x)) for x in pronote.CONTENU_COURS],
         "pieces_jointes": [dict(zip(["matiere", "date", "nom", "texte"], x)) for x in pronote.PIECES_JOINTES],
         "absences": [dict(zip(["date", "debut", "fin", "motif"], x)) for x in pronote.ABSENCES],
         "informations": [dict(zip(["date", "texte"], x)) for x in pronote.INFORMATIONS]}
    (SORTIE / "pronote.json").write_text(json.dumps(p, ensure_ascii=False, indent=1), encoding="utf-8")
    a = {"avertissement": "Agenda FICTIF.", "calendriers": agenda.CALENDRIERS,
         "evenements": [dict(zip(["uid", "calendrier", "debut", "fin", "titre", "disponibilite", "journee"], x)) for x in agenda.EVENEMENTS]}
    (SORTIE / "agenda.json").write_text(json.dumps(a, ensure_ascii=False, indent=1), encoding="utf-8")
    racine = Path(__file__).resolve().parents[4]
    (SORTIE / "gabarit_seance.md").write_text((racine / "projets/revisions/gabarits/seance_revision.md").read_text(encoding="utf-8"), encoding="utf-8")
    import sys
    sys.path.insert(0, str(racine))
    from projets.revisions.atelier.atelier import COMPARAISON
    (SORTIE / "comparaison_notebooklm.json").write_text(json.dumps([{"critere": a_, "notebooklm": b_, "jarvis": c_} for a_, b_, c_ in COMPARAISON],
                                                                   ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{len(fichiers)} fichiers de coffre, {len(p['edt'])} cours, {len(p['evaluations'])} contrôles, {len(a['evenements'])} événements")


if __name__ == "__main__":
    main()
