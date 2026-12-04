"""Connecteur FICTIF « exemple-api » : modèle à copier pour brancher un vrai service.

En démo, il ne contacte JAMAIS le réseau : il renvoie des mesures fictives. Pour un vrai service, remplacer
_appeler_le_service() par l'appel réel (adresse dans connecteur.json → « reseau »), et lire la clé depuis le
coffre de l'ordinateur, jamais depuis un fichier du dépôt. Voir docs/CREER_UN_CONNECTEUR.md.
"""

MESURES_FICTIVES = [
    {"date": "2026-01-05", "valeur": 3},
    {"date": "2026-01-12", "valeur": 5},
    {"date": "2026-01-19", "valeur": 6},
]


def _appeler_le_service(cle):
    # Démo : aucune connexion. La clé n'est ni lue ni écrite ici.
    return [dict(m) for m in MESURES_FICTIVES]


def lire(contenu=None, reglages=None):
    """Renvoie des lignes {date, valeur}. « reglages » peut contenir « cle » (jamais exportée ni enregistrée en clair)."""
    return _appeler_le_service((reglages or {}).get("cle"))
