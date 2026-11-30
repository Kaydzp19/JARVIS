"""
Le NOTIFIEUR de JARVIS : une seule porte pour prévenir l'utilisateur, sur plusieurs canaux.

Canaux (chacun a une version FACTICE pour la démo et les tests) :
- CanalFactice : garde les messages en mémoire (tests, démo) ;
- CanalPWA     : file locale lue par l'application web installée sur l'iPhone (PWA) ; l'envoi « push » réel
                 (clés VAPID) se branche le jour 1 ;
- CanalNtfy    : un sujet ntfy (serveur public ou auto-hébergé). Le nom du sujet est traité comme un SECRET
                 (gestionnaire d'identifiants, clé « ntfy_sujet ») : qui le connaît peut lire les messages.

Niveaux : info (PWA seulement), a_voir (PWA + ntfy), urgent (tous les canaux, priorité haute).
Règles (testées dans modules/notifications/test_notifieur.py) :
- pendant le mode Sommeil, RIEN n'est envoyé : tout attend la sortie du mode Sommeil, puis part en UN résumé ;
- une information SENSIBLE (Pronote, mails, santé, agenda…) n'est jamais écrite dans la notification :
  seul « Nouvelle information à voir dans JARVIS » part ; le détail reste sur le PC ;
- si un canal tombe en panne, les autres prennent le relais, et une alerte de panne est gardée pour le diagnostic ;
- le journal note le niveau, le canal et le statut, jamais le contenu.
"""

import json
import os
import urllib.request
from datetime import datetime
from pathlib import Path

NIVEAUX = ("info", "a_voir", "urgent")
CANAUX_PAR_NIVEAU = {"info": ("pwa",), "a_voir": ("pwa", "ntfy"), "urgent": ("pwa", "ntfy", "factice")}
TEXTE_SENSIBLE = "Nouvelle information à voir dans JARVIS."
LONGUEUR_MAX = 180


class Canal:
    nom = "?"

    def envoyer(self, titre, texte, niveau):
        raise NotImplementedError


class CanalFactice(Canal):
    nom = "factice"

    def __init__(self, en_panne=False):
        self.recus, self.en_panne = [], en_panne

    def envoyer(self, titre, texte, niveau):
        if self.en_panne:
            raise OSError("canal factice en panne")
        self.recus.append({"titre": titre, "texte": texte, "niveau": niveau})


class CanalPWA(Canal):
    """File locale (~/.jarvis/notifications/pwa.jsonl) que l'interface sert à l'application installée."""
    nom = "pwa"

    def __init__(self, dossier):
        self.fichier = Path(dossier) / "pwa.jsonl"

    def envoyer(self, titre, texte, niveau):
        self.fichier.parent.mkdir(parents=True, exist_ok=True)
        with open(self.fichier, "a", encoding="utf-8") as f:
            f.write(json.dumps({"quand": datetime.now().isoformat(timespec="seconds"), "titre": titre, "texte": texte,
                                "niveau": niveau}, ensure_ascii=False) + "\n")


class CanalNtfy(Canal):
    nom = "ntfy"
    PRIORITES = {"info": "2", "a_voir": "3", "urgent": "5"}

    def __init__(self, serveur="https://ntfy.sh", sujet=None, ouvrir=urllib.request.urlopen):
        from noyau import coffre_secrets
        self.serveur, self.ouvrir = serveur.rstrip("/"), ouvrir
        self.sujet = sujet or coffre_secrets.lire("ntfy_sujet")

    def envoyer(self, titre, texte, niveau):
        if not self.sujet:
            raise OSError("sujet ntfy non configuré (autorisation unique)")
        req = urllib.request.Request(f"{self.serveur}/{self.sujet}", data=texte.encode("utf-8"), method="POST",
                                     headers={"Title": titre.encode("utf-8").decode("latin-1", "replace"),
                                              "Priority": self.PRIORITES[niveau], "Tags": "robot"})
        with self.ouvrir(req, timeout=10) as r:
            if getattr(r, "status", 200) >= 300:
                raise OSError(f"ntfy a répondu {r.status}")


class Notifieur:
    def __init__(self, canaux, dossier, en_sommeil=lambda: False, horloge=datetime.now):
        self.canaux = {c.nom: c for c in canaux}
        self.dossier = Path(dossier)
        self.dossier.mkdir(parents=True, exist_ok=True)
        self.en_sommeil, self.horloge = en_sommeil, horloge

    # --- fichiers locaux
    def _lire(self, nom, defaut):
        f = self.dossier / nom
        return json.loads(f.read_text(encoding="utf-8")) if f.is_file() else defaut

    def _ecrire(self, nom, valeur):
        tmp = self.dossier / f".{nom}.tmp"
        tmp.write_text(json.dumps(valeur, ensure_ascii=False, indent=1), encoding="utf-8")
        os.replace(tmp, self.dossier / nom)

    def _journal(self, niveau, canal, statut):
        with open(self.dossier / "journal.jsonl", "a", encoding="utf-8") as f:
            f.write(json.dumps({"quand": self.horloge().isoformat(timespec="seconds"), "niveau": niveau, "canal": canal,
                                "statut": statut}, ensure_ascii=False) + "\n")

    # --- envoi
    def notifier(self, titre, texte, niveau="info", sensible=False):
        if niveau not in NIVEAUX:
            raise ValueError(f"niveau inconnu : {niveau}")
        texte = TEXTE_SENSIBLE if sensible else " ".join(str(texte).split())[:LONGUEUR_MAX]
        titre = "JARVIS" if sensible else str(titre)[:60]
        if self.en_sommeil():
            attente = self._lire("attente.json", [])
            attente.append({"titre": titre, "texte": texte, "niveau": niveau})
            self._ecrire("attente.json", attente)
            self._journal(niveau, None, "en attente (mode Sommeil)")
            return {"statut": "en_attente"}
        return self._diffuser(titre, texte, niveau)

    def _diffuser(self, titre, texte, niveau):
        voulus = [n for n in CANAUX_PAR_NIVEAU[niveau] if n in self.canaux] or list(self.canaux)
        reussis, pannes = [], self._lire("pannes.json", {})
        for nom in voulus:
            try:
                self.canaux[nom].envoyer(titre, texte, niveau)
                reussis.append(nom)
                pannes.pop(nom, None)
                self._journal(niveau, nom, "envoyé")
            except Exception as e:                                  # un canal en panne ne bloque pas les autres
                pannes[nom] = {"depuis": pannes.get(nom, {}).get("depuis") or self.horloge().isoformat(timespec="seconds"),
                               "erreur": type(e).__name__}
                self._journal(niveau, nom, "panne")
        if not reussis:                                             # relais : n'importe quel autre canal
            for nom in [n for n in self.canaux if n not in voulus]:
                try:
                    self.canaux[nom].envoyer(titre, texte, niveau)
                    reussis.append(nom)
                    self._journal(niveau, nom, "envoyé (relais)")
                    break
                except Exception as e:
                    pannes[nom] = {"depuis": self.horloge().isoformat(timespec="seconds"), "erreur": type(e).__name__}
        self._ecrire("pannes.json", pannes)
        return {"statut": "envoye" if reussis else "echec", "canaux": reussis}

    def reveil(self):
        """À la sortie du mode Sommeil : tout ce qui attendait part en UN seul résumé."""
        attente = self._lire("attente.json", [])
        if not attente:
            return {"statut": "rien"}
        niveau = max((a["niveau"] for a in attente), key=NIVEAUX.index)
        lignes = [a["texte"] for a in attente]
        texte = f"{len(attente)} notification(s) pendant la nuit : " + " · ".join(dict.fromkeys(lignes))
        self._ecrire("attente.json", [])
        return self._diffuser("JARVIS · pendant la nuit", texte[:LONGUEUR_MAX * 2], niveau)

    def diagnostic(self):
        """Auto-diagnostic : les canaux en panne (pour le tableau de bord et l'alerte)."""
        pannes = self._lire("pannes.json", {})
        return {"ok": not pannes, "canaux": sorted(self.canaux), "pannes": pannes,
                "en_attente": len(self._lire("attente.json", []))}


def notifieur_par_defaut(dossier, mode="DEMO", en_sommeil=lambda: False):
    """DEMO : factice + PWA locale. REEL : PWA + ntfy (+ factice comme témoin)."""
    canaux = [CanalFactice(), CanalPWA(dossier)]
    if mode == "REEL":
        canaux.append(CanalNtfy())
    return Notifieur(canaux, dossier, en_sommeil)
