"""
Surveillant de coffre (marche A1) : toute note modifiée est réindexée automatiquement.

Méthode simple et portable (Mac et Windows, rien à installer) : toutes les N secondes,
il compare la date de modification et la taille de chaque fichier .md avec la fois
précédente. Si quelque chose a changé (note ajoutée, modifiée, supprimée ou renommée),
il demande au lecteur de coffre de réindexer CES fichiers seulement.

    s = Surveillant("Mon projet")
    s.verifier()          # un passage (renvoie le bilan, ou None si rien n'a changé)
    s.boucle()            # tourne jusqu'à Ctrl + C (python3 jarvis.py coffre surveiller …)
    s.demarrer()          # dans un fil d'exécution à part (utilisé par le serveur MCP)
"""

import sqlite3
import threading
import time

from noyau import coffre, projets, reglages


class Surveillant:

    def __init__(self, projet, racine=None, intervalle=None, modele=None):
        self.projet, self.racine, self.modele = projet, racine, modele
        self.intervalle = float(intervalle or reglages.lire_nombre("surveillance_secondes", 2))
        self.chemin = projets.chemin_coffre(projet, racine)
        if self.chemin is None:
            raise ValueError(f"Le projet {projet!r} n'est pas branché sur un coffre.")
        self._etat = None
        self._arret = threading.Event()
        self._verrou = threading.Lock()

    def _photo(self):
        photo = {}
        for rel in coffre.fichiers_du_coffre(self.chemin):
            try:
                st = (self.chemin / rel).stat()
            except FileNotFoundError:
                continue
            photo[rel] = (st.st_mtime_ns, st.st_size)
        return photo

    def verifier(self):
        """Un passage. Premier passage : synchronisation complète. Ensuite : seulement les changements."""
        with self._verrou:
            photo = self._photo()
            if self._etat is None:
                self._etat = photo
                return coffre.synchroniser(self.projet, self.racine, modele=self.modele)
            changes = sorted({r for r in photo if self._etat.get(r) != photo[r]}
                             | {r for r in self._etat if r not in photo})
            self._etat = photo
            if not changes:
                return None
            return coffre.synchroniser(self.projet, self.racine, chemins=changes, modele=self.modele)

    def boucle(self, afficher=print):
        if afficher:
            afficher(f"Surveillance du coffre « {self.projet} » toutes les {self.intervalle:g} s (Ctrl + C pour arrêter).")
        while not self._arret.is_set():
            try:
                bilan = self.verifier()
            except (OSError, ValueError, sqlite3.Error) as e:
                # Fichier en cours d'écriture, disque débranché… : on réessaie au tour suivant.
                self._etat = None if isinstance(e, sqlite3.Error) else self._etat
                if afficher:
                    afficher(f"  lecture impossible pour l'instant ({type(e).__name__}) : nouvel essai bientôt.")
                bilan = None
            if bilan and afficher:
                afficher(f"  réindexé : {bilan['ajoutees']} ajoutée(s), {bilan['modifiees']} modifiée(s), "
                         f"{bilan['supprimees']} retirée(s)")
            self._arret.wait(self.intervalle)

    def demarrer(self):
        fil = threading.Thread(target=self.boucle, kwargs={"afficher": None}, daemon=True)
        fil.start()
        return fil

    def arreter(self):
        self._arret.set()
