"""
La digestion du contexte sur un vrai projet : python3 jarvis.py digerer <projet> <source> <export.json>

Lit un export de conversations (claude ou chatgpt), applique les 7 étapes du moteur pur
(noyau/regions/digestion.py) et écrit les notes DÉRIVÉES dans _jarvis/digestion/ du projet :
une note par idée, fait, décision, tâche ou procédure, avec sa source, son type de mémoire et ses
entités. Le brut n'est jamais modifié ; tout reste en quarantaine (validee = 0) jusqu'à Kayd.
Les notes de Kayd ne sont jamais touchées : une contradiction devient une proposition « à vérifier ».
"""

import json
from datetime import datetime, timezone
from pathlib import Path

from noyau import cerveau, corps_calleux, projets
from noyau.regions import digestion
from noyau.regions.langage import FauxModele


def _date(v):
    if isinstance(v, (int, float)):
        return datetime.fromtimestamp(v, tz=timezone.utc).date().isoformat()
    return str(v or "")[:10] or datetime.now().date().isoformat()


def lire_export(source, chemin, projet):
    """Export claude.ai ou ChatGPT → conversations au format du moteur."""
    donnees = json.loads(Path(chemin).read_text(encoding="utf-8"))
    convs = []
    for k, c in enumerate(donnees):
        messages = []
        if source == "claude":
            for m in c.get("chat_messages") or []:
                if (m.get("text") or "").strip():
                    messages.append({"qui": "kayd" if m.get("sender") == "human" else "ia", "texte": m["text"].strip()})
            titre, date = c.get("name") or "Conversation Claude", _date(c.get("created_at"))
        elif source == "chatgpt":
            mapping = c.get("mapping") or {}
            noeud = next((x for x, v in mapping.items() if not v.get("parent")), None)
            vus = set()
            while noeud and noeud not in vus:
                vus.add(noeud)
                v = mapping.get(noeud, {})
                msg = v.get("message") or {}
                role = (msg.get("author") or {}).get("role")
                texte = " ".join(x for x in ((msg.get("content") or {}).get("parts") or []) if isinstance(x, str)).strip()
                if texte and role in ("user", "assistant"):
                    messages.append({"qui": "kayd" if role == "user" else "ia", "texte": texte})
                noeud = (v.get("children") or [None])[0]
            titre, date = c.get("title") or "Conversation ChatGPT", _date(c.get("create_time"))
        else:
            raise ValueError(f"Source inconnue : {source!r} (claude ou chatgpt)")
        if messages:
            convs.append({"id": f"{source}-{k + 1}", "projet": projet, "source": source, "titre": titre, "date": date,
                          "messages": messages})
    return convs


def digerer_projet(projet, convs, racine=None, modele=None):
    modele = modele or FauxModele()
    notes, syn = cerveau.charger_notes(projet, racine), cerveau.charger_synapses(projet, racine)
    d = digestion.digerer(convs, notes, syn, modele)
    ecrites = []
    for n in d["derivees"]:
        entete = ("---\n" f"origine: agent\nnature: {n['nature']}\ntype_memoire: {n['type_memoire']}\n"
                  f"source: {n.get('source', '')}\nentites: [{', '.join(n.get('entites') or [])}]\n"
                  f"date_source: {n['date']}\nsensible: {'true' if n['sensible'] else 'false'}\nstatut: quarantaine\n---\n\n")
        ecrites.append(projets.creer_note(projet, n["titre"], entete + n["texte"] + "\n", type_note="import",
                                          sensible=n["sensible"], racine=racine, acteur="hippocampe (digestion)",
                                          validee=False, sous_dossier="digestion",
                                          raison=f"digestion : {n['nature']} tiré de {n.get('source', '?')}"))
    for p in d["propositions"]:
        corps_calleux.proposer(projet, "note", p["raison"], titre="À vérifier : note peut-être périmée", racine=racine,
                               acteur="hippocampe (digestion)", raison=p["raison"])
    corps_calleux.journal(projet, "digestion du contexte", json.dumps(d["stats"], ensure_ascii=False), racine=racine,
                          acteur="hippocampe (digestion)")
    return dict(d["stats"], notes_ecrites=len(ecrites), propositions=len(d["propositions"]))
