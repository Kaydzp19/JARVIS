"""Petit programme séparé : lit Pronote pour JARVIS, en lecture seule.

Une demande JSON sur l'entrée, des lignes JSON sur la sortie :
  {"action": "lier", "qr": {...}, "pin": "1234", "appareil": "<uuid>"}
  {"action": "lire", "identifiants": {...}, "depuis": "2026-09-01", "jusqua": "2026-10-01", "pieces": "<dossier>", "connues": ["..."]}
Première ligne après une connexion : {"identifiants": ...}. Le jeton change à CHAQUE connexion : JARVIS le range aussitôt.
Aucune fonction d'envoi (message, devoir rendu, « fait ») n'est appelée ici.
"""
import datetime
import hashlib
import json
import os
import sys
from urllib.parse import urlparse

import pronotepy
import requests

TAILLE_MAX = 30_000_000
GENRES = {".pdf", ".docx", ".pptx", ".txt", ".png", ".jpg", ".jpeg"}


def dire(x):
    sys.stdout.write(json.dumps(x, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def adresse_sure(url):
    u = urlparse(url)
    if u.scheme != "https" or not u.hostname or u.username or u.password:
        raise ValueError("Adresse de Pronote refusée.")


def court(t, n=4000):
    return (t or "").strip()[:n]


def lire_cours(c, debut, fin):
    for l in c.lessons(debut, fin):
        if not l.subject:
            continue
        x = {"id": l.id, "matiere": l.subject.name, "debut": l.start.isoformat(), "fin": l.end.isoformat(), "salle": l.classroom, "controle": bool(l.test) and not l.canceled, "annule": bool(l.canceled), "change": bool(l.status) and not l.canceled}
        yield l, x


def pieces_de(contenu):
    """Les pièces jointes lisibles. Le nom sur le disque sera une empreinte : jamais celui du site."""
    for f in contenu.files or []:
        nom = court(f.name, 200)
        ext = os.path.splitext(nom)[1].lower()
        # f.id change à chaque connexion : le nom et la matière suffisent à reconnaître une pièce.
        if f.type != 1 or ext not in GENRES:
            continue
        yield nom, ext, f


def lire(c, debut, fin, dossier=None, connues=()):
    connues = set(connues)
    r = {"cours": [], "devoirs": [], "notes": [], "contenus": [], "pieces": [], "manque": []}
    hier = min(datetime.date.today(), fin)
    # Une partie refusée par Pronote n'empêche pas les autres, et se dit.
    try:
        for l, x in lire_cours(c, debut, fin):
            r["cours"].append(x)
            if l.canceled or l.start.date() > hier:
                continue
            try:
                k = l.content
            except Exception:  # un cours illisible ne bloque pas les autres
                continue
            if not k:
                continue
            cle = hashlib.sha256(f"{x['matiere']}|{x['debut']}|{k.title}|{k.description}".encode()).hexdigest()[:24]
            if (k.title or k.description) and cle not in connues:
                r["contenus"].append({"cle": cle, "matiere": x["matiere"], "jour": x["debut"][:10], "titre": court(k.title, 200), "texte": court(k.description, 20000)})
            if not dossier:
                continue
            for nom, ext, f in pieces_de(k):
                cle = hashlib.sha256(f"{x['matiere']}|{x['debut']}|{nom}".encode()).hexdigest()[:24]
                if cle in connues or len(r["pieces"]) >= 40:
                    continue
                try:
                    adresse_sure(f.url)
                    with requests.get(f.url, stream=True, timeout=30) as q:
                        if q.status_code != 200:
                            continue
                        octets = b""
                        for m in q.iter_content(65536):
                            octets += m
                            if len(octets) > TAILLE_MAX:
                                break
                    if not octets or len(octets) > TAILLE_MAX:
                        continue
                    with open(os.path.join(dossier, cle + ext), "xb") as s:
                        s.write(octets)
                except FileExistsError:
                    pass
                except Exception:
                    continue
                r["pieces"].append({"cle": cle, "matiere": x["matiere"], "jour": x["debut"][:10], "nom": nom, "fichier": cle + ext})
    except pronotepy.PronoteAPIError:
        r["manque"].append("cours")
    try:
        for d in c.homework(datetime.date.today(), max(fin, datetime.date.today())):
            r["devoirs"].append({"matiere": d.subject.name, "pour": d.date.isoformat(), "texte": court(d.description), "fait": bool(d.done)})
    except pronotepy.PronoteAPIError:
        r["manque"].append("devoirs")
    rate = False
    try:
        for p in c.periods:
            try:
                l = p.grades
            except Exception:  # une période fermée : normal si une autre a des notes
                rate = True
                continue
            for g in l:
                n = {"matiere": g.subject.name, "jour": g.date.isoformat(), "note": g.grade, "sur": g.out_of, "coefficient": g.coefficient, "classe": g.average, "sujet": court(g.comment, 200)}
                if n not in r["notes"]:
                    r["notes"].append(n)
        if rate and not r["notes"]:
            r["manque"].append("notes")
    except pronotepy.PronoteAPIError:
        r["manque"].append("notes")
    if len(r["manque"]) == 3:
        raise pronotepy.PronoteAPIError("rien n'a pu être lu")
    # Combien de nouvelles non lues, jamais leur texte. Une école peut avoir fermé ces pages : ce n'est pas une panne.
    for nom, compter in (("informations", lambda: len(c.information_and_surveys(only_unread=True))), ("messages", lambda: sum(1 for d in c.discussions(only_unread=True) if d.unread))):
        try:
            r[nom] = compter()
        except Exception:
            r[nom] = None
    return r


def main():
    q = json.loads(sys.stdin.readline())
    if q["action"] == "lier":
        adresse_sure(q["qr"]["url"])
        c = pronotepy.Client.qrcode_login({k: str(q["qr"][k]) for k in ("login", "jeton", "url")}, str(q["pin"]), q["appareil"], device_name="JARVIS")
        dire({"identifiants": c.export_credentials()})
        return
    if q["action"] != "lire":
        raise ValueError("Demande inconnue.")
    adresse_sure(q["identifiants"]["pronote_url"])
    c = pronotepy.Client.token_login(**q["identifiants"])
    dire({"identifiants": c.export_credentials()})
    dire({"donnees": lire(c, datetime.date.fromisoformat(q["depuis"]), datetime.date.fromisoformat(q["jusqua"]), q.get("pieces"), q.get("connues", ()))})


if __name__ == "__main__":
    # Windows écrit sinon dans l'alphabet du pays.
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stdin.reconfigure(encoding="utf-8")
    try:
        main()
    except pronotepy.QRCodeDecryptError:
        dire({"panne": "Le code à 4 chiffres ne va pas avec ce QR code."})
    except pronotepy.MFAError:
        dire({"panne": "Pronote demande une double vérification : JARVIS ne sait pas encore la passer."})
    except (pronotepy.PronoteAPIError, pronotepy.CryptoError) as e:
        dire({"panne": "Pronote a refusé la connexion. Refais un QR code.", "genre": type(e).__name__})
    except requests.RequestException as e:
        dire({"panne": "Pronote ne répond pas.", "genre": type(e).__name__})
    except Exception as e:  # le détail pourrait contenir un jeton : seulement son genre
        dire({"panne": "La lecture de Pronote a échoué.", "genre": type(e).__name__})
