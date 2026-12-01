"""
Le VRAI Pronote, en lecture seule, via pronotepy (https://github.com/bain3/pronotepy).

Jamais importé par la démo ni par les tests du dépôt (pronotepy n'est pas une dépendance de JARVIS) :
sur ton PC, il vit dans un environnement isolé (projets/revisions/scripts/windows/pronote/installer.ps1).

Connexion :
  1. la première fois, par QR code (Pronote › Mes données › Connexion mobile, code PIN à 4 chiffres) :
       python -m projets.revisions.pronote.connexion_qr      (voir projets/revisions/scripts/pronote/connexion_qr.md)
  2. ensuite par jeton (token_login) ; Pronote renvoie un NOUVEAU jeton à chaque connexion : il est
     ré-enregistré à chaque fois dans ~/.jarvis/secrets/pronote.json (droits 600). Jamais dans un journal.

Interdit, et absent de ce fichier : set_done, toute écriture, tout envoi de message.
"""

import uuid as _uuid
from datetime import date, datetime, timedelta

from projets.revisions.pronote import conversion as conv
from projets.revisions.pronote.source import PronoteInjoignable, SourcePronote
from noyau import coffre_secrets

NOM_SECRET = "pronote"


def _pronotepy():
    try:
        import pronotepy
    except ImportError as e:   # pragma: no cover - dépend de la machine
        raise PronoteInjoignable("pronotepy n'est pas installé dans cet environnement "
                                 "(projets/revisions/scripts/windows/pronote/installer.ps1)") from e
    return pronotepy


def premiere_connexion_qr(qr_json, pin, racine=None, nom_appareil="JARVIS"):
    """Connexion par QR code : enregistre les identifiants de connexion suivante, et rien d'autre."""
    pp = _pronotepy()
    ident = str(_uuid.uuid4())
    client = pp.Client.qrcode_login(qr_json, pin, ident, device_name=nom_appareil)
    if not client.logged_in:
        raise PronoteInjoignable("connexion par QR code refusée")
    coffre_secrets.ecrire(NOM_SECRET, client.export_credentials(), racine)
    return client


class PronoteReel(SourcePronote):
    nom = "pronote"

    def __init__(self, racine=None):
        self.racine = racine
        self._client = None
        self._pieces = {}
        self.aujourdhui = None          # la date de la synchro (sinon : aujourd'hui)

    def client(self):
        if self._client is not None:
            return self._client
        pp = _pronotepy()
        creds = coffre_secrets.lire(NOM_SECRET, self.racine)
        if not creds:
            raise PronoteInjoignable("pas encore connecté : fais la connexion par QR code (projets/revisions/scripts/pronote/connexion_qr.md)")
        try:
            c = pp.Client.token_login(creds["pronote_url"], creds["username"], creds["password"], creds["uuid"],
                                      client_identifier=creds.get("client_identifier"))
        except Exception as e:   # réseau, serveur, jeton expiré
            raise PronoteInjoignable(coffre_secrets.nettoyer(f"{type(e).__name__} : {e}", creds.values())) from e
        if not c.logged_in:
            raise PronoteInjoignable("connexion refusée (jeton expiré ? refais le QR code)")
        coffre_secrets.ecrire(NOM_SECRET, c.export_credentials(), self.racine)   # le nouveau jeton, à chaque connexion
        self._client = c
        return c

    def _lecons(self, du, au):
        return self.client().lessons(date.fromisoformat(du), date.fromisoformat(au))

    def _devoirs(self, du, au):
        return self.client().homework(date.fromisoformat(du), date.fromisoformat(au))

    def lire_matieres(self):
        return sorted({g["matiere"] for g in self.lire_notes()})

    def lire_emploi_du_temps(self, du, au):
        return [conv.lecon(l) for l in self._lecons(du, au)]

    def _auj(self):
        return self.aujourdhui or date.today().isoformat()

    def lire_devoirs(self, du=None, au=None):
        du = du or self._auj()
        au = au or (date.fromisoformat(self._auj()) + timedelta(days=21)).isoformat()
        return [conv.devoir(h) for h in self._devoirs(du, au)]

    def lire_evaluations(self, du=None, au=None):
        du = du or self._auj()
        au = au or (date.fromisoformat(self._auj()) + timedelta(days=21)).isoformat()
        debut = max(du, self._auj())
        return conv.evaluations(self._lecons(debut, au), self._devoirs(debut, au))

    def lire_notes(self):
        res, vus = [], set()
        for p in self.client().periods:
            for g in p.grades:
                n = conv.note(g)
                if n and n["id"] not in vus:
                    vus.add(n["id"])
                    res.append(n)
        return res

    def lire_contenu_cours(self, du=None, au=None):
        return [c for c in (conv.contenu(l) for l in self._lecons(du, au)) if c]

    def lire_pieces_jointes(self, du=None, au=None):
        res = []
        for l in self._lecons(du, au):
            c = getattr(l, "content", None)
            if c is not None:
                for f in c.files:
                    self._pieces[str(f.id)] = f
                res += conv.pieces(c, conv._jour(l.start), conv.matiere(l))
        for h in self._devoirs(du, au):
            for f in h.files:
                self._pieces[str(f.id)] = f
            res += conv.pieces(h, conv._jour(h.date), conv.matiere(h))
        return res

    def lire_informations(self):
        return [conv.information(i) for i in self.client().information_and_surveys()]

    def lire_absences(self):
        res, vus = [], set()
        for p in self.client().periods:
            for a in p.absences:
                if str(a.id) not in vus:
                    vus.add(str(a.id))
                    res.append(conv.absence(a))
        return res

    def telecharger(self, piece):
        f = self._pieces.get(str(piece["id"]))
        if f is None:
            raise PronoteInjoignable(f"pièce jointe introuvable : {piece['nom']}")
        return piece["nom"], f.data
