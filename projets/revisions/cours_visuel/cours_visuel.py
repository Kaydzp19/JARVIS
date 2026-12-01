"""
COURS VISUELS (jumeau : demo/moteur/cours_visuel.js) — V3, lot 3, pour une personne visuelle.

À partir de la transcription d'un cours (passages numérotés), JARVIS produit, dans l'ordre :
1. une EXPLICATION SIMPLE (chaque notion réexpliquée, un exemple tiré du cours, une analogie marquée ⚠ « à vérifier ») ;
2. une FICHE D'UNE PAGE (définitions, formules, méthodes, erreurs fréquentes, à retenir) ;
3. un CODE COULEUR unique par type d'information (démo, Obsidian par callouts, PDF), avec sa légende ;
4. des SCHÉMAS en texte (Mermaid pour Obsidian, structure → SVG dans la démo) : processus, comparaison, frise, arbre ;
5. une CARTE MENTALE cliquable (chaque nœud renvoie à ses passages) ;
6. des QUESTIONS de compréhension après chaque partie, correction cachée.
Règles : rien d'inventé — chaque élément cite les identifiants de passages (« sources ») ; ⚠ si le passage est incertain ;
le validateur refuse une note incomplète ou un élément sans source.
"""

import re

TYPES = ["definition", "formule", "exemple", "methode", "erreur", "retenir"]
COULEURS = {"definition": "#5EE7FF", "formule": "#FFC857", "exemple": "#5CF2A6", "methode": "#C9A7FF", "erreur": "#FF8A8A", "retenir": "#F2FAFF"}
LIBELLES = {"definition": "Définition", "formule": "Formule", "exemple": "Exemple", "methode": "Méthode", "erreur": "Erreur fréquente",
            "retenir": "À retenir"}
ICONES = {"definition": "📘", "formule": "🧮", "exemple": "💡", "methode": "🛠", "erreur": "⚠", "retenir": "⭐"}
CALLOUTS = {"definition": "jarvis-definition", "formule": "jarvis-formule", "exemple": "jarvis-exemple", "methode": "jarvis-methode",
            "erreur": "jarvis-erreur", "retenir": "jarvis-retenir"}
SEUIL_CONFIANCE = 0.8
MOTS_ERREUR = ["attention", "erreur fréquente", "ne pas confondre", "piège", "ne jamais", "on confond", "à ne pas"]
MOTS_EXEMPLE = ["par exemple", "exemple :", "ex :", "ex. "]
MOTS_METHODE = ["méthode", "étape", "d'abord", "ensuite", "puis ", "pour résoudre", "pour calculer", "il faut", "on forme", "se forme",
                "se conjugue", "on utilise", "on ajoute", "pour analyser", "pour réussir"]
MOTS_RETENIR = ["à retenir", "retenir", "important", "essentiel", "toujours"]
FORMULE = re.compile(r"[=≈<>²³√Δ∑→]|\d\s*[×x*/+]\s*\d")
DEFINITION = re.compile(r"^[^,.;:]{2,60}? (est|sont|désigne|désignent|signifie|signifient|correspond à) ")
ANNEE = re.compile(r"(?:^|[^0-9])(1[0-9]{3}|20[0-9]{2})(?:[^0-9]|$)")
ARTICLES = ["le ", "la ", "les ", "l'", "l’", "un ", "une ", "des ", "el ", "los ", "las "]
ANALOGIES = [
    (["fabrication", "transformation", "production", "réaction", "fabrique", "transforme", "produit"],
     "C'est comme une recette de cuisine : des ingrédients entrent, un plat en sort."),
    (["cycle", "recommence", "retour", "circule"], "C'est comme une roue qui tourne : on revient toujours au point de départ."),
    (["force", "mouvement", "vitesse", "énergie"], "C'est comme pousser un chariot : plus on pousse fort, plus il change de vitesse."),
    (["temps", "passé", "conjug", "verbe", "forme"], "C'est comme une règle du jeu : on applique toujours la même façon de faire."),
    (["roman", "récit", "personnage", "auteur", "poème", "poésie"], "C'est comme une série : un monde, des personnages, une histoire qui avance."),
]
ANALOGIE_DEFAUT = "C'est comme une étiquette sur une boîte : le mot nomme exactement ce qu'il y a dedans."


def _bas(t):
    return t.lower().replace("’", "'")


def classer(texte, genre="scientifique"):
    """Le type d'un passage. genre : « scientifique », « littéraire » ou « langue » (en langue, « ayer = hier » est du vocabulaire)."""
    t = _bas(texte).strip()
    if any(m in t for m in MOTS_ERREUR):
        return "erreur"
    if t.startswith("exemple") or any(m in t for m in MOTS_EXEMPLE):
        return "exemple"
    if FORMULE.search(texte):
        return "definition" if genre == "langue" and "=" in texte else "formule"
    if t.startswith("définition") or DEFINITION.search(t):
        return "definition"
    if any(m in t for m in MOTS_METHODE):
        return "methode"
    if any(m in t for m in MOTS_RETENIR):
        return "retenir"
    if ":" in t[:50] and not t.startswith("partie"):
        return "definition"
    return "contenu"


def nettoyer(texte):
    return re.sub(r"^(définition|à retenir|retenir|attention|méthode|exemple|important)\s*:\s*", "", texte.strip(), flags=re.I)


def notion(texte):
    """Le nom de la notion définie (avant « est », « : », …), sans article."""
    t = nettoyer(texte)
    m = re.match(r"^(.{2,60}?)( est | sont | désigne | désignent | signifie | signifient | correspond à |\s*:\s*)", t)
    n = (m.group(1) if m else " ".join(t.split()[:4])).strip()
    for a in ARTICLES:
        if _bas(n).startswith(a):
            n = n[len(a):]
            break
    return n[:1].upper() + n[1:]


def incertain(seg):
    return seg.get("confiance", 1) < SEUIL_CONFIANCE or bool(seg.get("incertitudes"))


def parties(segments, chapitre):
    """Découpe en parties sur les titres (le premier titre, s'il reprend le chapitre, n'ouvre pas de partie)."""
    res, cur = [], None
    for s in segments:
        if s.get("titre"):
            if _bas(s["texte"]).strip() == _bas(chapitre).strip() and not res and cur is None:
                continue
            cur = {"titre": s["texte"].strip(), "segments": []}
            res.append(cur)
            continue
        if cur is None:
            cur = {"titre": "L'essentiel", "segments": []}
            res.append(cur)
        cur["segments"].append(s)
    return [p for p in res if p["segments"]]


def _element(seg, genre="scientifique"):
    return {"type": classer(seg["texte"], genre), "texte": nettoyer(seg["texte"]), "sources": [seg["id"]], "incertain": incertain(seg)}


def analogie(texte):
    t = _bas(texte)
    for mots, phrase in ANALOGIES:
        if any(m in t for m in mots):
            return phrase
    return ANALOGIE_DEFAUT


def explication_simple(ps, genre="scientifique"):
    res = []
    for p in ps:
        els = [_element(s, genre) for s in p["segments"]]
        exemples = [e for e in els if e["type"] == "exemple"]
        for e in els:
            if e["type"] != "definition":
                continue
            ex = exemples[0] if exemples else None
            res.append({"notion": notion(e["texte"]), "partie": p["titre"], "simple": e["texte"], "sources": e["sources"], "incertain": e["incertain"],
                        "exemple": ex["texte"] if ex else None, "sources_exemple": ex["sources"] if ex else [],
                        "analogie": analogie(e["texte"]), "analogie_a_verifier": True})
    return res


def fiche(ps, maximum=18, genre="scientifique"):
    """Une page : au plus `maximum` lignes, rangées par type (les exemples en dernier, deux au plus)."""
    els = [_element(s, genre) for p in ps for s in p["segments"]]
    res = []
    for t in ["definition", "formule", "methode", "erreur", "retenir"]:
        res += [e for e in els if e["type"] == t]
    res += [e for e in els if e["type"] == "exemple"][:2]
    return res[:maximum]


def _court(texte, mots=6):
    t = re.sub(r"[\[\]{}()\"|<>#;]", " ", nettoyer(texte))
    m = t.split()
    return " ".join(m[:mots]) + ("…" if len(m) > mots else "")


def schemas(ps, chapitre, genre="scientifique"):
    res = []
    for p in ps:
        etapes = [s for s in p["segments"] if classer(s["texte"], genre) == "methode" or re.match(r"^\s*\d+[.)]\s", s["texte"])]
        if len(etapes) >= 2:
            noeuds = [{"id": f"e{i + 1}", "label": _court(s["texte"], 14), "sources": [s["id"]]} for i, s in enumerate(etapes)]
            res.append({"type": "processus", "titre": f"Les étapes — {p['titre']}", "noeuds": noeuds,
                        "liens": [[noeuds[i]["id"], noeuds[i + 1]["id"]] for i in range(len(noeuds) - 1)], "sources": [s["id"] for s in etapes]})
        comp = [s for s in p["segments"] if any(m in _bas(s["texte"]) for m in (" alors que ", " contrairement ", " tandis que ", " à la différence "))]
        for s in comp:
            morceaux = re.split(r" alors que | contrairement à | contrairement au | tandis que | à la différence de ", nettoyer(s["texte"]), maxsplit=1)
            a, b = morceaux[0], (morceaux[1] if len(morceaux) > 1 else "")
            res.append({"type": "comparaison", "titre": f"Comparer — {p['titre']}", "noeuds": [{"id": "a", "label": _court(a, 8), "sources": [s["id"]]},
                                                                                            {"id": "b", "label": _court(b, 8) or "…", "sources": [s["id"]]}],
                        "liens": [["a", "b"]], "sources": [s["id"]]})
    dates = sorted(((int(ANNEE.search(s["texte"]).group(1)), s) for p in ps for s in p["segments"] if ANNEE.search(s["texte"])), key=lambda x: (x[0], x[1]["id"]))
    if len(dates) >= 2:
        noeuds = [{"id": f"d{i + 1}", "label": f"{a} — {_court(s['texte'])}", "sources": [s["id"]]} for i, (a, s) in enumerate(dates)]
        res.append({"type": "frise", "titre": "Frise chronologique", "noeuds": noeuds,
                    "liens": [[noeuds[i]["id"], noeuds[i + 1]["id"]] for i in range(len(noeuds) - 1)], "sources": [s["id"] for _, s in dates]})
    defs = [(p, s) for p in ps for s in p["segments"] if classer(s["texte"], genre) == "definition"]
    if defs:
        noeuds = [{"id": "racine", "label": chapitre, "sources": [defs[0][1]["id"]]}]
        noeuds += [{"id": f"n{i + 1}", "label": notion(s["texte"]), "sources": [s["id"]]} for i, (p, s) in enumerate(defs)]
        res.append({"type": "arbre", "titre": f"Les notions de « {chapitre} »", "noeuds": noeuds,
                    "liens": [["racine", n["id"]] for n in noeuds[1:]], "sources": [s["id"] for _, s in defs]})
    for sch in res:
        sch["mermaid"] = mermaid(sch)
    return res


def _m(label):
    return re.sub(r'["\[\]{}()|<>]', " ", label).strip()


def mermaid(sch):
    if sch["type"] == "frise":
        return "timeline\n    title " + _m(sch["titre"]) + "\n" + "\n".join(f"    {_m(n['label'].split(' — ', 1)[0])} : {_m(n['label'].split(' — ', 1)[-1])}" for n in sch["noeuds"])
    if sch["type"] == "arbre":
        return "mindmap\n  root((" + _m(sch["noeuds"][0]["label"]) + "))\n" + "\n".join(f"    {_m(n['label'])}" for n in sch["noeuds"][1:])
    sens = "LR" if sch["type"] == "processus" else "TB"
    lignes = [f"flowchart {sens}"] + [f'    {n["id"]}["{_m(n["label"])}"]' for n in sch["noeuds"]]
    lignes += [f"    {a} {'-->' if sch['type'] == 'processus' else '<-. comparer .->'} {b}" for a, b in sch["liens"]]
    return "\n".join(lignes)


def carte_mentale(ps, chapitre, genre="scientifique"):
    noeuds = [{"id": "racine", "label": chapitre, "type": "chapitre", "parent": None, "sources": []}]
    for i, p in enumerate(ps):
        pid = f"p{i + 1}"
        noeuds.append({"id": pid, "label": p["titre"], "type": "partie", "parent": "racine", "sources": [s["id"] for s in p["segments"]][:1]})
        k = 0
        for s in p["segments"]:
            t = classer(s["texte"], genre)
            if t in ("definition", "formule", "methode", "erreur"):
                k += 1
                noeuds.append({"id": f"{pid}-{k}", "label": notion(s["texte"]) if t == "definition" else _court(s["texte"], 9), "type": t,
                               "parent": pid, "sources": [s["id"]], "incertain": incertain(s)})
    noeuds[0]["sources"] = [n["sources"][0] for n in noeuds[1:] if n["sources"]][:1]
    return {"noeuds": noeuds, "liens": [{"de": n["parent"], "vers": n["id"], "type": n["type"]} for n in noeuds if n["parent"]]}


def questions(ps, maximum=3, genre="scientifique"):
    res = []
    for p in ps:
        qs = []
        for s in p["segments"]:
            t, x = classer(s["texte"], genre), nettoyer(s["texte"])
            if t == "definition":
                qs.append({"question": f"Que signifie « {notion(s['texte'])} » ?", "reponse": x})
            elif t == "formule" and "=" in x:
                qs.append({"question": f"Complétez : {x.split('=', 1)[0].strip()} = … ?", "reponse": x})
            elif t == "methode":
                qs.append({"question": f"Comment fait-on ? ({_court(x, 4)})", "reponse": x})
            elif t == "erreur":
                qs.append({"question": "Quelle erreur faut-il éviter ici ?", "reponse": x})
            else:
                continue
            qs[-1].update(sources=[s["id"]], incertain=incertain(s), partie=p["titre"])
            if len(qs) >= maximum:
                break
        res.append({"partie": p["titre"], "questions": qs})
    return res


def construire(segments, matiere, chapitre, genre="scientifique"):
    ps = parties(segments, chapitre)
    return {"matiere": matiere, "chapitre": chapitre, "genre": genre,
            "legende": [{"type": t, "libelle": LIBELLES[t], "couleur": COULEURS[t], "icone": ICONES[t]} for t in TYPES],
            "parties": [{"titre": p["titre"], "elements": [_element(s, genre) for s in p["segments"]]} for p in ps],
            "explication": explication_simple(ps, genre), "fiche": fiche(ps, 18, genre), "schemas": schemas(ps, chapitre, genre),
            "carte": carte_mentale(ps, chapitre, genre), "questions": questions(ps, 3, genre)}


def valider(cours, segments):
    """Refuse une note incomplète ou un élément sans source connue. Renvoie la liste des problèmes (vide = valide)."""
    ids = {s["id"] for s in segments}
    pb = []
    for cle, nom in (("explication", "explication simple"), ("fiche", "fiche d'une page"), ("schemas", "schémas"), ("legende", "légende")):
        if not cours.get(cle):
            pb.append(f"{nom} absente")
    if len(cours.get("carte", {}).get("noeuds", [])) < 3:
        pb.append("carte mentale trop pauvre")
    if not any(q["questions"] for q in cours.get("questions", [])):
        pb.append("aucune question de compréhension")
    def verifier(liste, nom):
        for x in liste:
            if not x.get("sources") or not set(x["sources"]) <= ids:
                pb.append(f"{nom} sans source vérifiable : « {str(x.get('texte') or x.get('label') or x.get('question') or x.get('notion'))[:40]} »")
    verifier(cours.get("explication", []), "explication")
    verifier(cours.get("fiche", []), "fiche")
    for s in cours.get("schemas", []):
        verifier(s["noeuds"], "schéma")
    verifier([n for n in cours.get("carte", {}).get("noeuds", []) if n["parent"]], "carte")
    for q in cours.get("questions", []):
        verifier(q["questions"], "question")
    return pb


def _callout(t, texte, sources, alerte=False, pli=""):
    return [f"> [!{CALLOUTS[t]}]{pli} {ICONES[t]} {LIBELLES[t]}" + (" ⚠ à vérifier" if alerte else ""), f"> {texte} ^[{', '.join(sources)}]"]


def markdown(cours):
    """La note Obsidian « Comprendre » : callouts colorés (jarvis-*), schémas Mermaid, questions repliées."""
    L = [f"# {cours['chapitre']} — comprendre", "", f"*{cours['matiere']} · généré par JARVIS depuis la transcription ; chaque ligne cite ses passages.*", "",
         "**Légende** : " + " · ".join(f"{x['icone']} {x['libelle']}" for x in cours["legende"]), "", "## 1. Explication simple", ""]
    for e in cours["explication"]:
        L += [f"### {e['notion']}", ""] + _callout("definition", e["simple"], e["sources"], e["incertain"])
        if e["exemple"]:
            L += [""] + _callout("exemple", e["exemple"], e["sources_exemple"])
        L += ["", f"> [!jarvis-retenir] 🔎 Analogie (proposée par JARVIS) ⚠ à vérifier", f"> {e['analogie']}", ""]
    L += ["## 2. Fiche d'une page", ""]
    for e in cours["fiche"]:
        L += _callout(e["type"], e["texte"], e["sources"], e["incertain"]) + [""]
    L += ["## 3. Schémas", ""]
    for s in cours["schemas"]:
        L += [f"### {s['titre']}", "", "```mermaid", s["mermaid"], "```", f"*Passages : {', '.join(s['sources'])}*", ""]
    L += ["## 4. Carte mentale", "", "```mermaid", "mindmap", f"  root(({_m(cours['chapitre'])}))"]
    for n in cours["carte"]["noeuds"][1:]:
        L.append(("    " if n["type"] == "partie" else "      ") + _m(n["label"]))
    L += ["```", "", "## 5. Questions de compréhension", ""]
    for p in cours["questions"]:
        L += [f"### {p['partie']}", ""]
        for q in p["questions"]:
            L += [f"> [!question]- {q['question']}" + (" ⚠" if q["incertain"] else ""), f"> {q['reponse']} ^[{', '.join(q['sources'])}]", ""]
    return "\n".join(L).rstrip() + "\n"
