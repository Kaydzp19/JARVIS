"""
ROTATION des jetons du MCP distant (tâche hebdomadaire « JARVIS - rotation des jetons ») : chaque jeton de plus de
30 jours est remplacé. Le nouveau jeton va dans le gestionnaire d'identifiants (clé « mcp_jeton_<client> »), jamais
dans un fichier ni dans un journal ; une notification « à voir » rappelle de le recoller dans le connecteur.
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))


def tourner(gardien=None, ranger=None, notifier=None, jours=30):
    from interface.mcp_distant import Gardien
    from noyau import coffre_secrets
    g = gardien or Gardien()
    ranger = ranger or (lambda client, jeton: coffre_secrets.ecrire(f"mcp_jeton_{client}", jeton))
    faits = []
    for client in g.a_faire_tourner(jours):
        ranger(client, g.creer_jeton(client))
        faits.append(client)
        if notifier:
            notifier("JARVIS · jeton renouvelé", f"Nouveau jeton pour {client} : à recoller dans le connecteur (il est dans le gestionnaire d'identifiants de Windows).", "a_voir")
    return {"tournes": faits}


if __name__ == "__main__":
    from modules.notifications.notifieur import notifieur_par_defaut
    n = notifieur_par_defaut(Path.home() / ".jarvis" / "notifications", "REEL")
    print(json.dumps(tourner(notifier=n.notifier), ensure_ascii=False))
