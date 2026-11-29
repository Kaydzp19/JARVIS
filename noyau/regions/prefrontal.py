"""
Cortex préfrontal : l'ORCHESTRATEUR (fiche de tâche, contrat d'action) et le FREIN (garde d'écriture).
La mémoire de travail est dans memoire.py.

Fiche de tâche : ce que demande Kayd, sa difficulté (1 à 6), si elle touche une note sensible, la
taille de contexte utile. Contrat d'action : Quoi, Pourquoi, Où, Comment, Fin, Après.

Garde d'écriture, niveaux d'autonomie (réglage « autonomie ») :
  1  tout passe en proposition ;
  2  écriture libre des notes dans _jarvis/ (journal + quota), le reste en proposition ;
  3  écriture libre partout SAUF les notes humaines ;
  4  écriture directe dans _jarvis/ + revue du matin ; le reste en proposition ;
  5  MAXIMUM (défaut) : écriture partout, notes humaines comprises, sans quota ; garde-fous techniques
     obligatoires : sauvegarde vérifiée, version restaurable, journal, annulation, revue du matin ;
     une suppression devient un ARCHIVAGE (jamais de suppression sèche).
Niveaux 1 à 4 : un agent ne modifie ni ne supprime une note humaine (il propose).
Toujours : « jarvis: ne-pas-toucher » (note ou dossier) → refus.
Identique en JavaScript : demo/moteur/prefrontal.js.
"""

from noyau.regions import langage
from noyau.regions.commun import reglages

TYPES = {"resume": ("résume", "resume", "synthese", "synthèse"), "planifier": ("planifi", "agenda", "demain", "semaine"),
         "comparer": ("compar", "versus", "choisir", "option"), "rediger": ("redig", "écris", "ecris", "brouillon"),
         "verifier": ("verifi", "contrôle", "controle"), "chercher": ("trouve", "cherche", "sais", "quoi", "ou en")}


def fiche(demande, projet, notes_concernees=(), jetons_contexte=0):
    """La fiche de tâche, faite par code (le vrai orchestrateur IA l'affinera sur le PC)."""
    n = langage.normaliser(demande)
    type_tache = next((t for t, motifs in TYPES.items() if any(langage.normaliser(m) in n for m in motifs)), "chercher")
    base = {"chercher": 1, "planifier": 2, "verifier": 2, "comparer": 3, "resume": 3, "rediger": 3}[type_tache]
    if jetons_contexte > 6000:
        base = max(base, 4)
    if jetons_contexte > 30000:
        base = max(base, 5)
    if jetons_contexte > 60000:
        base = 6
    sensible = any(x.get("sensible") for x in notes_concernees)
    return {"demande": demande, "projet": projet, "type": type_tache, "difficulte": base,
            "sensible": sensible, "contexte_jetons": jetons_contexte}


def contrat(fiche_tache, niveau, notes_ids):
    return {"quoi": fiche_tache["demande"], "pourquoi": f"tâche « {fiche_tache['type']} » du projet {fiche_tache['projet']}",
            "ou": fiche_tache["projet"], "comment": f"niveau {niveau} avec {len(notes_ids)} note(s) en contexte",
            "fin": "réponse donnée et notes utilisées renforcées", "apres": "journal + proposition si une note est à écrire"}


def garde(action, r=None, quota_restant=None):
    """
    action : {"acteur": "kayd" | "agent:…", "geste": "creer" | "modifier" | "supprimer",
              "zone": "_jarvis" | "coffre", "origine_note": "humain" | "agent" | "import" | None}
    Renvoie {"decision": "ecrire" | "ecrire_revue" | "proposer", "raison"}.
    """
    r = reglages(r)
    niveau = r["autonomie"]
    quota = r["quota_ecritures"] if quota_restant is None else quota_restant
    if action["acteur"] == "kayd":
        return {"decision": "ecrire", "raison": "action de Kayd"}
    if action.get("ne_pas_toucher"):
        return {"decision": "refuser", "raison": "« jarvis: ne-pas-toucher » : aucun agent n'écrit ici"}
    if niveau == 5:
        if action["geste"] == "supprimer":
            return {"decision": "archiver", "raison": "maximum : jamais de suppression sèche, la note est archivée (restaurable)"}
        return {"decision": "ecrire_revue", "raison": "maximum : écrit (version gardée, journal, annulable, revue du matin)"}
    if action.get("origine_note") == "humain" and action["geste"] in ("modifier", "supprimer"):
        return {"decision": "proposer", "raison": "note écrite par Kayd : l'agent propose, il ne modifie jamais"}
    if action["geste"] == "supprimer":
        return {"decision": "proposer", "raison": "une suppression passe toujours par Kayd"}
    if niveau == 1:
        return {"decision": "proposer", "raison": "autonomie 1 : tout en proposition"}
    if quota <= 0:
        return {"decision": "proposer", "raison": "quota d'écritures du jour épuisé"}
    if niveau == 2:
        if action["zone"] == "_jarvis":
            return {"decision": "ecrire", "raison": "autonomie 2 : note dans _jarvis/, journalisée"}
        return {"decision": "proposer", "raison": "autonomie 2 : hors _jarvis/, en proposition"}
    if niveau == 3:
        return {"decision": "ecrire", "raison": "autonomie 3 : libre, sauf les notes humaines"}
    if action["zone"] == "_jarvis":
        return {"decision": "ecrire_revue", "raison": "autonomie 4 : écrit dans _jarvis/, à revoir le matin"}
    return {"decision": "proposer", "raison": "autonomie 4 : hors _jarvis/, en proposition"}
