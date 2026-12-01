"""Faux Pronote (FICTIF, déterministe) : 6 matières, une semaine d'emploi du temps, 3 contrôles, 2 mois de notes."""

SEMAINE = "2026-11-30"   # lundi de la semaine de démo
MATIERES = ["MATHEMATIQUES", "NUMERIQUE SC.INFORM.", "ENSEIGN.SCIENTIFIQUE", "ANGLAIS LV1", "HISTOIRE-GEOGRAPHIE", "FRANCAIS"]

EDT = [  # (jour 0=lundi, début, fin, matière, salle, prof fictif, statut)
    (0, "08:00", "10:00", "MATHEMATIQUES", "B12", "M. Martin", None), (0, "10:15", "12:15", "FRANCAIS", "A03", "Mme Leroy", None),
    (0, "13:30", "15:30", "ANGLAIS LV1", "C21", "Mme Brown", None),
    (1, "08:00", "10:00", "NUMERIQUE SC.INFORM.", "Info2", "M. Petit", None), (1, "10:15", "12:15", "HISTOIRE-GEOGRAPHIE", "A10", "M. Durand", None),
    (1, "13:30", "15:30", "ENSEIGN.SCIENTIFIQUE", "Labo1", "Mme Roux", None),
    (2, "08:00", "10:00", "MATHEMATIQUES", "B12", "M. Martin", None), (2, "10:15", "12:15", "ANGLAIS LV1", "C21", "Mme Brown", None),
    (3, "08:00", "10:00", "FRANCAIS", "A03", "Mme Leroy", None), (3, "10:15", "12:15", "NUMERIQUE SC.INFORM.", "Info2", "M. Petit", None),
    (3, "13:30", "15:30", "HISTOIRE-GEOGRAPHIE", "A10", "M. Durand", "annulé"),
    (4, "08:00", "10:00", "MATHEMATIQUES", "B12", "M. Martin", None), (4, "10:15", "12:15", "ENSEIGN.SCIENTIFIQUE", "Labo1", "Mme Roux", None),
    (4, "13:30", "16:30", "ANGLAIS LV1", "C21", "Mme Brown", None),
]
EVALUATIONS = [  # contrôles annoncés : (id, matière, date, coefficient, libellé, type d'épreuve ou None, chapitres)
    ("ev1", "MATHEMATIQUES", "2026-12-04", 2, "Devoir surveillé n°3", "devoir surveillé de 2 h", ["Second degré"]),
    ("ev2", "ANGLAIS LV1", "2026-12-03", 1, "Contrôle de grammaire", "compréhension écrite et grammaire", ["Present Perfect"]),
    ("ev3", "HISTOIRE-GEOGRAPHIE", "2026-12-09", 1, "Interrogation", None, ["La Révolution française"]),
]
DEVOIRS = [  # (id, matière, pour le, description, fait)
    ("d1", "MATHEMATIQUES", "2026-12-01", "Exercices 12 à 15 page 98 sur le second degré", False),
    ("d2", "NUMERIQUE SC.INFORM.", "2026-12-03", "Terminer le TP sur les listes", False),
    ("d3", "FRANCAIS", "2026-12-02", "Lire le chapitre 3 du roman étudié", True),
    ("d4", "ENSEIGN.SCIENTIFIQUE", "2026-12-04", "Fiche sur l'albédo", False),
]
# Notes sur 2 mois : (matière, date, note, sur, coef, moyenne de la classe, min, max)
NOTES = [
    ("MATHEMATIQUES", "2026-10-02", 13, 20, 1, 11.5, 4, 18), ("MATHEMATIQUES", "2026-10-23", 11, 20, 2, 11.8, 5, 19), ("MATHEMATIQUES", "2026-11-20", 9, 20, 2, 12.1, 3, 18),
    ("NUMERIQUE SC.INFORM.", "2026-10-09", 16, 20, 1, 13.0, 7, 19), ("NUMERIQUE SC.INFORM.", "2026-11-13", 15, 20, 1, 12.5, 6, 20),
    ("ENSEIGN.SCIENTIFIQUE", "2026-10-15", 12, 20, 1, 12.0, 6, 17), ("ENSEIGN.SCIENTIFIQUE", "2026-11-18", 13, 20, 1, 11.6, 5, 17),
    ("ANGLAIS LV1", "2026-10-06", 14, 20, 1, 12.4, 7, 18), ("ANGLAIS LV1", "2026-11-10", 11, 20, 1, 12.9, 6, 19),
    ("HISTOIRE-GEOGRAPHIE", "2026-10-12", 12, 20, 1, 11.0, 5, 16), ("HISTOIRE-GEOGRAPHIE", "2026-11-16", 12, 20, 1, 11.4, 4, 17),
    ("FRANCAIS", "2026-10-14", 10, 20, 1, 10.8, 4, 16), ("FRANCAIS", "2026-11-19", 12, 20, 1, 11.2, 5, 17),
]
APPRECIATIONS = {"MATHEMATIQUES": "Des efforts, à poursuivre.", "ANGLAIS LV1": "Participation correcte."}
CONTENU_COURS = [  # (matière, date, titre, texte)
    ("MATHEMATIQUES", "2026-11-24", "Second degré", "Discriminant et racines du trinôme ; forme canonique."),
    ("NUMERIQUE SC.INFORM.", "2026-11-25", "Listes et boucles", "Listes, indices, parcours avec for et range."),
    ("ENSEIGN.SCIENTIFIQUE", "2026-11-26", "Bilan radiatif", "Constante solaire, albédo, équilibre radiatif."),
    ("ANGLAIS LV1", "2026-11-23", "Present perfect", "Formation, since et for, marqueurs."),
    ("HISTOIRE-GEOGRAPHIE", "2026-11-20", "La Révolution", "1789, la Déclaration, la République."),
    ("FRANCAIS", "2026-11-21", "Le roman", "Narrateur, focalisations, temps du récit."),
]
PIECES_JOINTES = [  # (matière, date, nom, texte)
    ("MATHEMATIQUES", "2026-11-24", "fiche second degre.pdf", "Méthode : pour résoudre ax² + bx + c = 0, calculer d'abord Δ."),
    ("ENSEIGN.SCIENTIFIQUE", "2026-11-26", "doc albedo.pdf", "Albédo : la fraction de la puissance solaire réfléchie."),
    ("HISTOIRE-GEOGRAPHIE", "2026-11-27", "frise.pdf", "1789 : prise de la Bastille. 1792 : proclamation de la République."),
]
ABSENCES = [("2026-11-05", "08:00", "10:00", "justifiée")]
INFORMATIONS = [("2026-11-27", "Réunion parents-professeurs le 11 décembre.")]
