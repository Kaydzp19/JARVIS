"""
JARVIS = la mémoire UNIQUE de vos IA (Claude, Gemini) : elles lisent et écrivent dans JARVIS automatiquement.

- configurer() : branche Claude Desktop et Claude Code sur le serveur MCP local (4 messages) et pose le hook de fin
  de session de Claude Code ; sauvegarde de chaque fichier avant modification, idempotent (relancer ne change rien) ;
- hook_fin_session() : à la fin d'une session Claude Code, un résumé (code seul) entre en quarantaine ;
- observer() : surveille ~/.claude/projects/<projet>/memory/ et les CLAUDE.md ; tout changement entre en quarantaine ;
- importer_takeout() : l'export Google Takeout des conversations Gemini (sensibles par défaut).

Tout passe par la porte d'entrée (thalamus) puis la quarantaine du projet « Mémoire IA » (réglage projet_memoire_ia) :
cherchable à poids réduit, sans effet sur les synapses avant validation. ChatGPT n'est pas relié.
"""

import hashlib
import json
import os
import platform
import shutil
import sys
from datetime import datetime
from pathlib import Path

from noyau import ingestion, projets, reglages
from noyau.regions import sensoriel

DEPOT = Path(__file__).resolve().parent.parent


def projet_memoire(racine=None):
    nom = str(reglages.lire("projet_memoire_ia", "Mémoire IA")).strip() or "Mémoire IA"
    if nom not in projets.lister_projets(racine):
        projets.creer_projet(nom, racine=racine, raison="mémoire commune des IA (Claude, Gemini)")
    return nom


# ------------------------------------------------------------------ configuration de Claude

def fichiers_claude(maison=None, systeme=None):
    maison = Path(maison or Path.home())
    systeme = systeme or platform.system()
    if systeme == "Windows":
        desktop = Path(os.environ.get("APPDATA", maison / "AppData" / "Roaming")) / "Claude" / "claude_desktop_config.json"
    else:
        desktop = maison / "Library" / "Application Support" / "Claude" / "claude_desktop_config.json"
    return {"desktop": desktop, "code_mcp": maison / ".claude.json", "code_reglages": maison / ".claude" / "settings.json"}


def _lire_json(f):
    return json.loads(f.read_text(encoding="utf-8")) if f.is_file() and f.read_text(encoding="utf-8").strip() else {}


def _ecrire_json_sur(f, donnees):
    f.parent.mkdir(parents=True, exist_ok=True)
    if f.is_file():
        shutil.copy2(f, f.with_name(f"{f.name}.jarvis-sauvegarde-{datetime.now().strftime('%Y%m%d-%H%M%S')}"))
    tmp = f.with_name(f".{f.name}.jarvis-tmp")
    tmp.write_text(json.dumps(donnees, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, f)


def configurer(maison=None, systeme=None, executable=None, appliquer=False):
    """Ce qui est (ou serait) changé dans les réglages de Claude. Sans appliquer=True : rien n'est écrit."""
    executable = executable or sys.executable
    serveur = {"command": executable, "args": [str(DEPOT / "jarvis.py"), "mcp"]}
    hook = {"type": "command", "command": f'"{executable}" "{DEPOT / "jarvis.py"}" claude-hook'}
    changements = []
    for cle, f in fichiers_claude(maison, systeme).items():
        d = _lire_json(f)
        avant = json.dumps(d, sort_keys=True)
        if cle in ("desktop", "code_mcp"):
            d.setdefault("mcpServers", {})["jarvis"] = serveur
        else:
            fin = d.setdefault("hooks", {}).setdefault("SessionEnd", [])
            if not any(h.get("command", "").endswith("claude-hook") for g in fin for h in g.get("hooks", [])):
                fin.append({"hooks": [hook]})
        if json.dumps(d, sort_keys=True) != avant:
            changements.append({"fichier": str(f), "quoi": "serveur MCP jarvis" if cle != "code_reglages" else "hook de fin de session"})
            if appliquer:
                _ecrire_json_sur(f, d)
    return changements


# ------------------------------------------------------------------ hook de fin de session (Claude Code)

def _textes(contenu):
    if isinstance(contenu, str):
        return [contenu]
    return [c.get("text", "") for c in contenu or [] if isinstance(c, dict) and c.get("type") == "text"]


def resumer_transcript(chemin):
    """Un résumé en code seul : la première demande, la dernière réponse, le nombre d'échanges."""
    demandes, reponses = [], []
    for ligne in Path(chemin).read_text(encoding="utf-8", errors="replace").splitlines():
        try:
            e = json.loads(ligne)
        except json.JSONDecodeError:
            continue
        m = e.get("message") or {}
        role = e.get("type") or m.get("role")
        t = " ".join(x.strip() for x in _textes(m.get("content")) if x.strip())
        if not t:
            continue
        (demandes if role == "user" else reponses if role == "assistant" else []).append(t)
    if not demandes and not reponses:
        return None
    return (f"Demande : {demandes[0][:300] if demandes else '—'}\n\nDernière réponse : {reponses[-1][:600] if reponses else '—'}\n\n"
            f"Échanges : {len(demandes)} demande(s), {len(reponses)} réponse(s).")


def hook_fin_session(entree, racine=None):
    """entree : le JSON que Claude Code envoie au hook (session_id, transcript_path, cwd)."""
    chemin = entree.get("transcript_path")
    if not chemin or not Path(chemin).is_file():
        return {"importe": 0, "raison": "pas de transcription"}
    texte = resumer_transcript(chemin)
    if not texte:
        return {"importe": 0, "raison": "session vide"}
    projet_code = Path(entree.get("cwd") or ".").name
    el = sensoriel.element("claude-code", f"Session Claude Code — {projet_code} — {datetime.now().strftime('%d/%m %H:%M')}", texte,
                           date=datetime.now().date().isoformat())
    bilan = ingestion.importer(projet_memoire(racine), [el], racine=racine, acteur="hook-claude-code")
    return {"importe": bilan["quarantaine"], "doublons": bilan["doublons"], "secrets_masques": bilan["secrets"]}


# ------------------------------------------------------------------ observateurs (mémoire Claude Code, CLAUDE.md)

def observer(maison=None, racine=None, claude_md=()):
    """Importe en quarantaine ce qui a changé depuis le dernier passage (empreintes dans ~/.jarvis)."""
    maison = Path(maison or Path.home())
    etat_f = (Path(racine) if racine else reglages.dossier_donnees()) / "observateur_ia.json"
    etat = json.loads(etat_f.read_text(encoding="utf-8")) if etat_f.is_file() else {}
    fichiers = sorted((maison / ".claude" / "projects").glob("*/memory/*.md")) + [Path(c) for c in claude_md]
    if (maison / ".claude" / "CLAUDE.md").is_file():
        fichiers.append(maison / ".claude" / "CLAUDE.md")
    elements, vus = [], {}
    for f in fichiers:
        if not f.is_file():
            continue
        h = hashlib.sha256(f.read_bytes()).hexdigest()
        vus[str(f)] = h
        if etat.get(str(f)) == h:
            continue
        if f.name == "CLAUDE.md":
            elements += list(ingestion.lire_claude_md(f))
        else:
            texte = f.read_text(encoding="utf-8", errors="replace")
            if texte.strip():
                elements.append(sensoriel.element("claude-code", f"Mémoire Claude Code — {f.parent.parent.name} — {f.stem}", texte,
                                                  date=datetime.fromtimestamp(f.stat().st_mtime).date().isoformat()))
    bilan = ingestion.importer(projet_memoire(racine), elements, racine=racine, acteur="observateur-claude") if elements else {"quarantaine": 0}
    etat.update(vus)
    tmp = etat_f.with_name(".observateur_ia.json.tmp")
    tmp.parent.mkdir(parents=True, exist_ok=True)
    tmp.write_text(json.dumps(etat, ensure_ascii=False, indent=1), encoding="utf-8")
    os.replace(tmp, etat_f)
    return {"fichiers": len(vus), "nouveaux_ou_modifies": len(elements), "quarantaine": bilan["quarantaine"]}


# ------------------------------------------------------------------ Gemini (Takeout, plan B)

def importer_takeout(chemin, racine=None):
    els = list(ingestion.lire_gemini_takeout(chemin))
    bilan = ingestion.importer(projet_memoire(racine), els, racine=racine, acteur="import-gemini") if els else {"quarantaine": 0, "sensibles": 0}
    return {"conversations": len(els), "quarantaine": bilan["quarantaine"], "sensibles": bilan.get("sensibles", 0)}
