"""Module « messagerie » : nouveaux mails triés localement ; la notification ne contient que des nombres."""

import json
import os

from modules.messagerie.source import MailFactice, MailIMAP, trier


def recevoir(evenement, donnees, contexte):
    if evenement != "mail_lire":
        return None
    from noyau import reglages
    etat_f = contexte.dossier / "etat.json"
    etat = json.loads(etat_f.read_text(encoding="utf-8")) if etat_f.is_file() else {"uid": 0}
    src = MailIMAP() if contexte.mode == "REEL" else MailFactice()
    mails = src.nouveaux(etat["uid"])
    imp = [x.strip() for x in str(reglages.lire("mail_expediteurs_importants", "")).split(",") if x.strip()]
    tri = trier(mails, imp)
    if mails:
        etat["uid"] = max(m["uid"] for m in mails)
    tmp = contexte.dossier / ".tri.json.tmp"
    tmp.write_text(json.dumps(tri, ensure_ascii=False, indent=1), encoding="utf-8")
    os.replace(tmp, contexte.dossier / "tri.json")
    etat_f.write_text(json.dumps(etat), encoding="utf-8")
    return {k: len(v) for k, v in tri.items()}            # des nombres seulement
