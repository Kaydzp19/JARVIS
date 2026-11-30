"""
Messagerie en LECTURE SEULE. SENSIBLE : tri 100 % local, jamais de contenu vers un service cloud, un journal ou le dépôt.

- MailFactice : demo/donnees/mails.json (FICTIF) ;
- MailIMAP    : iCloud Mail (imap.mail.me.com:993, TLS). Identifiant et MOT DE PASSE D'APPLICATION Apple dans le
                gestionnaire d'identifiants (clés « icloud_mail_identifiant », « icloud_mail_mot_de_passe ») ;
                autorisation unique (docs/AUTORISATIONS_UNIQUES.md). La boîte est ouverte en lecture seule
                (EXAMINE) et les messages sont lus avec BODY.PEEK : rien n'est marqué lu.
"""

import email
import email.header
import email.utils
import imaplib
import json
import re
from pathlib import Path

DEPOT = Path(__file__).resolve().parents[2]


def _decoder(v):
    out = []
    for morceau, enc in email.header.decode_header(v or ""):
        if isinstance(morceau, bytes):
            try:
                morceau = morceau.decode(enc or "utf-8", "replace")
            except LookupError:                                  # « unknown-8bit » : on tente l'UTF-8
                morceau = morceau.decode("utf-8", "replace")
        out.append(morceau)
    return "".join(out).strip()


class SourceMail:
    def nouveaux(self, depuis_uid=0):
        """[{uid, de, sujet, date, extrait}] des messages plus récents que depuis_uid."""
        raise NotImplementedError


class MailFactice(SourceMail):
    def __init__(self, fichier=None):
        self.fichier = Path(fichier or DEPOT / "demo/donnees/mails.json")

    def nouveaux(self, depuis_uid=0):
        return [m for m in json.loads(self.fichier.read_text(encoding="utf-8"))["mails"] if m["uid"] > depuis_uid]


class MailIMAP(SourceMail):
    """🔌 À vérifier le jour 1 avec le vrai compte (non testé ici, sans compte)."""
    HOTE, PORT = "imap.mail.me.com", 993

    def __init__(self, connexion=None):
        self.connexion = connexion or (lambda: imaplib.IMAP4_SSL(self.HOTE, self.PORT, timeout=30))

    def nouveaux(self, depuis_uid=0, maximum=50):
        from noyau import coffre_secrets
        ident, mdp = coffre_secrets.lire("icloud_mail_identifiant"), coffre_secrets.lire("icloud_mail_mot_de_passe")
        if not ident or not mdp:
            raise PermissionError("iCloud Mail non autorisé : mot de passe d'application à enregistrer (autorisation unique)")
        c = self.connexion()
        try:
            c.login(ident, mdp)
            c.select("INBOX", readonly=True)                                 # EXAMINE : lecture seule
            typ, d = c.uid("SEARCH", None, f"UID {int(depuis_uid) + 1}:*")
            uids = [int(u) for u in (d[0] or b"").split() if int(u) > depuis_uid][-maximum:]
            res = []
            for u in uids:
                typ, d = c.uid("FETCH", str(u), "(BODY.PEEK[HEADER.FIELDS (FROM SUBJECT DATE)] BODY.PEEK[TEXT]<0.600>)")
                brut = b"".join(x[1] for x in d if isinstance(x, tuple))
                m = email.message_from_bytes(brut)
                corps = brut.split(b"\r\n\r\n", 1)[-1].decode("utf-8", "replace")
                res.append({"uid": u, "de": _decoder(m.get("From")), "sujet": _decoder(m.get("Subject")),
                            "date": (email.utils.parsedate_to_datetime(m["Date"]).isoformat(timespec="minutes") if m.get("Date") else ""),
                            "extrait": " ".join(corps.split())[:300]})
            return res
        finally:
            try:
                c.logout()
            except Exception:
                pass


MOTS_IMPORTANTS = ("urgent", "convocation", "rendez-vous", "contrôle", "examen", "facture", "paiement", "sécurité", "code", "inscription")
MOTS_BRUIT = ("newsletter", "promo", "soldes", "%", "désinscri", "unsubscribe", "offre")


def trier(mails, expediteurs_importants=(), mots_importants=MOTS_IMPORTANTS):
    """Tri LOCAL : important / à voir / reste (aucun modèle cloud)."""
    res = {"important": [], "a_voir": [], "reste": []}
    for m in sorted(mails, key=lambda x: x["uid"]):
        texte = f"{m['sujet']} {m.get('extrait', '')}".lower()
        adresse = (re.findall(r"[\w.+-]+@[\w.-]+", m["de"].lower()) or [m["de"].lower()])[0]
        if any(e.lower() in adresse for e in expediteurs_importants if e) or any(w in texte for w in mots_importants):
            res["important"].append(m)
        elif any(w in texte for w in MOTS_BRUIT):
            res["reste"].append(m)
        else:
            res["a_voir"].append(m)
    return res
