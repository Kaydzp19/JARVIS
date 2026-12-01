"""
Le ton de JARVIS (jumeau : demo/moteur/ton.js) : vouvoiement façon majordome d'Iron Man, « Monsieur »,
pince-sans-rire léger, court et direct. Réglage « ton » : monsieur (défaut) ou tutoiement (sobre).

- habiller(texte, ton) : passe une réponse au bon registre (tu → vous, « Monsieur » en tête) ;
- phrase(cle, ton, graine, **valeurs) : les phrases toutes faites (bonjour, briefing, refus…), une variante
  choisie de façon déterministe (même graine → même phrase, en Python comme en JS).
"""

import re

from noyau.regions.commun import fnv1a

TONS = ("monsieur", "tutoiement")
# du tutoiement vers le vouvoiement (formes courantes seulement ; le reste du texte n'est pas touché)
VOUS = [(r"\bTu peux\b", "Vous pouvez"), (r"\btu peux\b", "vous pouvez"), (r"\bTu as\b", "Vous avez"), (r"\btu as\b", "vous avez"),
        (r"\bTu es\b", "Vous êtes"), (r"\btu es\b", "vous êtes"), (r"\bTu dois\b", "Vous devez"), (r"\btu dois\b", "vous devez"),
        (r"\bTu veux\b", "Vous voulez"), (r"\btu veux\b", "vous voulez"), (r"\bTu\b", "Vous"), (r"\btu\b", "vous"),
        (r"\bTon\b", "Votre"), (r"\bton\b", "votre"), (r"\bTa\b", "Votre"), (r"\bta\b", "votre"), (r"\bTes\b", "Vos"), (r"\btes\b", "vos"),
        (r"\btoi\b", "vous"), (r"\bt'", "vous ")]
PHRASES = {
    "bonjour": {"monsieur": ["Bonjour, Monsieur.", "Monsieur. Le monde a tenu pendant votre sommeil.", "Bonjour, Monsieur. Tout est en ordre, ou presque."],
                "tutoiement": ["Salut.", "Bonjour."]},
    "briefing": {"monsieur": ["Voici votre journée, Monsieur.", "Le point du matin, Monsieur. Court, comme promis."],
                 "tutoiement": ["Voici ta journée.", "Le point du matin."]},
    "rien": {"monsieur": ["Rien à signaler, Monsieur. Profitez-en.", "Calme plat, Monsieur."], "tutoiement": ["Rien à signaler."]},
    "fait": {"monsieur": ["C'est fait, Monsieur.", "Fait. Sans drame, Monsieur."], "tutoiement": ["C'est fait."]},
    "refus_sensible": {"monsieur": ["Donnée sensible, Monsieur : elle reste ici. Je ne l'envoie nulle part."],
                       "tutoiement": ["Donnée sensible : elle reste ici."]},
    "pas_dans_les_sources": {"monsieur": ["Ce n'est pas dans vos sources, Monsieur. Je préfère le dire que l'inventer."],
                             "tutoiement": ["Ce n'est pas dans tes sources."]},
    "panne": {"monsieur": ["Petit souci, Monsieur : {quoi}. Je m'en occupe ; rien n'est perdu."],
              "tutoiement": ["Petit souci : {quoi}. Rien n'est perdu."]},
    "seance": {"monsieur": ["Séance de {matiere} dans {minutes} minutes, Monsieur. La note est prête."],
               "tutoiement": ["Séance de {matiere} dans {minutes} min. La note est prête."]},
    "nuit": {"monsieur": ["Je travaille pendant que vous dormez, Monsieur. Bonne nuit."], "tutoiement": ["Bonne nuit."]},
}


def ton_valide(ton):
    return ton if ton in TONS else "monsieur"


def habiller(texte, ton="monsieur"):
    """Une réponse au bon registre. Tutoiement : inchangée. Monsieur : vouvoiement + « Monsieur » en tête."""
    from noyau.vocabulaire import simplifier          # mots simples partout (glossaire demo/donnees/vocabulaire.json)
    ton = ton_valide(ton)
    t = simplifier((texte or "").strip())
    if ton == "tutoiement" or not t:
        return t
    for motif, rempl in VOUS:
        t = re.sub(motif, rempl, t)
    if "Monsieur" in t:
        return t
    return "Monsieur, " + (t[0].lower() + t[1:] if t[:1].isupper() and not t[1:2].isupper() else t)


def phrase(cle, ton="monsieur", graine="", **valeurs):
    variantes = PHRASES[cle][ton_valide(ton)]
    return variantes[fnv1a(f"{cle}|{graine}") % len(variantes)].format(**valeurs)
