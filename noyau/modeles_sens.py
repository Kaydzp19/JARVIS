"""
Notation « par le sens » (marche A1) : un ADAPTATEUR de modèle d'embeddings.

Un embedding est une liste de nombres qui résume le sens d'un texte : deux textes qui
parlent de la même chose ont des listes proches (on mesure l'angle entre elles : le
« cosinus », de -1 à 1).

Tout le reste de JARVIS ne parle qu'à l'adaptateur :
    modele = choisir()            # selon le réglage modele_sens
    v = modele.vecteur(texte)     # une liste de nombres, de longueur modele.dimension
    cosinus(v1, v2)

Modèles disponibles :
- FauxModele (par défaut) : déterministe, sans réseau, sans rien installer. Il découpe le
  texte en mots (sans accents, racines simplifiées) et en morceaux de mots, et les range
  dans un vecteur par « hachage ». Il comprend les mots communs, pas les synonymes :
  suffisant pour les tests et la démonstration.
- ModeleOllama (plus tard, sur le PC) : un vrai modèle d'embeddings local servi par Ollama
  (ex. nomic-embed-text). Réglage : modele_sens=ollama:nomic-embed-text. Rien ne part sur
  Internet : Ollama tourne sur la machine.

Ajouter un modèle = écrire une classe avec nom, dimension et vecteur(texte).
"""

import hashlib
import json
import math
import re
import urllib.request

from noyau import reglages
from noyau.outils import MOTS_VIDES, normaliser

SUFFIXES = ("issements", "issement", "ations", "ation", "ements", "ement", "ments", "ment",
            "euses", "euse", "eurs", "eur", "ives", "ive", "ifs", "if", "es", "s", "e")


def racine_mot(m):
    """Racine grossière d'un mot français (« boissons » -> « boisson », « prix » -> « prix »)."""
    for s in SUFFIXES:
        if len(m) > len(s) + 3 and m.endswith(s):
            return m[: -len(s)]
    return m


def mots(texte):
    return [racine_mot(m) for m in re.findall(r"\w+", normaliser(texte))
            if len(m) >= 3 and m not in MOTS_VIDES and not m.isdigit()]


def cosinus(a, b):
    if not a or not b:
        return 0.0
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(x * x for x in b))
    if na == 0 or nb == 0:
        return 0.0
    return sum(x * y for x, y in zip(a, b)) / (na * nb)


class Adaptateur:
    """L'interface commune. Un modèle a un nom, une dimension, et sait faire un vecteur."""
    nom = "abstrait"
    dimension = 0

    def vecteur(self, texte):
        raise NotImplementedError


class FauxModele(Adaptateur):
    """Faux modèle : déterministe (même texte = même vecteur), sans réseau."""
    nom = "faux-hachage-v1"

    def __init__(self, dimension=256):
        self.dimension = dimension

    def _case(self, element):
        h = hashlib.blake2b(element.encode("utf-8"), digest_size=8).digest()
        n = int.from_bytes(h, "big")
        return n % self.dimension, (1.0 if (n >> 40) & 1 else -1.0)

    def vecteur(self, texte):
        v = [0.0] * self.dimension
        liste = mots(texte)
        for m in liste:
            i, signe = self._case("m:" + m)
            v[i] += signe * 1.0
            for k in range(len(m) - 2):                  # morceaux de 3 lettres : mots voisins
                i, signe = self._case("t:" + m[k:k + 3])
                v[i] += signe * 0.25
        n = math.sqrt(sum(x * x for x in v)) or 1.0
        return [round(x / n, 6) for x in v]


class ModeleOllama(Adaptateur):
    """Vrai modèle d'embeddings local (Ollama, sur la machine). Pour plus tard, sur le PC."""

    def __init__(self, nom_modele, adresse=None, ouvrir=None):
        self.modele = nom_modele
        self.nom = f"ollama:{nom_modele}"
        self.adresse = (adresse or reglages.lire("ollama_url") or "http://127.0.0.1:11434").rstrip("/")
        self._ouvrir = ouvrir or urllib.request.urlopen
        self.dimension = None

    def vecteur(self, texte):
        corps = json.dumps({"model": self.modele, "prompt": texte}).encode("utf-8")
        req = urllib.request.Request(self.adresse + "/api/embeddings", data=corps,
                                     headers={"Content-Type": "application/json"})
        with self._ouvrir(req, timeout=60) as r:
            v = json.loads(r.read().decode("utf-8"))["embedding"]
        self.dimension = len(v)
        return v


def choisir(nom=None):
    """Le modèle choisi par le réglage modele_sens (défaut : faux modèle)."""
    nom = (nom or reglages.lire("modele_sens") or "faux").strip()
    if nom.startswith("ollama:"):
        return ModeleOllama(nom.split(":", 1)[1])
    return FauxModele()
