"""
Génère le PROFIL D'ÉLÈVE ENTIÈREMENT INVENTÉ de la démo V3 (aucune ressemblance voulue avec une personne réelle) :
    python3 projets/revisions/demo/generer_eleve_fictif.py  →  demo/projets/revisions/donnees/eleve/{pronote,agenda,profils}.json

- 8 matières, notes de septembre à fin novembre 2026 (tendances différentes), 5 contrôles à venir ;
- un emploi du temps de lycée, un agenda chargé (cours, sport, famille) ;
- le calendrier « Révisions » DE L'ÉLÈVE, déjà rempli de créneaux (titres d'origine « Révisions » / « Travail perso »),
  que JARVIS remplit sans jamais en créer ni en supprimer.
Déterministe (aucun hasard) : relancer donne exactement les mêmes fichiers.
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))
from noyau.regions.dates import iso_jour, jour_num, jour_semaine  # noqa: E402

SORTIE = Path(__file__).resolve().parents[3] / "demo" / "projets" / "revisions" / "donnees" / "eleve"
AVERTISSEMENT = "Élève FICTIF : nom, notes, agenda et cours entièrement inventés pour la démo (aucune donnée réelle)."

# code Pronote, nom affiché, moyenne visée, pente (points par mois), chapitres (du plus ancien au plus récent)
MATIERES = [
    ("MATHEMATIQUES", "Mathématiques", 9.6, -0.4, ["Suites numériques", "Second degré", "Dérivation", "Probabilités conditionnelles"]),
    ("PHYSIQUE-CHIMIE", "Physique-chimie", 11.4, 0.3, ["Mouvement et vitesse", "Forces", "Énergie mécanique"]),
    ("SVT", "SVT", 14.1, 0.2, ["La cellule", "Photosynthèse", "Génétique"]),
    ("FRANCAIS", "Français", 12.0, 0.5, ["Le roman au XIXe siècle", "La poésie romantique", "L'argumentation"]),
    ("HISTOIRE-GEOGRAPHIE", "Histoire-Géographie", 15.2, 0.0, ["La Révolution française", "L'Europe au XIXe siècle", "Les mobilités"]),
    ("ANGLAIS LV1", "Anglais", 13.4, 0.1, ["Present perfect", "Reported speech", "The American Dream"]),
    ("ESPAGNOL LV2", "Espagnol", 10.3, -0.3, ["El pretérito indefinido", "La ciudad", "Ser y estar"]),
    ("NUMERIQUE SC.INFORM.", "NSI", 16.0, 0.2, ["Représentation des données", "Algorithmes de tri", "Réseaux"]),
]
COEF = {"MATHEMATIQUES": 4, "PHYSIQUE-CHIMIE": 3, "SVT": 3, "FRANCAIS": 4, "HISTOIRE-GEOGRAPHIE": 3, "ANGLAIS LV1": 2, "ESPAGNOL LV2": 2,
        "NUMERIQUE SC.INFORM.": 3}
DATES_NOTES = ["2026-09-18", "2026-10-02", "2026-10-16", "2026-11-06", "2026-11-20", "2026-11-27"]
CONTROLES = [  # matière, date, libellé, chapitres
    ("ESPAGNOL LV2", "2026-12-03", "Contrôle écrit", ["El pretérito indefinido"]),
    ("MATHEMATIQUES", "2026-12-04", "Devoir surveillé n°3", ["Second degré", "Dérivation"]),
    ("PHYSIQUE-CHIMIE", "2026-12-07", "Interrogation", ["Mouvement et vitesse", "Forces"]),
    ("FRANCAIS", "2026-12-10", "Dissertation", ["Le roman au XIXe siècle"]),
    ("SVT", "2026-12-11", "Contrôle", ["Photosynthèse"]),
]
EDT = [  # jour (0 = lundi), début, fin, matière
    (0, "08:00", "10:00", "MATHEMATIQUES"), (0, "10:15", "12:15", "FRANCAIS"), (0, "13:30", "15:30", "PHYSIQUE-CHIMIE"), (0, "15:45", "16:45", "ANGLAIS LV1"),
    (1, "08:00", "10:00", "HISTOIRE-GEOGRAPHIE"), (1, "10:15", "12:15", "SVT"), (1, "13:30", "15:30", "NUMERIQUE SC.INFORM."), (1, "15:45", "16:45", "ESPAGNOL LV2"),
    (2, "08:00", "10:00", "MATHEMATIQUES"), (2, "10:15", "12:15", "ANGLAIS LV1"),
    (3, "08:00", "10:00", "FRANCAIS"), (3, "10:15", "12:15", "PHYSIQUE-CHIMIE"), (3, "13:30", "15:30", "SVT"), (3, "15:45", "16:45", "ESPAGNOL LV2"),
    (4, "08:00", "10:00", "NUMERIQUE SC.INFORM."), (4, "10:15", "12:15", "MATHEMATIQUES"), (4, "13:30", "15:30", "HISTOIRE-GEOGRAPHIE"), (4, "15:45", "16:45", "FRANCAIS"),
]
DEBUT, JOURS = "2026-11-30", 14


def notes():
    res = []
    for code, _, moy, pente, chap in MATIERES:
        for i, d in enumerate(DATES_NOTES):
            mois = (jour_num(d) - jour_num(DATES_NOTES[0])) / 30
            ecart = (((i * 3 + len(code)) % 7) - 3) * 0.7                # variations régulières, sans hasard
            n = max(2.0, min(19.5, round((moy + pente * (mois - 1.2) + ecart) * 2) / 2))
            res.append({"matiere": code, "date": d, "note": n, "sur": 20, "coefficient": 1 if i % 3 else 2,
                        "moyenne_classe": round(moy - 0.5 + (i % 3) * 0.4, 1), "min": max(1, n - 7), "max": min(20, n + 4),
                        "chapitre": chap[min(i * len(chap) // len(DATES_NOTES), len(chap) - 1)]})
    return res


def pronote():
    return {
        "avertissement": AVERTISSEMENT, "eleve": "Sacha Exemple (fictif)", "classe": "1re 3 (fictive)", "semaine": DEBUT,
        "matieres": [m[0] for m in MATIERES],
        "noms_matieres": {m[0]: m[1] for m in MATIERES},
        "coefficients": COEF,
        "chapitres": {m[1]: m[4] for m in MATIERES},
        "edt": [{"jour": j, "debut": a, "fin": b, "matiere": m, "salle": f"B{10 + i}", "prof": "Prof. fictif", "statut": None}
                for i, (j, a, b, m) in enumerate(EDT)],
        "evaluations": [{"id": f"ev{i + 1}", "matiere": m, "date": d, "coefficient": 2, "libelle": l, "type": l, "chapitres": c}
                        for i, (m, d, l, c) in enumerate(CONTROLES)],
        "devoirs": [{"id": "d1", "matiere": "MATHEMATIQUES", "pour_le": "2026-12-02", "description": "Exercices sur le second degré", "fait": False},
                    {"id": "d2", "matiere": "ANGLAIS LV1", "pour_le": "2026-12-01", "description": "Apprendre le vocabulaire de l'unité 3", "fait": False}],
        "notes": notes(),
        "appreciations": {}, "contenu_cours": [], "pieces_jointes": [], "absences": [], "informations": [],
    }


def evenement(uid, cal, jour, debut, fin, titre, notes_=""):
    return {"uid": uid, "calendrier": cal, "debut": f"{jour}T{debut}", "fin": f"{jour}T{fin}", "titre": titre, "notes": notes_,
            "disponibilite": "occupé", "journee": False}


def agenda():
    cals = [{"id": "cal-cours", "nom": "Lycée", "dedie": False}, {"id": "cal-sport", "nom": "Sport", "dedie": False},
            {"id": "cal-fam", "nom": "Famille", "dedie": False}, {"id": "cal-mes-revisions", "nom": "Révisions", "dedie": False}]
    ev, k = [], 0
    for n in range(jour_num(DEBUT), jour_num(DEBUT) + JOURS):
        j, js = iso_jour(n), jour_semaine(n)
        for (jj, a, b, m) in EDT:
            if jj == js:
                ev.append(evenement(f"cours-{j}-{a}", "cal-cours", j, a, b, dict((x[0], x[1]) for x in MATIERES)[m]))
        if js in (0, 2):
            ev.append(evenement(f"sport-{j}", "cal-sport", j, "18:30", "20:00", "Entraînement de basket"))
        if js == 5:
            ev.append(evenement(f"match-{j}", "cal-sport", j, "10:00", "12:00", "Match"))
        if js == 4:
            ev.append(evenement(f"fam-{j}", "cal-fam", j, "19:30", "22:00", "Dîner chez les grands-parents"))
        if js == 6:
            ev.append(evenement(f"fam-{j}", "cal-fam", j, "12:00", "14:30", "Déjeuner en famille"))
        # le calendrier « Révisions » de l'élève : des créneaux déjà posés (titres d'origine neutres)
        creneaux = {0: [("17:15", "18:15")], 1: [("17:15", "18:15")], 2: [("14:00", "15:00"), ("16:00", "17:00")], 3: [("17:15", "18:15")],
                    4: [("17:15", "18:15")], 5: [("14:00", "15:30"), ("16:00", "17:30")], 6: [("10:00", "11:30"), ("15:00", "16:30")]}[js]
        for a, b in creneaux:
            k += 1
            ev.append(evenement(f"rev-{k:02d}", "cal-mes-revisions", j, a, b, "Travail perso" if js < 5 else "Révisions",
                                "Créneau posé par moi." if k % 3 == 0 else ""))
    return {"avertissement": AVERTISSEMENT, "calendriers": cals, "evenements": ev}


def profils():
    """Profils de départ par matière (réglables dans l'interface) : poids, séances par semaine, durée, difficulté ressentie."""
    return {"avertissement": AVERTISSEMENT, "coefficients_actifs": False, "profils": {
        m[1]: {"poids": 1.0, "seances_semaine": 2, "duree": 45, "difficulte": "moyenne"} for m in MATIERES}}


def historique():
    """Séances passées (octobre-novembre) : ressenti, quiz, parfois une copie corrigée ou une répétition réussie."""
    res, ressentis = [], ["difficile", "correct", "facile"]
    for k, (code, nom, moy, pente, chap) in enumerate(MATIERES):
        for i, c in enumerate(chap[:-1]):                                   # le dernier chapitre n'a jamais été révisé
            for j in range(2 if moy < 12 else 1):
                n = jour_num("2026-10-05") + (k * 5 + i * 9 + j * 13) % 52
                niveau = min(2, max(0, int((moy - 8) / 3) + j))
                h = {"matiere": nom, "chapitre": c, "date": iso_jour(n), "fait": True, "ressenti": ressentis[niveau],
                     "quiz": [min(5, 1 + niveau * 2 - (i % 2)), 5]}
                if (k + i + j) % 4 == 0:
                    h["copie_sur_20"] = max(4, min(19, round(moy + (j * 2) - 1)))
                if j and niveau:
                    h["repetition"] = niveau + 1
                res.append(h)
    return {"avertissement": AVERTISSEMENT, "seances": sorted(res, key=lambda x: (x["date"], x["matiere"], x["chapitre"]))}


if __name__ == "__main__":
    SORTIE.mkdir(parents=True, exist_ok=True)
    for nom, f in (("pronote", pronote), ("agenda", agenda), ("profils", profils), ("historique", historique)):
        (SORTIE / f"{nom}.json").write_text(json.dumps(f(), ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print("Écrit :", ", ".join(sorted(p.name for p in SORTIE.glob("*.json"))))
