"""Faux agenda Apple (FICTIF) : un calendrier dédié aux révisions et deux autres calendriers, lus seulement."""

CALENDRIERS = [{"id": "cal-rev", "nom": "JARVIS Révisions", "dedie": True}, {"id": "cal-sport", "nom": "Sport", "dedie": False},
               {"id": "cal-fam", "nom": "Famille", "dedie": False}]
EVENEMENTS = [  # (uid, calendrier, début, fin, titre, disponibilité, journée entière)
    ("sport-1", "cal-sport", "2026-11-30T18:00", "2026-11-30T19:30", "Entraînement", "occupé", False),
    ("sport-2", "cal-sport", "2026-12-02T14:00", "2026-12-02T16:00", "Match", "occupé", False),
    ("sport-3", "cal-sport", "2026-12-03T18:00", "2026-12-03T19:30", "Entraînement", "occupé", False),
    ("fam-1", "cal-fam", "2026-12-05T12:00", "2026-12-05T15:00", "Repas de famille", "occupé", False),
    ("fam-2", "cal-fam", "2026-12-06T00:00", "2026-12-06T23:59", "Anniversaire", "occupé", True),
    ("fam-3", "cal-fam", "2026-12-01T19:00", "2026-12-01T20:00", "Appel (disponible)", "libre", False),
    ("rev-kayd", "cal-rev", "2026-12-02T17:00", "2026-12-02T18:00", "Révision perso", "occupé", False),
]
