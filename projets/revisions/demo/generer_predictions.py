"""
Données FICTIVES à VÉRITÉ CONNUE pour la prédiction des contrôles (décision 27) :
    python3 projets/revisions/demo/generer_predictions.py  →  demo/projets/revisions/donnees/eleve/predictions.json

Pour 4 matières : les chapitres (début, fin, fin prévue pour celui en cours), les « appuis » du prof relevés dans les
cours enregistrés (« ça tombera », « à savoir »), les contrôles passés (dates et chapitres), les annonces Pronote, et la
VÉRITÉ : les contrôles réels des 4 semaines suivantes (servent à mesurer la prédiction, jamais à la calculer).
Chaque matière illustre une habitude de prof différente.
"""

import json
from pathlib import Path

SORTIE = Path(__file__).resolve().parents[3] / "demo" / "projets" / "revisions" / "donnees" / "eleve" / "predictions.json"
AUJOURDHUI = "2026-11-30"

MATIERES = {
    # Contrôle quelques jours après chaque fin de chapitre ; le DS n°3 est déjà annoncé sur Pronote.
    "Mathématiques": {
        "chapitres": [{"nom": "Suites numériques", "debut": "2026-09-01", "fin": "2026-09-25"},
                      {"nom": "Second degré", "debut": "2026-09-28", "fin": "2026-10-16"},
                      {"nom": "Dérivation", "debut": "2026-11-02", "fin": "2026-11-27"},
                      {"nom": "Probabilités conditionnelles", "debut": "2026-11-30", "fin_prevue": "2026-12-18"}],
        "controles": [{"date": "2026-10-01", "chapitres": ["Suites numériques"]}, {"date": "2026-10-22", "chapitres": ["Second degré"]}],
        "annonces": [{"date": "2026-12-04", "libelle": "Devoir surveillé n°3"}],
        "appuis": {"Dérivation": 2, "Probabilités conditionnelles": 1},
        "verite": ["2026-12-04", "2026-12-23"],
    },
    # Contrôle toutes les 3 semaines, quel que soit le chapitre (le rythme compte, pas la fin de chapitre).
    "SVT": {
        "chapitres": [{"nom": "La cellule", "debut": "2026-09-01", "fin": "2026-10-09"},
                      {"nom": "Photosynthèse", "debut": "2026-10-12", "fin": "2026-11-27"},
                      {"nom": "Génétique", "debut": "2026-11-30", "fin_prevue": "2027-01-29"}],
        "controles": [{"date": "2026-09-22", "chapitres": ["La cellule"]}, {"date": "2026-10-13", "chapitres": ["La cellule"]},
                      {"date": "2026-11-03", "chapitres": ["Photosynthèse"]}, {"date": "2026-11-24", "chapitres": ["Photosynthèse"]}],
        "annonces": [],
        "appuis": {"Photosynthèse": 1},
        "verite": ["2026-12-15"],
    },
    # Le prof annonce toujours ses contrôles : l'annonce Pronote suffit.
    "Espagnol": {
        "chapitres": [{"nom": "El presente", "debut": "2026-09-01", "fin": "2026-10-16"},
                      {"nom": "El pretérito indefinido", "debut": "2026-11-02", "fin_prevue": "2026-12-11"}],
        "controles": [{"date": "2026-10-15", "chapitres": ["El presente"]}],
        "annonces": [{"date": "2026-12-03", "libelle": "Contrôle écrit"}],
        "appuis": {"El pretérito indefinido": 3},
        "verite": ["2026-12-03"],
    },
    # Le prof insiste en cours (« ça tombera ») puis interroge peu après la fin du chapitre.
    "Histoire-Géographie": {
        "chapitres": [{"nom": "Les Lumières", "debut": "2026-09-01", "fin": "2026-09-25"},
                      {"nom": "La Révolution française", "debut": "2026-09-28", "fin": "2026-10-23"},
                      {"nom": "L'Empire", "debut": "2026-11-02", "fin_prevue": "2026-12-04"}],
        "controles": [{"date": "2026-09-30", "chapitres": ["Les Lumières"]}, {"date": "2026-10-28", "chapitres": ["La Révolution française"]}],
        "annonces": [],
        "appuis": {"Les Lumières": 3, "La Révolution française": 2, "L'Empire": 3},
        "verite": ["2026-12-09"],
    },
}


def donnees():
    return {"avertissement": "Données entièrement FICTIVES, générées par projets/revisions/demo/generer_predictions.py.",
            "aujourd_hui": AUJOURDHUI, "matieres": MATIERES}


if __name__ == "__main__":
    SORTIE.parent.mkdir(parents=True, exist_ok=True)
    SORTIE.write_text(json.dumps(donnees(), ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print("Écrit :", SORTIE.name)
