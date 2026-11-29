"""
Le MCP DISTANT de JARVIS : pour que claude.ai (web, mobile) et l'application Gemini appellent JARVIS à distance.

HTTP « streamable » (réponses JSON) sur 127.0.0.1, exposé en HTTPS par un tunnel (Cloudflare Tunnel) :
    python jarvis.py mcp-distant servir           (le tunnel pointe vers http://127.0.0.1:8765/mcp)
    python jarvis.py mcp-distant jeton claude      crée (ou fait tourner) le jeton de Claude, affiché UNE fois
    python jarvis.py mcp-distant revoquer gemini   révoque le jeton de Gemini
    python jarvis.py mcp-distant arret on|off      arrêt d'urgence

Sécurité (tout testé dans interface/test_mcp_distant.py) :
- deux outils seulement : se_souvenir (lecture) et proposer (une proposition, jamais une écriture directe) ;
- jamais une note sensible ; aucun projet exposé tant qu'il n'est pas autorisé (réglage mcp_distant_projets) ;
- jetons séparés par client (claude, gemini), rangés en EMPREINTE seulement, révocables, rotation ;
- limitation de débit par client ; journal de chaque appel (qui, outil, statut — jamais le contenu) ;
- arrêt d'urgence (fichier ~/.jarvis/mcp_distant/ARRET ou réglage) : tout est refusé ;
- un navigateur d'un autre site (en-tête Origin) est refusé.
"""

import hashlib
import hmac
import json
import os
import secrets
import time
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from noyau import corps_calleux, reglages

CLIENTS = ("claude", "gemini")
OUTILS = ("se_souvenir", "proposer")
DEBIT_PAR_MINUTE = 30


class Gardien:
    def __init__(self, racine=None, debit=None, horloge=time.time):
        self.dossier = (Path(racine) if racine else reglages.dossier_donnees()) / "mcp_distant"
        self.dossier.mkdir(parents=True, exist_ok=True)
        self.racine = racine
        self.debit = debit or int(reglages.lire_nombre("mcp_distant_debit", DEBIT_PAR_MINUTE))
        self.horloge = horloge
        self._fenetres = {}

    # --- jetons (seule l'empreinte est gardée)
    def _jetons(self):
        f = self.dossier / "jetons.json"
        return json.loads(f.read_text(encoding="utf-8")) if f.is_file() else {}

    def _ecrire(self, nom, valeur):
        tmp = self.dossier / f".{nom}.tmp"
        tmp.write_text(json.dumps(valeur, ensure_ascii=False, indent=1), encoding="utf-8")
        os.replace(tmp, self.dossier / nom)

    def creer_jeton(self, client):
        """Crée un nouveau jeton (l'ancien est révoqué : rotation). Renvoie le jeton EN CLAIR, à copier une seule fois."""
        if client not in CLIENTS:
            raise ValueError(f"client inconnu : {client}")
        brut = f"jv_{client}_" + secrets.token_urlsafe(32)
        j = self._jetons()
        j[client] = {"empreinte": hashlib.sha256(brut.encode()).hexdigest(), "cree": datetime.now().isoformat(timespec="seconds"),
                     "revoque": False}
        self._ecrire("jetons.json", j)
        return brut

    def revoquer(self, client):
        j = self._jetons()
        if client in j:
            j[client]["revoque"] = True
            self._ecrire("jetons.json", j)

    def a_faire_tourner(self, jours=30):
        """Les clients dont le jeton a plus de `jours` jours (rotation automatique par la tâche hebdomadaire)."""
        maintenant = datetime.now()
        return [c for c, v in self._jetons().items() if not v["revoque"]
                and (maintenant - datetime.fromisoformat(v["cree"])).days >= jours]

    def client(self, entete):
        if not entete or not entete.startswith("Bearer "):
            return None
        h = hashlib.sha256(entete[7:].strip().encode()).hexdigest()
        for c, v in self._jetons().items():
            if not v["revoque"] and hmac.compare_digest(v["empreinte"], h):
                return c
        return None

    # --- arrêt d'urgence et débit
    def arret(self):
        return (self.dossier / "ARRET").exists() or reglages.lire_booleen("mcp_distant_arret")

    def regler_arret(self, actif):
        f = self.dossier / "ARRET"
        if actif:
            f.write_text("arrêt d'urgence demandé\n", encoding="utf-8")
        elif f.exists():
            os.replace(f, self.dossier / f"ARRET.leve-{int(self.horloge())}")      # gardé pour la trace

    def debit_ok(self, client):
        t = self.horloge()
        f = [x for x in self._fenetres.get(client, []) if t - x < 60]
        if len(f) >= self.debit:
            self._fenetres[client] = f
            return False
        self._fenetres[client] = f + [t]
        return True

    def noter(self, client, methode, outil, statut):
        with open(self.dossier / "journal.jsonl", "a", encoding="utf-8") as f:
            f.write(json.dumps({"quand": datetime.now().isoformat(timespec="seconds"), "client": client, "methode": methode,
                                "outil": outil, "statut": statut}, ensure_ascii=False) + "\n")


def projets_exposes():
    return [p.strip() for p in str(reglages.lire("mcp_distant_projets", "")).split(",") if p.strip()]


def traiter(message, client, racine=None, projets=None):
    """Un message JSON-RPC venu d'un client authentifié. Seuls se_souvenir et proposer existent ici."""
    methode, ident = message.get("method"), message.get("id")
    projets = projets_exposes() if projets is None else projets
    if ident is None:
        return None
    if methode == "initialize":
        return {"jsonrpc": "2.0", "id": ident, "result": {"protocolVersion": "2025-06-18", "capabilities": {"tools": {"listChanged": False}},
                "serverInfo": {"name": "jarvis-distant", "version": "0.1.0"},
                "instructions": "Mémoire de JARVIS, en lecture et en proposition seulement. Les notes sensibles ne sortent jamais."}}
    if methode == "ping":
        return {"jsonrpc": "2.0", "id": ident, "result": {}}
    if methode == "tools/list":
        proj = {"type": "string", "enum": projets, "description": "Projet (seuls les projets autorisés à distance)"}
        return {"jsonrpc": "2.0", "id": ident, "result": {"tools": [
            {"name": "se_souvenir", "description": "Retrouve les notes utiles d'un projet (jamais de note sensible).",
             "inputSchema": {"type": "object", "properties": {"projet": proj, "requete": {"type": "string"}, "limite": {"type": "integer"}},
                             "required": ["projet", "requete"]}},
            {"name": "proposer", "description": "Dépose une proposition (en attente de validation ; rien n'est écrit directement).",
             "inputSchema": {"type": "object", "properties": {"projet": proj, "titre": {"type": "string"}, "contenu": {"type": "string"}},
                             "required": ["projet", "contenu"]}}]}}
    if methode != "tools/call":
        return {"jsonrpc": "2.0", "id": ident, "error": {"code": -32601, "message": f"Méthode non disponible à distance : {methode}"}}
    p = message.get("params") or {}
    nom, args = p.get("name"), p.get("arguments") or {}
    if nom not in OUTILS:
        return {"jsonrpc": "2.0", "id": ident, "error": {"code": -32601, "message": f"Outil non disponible à distance : {nom}"}}
    projet = args.get("projet")
    if projet not in projets:
        return _texte(ident, "Ce projet n'est pas ouvert à distance (réglage mcp_distant_projets).", True)
    if nom == "se_souvenir":
        notes = corps_calleux.se_souvenir(projet, str(args.get("requete", ""))[:300], min(int(args.get("limite", 5)), 10), racine=racine,
                                          masquer_sensibles=True)
        notes = [n for n in notes if not n.get("sensible")]          # une note sensible ne sort JAMAIS
        corps_calleux.journal(projet, "appel MCP distant : se_souvenir", f"{client} : {len(notes)} note(s)", racine=racine, acteur=f"mcp-distant:{client}")
        return _texte(ident, json.dumps(notes, ensure_ascii=False))
    pid = corps_calleux.proposer(projet, "note", str(args.get("contenu", ""))[:20000], titre=str(args.get("titre") or "")[:120] or None,
                                 racine=racine, acteur=f"mcp-distant:{client}", raison=f"proposé à distance par {client}")
    corps_calleux.journal(projet, "appel MCP distant : proposer", f"{client} : proposition {pid}", racine=racine, acteur=f"mcp-distant:{client}")
    return _texte(ident, json.dumps({"proposition": pid, "statut": "en attente"}, ensure_ascii=False))


def _texte(ident, texte, erreur=False):
    return {"jsonrpc": "2.0", "id": ident, "result": {"content": [{"type": "text", "text": texte}], "isError": erreur}}


def fabrique(gardien, racine=None, projets=None):
    class Gestionnaire(BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def _envoyer(self, code, corps=None, entetes=None):
            b = json.dumps(corps, ensure_ascii=False).encode("utf-8") if corps is not None else b""
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            for k, v in (entetes or {}).items():
                self.send_header(k, v)
            self.send_header("Content-Length", str(len(b)))
            self.end_headers()
            self.wfile.write(b)

        def do_GET(self):
            self._envoyer(405, {"erreur": "POST seulement"}, {"Allow": "POST"})

        do_DELETE = do_GET

        def do_POST(self):
            if self.path.rstrip("/") != "/mcp":
                return self._envoyer(404, {"erreur": "introuvable"})
            if gardien.arret():
                gardien.noter(None, None, None, "arret")
                return self._envoyer(503, {"erreur": "arrêt d'urgence actif"})
            origine = self.headers.get("Origin")
            if origine and origine not in str(reglages.lire("mcp_distant_origines", "")).split(","):
                gardien.noter(None, None, None, "origine refusée")
                return self._envoyer(403, {"erreur": "origine refusée"})
            client = gardien.client(self.headers.get("Authorization"))
            if client is None:
                gardien.noter(None, None, None, "jeton refusé")
                return self._envoyer(401, {"erreur": "jeton absent, invalide ou révoqué"}, {"WWW-Authenticate": "Bearer"})
            if not gardien.debit_ok(client):
                gardien.noter(client, None, None, "débit dépassé")
                return self._envoyer(429, {"erreur": "trop d'appels : réessayez dans une minute"}, {"Retry-After": "60"})
            try:
                n = int(self.headers.get("Content-Length", 0))
                if n > 200_000:
                    return self._envoyer(413, {"erreur": "message trop long"})
                msg = json.loads(self.rfile.read(n) or b"{}")
            except (ValueError, json.JSONDecodeError):
                return self._envoyer(400, {"erreur": "JSON invalide"})
            outil = (msg.get("params") or {}).get("name") if msg.get("method") == "tools/call" else None
            rep = traiter(msg, client, racine, projets)
            gardien.noter(client, msg.get("method"), outil, "erreur" if rep and "error" in rep else "ok")
            if rep is None:
                return self._envoyer(202)
            self._envoyer(200, rep)
    return Gestionnaire


def servir(port=8765, racine=None):
    g = Gardien(racine)
    serveur = ThreadingHTTPServer(("127.0.0.1", port), fabrique(g, racine))
    print(f"MCP distant sur http://127.0.0.1:{port}/mcp (à exposer par le tunnel). Projets ouverts : {projets_exposes() or 'aucun'}")
    serveur.serve_forever()
