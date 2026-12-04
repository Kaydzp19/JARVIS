"""
Modèles de sortie (gabarits) : sections ordonnées, consigne par section, variables {sujet} {date} {sources} {projet},
format Markdown, règle de nommage réglable. Rendu DÉTERMINISTE (jumeau JS : interface/js/noyau/modeles.js).
Ici le contenu est construit à partir des sources, sans modèle d'IA (démo) ; un vrai assistant pourra le remplacer.
"""

import re

from .operations import sans_accents

RE_PHRASES = re.compile(r"(?<=[.!?])\s+|\n+")
RE_MOT = re.compile(r"[^\W\d_]+")


def variables(texte, ctx):
    vals = {"sujet": ctx.get("sujet", ""), "date": ctx.get("date", ""), "projet": ctx.get("projet", ""),
            "sources": str(len(ctx.get("sources", [])))}
    return re.sub(r"\{(sujet|date|projet|sources)\}", lambda m: vals[m.group(1)], texte or "")


def phrases(sources):
    out = []
    for s in sources:
        for p in RE_PHRASES.split(s or ""):
            p = p.strip(" -*#\t")
            if len(RE_MOT.findall(p)) >= 3:
                out.append(p)
    return out


def mots_cles(sources, n):
    compte, forme = {}, {}
    for s in sources:
        for m in RE_MOT.findall(s or ""):
            if len(m) >= 6:
                k = m.lower()
                compte[k] = compte.get(k, 0) + 1
                forme.setdefault(k, m)
    tri = sorted(compte, key=lambda k: (-compte[k], k))
    return [forme[k] for k in tri[:n]]


def _trou(phrase):
    mots = [m for m in RE_MOT.findall(phrase) if len(m) >= 4]
    if not mots:
        return phrase, ""
    m = max(mots, key=len)  # le premier des plus longs
    return phrase.replace(m, "____", 1), m


def section(sec, ctx, ph, t):
    typ, n = sec.get("type", "texte"), int(sec.get("n") or 0)
    titre = variables(sec.get("titre") or t(f"section.{typ}"), ctx)
    lignes = [f"## {titre}"]
    if sec.get("consigne"):
        lignes.append(f"> {variables(sec['consigne'], ctx)}")
    lignes.append("")
    if not ph:
        lignes.append(t("rendu.vide"))
        return lignes
    if typ == "quiz":
        for i in range(n or 5):
            q, r = _trou(ph[i % len(ph)])
            lignes += [f"{i + 1}. {q}", f"   {t('rendu.reponse')} : {r}"]
    elif typ == "exercices":
        for i in range(n or 3):
            lignes.append(f"{i + 1}. {t('rendu.exercice', phrase=ph[i % len(ph)])}")
    elif typ == "fiche":
        lignes += [f"- {p}" for p in ph[: (n or 6)]]
    elif typ == "explication":
        lignes.append(" ".join(ph[: (n or 2)]))
    elif typ == "glossaire":
        for m in mots_cles(ctx.get("sources", []), n or 5):
            defi = next((p for p in ph if m in p), "")
            lignes.append(f"- **{m}** : {defi}")
    elif typ == "schema":
        lignes.append("```")
        lignes.append(ctx.get("sujet", ""))
        mots = mots_cles(ctx.get("sources", []), n or 4)
        lignes += [("└─ " if i == len(mots) - 1 else "├─ ") + m for i, m in enumerate(mots)]
        lignes.append("```")
    else:
        lignes += ph[: (n or 3)]
    return lignes


def rendre(modele, ctx, t):
    """Markdown complet du modèle pour ce contexte {sujet, date, projet, sources: [texte]}."""
    ph = phrases(ctx.get("sources", []))
    lignes = [f"# {ctx.get('sujet', '')}", f"{ctx.get('date', '')} · {ctx.get('projet', '')}", ""]
    for sec in modele.get("sections", []):
        lignes += section(sec, ctx, ph, t) + [""]
    return "\n".join(lignes).rstrip() + "\n"


def nom_fichier(nommage, ctx):
    """Nom de fichier sûr (Mac et Windows) selon la règle de nommage."""
    n = variables(nommage or "{date}-{sujet}", ctx)
    n = sans_accents(n)
    n = re.sub(r'[<>:"/\\|?*\x00-\x1f]+', "-", n)
    n = re.sub(r"\s+", "-", n.strip()).strip(".-")[:80] or "note"
    return n + ".md"


def modeles_fournis(t):
    """Les 4 modèles neutres fournis : Note structurée, Fiche d'une page, Compte rendu, Quiz."""
    return [
        {"id": "note-structuree", "nom": t("modele.note"), "fourni": True, "projet": None, "nommage": "{date}-{sujet}",
         "sections": [{"type": "explication", "titre": "", "consigne": "", "n": 2},
                      {"type": "fiche", "titre": "", "consigne": "", "n": 6},
                      {"type": "glossaire", "titre": "", "consigne": "", "n": 5}]},
        {"id": "fiche-une-page", "nom": t("modele.fiche"), "fourni": True, "projet": None, "nommage": "{sujet}",
         "sections": [{"type": "fiche", "titre": "", "consigne": "", "n": 8},
                      {"type": "schema", "titre": "", "consigne": "", "n": 4}]},
        {"id": "compte-rendu", "nom": t("modele.compte_rendu"), "fourni": True, "projet": None, "nommage": "{date}-{sujet}",
         "sections": [{"type": "texte", "titre": "", "consigne": "", "n": 3},
                      {"type": "fiche", "titre": "", "consigne": "", "n": 5}]},
        {"id": "quiz", "nom": t("modele.quiz"), "fourni": True, "projet": None, "nommage": "{date}-{sujet}-quiz",
         "sections": [{"type": "quiz", "titre": "", "consigne": "", "n": 5}]},
    ]
