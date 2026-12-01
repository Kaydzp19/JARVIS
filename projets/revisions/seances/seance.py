"""
La NOTE DE SÉANCE (« Je veux réviser … ») : pur et déterministe, identique en JavaScript (demo/projets/revisions/moteur/seance.js).

  demande  : lire et construire « Je veux réviser : <chapitre> | Date : JJ/MM/AAAA | Contrôle <date> : <type> |
             Chapitres existants : [[titre]] … » (activation stricte : le message doit commencer ainsi)
  sources  : seulement celles du chapitre (titre ou contenu, même approximatif), dans la matière
  générer  : une section par appel du modèle (en-tête, quiz, fiche, cours, liens, exercices), puis assembler
  valider  : toutes les règles du gabarit (projets/revisions/gabarits/seance_revision.md), section par section
  couvrir  : chaque définition, formule, règle, date, exemple, ligne de code et tableau des sources est dans le cours
Le faux modèle ne fait que réorganiser les sources (aucune connaissance extérieure). La traçabilité (source, ligne)
et les passages ⚠ vont dans l'index, jamais dans la note.
"""

import re
from fractions import Fraction

from noyau.regions import langage
from noyau.regions.commun import fnv1a

FAMILLES = {"maths": ("math",), "nsi": ("nsi", "numerique", "informatique"),
            "sciences": ("scientifique", "physique", "svt", "chimie", "sciences de la vie"),
            "langues": ("anglais", "espagnol", "allemand", "italien", "lv1", "lv2"),
            "hgses": ("histoire", "geographie", "ses", "economique", "amc", "monde contemporain"),
            "francais": ("francais", "lettres")}
SYNONYMES = {"maths": "mathematiques", "math": "mathematiques", "nsi": "numerique sciences informatiques",
             "numerique sc inform": "numerique sciences informatiques", "ens sci": "enseignement scientifique",
             "enseign scientifique": "enseignement scientifique", "hist geo": "histoire geographie", "hg": "histoire geographie"}
EN_TETES = ["## 1. Quiz de rappel · 0–10 min", "## 2. À réviser · 10–20 min", "### Fiche de synthèse (à lire en 10 minutes)",
            "### Cours complet restructuré (référence)", "### Liens avec les autres chapitres", "## 3. Exercices type contrôle · 20–60 min"]
SECTIONS = ("entete", "objectif", "quiz", "fiche", "cours", "liens", "exercices", "autoeval", "suites")
EN_TETES_COMPLETS = ["## 0. Objectif de la séance", "## 4. Auto-évaluation", "## 5. Suites", "### Sources du cours"]
SOUS_COURS, SOUS_SEANCES = "Cours", "Seances"           # <Matière>/Cours/ (cours) et <Matière>/Seances/ (notes de séance)
TITRE_CHAPITRE = re.compile(r"^\d{2} │ \d{2} - .+$")
COURS_DU = re.compile(r"\(cours du (\d{2})/(\d{2})\)")
RELATIONS = ["Prérequis : ce chapitre s'appuie sur ses notions.", "Même idée vue autrement, utile pour comparer.",
             "Suite logique : on y réutilise les méthodes de ce chapitre.", "Application : ses exercices mobilisent ce cours.",
             "Notion voisine à ne pas confondre.", "Rappel utile avant le contrôle."]
PONCT = ",.;:!?«»()\"'"


def norm(t):
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]", " ", langage.normaliser(t))).strip()


def mots(t, n):
    return t.split()[:n]


def couper(t, n):
    m = t.split()
    return " ".join(m[:n]) if len(m) > n else t


def extrait(t, n):
    """Les n premiers mots, avec « … » si on a coupé (pour un résumé ; jamais dans une réponse du quiz)."""
    m = t.split()
    return " ".join(m[:n]) + " …" if len(m) > n else t.rstrip(".")


# ------------------------------------------------------------------
# Matières
# ------------------------------------------------------------------

def famille(matiere):
    n = norm(matiere)
    n = SYNONYMES.get(n, n)
    for f, cles in FAMILLES.items():
        if any(c in n for c in cles):
            return f
    return None


def _forme(nom):
    n = norm(nom.replace(".", " "))
    n = re.sub(r"\b(lv\d|lv|option|spe|specialite)\b", " ", n)
    n = re.sub(r"\s+", " ", n).strip()
    return SYNONYMES.get(n, n)


def rapprocher_matiere(nom, dossiers, seuil=0.5):
    """Le dossier de matière existant le plus proche (« Maths » = « Mathématiques »), sinon None : jamais de doublon."""
    a = _forme(nom)
    meilleur, score = None, 0.0
    for d in sorted(dossiers):
        b = _forme(d)
        if a == b or a.startswith(b) or b.startswith(a):
            s = 1.0
        else:
            ta, tb = set(a.split()), set(b.split())
            prefixes = sum(1 for x in ta if any(y.startswith(x[:4]) or x.startswith(y[:4]) for y in tb if len(x) >= 3 and len(y) >= 3))
            s = prefixes / max(len(ta), len(tb)) if ta and tb else 0.0
        if s > score:
            meilleur, score = d, s
    return (meilleur, score) if score >= seuil else (None, score)


# ------------------------------------------------------------------
# La demande
# ------------------------------------------------------------------

def est_demande(message):
    return norm(message).startswith("je veux reviser")


def analyser_demande(message):
    if not est_demande(message):
        return None
    corps = message.strip()
    corps = corps[corps.find(":") + 1:] if ":" in corps.split("|")[0] else corps[len("je veux réviser"):]
    parties = [p.strip() for p in corps.split("|")]
    d = {"chapitre": parties[0].strip(" :"), "date": None, "controle": None, "existants": []}
    for p in parties[1:]:
        n = norm(p)
        if n.startswith("date"):
            d["date"] = p.split(":", 1)[1].strip()
        elif n.startswith("controle"):
            tete, _, type_ = p.partition(":")
            date = tete.strip()[len("Contrôle"):].strip()
            d["controle"] = {"date": date or None, "type": type_.strip() or None}
        elif n.startswith("chapitres existants"):
            d["existants"] = re.findall(r"\[\[([^\]]+)\]\]", p)
    return d


def construire_demande(chapitre, date, controle=None, existants=()):
    """date : JJ/MM/AAAA ; controle : {"date": "JJ/MM/AAAA", "type": … ou None} ; existants : titres exacts."""
    m = f"Je veux réviser : {chapitre} | Date : {date}"
    if controle:
        m += f" | Contrôle {controle['date']}" + (f" : {controle['type']}" if controle.get("type") else "")
    if existants:
        m += " | Chapitres existants : " + " ".join(f"[[{t}]]" for t in existants)
    return m


def jjmmaaaa(iso):
    return f"{iso[8:10]}/{iso[5:7]}/{iso[0:4]}"


# ------------------------------------------------------------------
# Les sources du chapitre
# ------------------------------------------------------------------

def est_proposition(chemin):
    """« … · proposition JJ-MM.md » : une version proposée par JARVIS, pas un chapitre existant."""
    return " · proposition " in chemin.rsplit("/", 1)[-1]


def est_note_chapitre(chemin):
    nom = chemin.rsplit("/", 1)[-1]
    return bool(TITRE_CHAPITRE.match(nom[:-3] if nom.endswith(".md") else nom))


def dans(chemin, matiere, sous=()):
    """Le fichier est directement dans <Matière>/ ou dans un de ses sous-dossiers donnés (Cours, Seances)."""
    if not chemin.startswith(matiere + "/"):
        return False
    reste = chemin[len(matiere) + 1:]
    return "/" not in reste or (reste.count("/") == 1 and reste.split("/")[0] in sous)


def chapitres_existants(fichiers, matiere):
    """Les titres exacts des notes de chapitre déjà présentes dans le dossier de la matière (caractère pour caractère)."""
    return sorted(f["chemin"].rsplit("/", 1)[-1][:-3] for f in fichiers
                  if dans(f["chemin"], matiere, (SOUS_SEANCES,)) and est_note_chapitre(f["chemin"])
                  and not f.get("marqueur_icloud") and not est_proposition(f["chemin"]))


def est_conflit(chemin, chemins):
    """Copie en conflit iCloud : « Note 2.md » à côté de « Note.md », ou un nom qui contient conflit / conflict."""
    nom = chemin.rsplit("/", 1)[-1]
    n = langage.normaliser(nom)
    if "conflit" in n or "conflict" in n:
        return True
    m = re.match(r"^(.*) \d\.md$", chemin)
    return bool(m and f"{m.group(1)}.md" in chemins)


def trouver_sources(chapitre, matiere, fichiers, cours_pronote=(), seuil=0.34):
    """Les notes en vrac (et cours Pronote) qui parlent du chapitre. Renvoie (sources, ignorés avec raison)."""
    cle = set(langage.mots(chapitre))
    sources, ignores = [], []
    if not cle:
        return sources, ignores
    chemins = {f["chemin"] for f in fichiers}
    for f in sorted(fichiers, key=lambda x: x["chemin"]):
        ch = f["chemin"]
        if not dans(ch, matiere, (SOUS_COURS,)) or est_note_chapitre(ch):
            continue
        if f.get("marqueur_icloud"):
            ignores.append({"chemin": ch, "raison": "fichier pas encore téléchargé (marqueur iCloud) : pas lu"})
            continue
        if f.get("conflit") or est_conflit(ch, chemins):
            ignores.append({"chemin": ch, "raison": "copie en conflit iCloud : signalée, pas utilisée"})
            continue
        lignes = f["texte"].splitlines()
        tete = set(langage.mots(" ".join(lignes[:1]) + " " + ch.rsplit("/", 1)[-1][:-3]))
        tout = set(langage.mots(f["texte"]))
        s = (2 * len(cle & tete) + len(cle & tout)) / (3 * len(cle))
        if s >= seuil:
            sources.append({"fichier": ch.rsplit("/", 1)[-1], "texte": f["texte"], "score": round(s, 6)})
    for c in cours_pronote:
        if set(langage.mots(c["titre"])) & cle and c.get("matiere_dossier") == matiere:
            sources.append({"fichier": f"Pronote {c['date']} — {c['titre']}", "texte": c["texte"], "score": 1.0, "pronote": True})
    return sources, ignores


def elements(sources):
    """Chaque information des sources, avec son type, sa sous-partie et sa provenance (source, ligne)."""
    res, partie, titre_cours, date_cours = [], None, None, None
    for s in sources:
        lignes, code, table, partie = s["texte"].splitlines(), None, None, None
        premiere = True
        for k, brut in enumerate(lignes):
            ligne = brut.rstrip()
            ref = {"source": s["fichier"], "ligne": k + 1}
            if code is not None:
                if ligne.startswith("```"):
                    res.append(dict(code, partie=partie))
                    code = None
                else:
                    code["lignes"].append(ligne)
                continue
            if ligne.startswith("```"):
                code = {"type": "code", "langage": ligne[3:].strip() or "text", "lignes": [], **ref}
                continue
            if ligne.startswith("|"):
                if table is None:
                    table = {"type": "tableau", "lignes": [], "partie": partie, **ref}
                    res.append(table)
                table["lignes"].append(ligne)
                continue
            table = None
            t = ligne.strip()
            if not t:
                continue
            m = COURS_DU.search(t)
            if t.startswith("# ") or (premiere and not t.endswith(".") and not s.get("pronote")):
                titre = COURS_DU.sub("", t.lstrip("# ")).strip()
                titre_cours = titre_cours or titre
                if m and not date_cours:
                    date_cours = (m.group(1), m.group(2))
                partie = titre
                premiere = False
                continue
            premiere = False
            if t.startswith("## "):
                partie = t[3:].strip()
                continue
            n = langage.normaliser(t)
            gauche, sep, droite = t.partition(" : ")
            if n.startswith("exemple"):
                e = {"type": "exemple", "texte": droite or t}
            elif n.startswith(("attention", "piege")):
                e = {"type": "piege", "texte": droite or t}
            elif n.startswith("methode"):
                e = {"type": "methode", "texte": droite or t}
            elif n.startswith(("regle", "propriete")):
                e = {"type": "regle", "texte": droite or t}
            elif n.startswith("formule"):
                e = {"type": "formule", "texte": droite or t, "terme": "Formule"}
            elif n.startswith("donnees"):
                e = {"type": "donnees", "texte": droite or t}
            elif n.startswith("vocabulaire"):
                mot, _, trad = (droite or t).partition(" = ")
                e = {"type": "vocabulaire", "texte": droite, "mot": mot.strip(), "traduction": trad.strip()}
            elif t.endswith(":") and not droite:
                e = {"type": "point", "texte": t}
            elif sep and len(gauche.split()) <= 4:
                e = {"type": "definition", "terme": gauche.strip(PONCT + " "), "texte": droite}
            elif re.search(r"\b(1[5-9]\d\d|20\d\d)\b", t):
                e = {"type": "date", "texte": t}
            elif "=" in t or "√" in t:
                e = {"type": "formule", "texte": t, "terme": "Formule"}
            else:
                e = {"type": "point", "texte": t}
            res.append(dict(e, partie=partie, **ref))
        if code is not None:
            res.append(dict(code, partie=partie))
    return res, titre_cours, date_cours


# ------------------------------------------------------------------
# Génération (faux modèle déterministe ; une section = un appel)
# ------------------------------------------------------------------

def _maths(x):
    """Une formule ou une expression en LaTeX ($…$) ; on garde les symboles du cours."""
    return f"${x.strip().rstrip('.')}$"


def _formule(e, fam):
    return _maths(e["texte"]) if fam in ("maths", "sciences") else e["texte"]


def _nombre(t):
    return Fraction(t.replace(",", "."))


def evaluer(expr, valeurs):
    """Petit évaluateur exact (+ − × / et parenthèses) pour vérifier un corrigé par le calcul. None si impossible."""
    t = expr.replace("×", "*").replace("−", "-").replace(" ", "")
    for k, v in valeurs.items():
        t = re.sub(rf"(?<![A-Za-z]){k}(?![A-Za-z])", f"({v})", t)
    if not re.fullmatch(r"[0-9.,()+\-*/]+", t):
        return None
    jetons = re.findall(r"\d+(?:[.,]\d+)?|[()+\-*/]", t)
    pos = [0]

    def lire():
        return jetons[pos[0]] if pos[0] < len(jetons) else None

    def facteur():
        j = lire()
        pos[0] += 1
        if j == "(":
            v = somme()
            pos[0] += 1
            return v
        if j == "-":
            return -facteur()
        return _nombre(j)

    def produit():
        v = facteur()
        while lire() in ("*", "/"):
            op = lire()
            pos[0] += 1
            w = facteur()
            v = v * w if op == "*" else v / w
        return v

    def somme():
        v = produit()
        while lire() in ("+", "-"):
            op = lire()
            pos[0] += 1
            w = produit()
            v = v + w if op == "+" else v - w
        return v
    try:
        return somme()
    except (ZeroDivisionError, TypeError, IndexError):
        return None


def _fr(x):
    """Un nombre exact au format français (3 décimales au plus)."""
    if x.denominator == 1:
        return str(x.numerator)
    v = round(float(x), 3)
    return (f"{v:.3f}".rstrip("0").rstrip(".")).replace(".", ",")


def gen_entete(ctx, defauts):
    jj, mm = ctx["date_cours"] or (ctx["date"][0:2], ctx["date"][3:5])
    nom = re.sub(r"[/\\:]", " ", ctx["nom_chapitre"]).strip()
    nom = re.sub(r"\s+", " ", nom)
    if "titre_deux_points" in defauts:
        nom = nom + " : rappel"
    tags = [norm(ctx["nom_chapitre"]).replace(" ", "_") or "chapitre", "revision", norm(ctx["concept"]).replace(" ", "_") or "notion"]
    titre = f"{jj} │ {mm} - {nom}"
    return titre, ("---\n" f"date: {ctx['date']}\nmatiere: {ctx['matiere']}\ntags: [{', '.join(tags)}]\nstatut: {ctx['statut']}\n---\n\n# {titre}\n")


def _sujet(e):
    return e.get("terme") or " ".join(mots(e["texte"], 4))


def gen_quiz(ctx, defauts):
    E = ctx["elements"]
    defs = [e for e in E if e["type"] in ("definition", "date", "regle")]
    apps = [e for e in E if e["type"] in ("exemple", "formule", "vocabulaire", "donnees")] or defs
    pieges = [e for e in E if e["type"] == "piege"] + [e for e in E if e["type"] in ("regle", "methode")]
    qs = []
    for k in range(3):
        e = defs[k % len(defs)] if defs else E[k % len(E)]
        q = f"Que désigne « {couper(e['terme'], 6)} » ?" if e["type"] == "definition" else f"Complète : « {' '.join(mots(e['texte'], 6))} … » ?"
        qs.append((q, couper(e["texte"], 25)))
    for k in range(3):
        e = apps[k % len(apps)]
        if e["type"] == "vocabulaire":
            qs.append((f"Traduis en anglais : « {couper(e['traduction'], 8)} » ?", e["mot"]))
        elif e["type"] == "formule":
            gauche = e["texte"].split("=")[0].strip()
            qs.append((f"Écris la formule qui donne {couper(gauche, 6)} ?", couper(_formule(e, ctx["famille"]), 25)))
        else:
            qs.append((f"Application : complète « {' '.join(mots(e['texte'], 6))} … » ?", couper(e["texte"], 25)))
    for k in range(2):
        e = pieges[k % len(pieges)] if pieges else E[k % len(E)]
        q = (f"Quelle erreur éviter : « {' '.join(mots(e['texte'], 7))} … » ?" if k == 0 else f"Pourquoi retenir : « {' '.join(mots(e['texte'], 6))} … » ?")
        qs.append((q, couper(e["texte"], 25)))
    if "quiz_7" in defauts:
        qs = qs[:7]
    lignes = [EN_TETES[0], ""]
    for n, (q, r) in enumerate(qs, 1):
        q = couper(q.replace("  ", " "), 15)
        lignes += [f"> [!question]- {n}. {q if q.endswith('?') else q + ' ?'}", f"> {r}", ""]
    return "\n".join(lignes)


def gen_fiche(ctx, defauts):
    E, fam = ctx["elements"], ctx["famille"]
    lignes = [EN_TETES[1], "", EN_TETES[2], ""]
    for e in [x for x in E if x["type"] in ("definition", "formule")][:8]:
        lignes += [f"> [!definition] {e['terme']}", f"> {_formule(e, fam) if e['type'] == 'formule' else e['texte']}", ""]
    methodes = [e for e in E if e["type"] == "methode"][:5]
    if methodes:
        lignes += ["**Méthodes**", ""] + [f"{k}. {e['texte']}" for k, e in enumerate(methodes, 1)] + [""]
    for e in [x for x in E if x["type"] == "piege"][:5]:
        lignes += ["> [!warning] Piège", f"> {e['texte']}", ""]
    voc = [e for e in E if e["type"] == "vocabulaire"][:15]
    if voc:
        lignes += ["**Vocabulaire clé**", ""] + [f"- [[{e['mot']}]] : {e['traduction']}" for e in voc] + [""]
    if "citation" in defauts:
        lignes.insert(4, "Selon le cours [1], voici l'essentiel.")
    return "\n".join(lignes)


def gen_cours(ctx, defauts):
    E, fam = ctx["elements"], ctx["famille"]
    a_couvrir = [e for e in E if e["type"] != "vocabulaire"]
    if "omission" in defauts:
        a_couvrir = [e for e in a_couvrir if not (e["type"] == "exemple")][:]
        a_couvrir = a_couvrir + [e for e in E if e["type"] == "exemple"][1:]
    lignes, parties = [EN_TETES[3], ""], []
    for e in a_couvrir:
        p = e.get("partie") or ctx["nom_chapitre"]
        if p not in parties:
            parties.append(p)
    for p in parties:
        lignes += [f"#### {p}", ""]
        lies, resume = set(), []
        for e in [x for x in a_couvrir if (x.get("partie") or ctx["nom_chapitre"]) == p]:
            t = e["type"]
            if t == "definition":
                terme = e["terme"] if e["terme"] in lies else f"[[{e['terme']}]]"
                lies.add(e["terme"])
                lignes += [f"> [!definition] {terme}", f"> {e['texte']}", ""]
                resume.append(f"{e['terme']} : {extrait(e['texte'], 14)}")
            elif t == "formule":
                lignes += ["> [!definition] Formule", f"> {_formule(e, fam)}", ""]
                resume.append(f"Formule : {_formule(e, fam)}")
            elif t == "exemple":
                lignes += ["> [!example] Exemple", f"> {_formule(e, fam) if fam == 'maths' and '=' in e['texte'] and False else e['texte']}", ""]
            elif t == "piege":
                lignes += ["> [!warning] Piège", f"> {e['texte']}", ""]
            elif t == "code":
                lignes += [f"```{e['langage']}"] + e["lignes"] + ["```", ""]
            elif t == "tableau":
                lignes += e["lignes"] + [""]
            elif t == "methode":
                lignes += [f"**Méthode** : {e['texte']}", ""]
            elif t == "regle":
                lignes += [f"**Règle** : {e['texte']}", ""]
                resume.append(extrait(e["texte"], 14))
            elif t == "date":
                lignes += [f"- {e['texte']}", ""]
                resume.append(extrait(e["texte"], 14))
            elif t == "donnees":
                lignes += [f"Données : {e['texte']}", ""]
            else:
                lignes += [e["texte"], ""]
        if resume:
            lignes += ["> [!abstract] À retenir"] + [f"> {x}" for x in resume[:3]] + [""]
        if "callout_sans_chevron" in defauts and resume:
            lignes.insert(len(lignes) - 1, "ligne oubliée sans chevron")
    return "\n".join(lignes)


def gen_liens(ctx, defauts):
    cibles = list(ctx["existants"]) or list(ctx["titres_sources"])
    v = set(langage.mots(ctx["nom_chapitre"]))
    cibles.sort(key=lambda t: (-len(v & set(langage.mots(t))), t))
    cibles = cibles[:6]
    if "lien_inexistant" in defauts:
        cibles = cibles[:2] + ["01 │ 01 - Chapitre qui n'existe pas"]
    lignes = [EN_TETES[4], ""]
    for k, t in enumerate(cibles):
        lignes.append(f"- [[{t}]] : {RELATIONS[k % len(RELATIONS)]}")
    return "\n".join(lignes) + "\n"


def _exercices_famille(ctx):
    """Énoncés et corrigés tirés des sources ; les calculs sont faits (et vérifiés) par le code quand c'est possible."""
    E, fam = ctx["elements"], ctx["famille"]
    defs = [e for e in E if e["type"] == "definition"]
    ex = [e for e in E if e["type"] == "exemple"]
    pieges = [e for e in E if e["type"] == "piege"]
    meth = [e for e in E if e["type"] in ("methode", "regle")]
    verifs = []
    res = []
    d2 = defs[:2] or E[:2]
    res.append(("Définitions", ["Donne la définition des notions suivantes : " + ", ".join(_sujet(e) for e in d2) + "."],
                [f"{_sujet(e)} : {e['texte']}" for e in d2] + ["Erreur fréquente : réciter sans illustrer ; ajoute un exemple du cours."]))
    if fam == "maths":
        h = fnv1a(ctx["nom_chapitre"] + ctx["date"])
        r1, r2 = 1 + h % 4, 5 + (h // 7) % 4
        b, c = -(r1 + r2), r1 * r2
        delta = b * b - 4 * c
        ok = all(x * x + b * x + c == 0 for x in (r1, r2))
        verifs.append({"exercice": 2, "verifie": ok, "calcul": f"f({r1}) = f({r2}) = 0"})
        res.append(("Calcul du discriminant", [f"Soit $f(x) = x^2 {b:+d}x {c:+d}$. Calcule $\\Delta$ puis les racines de $f$."],
                    [f"$\\Delta = b^2 - 4ac = ({b})^2 - 4 \\times 1 \\times {c} = {delta}$.",
                     f"$\\Delta > 0$ donc deux racines : $x_1 = {r1}$ et $x_2 = {r2}$.",
                     "Erreur fréquente : " + (pieges[0]["texte"] if pieges else "oublier le signe de b.")]))
    elif fam == "sciences" and any(e["type"] == "formule" for e in E) and any(e["type"] == "donnees" for e in E):
        f = next(e for e in E if e["type"] == "formule")
        don = next(e for e in E if e["type"] == "donnees")
        vals = {k.strip(): v.strip() for k, _, v in (x.partition("=") for x in don["texte"].split(";"))}
        gauche, _, expr = f["texte"].partition("=")
        v = evaluer(expr, vals)
        verifs.append({"exercice": 2, "verifie": v is not None, "calcul": f"{gauche.strip()} = {_fr(v) if v is not None else '?'}"})
        res.append(("Calcul avec unités", [f"Avec les données du cours ({don['texte']}), calcule {gauche.strip()} à l'aide de la formule {_maths(f['texte'])}."],
                    [f"On remplace : {_maths(f['texte'])}.", f"Résultat : {gauche.strip()} ≈ {_fr(v) if v is not None else '?'} W/m².",
                     "Erreur fréquente : " + (pieges[0]["texte"] if pieges else "oublier l'unité.")]))
    elif fam == "nsi" and any(e["type"] == "code" for e in E):
        c = next(e for e in E if e["type"] == "code")
        verifs.append({"exercice": 2, "verifie": False, "calcul": "trace d'exécution non vérifiée par le code"})
        res.append(("Lecture de code", ["Lis ce code et donne, ligne par ligne, ce qu'il fait (trace d'exécution) :", f"```{c['langage']}"] + c["lignes"] + ["```"],
                    [f"Ligne {k + 1} : {l.strip()}" for k, l in enumerate(c["lignes"])] + ["Erreur fréquente : " + (pieges[0]["texte"] if pieges else "confondre indice et valeur.")]))
    else:
        e = ex[0] if ex else (E[1] if len(E) > 1 else E[0])
        res.append(("Application directe", [f"Explique avec tes mots cet exemple du cours : « {e['texte']} »."],
                    [f"Éléments attendus : {e['texte']}", "Erreur fréquente : " + (pieges[0]["texte"] if pieges else "réciter sans expliquer.")]))
    m = meth[0] if meth else (ex[0] if ex else E[0])
    res.append(("Méthode", [f"Applique la méthode du cours : « {m['texte'].rstrip('.')} » à l'exemple suivant : " + (ex[-1]["texte"].rstrip(".") if ex else "un cas du cours") + "."],
                [f"Étape 1 : {m['texte']}", "Étape 2 : appliquer pas à pas à l'exemple : " + (ex[-1]["texte"] if ex else "cas du cours"),
                 "Erreur fréquente : " + (pieges[-1]["texte"] if pieges else "sauter une étape.")]))
    synth = {"maths": "Problème de synthèse", "nsi": "Écrire une fonction", "sciences": "Synthèse argumentée",
             "langues": "Expression écrite (80 à 120 mots)", "hgses": "Paragraphe argumenté", "francais": "Plan de commentaire"}.get(fam, "Synthèse")
    if fam == "langues":
        enonce = ["Write 80 to 120 words about an experience that changed you, using the present perfect, since and for."]
    elif fam == "nsi":
        enonce = ["Sur papier, écris une fonction qui reçoit une liste et renvoie la somme de ses éléments, en suivant la méthode du cours."]
    else:
        enonce = [f"Rédige une synthèse sur « {ctx['nom_chapitre']} » qui mobilise toutes les notions du cours, avec un exemple pour chacune."]
    corr = [f"{_sujet(e)} : {couper(e['texte'], 20)}" for e in (defs or E)[:4]]
    if fam == "nsi":
        code = next((e for e in E if e["type"] == "code" and any("for" in l for l in e["lignes"])), None)
        corr = ["Méthode : initialiser un accumulateur, parcourir la liste, renvoyer l'accumulateur."] + (["Code du cours : " + " ; ".join(l.strip() for l in code["lignes"])] if code else [])
    res.append((synth, enonce, ["Éléments attendus :"] + corr))
    if ctx["controle"]:
        p = pieges or meth or E
        res.append(("Spécial contrôle : pièges", ["Pour chaque piège du cours, explique l'erreur et comment l'éviter : " + " ; ".join(f"« {extrait(x['texte'], 12)} »" for x in p[:3]) + "."],
                    [f"{couper(x['texte'], 25)}" for x in p[:3]]))
    return res, verifs


def gen_exercices(ctx, defauts):
    exos, verifs = _exercices_famille(ctx)
    points = [2, 3, 4, 5, 6] if len(exos) == 5 else [3, 4, 5, 8]
    if "bareme_19" in defauts:
        points = points[:-1] + [points[-1] - 1]
    lignes = [EN_TETES[5], "", f"Barème total : {sum(points)} points", ""]
    for n, ((titre, enonce, corrige), p) in enumerate(zip(exos, points), 1):
        lignes += [f"### Exercice {n} ({p} pts) · {titre}", ""] + enonce + ["", "> [!faq]- Voir la solution / corrigé détaillé"]
        lignes += [f"> - {c}" for c in corrige] + [""]
    ctx["verifications"] = verifs
    return "\n".join(lignes)


def gen_objectif(ctx, defauts):
    termes = [e["terme"] for e in ctx["elements"] if e["type"] == "definition"][:4]
    quand = f" avant le contrôle du {ctx['controle']['date']}" if ctx.get("controle") and ctx["controle"].get("date") else ""
    lignes = [EN_TETES_COMPLETS[0], "", f"Savoir expliquer et appliquer « {ctx['nom_chapitre']} »{quand}."]
    if termes:
        lignes.append("Notions clés : " + ", ".join(termes) + ".")
    return "\n".join(lignes) + "\n"


def gen_autoeval(ctx, defauts):
    return "\n".join([EN_TETES_COMPLETS[1], "", "- [ ] Facile : j'ai tout réussi sans regarder le cours.",
                      "- [ ] Correct : quelques hésitations, corrigées avec la fiche.", "- [ ] Difficile : je dois revoir le cours.",
                      "", "Répondez d'un geste dans JARVIS, ou photographiez votre copie dans 00_Depot/ : elle sera corrigée.", ""])


def gen_suites(ctx, defauts):
    lignes = [EN_TETES_COMPLETS[2], "", "- Prochaine révision : planifiée selon votre ressenti (répétition espacée).",
              "- Si c'était difficile : une séance de rattrapage vous sera proposée.", "", EN_TETES_COMPLETS[3], ""]
    sources = [] if "sans_sources" in defauts else ctx["sources_liste"]
    lignes += sources
    return "\n".join(lignes) + "\n"


GENERATEURS = {"objectif": gen_objectif, "quiz": gen_quiz, "fiche": gen_fiche, "cours": gen_cours, "liens": gen_liens,
               "exercices": gen_exercices, "autoeval": gen_autoeval, "suites": gen_suites}


def assembler(sections):
    return "\n".join([sections["entete"], sections["objectif"], sections["quiz"], "---", "", sections["fiche"], sections["cours"],
                      sections["liens"], "---", "", sections["exercices"], "---", "", sections["autoeval"], sections["suites"]]).rstrip() + "\n"


# ------------------------------------------------------------------
# Validateur (en code : toutes les règles du gabarit)
# ------------------------------------------------------------------

def _callouts(texte):
    err, dans = [], False
    for l in texte.splitlines():
        if l.startswith("> [!"):
            dans = True
        elif dans and l.strip() and not l.startswith(">"):
            err.append(f"ligne de callout sans « > » : « {couper(l, 6)} »")
            dans = False
        elif not l.strip():
            dans = False
    return err


def valider_section(nom, texte, ctx):
    e = []
    if re.search(r"(^|[\s(])\[\d+\]", texte, re.M):
        e.append("citation ou numéro de source interdit")
    if re.search(r"\^[pt]\d", texte) or "<!--" in texte or "{{" in texte:
        e.append("balise technique interdite")
    if re.search(r"`[^`\n]*\[\[[^\]]*\]\][^`\n]*`", texte):
        e.append("accents graves autour de [[ ]]")
    if "````" in texte:
        e.append("conteneur à quatre accents graves dans le fichier")
    e += _callouts(texte)
    notions = {x["terme"] for x in ctx["elements"] if x["type"] == "definition"} | {x["mot"] for x in ctx["elements"] if x["type"] == "vocabulaire"}
    notions |= set(ctx["titres_sources"])          # les sources du cours peuvent être citées
    autorises = set(ctx["existants"]) or set(ctx["titres_sources"])
    for cible in re.findall(r"\[\[([^\]]+)\]\]", texte):
        if TITRE_CHAPITRE.match(cible):
            if cible not in autorises:
                e.append(f"lien vers un chapitre inexistant ou d'une autre matière : {cible}")
        elif cible not in notions:
            e.append(f"lien vers une notion non définie dans le cours : {cible}")
    for l in texte.splitlines():
        s = l.lstrip("> ").strip()
        if s.startswith("```") and s != "```" and not re.fullmatch(r"```[a-z0-9+#-]+", s):
            e.append("bloc de code sans langage valide")
    if nom == "objectif" and (not texte.startswith(EN_TETES_COMPLETS[0]) or "Savoir" not in texte):
        e.append("objectif de la séance manquant")
    if nom == "autoeval" and not all(f"- [ ] {x}" in texte for x in ("Facile", "Correct", "Difficile")):
        e.append("auto-évaluation : les trois cases facile / correct / difficile sont attendues")
    if nom == "suites":
        if EN_TETES_COMPLETS[3] not in texte or not re.search(r"^- (\[\[|Pronote)", texte, re.M):
            e.append("aucune source du cours citée : la note est refusée")
    if nom == "entete":
        m = re.match(r"^---\ndate: (\d{2}/\d{2}/\d{4})\nmatiere: (.+)\ntags: \[(.+)\]\nstatut: (optimisé|à relire)\n---\n\n# (.+)\n$", texte)
        if not m:
            e.append("YAML ou titre mal formés (date JJ/MM/AAAA, matiere, tags, statut)")
        else:
            titre = m.group(5)
            if not re.fullmatch(r"\d{2} │ \d{2} - [^/\\:]+", titre):
                e.append("titre : format « JJ │ MM - Nom » sans / \\ ni :")
            if m.group(2) != ctx["matiere"]:
                e.append("matière du YAML différente du dossier")
    elif nom == "quiz":
        qs = re.findall(r"^> \[!question\]- (\d+)\. (.+)\n> (.+)$", texte, re.M)
        if [int(q[0]) for q in qs] != list(range(1, 9)):
            e.append(f"le quiz doit avoir exactement 8 questions numérotées (trouvé {len(qs)})")
        for n, q, r in qs:
            if len(q.split()) > 15:
                e.append(f"question {n} : plus de 15 mots")
            if len(r.split()) > 25:
                e.append(f"réponse {n} : plus de 25 mots")
        if len(qs) == 8 and not all(qs[k][1].startswith(("Quelle erreur", "Pourquoi")) for k in (6, 7)):
            e.append("les questions 7 et 8 doivent être des pièges (« Quelle erreur… », « Pourquoi… »)")
    elif nom == "fiche":
        n = texte.count("> [!definition]")
        if not 1 <= n <= 8:
            e.append(f"fiche : 1 à 8 définitions ou formules attendues (trouvé {n})")
        if texte.count("> [!warning]") > 5:
            e.append("fiche : 5 pièges au plus")
        if ctx["famille"] in ("maths", "sciences") and "$" not in texte:
            e.append("fiche : formules en LaTeX ($…$) attendues")
        if ctx["famille"] == "langues":
            voc = re.findall(r"^- \[\[[^\]]+\]\] : \S", texte, re.M)
            if not 1 <= len(voc) <= 15:
                e.append("langues : vocabulaire clé de 1 à 15 mots en [[ ]] avec traduction")
    elif nom == "cours":
        if "#### " not in texte:
            e.append("cours : sous-titres ### ou #### attendus")
        if "> [!abstract]" not in texte:
            e.append("cours : un [!abstract] par grande partie")
    elif nom == "liens":
        liens = re.findall(r"^- \[\[([^\]]+)\]\] : (.+)$", texte, re.M)
        possibles = len(set(ctx["existants"]) or set(ctx["titres_sources"]))
        if not min(3, possibles) <= len(liens) <= 6:
            e.append(f"liens : 3 à 6 liens attendus (trouvé {len(liens)})")
        if any(len(p.split()) < 4 for _, p in liens):
            e.append("liens : chaque lien doit être suivi d'une phrase de relation")
    elif nom == "exercices":
        exos = re.findall(r"^### Exercice (\d+) \((\d+) pts\) · (.+)$", texte, re.M)
        if not 4 <= len(exos) <= 5 or [int(x[0]) for x in exos] != list(range(1, len(exos) + 1)):
            e.append("exercices : 4 ou 5 exercices numérotés « ### Exercice N (X pts) · Titre »")
        if sum(int(x[1]) for x in exos) != 20 or "Barème total : 20 points" not in texte:
            e.append("exercices : barème total de 20 points, affiché")
        if texte.count("> [!faq]- Voir la solution / corrigé détaillé") != len(exos):
            e.append("exercices : une correction « > [!faq]- Voir la solution / corrigé détaillé » par exercice")
    return e


def valider(sections, ctx):
    res = {n: valider_section(n, sections[n], ctx) for n in SECTIONS}
    note = assembler(sections)
    pos = [note.find(h) for h in [EN_TETES_COMPLETS[0]] + EN_TETES + EN_TETES_COMPLETS[1:]]
    if -1 in pos or pos != sorted(pos):
        res["cours"] = res["cours"] + ["structure : les trois grandes parties doivent être dans l'ordre"]
    return res


# ------------------------------------------------------------------
# Couverture des sources
# ------------------------------------------------------------------

TYPES_COUVERTS = ("definition", "formule", "regle", "date", "exemple", "code", "tableau")


def _cle(t):
    t = t.replace("[[", "").replace("]]", "").replace("$", "").replace("**", "")
    return norm(t)


def couverture(elements_, cours):
    c = _cle(cours)
    attendus, manquants = [], []
    for e in elements_:
        if e["type"] not in TYPES_COUVERTS:
            continue
        morceaux = e["lignes"] if e["type"] in ("code", "tableau") else [e["texte"]]
        for m in morceaux:
            k = _cle(m)
            if not k:
                continue
            attendus.append(k)
            if k not in c:
                manquants.append({"type": e["type"], "texte": m, "source": e["source"], "ligne": e["ligne"]})
    total = len(attendus)
    return {"total": total, "presents": total - len(manquants), "manquants": manquants,
            "taux": (total - len(manquants)) / total if total else 1.0}


# ------------------------------------------------------------------
# Tout ensemble : préparer une séance
# ------------------------------------------------------------------

def preparer(demande, matiere, fichiers, cours_pronote=(), r=None, defauts=(), max_regenerations=2):
    """demande : texte « Je veux réviser … » (ou dict déjà lu). Renvoie le résultat, sans rien écrire."""
    r = dict({"etape_validation": True, "etape_couverture": True, "etape_regeneration": True, "statut_a_relire_si_incertain": True}, **(r or {}))
    d = analyser_demande(demande) if isinstance(demande, str) else demande
    if d is None:
        return {"statut": "conversation", "message": "Pas de « Je veux réviser » : réponse normale, sans format."}
    sources, ignores = trouver_sources(d["chapitre"], matiere, fichiers, cours_pronote)
    if not sources:
        return {"statut": "introuvable", "message": f"CHAPITRE_INTROUVABLE : il te manque le cours de « {d['chapitre']} » en {matiere}.",
                "ignores": ignores, "demande": d}
    els, titre_cours, date_cours = elements(sources)
    fam = famille(matiere)
    incert = []
    if fam is None:
        incert.append({"type": "matiere_inconnue", "texte": f"matière « {matiere} » inconnue : gabarit générique", "note": False})
    if d.get("controle") and not d["controle"].get("type"):
        incert.append({"type": "type_epreuve", "texte": "type d'épreuve inconnu : exercices de consolidation ; à renseigner une fois", "note": False})
    for i in ignores:
        incert.append({"type": "icloud", "texte": f"{i['chemin']} : {i['raison']}", "note": False})
    ctx = {"matiere": matiere, "famille": fam or "generique", "date": d["date"], "controle": d.get("controle"), "existants": d["existants"],
           "titres_sources": sorted(s["fichier"][:-3] for s in sources if s["fichier"].endswith(".md")),
           "elements": els, "nom_chapitre": titre_cours or d["chapitre"], "date_cours": date_cours,
           "concept": next((e["terme"] for e in els if e["type"] == "definition"), d["chapitre"]), "statut": "optimisé",
           "sources_liste": [f"- [[{s['fichier'][:-3]}]]" for s in sources if s["fichier"].endswith(".md")]
           + [f"- Pronote : {s['fichier'][8:]}" for s in sources if s.get("pronote")]}
    sections, tentatives = {}, {}
    titre, sections["entete"] = gen_entete(ctx, defauts if "titre_deux_points" in defauts else ())
    for n, g in GENERATEURS.items():
        sections[n] = g(ctx, defauts)
    tentatives = {n: 1 for n in SECTIONS}
    def verifier_tout():
        v = valider(sections, ctx)
        if r["etape_couverture"] and r.get("refuser_si_couverture_incomplete", True):
            cv = couverture(els, sections["cours"])
            if cv["manquants"]:
                v["cours"] = v["cours"] + [f"couverture incomplète : {len(cv['manquants'])} élément(s) du cours absent(s)"]
        return v

    validation = verifier_tout() if r["etape_validation"] else {n: [] for n in SECTIONS}
    regenerations = []
    while r["etape_validation"] and r["etape_regeneration"] and any(validation.values()):
        fautives = [n for n in SECTIONS if validation[n]]
        if any(tentatives[n] > max_regenerations for n in fautives):
            break
        for n in fautives:
            regenerations.append({"section": n, "erreurs": validation[n], "tentative": tentatives[n] + 1})
            if n == "entete":
                titre, sections["entete"] = gen_entete(ctx, ())
            else:
                sections[n] = GENERATEURS[n](ctx, ())
            tentatives[n] += 1
        validation = verifier_tout()
    erreurs = {n: v for n, v in validation.items() if v}
    cov = couverture(els, sections["cours"]) if r["etape_couverture"] else None
    for v in ctx.get("verifications", []):
        if not v["verifie"]:
            incert.append({"type": "corrige", "texte": f"exercice {v['exercice']} : {v['calcul']}", "note": True})
    if cov and cov["manquants"]:
        incert += [{"type": "couverture", "texte": f"absent du cours : « {couper(m['texte'], 10)} » ({m['source']}, ligne {m['ligne']})", "note": True}
                   for m in cov["manquants"]]
    if r["statut_a_relire_si_incertain"] and any(i["note"] for i in incert):
        ctx["statut"] = "à relire"
        titre, sections["entete"] = gen_entete(ctx, ())
    if erreurs:
        return {"statut": "refusee", "message": "La note ne respecte pas le gabarit après 2 régénérations : rien n'est écrit.",
                "erreurs": erreurs, "regenerations": regenerations, "incertitudes": incert, "demande": d}
    note = assembler(sections)
    trace = [{"element": couper(e.get("texte") or " ".join(e.get("lignes", [])), 8), "source": e["source"], "ligne": e["ligne"]}
             for e in els if e["type"] in TYPES_COUVERTS]
    cartes = re.findall(r"^> \[!question\]- \d+\. (.+)\n> (.+)$", sections["quiz"], re.M)
    return {"statut": "ok", "titre": titre, "fichier": f"{matiere}/{r.get('dossier_seances', SOUS_SEANCES)}/{titre}.md".replace("//", "/"),
            "note": note, "sections": sections,
            "regenerations": regenerations, "premier_coup": not regenerations, "couverture": cov, "incertitudes": incert,
            "tracabilite": trace, "sources": [s["fichier"] for s in sources], "cartes": [{"question": q, "reponse": a} for q, a in cartes],
            "verifications": ctx.get("verifications", []), "demande": d, "famille": ctx["famille"]}
