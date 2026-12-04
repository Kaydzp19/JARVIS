"""
Modèles de sortie (gabarits) : sections ordonnées, consigne par section, variables {sujet} {date} {sources} {projet},
format Markdown, règle de nommage réglable. Rendu DÉTERMINISTE (jumeau JS : interface/js/noyau/modeles.js).
Sans modèle d'IA, rien n'est inventé : la note contient le gabarit vide (sections, consignes, ce qui est attendu,
marqué « à compléter ») puis le texte source tel quel. Un vrai assistant pourra remplir les sections plus tard.
"""

import re

from .operations import sans_accents

N_DEFAUT = {"quiz": 5, "exercices": 3, "fiche": 6, "explication": 2, "glossaire": 5, "schema": 4, "texte": 3}


def variables(texte, ctx):
    vals = {"sujet": ctx.get("sujet", ""), "date": ctx.get("date", ""), "projet": ctx.get("projet", ""),
            "sources": str(len(ctx.get("sources", [])))}
    return re.sub(r"\{(sujet|date|projet|sources)\}", lambda m: vals[m.group(1)], texte or "")


def section(sec, ctx, t):
    typ = sec.get("type", "texte")
    n = int(sec.get("n") or 0) or N_DEFAUT.get(typ, 3)
    titre = variables(sec.get("titre") or t(f"section.{typ}"), ctx)
    lignes = [f"## {titre}"]
    if sec.get("consigne"):
        lignes.append(f"> {variables(sec['consigne'], ctx)}")
    lignes += ["", t(f"rendu.attendu.{typ}", n=n)]
    return lignes


def rendre(modele, ctx, t):
    """Markdown du gabarit pour ce contexte {sujet, date, projet, sources: [texte]} : sections à compléter + source."""
    lignes = [f"# {ctx.get('sujet', '')}", f"{ctx.get('date', '')} · {ctx.get('projet', '')}", "", t("rendu.sans_ia"), ""]
    for sec in modele.get("sections", []):
        lignes += section(sec, ctx, t) + [""]
    sources = [s.strip() for s in ctx.get("sources", []) if s and s.strip()]
    if sources:
        lignes += [f"## {t('rendu.source')}", ""]
        for s in sources:
            lignes += [s, ""]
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
