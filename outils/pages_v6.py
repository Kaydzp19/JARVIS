"""
Pages générées de l'interface V6, construites depuis demo/index.html (mêmes éléments, donc le même JavaScript) :
- demo/conversation.html : chat ouvert en permanence, « À valider » et « Journal » à gauche, « Scénarios » à droite ;
- demo/catalogue.html (mode Expert) : la même page, avec le catalogue des hologrammes à gauche.

    python3 outils/pages_v6.py        (un test vérifie que la page est à jour)
"""

import re
from pathlib import Path

DEMO = Path(__file__).resolve().parent.parent / "demo"

JOURNAL = '''      <article class="widget" aria-label="Journal récent">
        <h2>Journal récent <a class="lien" href="journal.html">Tout voir</a></h2>
        <ul id="journal"></ul>
      </article>
'''
SCENARIOS = '''      <article class="widget conv scenarios" id="scenarios" aria-label="Scénarios" hidden>
        <h2>Scénarios <a class="lien" href="docs/JARVIS_documentation.pdf" download>Guide PDF</a></h2>
        <div id="scenarios-liste"></div>
      </article>
'''


def conversation(index):
    t = index.replace("<title>JARVIS · Accueil</title>", "<title>JARVIS · Conversation</title>")
    t = t.replace('<body data-page="interface" data-vue="accueil">', '<body data-page="conversation" data-vue="conversation" class="chat-ouvert">')
    t = t.replace("<!-- Accueil de JARVIS : la sphère FIXE au centre, la vue d'ensemble autour. L'interface LIT ; elle ne décide rien. -->",
                  "<!-- Page Conversation (générée par outils/pages_v6.py depuis index.html) : chat complet, scénarios, suggestions. -->")
    # « À valider » et le journal passent dans la colonne de gauche ; les autres widgets restent présents mais cachés.
    av = re.search(r'      <article class="widget alerte" aria-label="À valider".*?</article>\n', t, re.S).group(0)
    t = t.replace(av, "")
    t = t.replace('<section class="colonne gauche" aria-label="Widgets importants (1)">\n',
                  '<section class="colonne gauche" aria-label="À valider et journal">\n' + av.replace('class="widget alerte"', 'class="widget alerte conv"')
                  + JOURNAL.replace('class="widget"', 'class="widget conv"'))
    t = t.replace(JOURNAL, "")
    t = t.replace('<section class="colonne droite" aria-label="Widgets importants (2)">\n',
                  '<section class="colonne droite" aria-label="Scénarios">\n' + SCENARIOS)
    t = re.sub(r'\n  <div class="secondaires" id="secondaires">.*?\n  </div>\n', "\n", t, flags=re.S)
    return t


CATALOGUE = '''      <article class="widget conv" aria-label="Catalogue des scènes">
        <h2>Catalogue <b>données fictives</b></h2>
        <div class="catalogue" id="catalogue-liste"></div>
        <p id="catalogue-sortie" aria-live="polite"></p>
      </article>
'''


def catalogue(index):
    """Le catalogue des hologrammes (mode Expert) : la page Conversation, avec la liste des scènes à gauche."""
    t = conversation(index).replace("<title>JARVIS · Conversation</title>", "<title>JARVIS · Catalogue</title>")
    t = t.replace('<body data-page="conversation" data-vue="conversation" class="chat-ouvert">', '<body data-page="catalogue" data-vue="conversation" class="chat-ouvert">')
    t = t.replace("<!-- Page Conversation (générée par outils/pages_v6.py depuis index.html) : chat complet, scénarios, suggestions. -->",
                  "<!-- Catalogue (généré par outils/pages_v6.py) : chaque scène d'hologramme avec de fausses données (mode Expert). -->")
    return t.replace('<section class="colonne gauche" aria-label="À valider et journal">\n',
                     '<section class="colonne gauche" aria-label="À valider et journal">\n' + CATALOGUE)


def ecrire():
    index = (DEMO / "index.html").read_text(encoding="utf-8")
    (DEMO / "conversation.html").write_text(conversation(index), encoding="utf-8")
    (DEMO / "catalogue.html").write_text(catalogue(index), encoding="utf-8")


if __name__ == "__main__":
    ecrire()
    print("demo/conversation.html et demo/catalogue.html écrites")
