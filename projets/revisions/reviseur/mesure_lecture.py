"""
Mesurer le TAUX D'ERREUR DE LECTURE d'une vraie transcription (jour 1 sur le PC) :
    python3 jarvis.py manuscrit mesurer <Projet> <transcription.md> <verite.txt>

verite.txt : ce qui est VRAIMENT écrit sur la page, tapé par Kayd (une fois, pour la mesure).
On aligne mot à mot (distance d'édition) : erreurs, erreurs SILENCIEUSES (mot faux sans ⚠), passages ⚠.
"""

import re

from projets.revisions.reviseur.depot_moteur import segments_md

MARQUE = re.compile(r"⚠\[([^\]]*)\]")


def mots_de_transcription(md):
    """[(mot lu, incertain ?)] dans l'ordre ; pour un ⚠ on prend la première option."""
    res = []
    for texte in segments_md(md).values():
        texte = texte.replace("**", "").replace("> Marge : ", "")
        pos = 0
        for m in MARQUE.finditer(texte):
            res += [(w, False) for w in texte[pos:m.start()].split()]
            premiere = m.group(1).split("·")[0].split("|")[0].strip()
            res.append((premiere, True))
            pos = m.end()
        res += [(w, False) for w in texte[pos:].split() if not w.startswith("~~")]
    return res


def aligner(lus, vrais):
    """Distance d'édition mot à mot ; renvoie la liste des opérations (ok, sub, ins, del)."""
    n, m = len(lus), len(vrais)
    d = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(n + 1):
        d[i][0] = i
    for j in range(m + 1):
        d[0][j] = j
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            d[i][j] = min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (lus[i - 1][0] != vrais[j - 1]))
    ops, i, j = [], n, m
    while i or j:
        if i and j and d[i][j] == d[i - 1][j - 1] + (lus[i - 1][0] != vrais[j - 1]):
            ops.append(("ok" if lus[i - 1][0] == vrais[j - 1] else "sub", lus[i - 1]))
            i, j = i - 1, j - 1
        elif i and d[i][j] == d[i - 1][j] + 1:
            ops.append(("ins", lus[i - 1]))
            i -= 1
        else:
            ops.append(("del", None))
            j -= 1
    return ops[::-1]


def mesurer(md, verite):
    lus, vrais = mots_de_transcription(md), verite.split()
    ops = aligner(lus, vrais)
    erreurs = [o for o in ops if o[0] != "ok"]
    silencieuses = [o for o in erreurs if o[0] == "del" or not o[1][1]]
    return {"mots": len(vrais), "erreurs": len(erreurs), "silencieuses": len(silencieuses),
            "incertains": sum(1 for _, inc in lus if inc), "taux_erreur": len(erreurs) / max(1, len(vrais)),
            "taux_silencieuses": len(silencieuses) / max(1, len(vrais))}
