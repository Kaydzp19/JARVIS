"""
Aires du langage : l'ADAPTATEUR DE MODÈLE (et les mots).

Tout appel de modèle passe par un adaptateur. Ici, un FAUX modèle déterministe (sans réseau) ;
sur le PC, un vrai modèle local (Ollama) prendra sa place sans rien changer d'autre.
Identique en JavaScript : demo/moteur/langage.js.
"""

import math
import re
import unicodedata

from noyau.regions.commun import fnv1a

MOTS_VIDES = set("""les des une un le la de du et ou en au aux sur pour par avec dans que qui quoi est sont
sais tu je il elle nous vous ils ce cette ces mon ma mes ton ta tes son sa ses leur leurs pas plus moins tout
tous fait faire voir comment quel quelle quels quelles quand pourquoi cest est-ce estce""".split())
SUFFIXES = ("issements", "issement", "ations", "ation", "ements", "ement", "ments", "ment",
            "euses", "euse", "eurs", "eur", "ives", "ive", "ifs", "if", "es", "s", "e")
MOTIF_MOT = re.compile(r"[^\W_]+")


def normaliser(texte):
    t = unicodedata.normalize("NFD", str(texte).lower())
    return "".join(c for c in t if unicodedata.category(c)[0] != "M")


def racine_mot(m):
    for s in SUFFIXES:
        if len(m) > len(s) + 3 and m.endswith(s):
            return m[: -len(s)]
    return m


def mots(texte):
    """Les racines des mots utiles d'un texte (sans accents, sans mots vides ni nombres)."""
    return [racine_mot(m) for m in MOTIF_MOT.findall(normaliser(texte))
            if len(m) >= 3 and m not in MOTS_VIDES and not m.isdigit()]


def cosinus(a, b):
    if not a or not b:
        return 0.0
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(x * x for x in b))
    if na == 0 or nb == 0:
        return 0.0
    return sum(x * y for x, y in zip(a, b)) / (na * nb)


class FauxModele:
    """Faux modèle de sens : même texte = même vecteur ; reconnaît les mots communs, pas les synonymes."""
    nom = "faux-fnv-v2"

    def __init__(self, dimension=256):
        self.dimension = dimension

    def _case(self, element):
        h = fnv1a(element)
        return h % self.dimension, (1.0 if (h >> 16) & 1 else -1.0)

    def vecteur(self, texte):
        v = [0.0] * self.dimension
        for m in mots(texte):
            i, s = self._case("m:" + m)
            v[i] += s
            for k in range(len(m) - 2):
                i, s = self._case("t:" + m[k:k + 3])
                v[i] += s * 0.1
        n = math.sqrt(sum(x * x for x in v))
        return [x / n for x in v] if n else v

    def repondre(self, consigne, contexte_ids):
        """Fausse réponse rédigée (déterministe) : cite seulement les identifiants reçus."""
        return f"[faux modèle] réponse à « {consigne[:60]} » à partir de {len(contexte_ids)} note(s)."


def jetons(texte):
    """Estimation du nombre de jetons (1 jeton ≈ 4 caractères)."""
    return (len(texte) + 3) // 4
