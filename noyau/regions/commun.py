"""Outils communs du moteur (identiques en JavaScript : demo/moteur/commun.js)."""

import math

# Tous les réglages du moteur, avec leur valeur par défaut. Les idées ambiguës sont des
# réglages activables (feature flags) : on les teste dans le Laboratoire de la démo.
REGLAGES = {
    # synapses
    "poids_initial": 0.1, "apprentissage": 0.10, "oubli": 0.02, "plafond": 1.0, "seuil_archivage": 0.05,
    "epinglage": True,              # un lien épinglé ne s'estompe jamais
    "deux_sens": True,              # renforcer a->b ET b->a quand deux notes servent ensemble
    # parcours d'une sollicitation
    "nb_graines": 3, "amorti": 0.8, "pas": 2, "seuil_propagation": 0.002, "limite": 6,
    "poids_sens": 0.50, "poids_mots": 0.25, "poids_force": 0.15, "poids_importance": 0.10,
    # amygdale
    "amygdale": True, "amygdale_ralentit_oubli": 0.5,
    "facteur_urgence": 1.0, "facteur_echeance": 1.0, "facteur_enjeu": 1.0, "facteur_repetition": 1.0,
    # thalamus
    "severite_thalamus": 0.5,
    # mémoire de travail
    "memoire_capacite": 5, "memoire_declin": 0.7, "memoire_seuil": 0.2,
    # routeur (ganglions) et budget
    "apprentissage_routeur": True, "seuil_escalade": 0.6, "budget_api_eur": 10.0,
    "part_abonnement": 0.15,
    # garde d'écriture
    "autonomie": 1, "quota_ecritures": 10,
    # routines (cervelet)
    "seuil_routine": 3,
    # rêve
    "nb_candidates": 5, "une_idee_par_projet": True, "rejeu_renforce": True,
    "debut_nuit": "00:00", "fin_nuit": "05:45", "veille": "06:00",
    # vue
    "propositions_visibles_au_demarrage": False,
    # notes non validées (quarantaine, transcriptions à relire) : cherchables, à poids réduit
    "poids_non_valide": 0.8,
    # oubli en courbe : chaque synapse a une stabilité qui monte à chaque réactivation espacée
    "oubli_en_courbe": False, "espacement_min": 2,
    # amygdale : la surprise (écart avec les voisines) compte aussi
    "facteur_surprise": 1.0,
    # digestion du contexte : 7 étapes, chacune activable
    "dig_porte": True, "dig_atomiser": True, "dig_associer": True, "dig_consolider": True,
    "dig_abstraire": True, "dig_reconsolider": True, "dig_reflexion": True,
    "seuil_quasi_doublon": 0.92, "poids_synapse_quarantaine": 0.5, "seuil_voisin": 0.2,
    "seuil_contradiction": 0.5, "seuil_fusion": 0.9, "seuil_concept": 3, "peremption_jours": 120,
    "reflexion_inactivite": 10, "seuil_reflexion": 0.35,
    # dépôt de documents et lecture du manuscrit : les 7 leviers (chacun activable)
    "lev_preparation": True, "lev_contexte": True, "lev_recoupement": True, "lev_deux_passes": True,
    "lev_lectures_multiples": True, "lev_dictionnaire": True, "lev_cloud": True,
    "seuil_incertain": 0.6, "validation_auto": False, "seuil_validation_auto": 0.9,
    "dep_restructurer": True, "dep_couverture": True, "dep_integrer": True,
    "revisions_actives": False,
}


def reglages(surcharge=None):
    r = dict(REGLAGES)
    r.update(surcharge or {})
    return r


def q(x):
    """Quantifie un score (1e-9) : même ordre de tri en Python et en JavaScript."""
    return math.floor(x * 1e9 + 0.5)


def trier(elements, cle_score, cle_id="id"):
    """Tri par score décroissant, puis par identifiant (stable et identique partout)."""
    return sorted(elements, key=lambda e: (-q(e[cle_score]), e[cle_id]))


class Hasard:
    """Générateur pseudo-aléatoire mulberry32 (entiers 32 bits) : mêmes tirages qu'en JS."""

    def __init__(self, graine):
        self.a = graine & 0xFFFFFFFF

    def suivant(self):
        self.a = (self.a + 0x6D2B79F5) & 0xFFFFFFFF
        t = self.a
        t = _imul(t ^ (t >> 15), 1 | t)
        t = (t + _imul(t ^ (t >> 7), 61 | t)) & 0xFFFFFFFF ^ t
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296


def _imul(a, b):
    return (a * b) & 0xFFFFFFFF


def fnv1a(texte):
    """Empreinte FNV-1a 32 bits du texte (octets UTF-8)."""
    h = 0x811C9DC5
    for octet in texte.encode("utf-8"):
        h ^= octet
        h = (h * 0x01000193) & 0xFFFFFFFF
    return h


def graine(*morceaux):
    return fnv1a("|".join(str(m) for m in morceaux))


def jours_entre(a, b):
    """Nombre de jours de a à b (dates AAAA-MM-JJ)."""
    from datetime import date
    return (date.fromisoformat(b[:10]) - date.fromisoformat(a[:10])).days
