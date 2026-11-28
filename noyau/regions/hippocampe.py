"""
Hippocampe : la MÉMOIRE RÉCENTE et sa consolidation pendant le rêve.
- ingestion : ce que le thalamus a transmis (conversations, notes récentes) entre ici ;
- rejeu : la nuit, les notes récentes (moins de N jours) sont « rejouées » : leurs liens comptent
  comme utilisés ensemble (réglage rejeu_renforce) ;
- consolidation : un élément récent souvent rappelé (≥ 3 fois) est proposé comme note durable
  (passage par la garde d'écriture).
Identique en JavaScript : demo/moteur/hippocampe.js.
"""

from noyau.regions.commun import jours_entre, reglages


def recentes(notes, aujourd_hui, jours=7):
    return [n["id"] for n in notes if 0 <= jours_entre(n["date"], aujourd_hui) <= jours and not n.get("quarantaine")]


def rejeu(notes, synapses, aujourd_hui, r=None, jours=7):
    """Groupes « utilisés ensemble » à rejouer cette nuit : chaque note récente avec ses voisines."""
    r = reglages(r)
    if not r["rejeu_renforce"]:
        return []
    rec = set(recentes(notes, aujourd_hui, jours))
    groupes = []
    for s in sorted(synapses, key=lambda x: x["id"]):
        if not s["archivee"] and (s["a"] in rec or s["b"] in rec):
            groupes.append([s["a"], s["b"]])
    return groupes


def consolider(elements_recents, seuil=3):
    """elements_recents : [{"cle", "rappels"}]. Renvoie ceux à proposer comme notes durables."""
    return [{"cle": e["cle"], "raison": f"rappelé {e['rappels']} fois : à garder en mémoire durable"}
            for e in elements_recents if e["rappels"] >= seuil]
