"""
Marche A4 — l'INGESTION : faire entrer ce que d'autres IA savent déjà, sans rien abîmer.

Sources lues (toutes en lecture seule) :
  claude       export de claude.ai (conversations.json)
  chatgpt      export de ChatGPT (conversations.json, format « mapping »)
  claude-code  mémoire de Claude Code : ~/.claude/projects/<projet>/memory/*.md
  gemini       un fichier GEMINI.md (découpé par titres « ## »)
  claude-md    un fichier CLAUDE.md (idem)
  mcp          une note reçue par le corps calleux (recevoir)

Chaque morceau devient un élément sensoriel standard, passe par le THALAMUS, et :
- s'il est jugé publicité → ignoré (noté au journal) ;
- sinon → note en QUARANTAINE : rangée dans _jarvis/quarantaine/ (coffre) ou quarantaine/,
  validee = 0, type « import », cherchable mais SANS effet sur les synapses tant que Kayd ne l'a
  pas validée. Origine = import.
Toujours : doublons écartés (empreinte du texte), secrets masqués et note marquée sensible,
mots sensibles → note sensible (jamais vers une IA en ligne). Rien n'est supprimé à la source.
"""

import json
import re
from datetime import datetime, timezone
from pathlib import Path

from noyau import projets
from noyau.regions import langage, sensoriel, thalamus
from noyau.regions.commun import fnv1a

TABLE = """CREATE TABLE IF NOT EXISTS imports (
    empreinte TEXT PRIMARY KEY, source TEXT NOT NULL, titre TEXT NOT NULL, note_id INTEGER,
    verdict TEXT NOT NULL, raison TEXT NOT NULL, date TEXT NOT NULL)"""
MOTS_SENSIBLES = ("sante", "medecin", "medical", "maladie", "ordonnance", "mot de passe", "iban", "salaire",
                  "numero de securite sociale", "adresse personnelle", "code secret", "diagnostic")
TAILLE_MAX = 20000          # un morceau plus long est coupé (le reste est signalé)


def _secrets():
    try:
        from outils.scan_secrets import MOTIFS
        return MOTIFS
    except ImportError:      # outils/ absent (installation minimale) : on garde un motif de base
        return [("clé", re.compile(r"\b(?:sk-ant-|sk-|AIza|ghp_)[A-Za-z0-9_\-]{16,}"))]


def nettoyer(texte):
    """Masque les secrets. Renvoie (texte, liste des types masqués)."""
    trouves = []
    for nom, motif in _secrets():
        if motif.search(texte):
            trouves.append(nom)
            texte = motif.sub("[secret masqué]", texte)
    return texte, trouves


def est_sensible(texte):
    n = langage.normaliser(texte)
    return any(langage.normaliser(m) in n for m in MOTS_SENSIBLES)


def _date_iso(valeur):
    if valeur in (None, ""):
        return None
    if isinstance(valeur, (int, float)):
        return datetime.fromtimestamp(valeur, tz=timezone.utc).date().isoformat()
    return str(valeur)[:10]


# ------------------------------------------------------------------
# Lecteurs (un par source) : renvoient des éléments sensoriels
# ------------------------------------------------------------------

def lire_claude(chemin):
    donnees = json.loads(Path(chemin).read_text(encoding="utf-8"))
    for conv in donnees:
        messages = conv.get("chat_messages") or []
        lignes = []
        for m in messages:
            texte = m.get("text") or " ".join(c.get("text", "") for c in m.get("content", []) if isinstance(c, dict))
            qui = "Kayd" if m.get("sender") == "human" else "Claude"
            if texte.strip():
                lignes.append(f"**{qui}** : {texte.strip()}")
        if lignes:
            yield sensoriel.element("claude", conv.get("name") or "Conversation Claude", "\n\n".join(lignes),
                                    date=_date_iso(conv.get("created_at")))


def lire_chatgpt(chemin):
    donnees = json.loads(Path(chemin).read_text(encoding="utf-8"))
    for conv in donnees:
        mapping = conv.get("mapping") or {}
        # on suit la branche principale depuis la racine (premier enfant à chaque fois)
        racines = [k for k, v in mapping.items() if not v.get("parent")]
        lignes, noeud, vus = [], (racines[0] if racines else None), set()
        while noeud and noeud not in vus:
            vus.add(noeud)
            v = mapping.get(noeud, {})
            msg = v.get("message") or {}
            role = (msg.get("author") or {}).get("role")
            parts = (msg.get("content") or {}).get("parts") or []
            texte = " ".join(p for p in parts if isinstance(p, str)).strip()
            if texte and role in ("user", "assistant"):
                lignes.append(f"**{'Kayd' if role == 'user' else 'ChatGPT'}** : {texte}")
            enfants = v.get("children") or []
            noeud = enfants[0] if enfants else None
        if lignes:
            yield sensoriel.element("chatgpt", conv.get("title") or "Conversation ChatGPT", "\n\n".join(lignes),
                                    date=_date_iso(conv.get("create_time")))


def dossier_memoire_claude_code(nom_projet, maison=None):
    """~/.claude/projects/<projet>/memory/ (Mac et Windows : pathlib.Path.home())."""
    return Path(maison or Path.home()) / ".claude" / "projects" / nom_projet / "memory"


def lire_claude_code(dossier):
    for f in sorted(Path(dossier).glob("*.md")):
        texte = f.read_text(encoding="utf-8")
        if texte.strip():
            yield sensoriel.element("claude-code", f"Mémoire Claude Code — {f.stem}", texte,
                                    date=datetime.fromtimestamp(f.stat().st_mtime).date().isoformat())


def lire_gemini(chemin):
    texte = Path(chemin).read_text(encoding="utf-8")
    morceaux = re.split(r"(?m)^##\s+", texte)
    tete = morceaux[0].strip()
    if tete:
        yield sensoriel.element("gemini", "GEMINI.md — en-tête", tete)
    for m in morceaux[1:]:
        titre, _, corps = m.partition("\n")
        if corps.strip():
            yield sensoriel.element("gemini", f"GEMINI.md — {titre.strip()}", corps.strip())


def lire_claude_md(chemin):
    """Un fichier CLAUDE.md (consignes et mémoire d'un projet Claude Code), découpé par titres « ## »."""
    for el in lire_gemini(chemin):
        yield dict(el, source="claude-code", titre=el["titre"].replace("GEMINI.md", "CLAUDE.md"))


def lire_gemini_takeout(chemin):
    """Export Google Takeout « Mon activité › Applications Gemini » (MyActivity.json) : une conversation par entrée.
    Les conversations Gemini sont SENSIBLES par défaut (jamais vers un service en ligne)."""
    donnees = json.loads(Path(chemin).read_text(encoding="utf-8"))
    for e in donnees if isinstance(donnees, list) else donnees.get("items", []):
        if "gemini" not in " ".join([e.get("header", "")] + e.get("products", [])).lower():
            continue
        demande = re.sub(r"^(Prompted|Requête|A demandé)\s*:?\s*", "", e.get("title", "")).strip()
        reponse = " ".join(re.sub(r"<[^>]+>", " ", x.get("html", "")) for x in e.get("safeHtmlItem", [])).strip()
        if not (demande or reponse):
            continue
        el = sensoriel.element("gemini", f"Gemini — {demande[:80] or 'conversation'}", f"Demande : {demande}\n\nRéponse : {reponse}".strip(),
                               date=_date_iso(e.get("time")))
        yield dict(el, sensible=True)


def element_mcp(titre, texte, date=None):
    return sensoriel.element("mcp", titre, texte, date=date)


LECTEURS = {"claude": lire_claude, "chatgpt": lire_chatgpt, "claude-code": lire_claude_code, "gemini": lire_gemini,
            "claude-md": lire_claude_md, "gemini-takeout": lire_gemini_takeout}


# ------------------------------------------------------------------
# Entrée en quarantaine
# ------------------------------------------------------------------

def _conn(projet, racine):
    c = projets._connexion(projet, racine)
    c.execute(TABLE)
    return c


def importer(projet, elements, racine=None, modele=None, acteur="importeur", aujourd_hui=None):
    """Fait entrer des éléments. Renvoie le bilan {quarantaine, ignores, doublons, secrets, sensibles, details}."""
    from noyau.regions.langage import FauxModele
    modele = modele or FauxModele()
    aujourd_hui = aujourd_hui or datetime.now().date().isoformat()
    bilan = {"quarantaine": 0, "ignores": 0, "doublons": 0, "secrets": 0, "sensibles": 0, "details": []}
    for el in elements:
        el = dict(el, projet=projet)
        texte = el["texte"][:TAILLE_MAX]
        coupe = len(el["texte"]) > TAILLE_MAX
        texte, secrets = nettoyer(texte)
        empreinte = format(fnv1a(langage.normaliser(el["titre"] + "\n" + texte)), "08x")
        c = _conn(projet, racine)
        try:
            deja = c.execute("SELECT note_id FROM imports WHERE empreinte = ?", (empreinte,)).fetchone()
        finally:
            c.close()
        if deja:
            bilan["doublons"] += 1
            bilan["details"].append({"titre": el["titre"], "verdict": "doublon"})
            continue
        v = thalamus.verdict(dict(el, texte=texte), [], modele)
        note_id = None
        if v["verdict"] == "ignorer":
            bilan["ignores"] += 1
        else:
            sensible = bool(secrets) or bool(el.get("sensible")) or est_sensible(el["titre"] + " " + texte)
            entete = ("---\n"
                      f"origine: import\nsource: {el['source']}\n"
                      f"date_source: {el.get('date') or 'inconnue'}\nimporte_le: {aujourd_hui}\n"
                      f"sensible: {'true' if sensible else 'false'}\nquarantaine: true\n"
                      "---\n\n")
            if coupe:
                texte += "\n\n_(import coupé : le morceau dépassait la taille maximale)_"
            note_id = projets.creer_note(projet, el["titre"], entete + texte, type_note="import", sensible=sensible,
                                         racine=racine, acteur=acteur, validee=False, sous_dossier="quarantaine",
                                         raison=f"import {el['source']} : {v['raison']}")
            bilan["quarantaine"] += 1
            bilan["secrets"] += bool(secrets)
            bilan["sensibles"] += sensible
        c = _conn(projet, racine)
        try:
            with c:
                c.execute("INSERT INTO imports VALUES (?, ?, ?, ?, ?, ?, ?)",
                          (empreinte, el["source"], el["titre"], note_id, v["verdict"], v["raison"], aujourd_hui))
                projets._ecrire_journal(c, f"import {el['source']} « {el['titre']} » : {v['verdict']}", acteur,
                                        v["raison"] + (f" ; secrets masqués : {', '.join(secrets)}" if secrets else ""))
        finally:
            c.close()
        bilan["details"].append({"titre": el["titre"], "verdict": v["verdict"], "note_id": note_id,
                                 "secrets": secrets})
    return bilan


def importer_source(projet, source, chemin, racine=None, **kw):
    if source not in LECTEURS:
        raise ValueError(f"Source inconnue : {source!r} ({', '.join(LECTEURS)})")
    return importer(projet, list(LECTEURS[source](chemin)), racine=racine, **kw)


def quarantaine(projet, racine=None):
    """Les notes importées en attente de validation."""
    c = projets._connexion(projet, racine)
    try:
        return [dict(r) for r in c.execute(
            "SELECT id, titre, chemin, creee_le, sensible FROM notes WHERE type = 'import' AND validee = 0 ORDER BY id")]
    finally:
        c.close()
