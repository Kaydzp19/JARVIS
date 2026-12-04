"""
Garde d'écriture et les 4 VERROUS (jamais modifiables, ni par l'utilisateur dans un fichier, ni par l'IA) :
supprimer définitivement, envoyer vers l'extérieur, déplacer de l'argent ou signer une transaction, modifier le système.
Ces 4 actions exigent TOUJOURS une confirmation de la personne, à chaque fois.
"""

from .schemas import erreur

VERROUS = ("supprimer_definitivement", "envoyer_exterieur", "argent", "systeme")
OUTILS_ECRITURE = ("ecrire_notes",)


def autoriser(action, acteur, confirmation=False):
    """(permis, erreur). acteur : « personne » ou « ia »."""
    if action in VERROUS:
        if acteur != "personne":
            return False, erreur("verrou_ia", action)
        if not confirmation:
            return False, erreur("confirmation", action)
    return True, None


def modifier_verrous(*_args, **_kwargs):
    """Les verrous ne se modifient pas : toujours refusé."""
    return False, erreur("verrou_fixe", "verrous")


def outils_permis(assistant, projet):
    """Outils réellement permis : jamais plus que ce que le projet permet (pas d'écriture si le projet l'interdit)."""
    outils = list(assistant.get("outils", []))
    if not projet or not projet.get("ecriture"):
        outils = [o for o in outils if o not in OUTILS_ECRITURE]
    return outils


def peut_ecrire(assistant, projet):
    return bool(projet and projet.get("ecriture")) and assistant.get("ecriture") == "ecrire_projet"


def proposition_ia(cfg_avant, cfg_apres, garde_active=True):
    """Une modification venue de l'IA passe par « À valider » si la garde d'écriture est active."""
    return "a_valider" if garde_active else "appliquer"
