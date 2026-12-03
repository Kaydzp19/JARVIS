"""
Page générée de l'interface V7, construite depuis demo/index.html (mêmes éléments, donc le même JavaScript) :
- demo/catalogue.html (mode Expert) : la page centrale, avec le catalogue des hologrammes en tête.

    python3 outils/pages_v7.py        (un test vérifie que la page est à jour)
"""

from pathlib import Path

DEMO = Path(__file__).resolve().parent.parent / "demo"

CATALOGUE = '''  <section class="sec" id="s-catalogue" aria-labelledby="t-catalogue">
    <h2 id="t-catalogue">Catalogue des hologrammes</h2>
    <p class="meta">Chaque scène, avec de fausses données.</p>
    <div class="catalogue" id="catalogue-liste"></div>
    <p id="catalogue-sortie" aria-live="polite"></p>
  </section>
'''


def catalogue(index):
    """Le catalogue des hologrammes (mode Expert) : la page centrale, avec la liste des scènes en tête."""
    t = index.replace("<title>JARVIS</title>", "<title>JARVIS · Catalogue</title>", 1)
    t = t.replace('<body data-page="interface" data-vue="accueil">', '<body data-page="catalogue" data-vue="accueil">', 1)
    return t.replace('<main class="defile" id="defile">\n', '<main class="defile" id="defile">\n' + CATALOGUE, 1)


if __name__ == "__main__":
    index = (DEMO / "index.html").read_text(encoding="utf-8")
    (DEMO / "catalogue.html").write_text(catalogue(index), encoding="utf-8", newline="\n")
    print("demo/catalogue.html régénérée.")
