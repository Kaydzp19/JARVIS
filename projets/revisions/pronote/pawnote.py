"""
Source Pronote de SECOURS : le pont Pawnote (bibliothèque JavaScript) derrière la même interface.

    node projets/revisions/scripts/pronote/pont_pawnote.mjs lire_tout <du> <au>     → JSON au format « brut » commun

Le pont lit le jeton dans le gestionnaire d'identifiants via JARVIS (variable d'environnement passée au seul
processus Node, jamais écrite sur le disque ni dans un journal). Installation (sur le PC) :
    cd scripts/pronote && npm install pawnote
⚠ Non testé ici (pas de compte, pas de réseau) : à vérifier le jour 1 (JOUR1_RISQUES.md).
"""

import json
import os
import shutil
import subprocess
from pathlib import Path

from projets.revisions.pronote.source import PronoteInjoignable, SourcePronote
from noyau import coffre_secrets

PONT = Path(__file__).resolve().parent.parent / "scripts" / "pronote" / "pont_pawnote.mjs"


class PronotePawnote(SourcePronote):
    nom = "pawnote"

    def __init__(self, racine=None, executer=None):
        self.racine = racine
        self.executer = executer or self._node

    def _node(self, args, env):
        node = shutil.which("node")
        if not node:
            raise PronoteInjoignable("Node.js est introuvable : le plan B Pawnote a besoin de Node (pc/installer.ps1)")
        r = subprocess.run([node, str(PONT)] + args, capture_output=True, text=True, timeout=180, env=env)
        if r.returncode != 0:
            raise PronoteInjoignable(coffre_secrets.nettoyer(r.stderr.strip().splitlines()[-1] if r.stderr.strip() else "pont Pawnote en échec"))
        return r.stdout

    def lire_tout(self, du, au):
        creds = coffre_secrets.lire("pronote_pawnote", self.racine) or coffre_secrets.lire("pronote", self.racine)
        if not creds:
            raise PronoteInjoignable("pas d'identifiants Pronote (connexion par QR code d'abord)")
        env = dict(os.environ, JARVIS_PRONOTE=json.dumps(creds))
        sortie = self.executer(["lire_tout", str(du), str(au)], env)
        d = json.loads(sortie)
        if d.get("identifiants"):                       # Pawnote renvoie un nouveau jeton : on le range tout de suite
            coffre_secrets.ecrire("pronote_pawnote", d.pop("identifiants"), self.racine)
        return d

    def telecharger(self, piece):
        raise PronoteInjoignable("pièces jointes non prises en charge par le pont de secours (à brancher)")
