"""
Première connexion à Pronote par QR code (sur TON ordinateur, dans l'environnement isolé pronotepy).

    python -m projets.revisions.pronote.connexion_qr chemin/vers/qr.json

qr.json : le contenu du QR code (clés login, jeton, url), lu par une appli de scan et collé dans un fichier.
Le code PIN (4 chiffres) est demandé sans s'afficher. Rien n'est affiché ni journalisé d'autre que « connecté ».
Supprime ensuite qr.json toi-même : le QR code ne sert qu'une fois et expire vite.
"""

import getpass
import json
import sys
from pathlib import Path


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    if not argv:
        print(__doc__)
        return 2
    qr = json.loads(Path(argv[0]).read_text(encoding="utf-8"))
    manquantes = [k for k in ("login", "jeton", "url") if k not in qr]
    if manquantes:
        print(f"Ce fichier ne ressemble pas à un QR code Pronote (il manque : {', '.join(manquantes)}).")
        return 1
    pin = getpass.getpass("Code PIN choisi dans Pronote (4 chiffres, ne s'affiche pas) : ").strip()
    from projets.revisions.pronote.reel import premiere_connexion_qr
    try:
        premiere_connexion_qr(qr, pin)
    except Exception as e:
        from noyau.coffre_secrets import nettoyer
        print("Connexion refusée :", nettoyer(e, [pin, qr.get("jeton")]))
        return 1
    print("Connecté. Identifiants enregistrés dans ~/.jarvis/secrets/pronote.json (droits restreints).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
