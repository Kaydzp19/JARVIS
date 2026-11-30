"""
Cortex sensoriels : le format STANDARD des entrées. Chaque module d'entrée (voix, agenda, mails,
fichiers, télémétrie machine) produit des éléments de ce format ; le noyau ne dépend d'aucun
module : il ne connaît que ce format, puis le thalamus trie.
Identique en JavaScript : demo/moteur/sensoriel.js.
"""

SOURCES = ("voix", "agenda", "mail", "fichier", "machine", "conversation", "veille",
           "claude", "chatgpt", "gemini", "claude-code", "mcp", "import")


def element(source, titre, texte, projet=None, date=None):
    if source not in SOURCES:
        raise ValueError(f"Source inconnue : {source!r}")
    return {"source": source, "titre": str(titre).strip()[:120] or "(sans titre)", "texte": str(texte),
            "projet": projet, "date": date}
