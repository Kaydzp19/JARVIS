"""
Lot FICTIF de 200 conversations importées (Claude, ChatGPT, Gemini) pour tester la DIGESTION, et
15 questions à réponse connue. Déterministe : python3 exemples/demo_max/conversations.py
Écrit demo/donnees/conversations.json. Volontairement : doublons exacts, quasi-doublons,
contradictions (la plus récente doit gagner), tâches, décisions, procédures, bavardage, publicités.
"""

import json
import sys
from datetime import date, timedelta
from pathlib import Path

RACINE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RACINE))
from noyau.regions.commun import Hasard, graine  # noqa: E402

# (projet, texte du fait, date de la 1re apparition, nombre de reprises)
FAITS = [
    ("Atelier", "Le transporteur choisi pour les colis est Colibri Express, avec une livraison en 48 heures.", "2026-07-08", 3),
    ("Atelier", "La grande tasse de 40 cl sera vendue 19 € à son lancement.", "2026-08-30", 2),
    ("Atelier", "Finalement la grande tasse de 40 cl sera vendue 21 € à son lancement.", "2026-10-21", 2),
    ("Atelier", "Le code promo de Noël est HIVER10, valable jusqu'au 31 décembre.", "2026-11-02", 2),
    ("Atelier", "Pour emballer une tasse : d'abord le papier de soie, ensuite le carton alvéolé, enfin le ruban de coton.", "2026-07-20", 2),
    ("Atelier", "Le salon de Noël aura lieu à la halle Saint-Clair le 12 décembre.", "2026-09-15", 2),
    ("Veille", "La lettre du mardi partira désormais à 7 h 30 au lieu de 7 h.", "2026-10-05", 2),
    ("Veille", "Le nouvel outil d'envoi de la lettre s'appelle Postille.", "2026-11-13", 2),
    ("Veille", "Le taux d'ouverture de la lettre en octobre est de 54 %.", "2026-11-01", 2),
    ("Veille", "On a décidé de publier un numéro spécial de la lettre chaque trimestre.", "2026-09-22", 2),
    ("Veille", "Il faut contacter l'imprimeur Ardoise pour le guide papier de la lettre.", "2026-10-28", 2),
    ("Coach", "La version 1.0 de l'application sortira le 15 janvier.", "2026-11-10", 2),
    ("Coach", "Le mode sombre de l'application s'appellera Nocturne.", "2026-10-12", 2),
    ("Coach", "Le rappel d'entraînement part désormais à 19 h au lieu de 20 h.", "2026-11-05", 2),
    ("Coach", "Pour un fractionné : d'abord 15 minutes d'échauffement, ensuite 8 fois 1 minute vite, enfin 10 minutes de retour au calme.", "2026-08-11", 2),
    ("Coach", "Le testeur Basile a trouvé le bug des badges en double.", "2026-10-30", 2),
]
QUESTIONS = [
    ("Atelier", "Quel transporteur pour les colis ?", "Colibri", None),
    ("Atelier", "Quel prix pour la grande tasse de 40 cl ?", "21 €", "19 €"),
    ("Atelier", "Quel est le code promo de Noël ?", "HIVER10", None),
    ("Atelier", "Comment emballer une tasse ?", "papier de soie", None),
    ("Atelier", "Où aura lieu le salon de Noël ?", "Saint-Clair", None),
    ("Veille", "À quelle heure part la lettre du mardi ?", "7 h 30", None),
    ("Veille", "Comment s'appelle le nouvel outil d'envoi ?", "Postille", None),
    ("Veille", "Quel taux d'ouverture en octobre ?", "54 %", None),
    ("Veille", "Tous les combien un numéro spécial ?", "trimestre", None),
    ("Veille", "Quel imprimeur contacter pour le guide papier ?", "Ardoise", None),
    ("Coach", "Quand sort la version 1.0 ?", "15 janvier", None),
    ("Coach", "Comment s'appelle le mode sombre ?", "Nocturne", None),
    ("Coach", "À quelle heure part le rappel d'entraînement ?", "19 h", None),
    ("Coach", "Comment faire un fractionné ?", "retour au calme", None),
    ("Coach", "Qui a trouvé le bug des badges ?", "Basile", None),
]
BAVARDAGE = {
    "Atelier": ["Peux-tu m'aider à réfléchir aux photos des tote bags pour la boutique ?",
                "Les clients aiment les couleurs vives des tasses émaillées de l'atelier.",
                "La vitrine en ligne de l'atelier devrait mettre en avant les carnets kraft.",
                "Je me demande si les autocollants se vendent mieux par planche ou à l'unité.",
                "Les commandes de la semaine dernière sont parties sans casse.",
                "On pourrait tester une couleur bleu nuit pour les tasses de l'hiver."],
    "Veille": ["Aide-moi à trouver une accroche pour la prochaine lettre aux artisans.",
               "Les lecteurs de la lettre préfèrent les exemples concrets aux longues théories.",
               "Je cherche trois sources sérieuses sur la vente en ligne des artisans.",
               "La rubrique « un artisan, une astuce » plaît beaucoup aux abonnés.",
               "Il y a eu quelques désabonnements après la lettre trop longue de septembre.",
               "On pourrait parler des emballages sans plastique dans une prochaine lettre."],
    "Coach": ["Peux-tu relire le texte de l'écran de progression de l'application ?",
              "Les testeurs aiment le gros bouton pour commencer une séance.",
              "Je réfléchis à des séances intérieures pour les jours de pluie.",
              "Le graphique de progression doit rester simple et lisible.",
              "La bêta compte maintenant plus de quatre-vingts utilisateurs actifs.",
              "On pourrait ajouter un badge pour trois semaines de régularité."],
}
EPISODES = [
    ("Atelier", "Hier, Colibri Express a livré trente colis sans aucun retard.", "2026-09-03"),
    ("Atelier", "Ce matin, Colibri Express a encore livré toutes les commandes à l'heure.", "2026-10-14"),
    ("Coach", "Hier soir, Basile a testé la séance de fractionné jusqu'au bout.", "2026-09-18"),
    ("Coach", "Ce matin, Basile a signalé que le gros bouton reste très pratique.", "2026-10-02"),
]
REPONSES = ["Bonne idée, je note.", "D'accord, merci.", "Avec plaisir.", "Très bien, on continue demain."]
PUBS = ["Gagnez une offre exclusive : cliquez vite pour profiter des soldes de la semaine !",
        "Promotion exclusive réservée aux abonnés : cliquez ici, newsletter partenaire, soldes."]
SOURCES = ["claude", "chatgpt", "gemini"]
DEBUT = date(2026, 6, 1)


def generer():
    h = Hasard(graine("conversations", 200))
    convs = []

    def ajouter(projet, titre, jour, messages, source=None):
        convs.append({"id": f"c{len(convs) + 1:03d}", "projet": projet, "source": source or SOURCES[len(convs) % 3],
                      "titre": titre, "date": jour, "messages": messages})

    # 1. les faits, chacun repris plusieurs fois (reprises = doublons exacts ou quasi-doublons)
    for k, (projet, fait, jour, reprises) in enumerate(FAITS):
        bav = BAVARDAGE[projet]
        for rep in range(reprises):
            d = (date.fromisoformat(jour) + timedelta(days=3 * rep)).isoformat()
            texte = fait if rep % 2 == 0 else fait.replace("Le ", "Pour rappel, le ", 1).replace("La ", "Pour rappel, la ", 1)
            msgs = [{"qui": "kayd", "texte": bav[(k + rep) % len(bav)]}, {"qui": "ia", "texte": texte},
                    {"qui": "kayd", "texte": REPONSES[(k + rep) % len(REPONSES)]}]
            ajouter(projet, f"Échange sur {projet.lower()} ({k + 1}.{rep + 1})", d, msgs)
    # 1 bis. des ÉPISODES datés qui parlent de la même chose (à distiller en un fait)
    for k, (projet, texte, jour) in enumerate(EPISODES):
        ajouter(projet, f"Nouvelles du jour ({k + 1})", jour, [{"qui": "kayd", "texte": texte}, {"qui": "ia", "texte": REPONSES[k % 4]}])
    # 2. doublons exacts de quelques conversations (même texte, autre export)
    for k in range(0, 30, 3):
        c = convs[k]
        ajouter(c["projet"], c["titre"], c["date"], [dict(m) for m in c["messages"]], source="chatgpt")
    # 3. publicités (doivent être ignorées)
    for k in range(6):
        ajouter(["Atelier", "Veille", "Coach"][k % 3], "Offre partenaire", (DEBUT + timedelta(days=20 * k)).isoformat(),
                [{"qui": "ia", "texte": PUBS[k % 2]}])
    # 4. bavardage jusqu'à 200 conversations
    while len(convs) < 200:
        projet = ["Atelier", "Veille", "Coach"][int(h.suivant() * 3)]
        bav = BAVARDAGE[projet]
        a, b = int(h.suivant() * len(bav)), int(h.suivant() * len(bav))
        d = (DEBUT + timedelta(days=int(h.suivant() * 178))).isoformat()
        ajouter(projet, f"Discussion {projet.lower()}", d,
                [{"qui": "kayd", "texte": bav[a]}, {"qui": "ia", "texte": bav[b]}, {"qui": "kayd", "texte": REPONSES[a % 4]}])
    convs.sort(key=lambda c: (c["date"], c["id"]))
    return {"avertissement": "Conversations FICTIVES pour tester la digestion du contexte.",
            "conversations": convs,
            "questions": [{"projet": p, "question": q, "reponse": a, "obsolete": o} for p, q, a, o in QUESTIONS]}


if __name__ == "__main__":
    d = generer()
    sortie = RACINE / "demo" / "donnees" / "conversations.json"
    sortie.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{len(d['conversations'])} conversations, {len(d['questions'])} questions → {sortie.stat().st_size // 1024} Ko")
