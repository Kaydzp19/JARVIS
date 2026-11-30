"""
Contrat d'événements (le même pour le noyau et l'interface) : demo/contrat/evenements.json.

Le noyau ÉMET des événements ; l'interface (mode réel) les lit avec /api/flux et ne fait que
les afficher. Types : etat, parole, trace, affichage.action, affichage.mettre_a_jour,
proposition, depense, tache, nuit. Enveloppe : {"type", "seq", "t", "donnees"}.
Rangés dans ~/.jarvis/systeme.db (table evenements) ; jamais le texte d'une note.
"""

import json
from datetime import datetime
from pathlib import Path

from noyau import systeme

SCHEMA = json.loads((Path(__file__).resolve().parent.parent / "demo" / "contrat" / "evenements.json")
                    .read_text(encoding="utf-8"))
TABLE = """CREATE TABLE IF NOT EXISTS evenements (
    seq INTEGER PRIMARY KEY AUTOINCREMENT, t TEXT NOT NULL, type TEXT NOT NULL, donnees TEXT NOT NULL)"""
_TYPES = {"texte": str, "nombre": (int, float), "booleen": bool, "liste": list, "objet": dict}


def _type_ok(valeur, attendu):
    if attendu.endswith("?") and valeur is None:
        return True
    t = _TYPES[attendu.rstrip("?")]
    if attendu.rstrip("?") == "nombre" and isinstance(valeur, bool):
        return False
    return isinstance(valeur, t)


def _cles(v):
    if isinstance(v, dict):
        for k, x in v.items():
            yield k
            yield from _cles(x)
    elif isinstance(v, list):
        for x in v:
            yield from _cles(x)


def valider(ev):
    """Renvoie la liste des erreurs (vide si l'événement respecte le contrat)."""
    if not isinstance(ev, dict) or not isinstance(ev.get("donnees"), dict):
        return ["événement : objet {type, donnees} attendu"]
    regle = SCHEMA["types"].get(ev.get("type"))
    if regle is None:
        return [f"type inconnu : {ev.get('type')!r}"]
    d, erreurs = ev["donnees"], []
    for champ, t in regle["requis"].items():
        if champ not in d:
            erreurs.append(f"{ev['type']}.{champ} manquant")
        elif not _type_ok(d[champ], t):
            erreurs.append(f"{ev['type']}.{champ} : {t} attendu")
    for champ, t in regle.get("optionnels", {}).items():
        if champ in d and not _type_ok(d[champ], t):
            erreurs.append(f"{ev['type']}.{champ} : {t} attendu")
    for champ, permis in regle.get("valeurs", {}).items():
        if champ in d and d[champ] not in permis:
            erreurs.append(f"{ev['type']}.{champ} : valeur {d[champ]!r} hors de {permis}")
    interdits = set(SCHEMA["interdits"]) | ({"texte"} if regle.get("sans_texte") else set())
    for k in _cles(d):
        if k in interdits:
            erreurs.append(f"{ev['type']} : clé interdite « {k} » (jamais le texte d'une note)")
    return erreurs


def creer(type_, racine=None, **donnees):
    """Crée, vérifie et range un événement. Renvoie l'événement (avec son numéro seq)."""
    ev = {"type": type_, "donnees": donnees}
    erreurs = valider(ev)
    if erreurs:
        raise ValueError("Événement refusé : " + "; ".join(erreurs))
    t = datetime.now().isoformat(timespec="seconds")
    conn = systeme.connexion(racine)
    try:
        conn.execute(TABLE)
        with conn:
            cur = conn.execute("INSERT INTO evenements (t, type, donnees) VALUES (?, ?, ?)",
                               (t, type_, json.dumps(donnees, ensure_ascii=False)))
    finally:
        conn.close()
    return dict(ev, seq=cur.lastrowid, t=t)


def flux(apres=0, limite=200, racine=None):
    conn = systeme.connexion(racine)
    try:
        conn.execute(TABLE)
        lignes = conn.execute("SELECT * FROM evenements WHERE seq > ? ORDER BY seq LIMIT ?",
                              (int(apres), int(limite))).fetchall()
    finally:
        conn.close()
    return [{"type": r["type"], "seq": r["seq"], "t": r["t"], "donnees": json.loads(r["donnees"])} for r in lignes]
