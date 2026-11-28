"""
Démonstration de la marche A1 : un coffre Obsidian FICTIF interrogé par le corps calleux (MCP).

    python3 exemples/demo_coffre.py
    python3 exemples/demo_coffre.py --question "Combien coûte une boisson ?"

1. copie le coffre fictif exemples/coffre_demo dans un dossier TEMPORAIRE (tes vraies notes
   et ~/.jarvis ne sont jamais touchés ; tout est effacé à la fin) ;
2. le branche et le lit : notes -> neurones, liens [[…]] -> synapses (poids 0,1) ;
3. pose la question par le vrai serveur MCP (comme le ferait Claude) avec trace=true ;
4. affiche la trace : neurones notés, synapses traversées, notes retenues (jamais le contenu).
"""

import argparse
import shutil
import sys
import tempfile
from pathlib import Path

RACINE_DEPOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RACINE_DEPOT))

from jarvis import afficher_trace  # noqa: E402
from noyau import coffre  # noqa: E402
from noyau.client_mcp import ClientMCP  # noqa: E402

PROJET = "Café des Lilas"


def main(argv=None):
    p = argparse.ArgumentParser(description="Démonstration : coffre fictif + corps calleux (MCP).")
    p.add_argument("--question", default="Quels prix pour les boissons du café ?")
    args = p.parse_args(argv)
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        copie, donnees = tmp / "coffre", tmp / "donnees"
        shutil.copytree(RACINE_DEPOT / "exemples" / "coffre_demo", copie)
        coffre.brancher(PROJET, copie, racine=donnees)
        b = coffre.synchroniser(PROJET, donnees)
        print(f"Coffre fictif lu : {b['ajoutees']} neurones, {b['synapses_creees']} synapses de départ (0,1).")
        print("Question posée par le serveur MCP « corps calleux » (comme Claude) :\n")
        with ClientMCP(dossier=donnees) as c:
            r = c.appeler("se_souvenir", projet=PROJET, requete=args.question, limite=5, trace=True)
        afficher_trace(r["trace"])
        print(f"\n(Aucun contenu de note dans la trace. Données temporaires effacées.)")


if __name__ == "__main__":
    main()
