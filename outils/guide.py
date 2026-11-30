"""
Documents générés depuis les sources du dépôt (pour qu'ils ne divergent jamais) :

    python3 outils/guide.py autorisations   → docs/AUTORISATIONS_UNIQUES.md (depuis demo/donnees/autorisations.json)
    python3 outils/guide.py pdf             → docs/JARVIS_guide.pdf (docs/GUIDE.md imprimé par Chromium, polices du dépôt)

Le test noyau/test_docs.py vérifie que AUTORISATIONS_UNIQUES.md est à jour.
"""

import html
import json
import re
import sys
import tempfile
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent


def texte_autorisations():
    liste = sorted(json.loads((RACINE / "demo/donnees/autorisations.json").read_text(encoding="utf-8"))["autorisations"], key=lambda a: a["ordre"])
    l = ["# Autorisations UNIQUES (à faire une seule fois, dans l'ordre)", "",
         "> Fichier généré par `python3 outils/guide.py autorisations` depuis `demo/donnees/autorisations.json`",
         "> (la même liste que l'assistant de premier lancement : page « Ma journée › Premier lancement » et `pc\\premier_lancement.ps1`).", "",
         "Règle d'or : après ces étapes, **plus aucun geste répété**. Chacune a un **test automatique** ; tant qu'il ne passe pas,",
         "l'assistant reste sur cette étape. Les secrets (mots de passe d'application, jetons) vont **uniquement** dans le",
         "gestionnaire d'identifiants de Windows — jamais dans un fichier, un journal ou le dépôt.", ""]
    for a in liste:
        l += [f"## {a['ordre']}. {a['titre']}", "", f"- **Où :** {a['ou']}", f"- **Comment :** {a['comment']}",
              f"- **Test automatique :** `{a['test']}`", f"- **Réussi quand :** {a['attendu']}", "- [ ] fait", ""]
    l += ["## Ce qui n'est PAS une autorisation unique", "",
          "Les installations (logiciels, modèles d'IA, tâches planifiées, sauvegarde) sont faites automatiquement par",
          "`pc\\installer.ps1`. Le choix du modèle local se refait seul chaque mois (banc d'essai).", ""]
    return "\n".join(l)


def ecrire_autorisations():
    f = RACINE / "docs/AUTORISATIONS_UNIQUES.md"
    f.write_text(texte_autorisations(), encoding="utf-8")
    return f


# ------------------------------------------------------------------ Markdown très simple → HTML → PDF

def _en_ligne(t):
    t = html.escape(t)
    t = re.sub(r"`([^`]+)`", r"<code>\1</code>", t)
    t = re.sub(r"\*\*([^*]+)\*\*", r"<b>\1</b>", t)
    return re.sub(r"\[([^\]]+)\]\(([^)]+)\)", r"\1", t)


def md_vers_html(md):
    out, liste, tableau, code = [], False, [], None
    def fermer():
        nonlocal liste, tableau
        if liste:
            out.append("</ul>")
            liste = False
        if tableau:
            lignes = [r for r in tableau if not re.match(r"^\|[\s:|-]+\|$", r)]
            out.append("<table>" + "".join("<tr>" + "".join(f"<{'th' if i == 0 else 'td'}>{_en_ligne(c.strip())}</{'th' if i == 0 else 'td'}>"
                                                       for c in r.strip("|").split("|")) + "</tr>" for i, r in enumerate(lignes)) + "</table>")
            tableau = []
    precedente = ""
    for ligne in md.splitlines():
        if code is not None:
            if ligne.startswith("```"):
                out.append("<pre>" + html.escape("\n".join(code)) + "</pre>")
                code = None
            else:
                code.append(ligne)
            continue
        if ligne.startswith("```"):
            fermer()
            code = []
        elif ligne.startswith("|"):
            if liste:
                out.append("</ul>")
                liste = False
            tableau.append(ligne)
        elif m := re.match(r"^(#{1,3}) (.*)", ligne):
            fermer()
            n = len(m.group(1))
            out.append(f"<h{n}>{_en_ligne(m.group(2))}</h{n}>")
        elif m := re.match(r"^\s*[-*] (.*)", ligne):
            if tableau:
                fermer()
            if not liste:
                out.append("<ul>")
                liste = True
            out.append(f"<li>{_en_ligne(m.group(1))}</li>")
        elif ligne.startswith(">"):
            fermer()
            out.append(f"<blockquote>{_en_ligne(ligne.lstrip('> '))}</blockquote>")
        elif ligne.strip() and liste and ligne.startswith("  "):          # suite d'un élément de liste
            out[-1] = out[-1][:-5] + " " + _en_ligne(ligne.strip()) + "</li>"
        elif ligne.strip() and out and out[-1].startswith("<p>") and not liste and not tableau and precedente.strip():
            out[-1] = out[-1][:-4] + " " + _en_ligne(ligne.strip()) + "</p>"   # suite du même paragraphe
        elif ligne.strip() and out and out[-1].startswith("<blockquote>") and precedente.startswith(">") is False and precedente.strip():
            out[-1] = out[-1][:-13] + " " + _en_ligne(ligne.strip()) + "</blockquote>"
        elif ligne.strip():
            fermer()
            out.append(f"<p>{_en_ligne(ligne)}</p>")
        else:
            fermer()
        precedente = ligne
    fermer()
    return "\n".join(out)


STYLE = """
@font-face { font-family: Rajdhani; src: url('{pol}/rajdhani-latin-600-normal.woff2'); }
@font-face { font-family: JBM; src: url('{pol}/jetbrains-mono-latin-400-normal.woff2'); }
body { font-family: system-ui, sans-serif; font-size: 10.5pt; line-height: 1.45; color: #111; }
h1, h2, h3 { font-family: Rajdhani, sans-serif; color: #063a5c; } h1 { font-size: 24pt; border-bottom: 2px solid #5CC8FF; }
h2 { font-size: 16pt; margin-top: 1.4em; page-break-after: avoid; } code, pre { font-family: JBM, monospace; font-size: 9pt; }
pre { background: #f3f6f9; padding: 8px; white-space: pre-wrap; } table { border-collapse: collapse; width: 100%; margin: 8px 0; }
td, th { border: 1px solid #ccd; padding: 4px 6px; text-align: left; vertical-align: top; } th { background: #e8f2fa; }
blockquote { border-left: 3px solid #FF8A3D; margin: 6px 0; padding-left: 10px; color: #444; }
"""


IMPRIMER = """
import { createRequire } from 'node:module';
const require = createRequire(process.cwd() + '/');
const { chromium } = require('playwright');
const [, , entree, sortie] = process.argv;
const b = await chromium.launch(); const p = await b.newPage();
await p.goto('file://' + entree);
await p.pdf({ path: sortie, format: 'A4', margin: { top: '18mm', bottom: '18mm', left: '16mm', right: '16mm' }, displayHeaderFooter: true,
  headerTemplate: '<span></span>', footerTemplate: "<div style='font-size:8px;width:100%;text-align:center;color:#888'>JARVIS · guide · <span class='pageNumber'></span>/<span class='totalPages'></span></div>" });
await b.close();
"""


def ecrire_pdf(sources=("docs/GUIDE.md", "docs/AUTORISATIONS_UNIQUES.md", "docs/CONFIDENTIALITE.md")):
    """Imprime le guide avec Chromium (Playwright pour Node)."""
    import shutil
    import subprocess
    corps = "\n<div style='page-break-before:always'></div>\n".join(md_vers_html((RACINE / s).read_text(encoding="utf-8")) for s in sources)
    pol = (RACINE / "demo/polices").as_uri()
    page = f"<!doctype html><html lang='fr'><meta charset='utf-8'><style>{STYLE.replace('{pol}', pol)}</style><body>{corps}</body></html>"
    sortie = RACINE / "docs/JARVIS_guide.pdf"
    with tempfile.TemporaryDirectory() as d:
        f, js = Path(d) / "guide.html", Path(d) / "imprimer.mjs"
        f.write_text(page, encoding="utf-8")
        js.write_text(IMPRIMER, encoding="utf-8")
        subprocess.run([shutil.which("node") or "node", str(js), str(f), str(sortie)], check=True, timeout=120)
    return sortie

if __name__ == "__main__":
    quoi = sys.argv[1] if len(sys.argv) > 1 else "autorisations"
    print(ecrire_autorisations() if quoi == "autorisations" else ecrire_pdf())
