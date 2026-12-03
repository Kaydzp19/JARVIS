"""
Génère la DOCUMENTATION PDF de JARVIS d'après l'état RÉEL du dépôt :
    python3 outils/documentation.py            (≈ 3 minutes : relance les tests et les mesures)
→ docs/JARVIS_documentation.pdf, copiée dans demo/docs/ (téléchargeable depuis la démo en ligne).

Les chiffres (tests, scores, couverture, taux d'erreur) sont recalculés ici ; les textes décrivent le code tel
qu'il est (et signalent les écarts avec le prompt maître). Rendu : HTML imprimé par Chromium (Playwright),
polices du dépôt embarquées, table des matières en deux passes, pages contrôlées en image (pdftoppm).
"""

import html
import json
import re
import shutil
import subprocess
import sys
import tempfile
from datetime import date
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RACINE))
SORTIE = RACINE / "docs" / "JARVIS_documentation.pdf"
E = html.escape


# ------------------------------------------------------------------
# 1. Les mesures, recalculées
# ------------------------------------------------------------------

def node(code):
    r = subprocess.run(["node", "--input-type=module", "-e", code], cwd=RACINE, capture_output=True, text=True, timeout=600)
    if r.returncode:
        raise RuntimeError(r.stderr[-2000:])
    return json.loads(r.stdout.strip().splitlines()[-1])


def mesures():
    m = {}
    r = subprocess.run([sys.executable, "-m", "unittest", "discover", "-t", ".", "-s", "."], cwd=RACINE, capture_output=True, text=True, timeout=900)
    nb = re.search(r"Ran (\d+) tests", r.stderr)
    m["python"] = {"tests": int(nb.group(1)) if nb else 0, "ok": r.returncode == 0, "sortie": r.stderr[-1500:], "sautes": len(re.findall(r"skipped", r.stderr)) and
                   int((re.search(r"skipped=(\d+)", r.stderr) or [0, 0])[1])}
    js = {"fichiers": 0, "tests": 0, "echecs": 0}
    for f in sorted((RACINE / "demo" / "tests").glob("*.test.mjs")):
        r = subprocess.run(["node", "--test", str(f)], cwd=RACINE, capture_output=True, text=True, timeout=600)
        js["fichiers"] += 1
        js["tests"] += int((re.search(r"# pass (\d+)", r.stdout) or [0, 0])[1])
        js["echecs"] += int((re.search(r"# fail (\d+)", r.stdout) or [0, 0])[1])
    m["js"] = js
    r = subprocess.run(["node", "--test", str(RACINE / "demo/tests/croises.test.mjs")], cwd=RACINE, capture_output=True, text=True, timeout=600)
    m["croises"] = int((re.search(r"# pass (\d+)", r.stdout) or [0, 0])[1])
    from noyau import banc
    res = banc.jouer_tout()
    m["banc"] = {"reussis": sum(not e for e in res.values()), "total": len(res)}
    from noyau.regions import digestion, langage
    from projets.revisions.reviseur import depot_moteur as depot
    d = json.loads((RACINE / "demo/donnees/demo.json").read_text(encoding="utf-8"))
    c = json.loads((RACINE / "demo/donnees/conversations.json").read_text(encoding="utf-8"))
    m["digestion"] = [{"nom": x["nom"], "justes": x["justes"], "inutile": x["inutile"], "notes": x["stats"]["notes"]}
                      for x in digestion.mesurer_etapes(c["conversations"], d["notes"], d["synapses"], c["questions"], langage.FauxModele(), d["aujourd_hui"])]
    m["digestion_stats"] = digestion.digerer(c["conversations"], d["notes"], d["synapses"], langage.FauxModele())["stats"]
    m["lecture"] = node("""
      const LB = await import('./demo/projets/revisions/js/labo_revisions.js'); const { reglages } = await import('./demo/moteur/commun.js');
      const fs = await import('node:fs'); const l = (f) => JSON.parse(fs.readFileSync((f.startsWith('depot/') ? 'demo/projets/revisions/donnees/' : 'demo/donnees/') + f, 'utf8'));
      const noms = ['cours-photosynthese.pdf','cours-photosynthese-enregistrement.m4a','capture-schema-chloroplaste.png','photo-cahier-p1.jpg'];
      const docs = noms.map((n) => l('depot/' + n + '.json')), dico = l('depot/dictionnaire_exemple.json');
      const avec = LB.lecture(docs, dico, reglages(), true), sans = LB.lecture(docs, dico, reglages(), false);
      const p = LB.pipeline(l('demo.json'), docs, dico, l('depot/questions.json').questions, reglages());
      console.log(JSON.stringify({ avec: avec.lignes.map((x) => ({ nom: x.nom, ...x.photo })), sans: sans.lignes.slice(0, 2).map((x) => ({ nom: x.nom, ...x.photo })),
        tous_docs: avec.lignes[0].tous_docs, pipeline: p }));""")
    m["monde"] = node("""
      const { REGIONS } = await import('./demo/js/monde.js'); const { SCENARIOS } = await import('./demo/js/scenarios.js');
      const LB = await import('./demo/js/labo_calculs.js'); const { reglages } = await import('./demo/moteur/commun.js');
      const fs = await import('node:fs'); const d = JSON.parse(fs.readFileSync('demo/donnees/demo.json', 'utf8'));
      const o1 = LB.oubli(d, reglages({ oubli: 0.01 })), oc = LB.oubliCourbe(d, reglages()), mm = LB.memoire(reglages()), mm2 = LB.memoire(reglages({ memoire_declin: 0.85 }));
      const ro = LB.routeur(d, reglages({ apprentissage_routeur: true })), rf = LB.routeur(d, reglages({ apprentissage_routeur: false }));
      console.log(JSON.stringify({ regions: REGIONS, scenarios: SCENARIOS.map((s) => ({ id: s.id, titre: s.titre, regle: s.regle })),
        labo: { oubli1: o1.apres[89], oubli2: o1.avant[89], oubli0: d.synapses.filter((s) => !s.archivee).length, courbe: oc.courbe[89].toFixed(2).replace('.', ','),
          fixe: oc.fixe[89].toFixed(2).replace('.', ','), m5: mm.capacites[1].reussis, m9: mm.capacites[2].reussis, m9b: mm2.capacites[2].reussis,
          mtot: mm.capacites[2].rappels, esc_on: ro.apres.escalades[29], esc_off: rf.apres.escalades[29] } }));""")
    m["revisions"] = node("""
      const RC = await import('./demo/projets/revisions/js/revisions_calculs.js'); const fs = await import('node:fs');
      const l = (f) => JSON.parse(fs.readFileSync('demo/projets/revisions/donnees/revisions/' + f, 'utf8'));
      const D = { pronote: l('pronote.json'), agenda: l('agenda.json'), coffre: l('coffre.json') };
      const sc = RC.jouerScenarios(D), me = RC.mesures(D);
      console.log(JSON.stringify({ scenarios: sc.map((x) => ({ titre: x.titre, ok: x.ok })), mesures: me, cartes: RC.CARTES.length }));""")
    m["revisions"]["python"] = json.loads((RACINE / "demo/projets/revisions/donnees/revisions/mesures_python.json").read_text(encoding="utf-8"))
    from noyau.regions.commun import REGLAGES
    m["reglages"] = REGLAGES
    m["donnees"] = {"projets": d["projets"], "budget": d["budget"]["api_eur"], "notes": len(d["notes"]),
                    "synapses": len(d["synapses"]), "conversations": len(c["conversations"])}
    return m


# ------------------------------------------------------------------
# 2. Petits outils HTML
# ------------------------------------------------------------------

def table(entetes, lignes, classe=""):
    t = f'<table class="{classe}"><thead><tr>' + "".join(f"<th>{E(h)}</th>" for h in entetes) + "</tr></thead><tbody>"
    for l in lignes:
        t += "<tr>" + "".join(f"<td>{c if str(c).startswith('<') else E(str(c))}</td>" for c in l) + "</tr>"
    return t + "</tbody></table>"


def img(nom, legende, classe="capture"):
    f = RACINE / "docs" / "captures" / nom
    if not f.exists():
        return f'<p class="manque">Capture absente : {E(nom)}</p>'
    return f'<figure class="{classe}"><img src="{f.as_uri()}" alt="{E(legende)}"><figcaption>{E(legende)}</figcaption></figure>'


def md_html(md):
    """Markdown simple (titres, listes, tableaux, code en ligne) → HTML, pour ETAT.md."""
    out, liste, tab = [], False, []

    def inline(t):
        t = E(t)
        t = re.sub(r"`([^`]+)`", r"<code>\1</code>", t)
        return re.sub(r"\*\*([^*]+)\*\*", r"<b>\1</b>", t)

    def fin_tab():
        if tab:
            lignes = [[c.strip() for c in l.strip("|").split("|")] for l in tab if not re.match(r"^\|[-| :]+\|$", l)]
            out.append("<table class='etat'><thead><tr>" + "".join(f"<th>{inline(c)}</th>" for c in lignes[0]) + "</tr></thead><tbody>"
                       + "".join("<tr>" + "".join(f"<td>{inline(c)}</td>" for c in l) + "</tr>" for l in lignes[1:]) + "</tbody></table>")
            tab.clear()
    for ligne in md.splitlines():
        if ligne.startswith("|"):
            tab.append(ligne)
            continue
        fin_tab()
        if re.match(r"^\s*- ", ligne):
            if not liste:
                out.append("<ul>")
                liste = True
            out.append(f"<li>{inline(ligne.strip()[2:])}</li>")
            continue
        if liste and ligne.startswith("  ") and ligne.strip():
            out[-1] = out[-1][:-5] + " " + inline(ligne.strip()) + "</li>"
            continue
        if liste:
            out.append("</ul>")
            liste = False
        if ligne.startswith("#"):
            n = len(ligne) - len(ligne.lstrip("#"))
            out.append(f"<h{min(4, n + 2)} class='etat-t'>{inline(ligne.lstrip('#').strip())}</h{min(4, n + 2)}>")
        elif ligne.startswith(">"):
            out.append(f"<p class='note'>{inline(ligne.lstrip('> '))}</p>")
        elif ligne.strip():
            out.append(f"<p>{inline(ligne)}</p>")
    fin_tab()
    if liste:
        out.append("</ul>")
    return "\n".join(out)


# ------------------------------------------------------------------
# 3. Schémas (SVG simples, aux couleurs de l'interface)
# ------------------------------------------------------------------

def boite(x, y, w, h, titre, sous="", c="#4CC9FF"):
    return (f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="#0B1A2C" stroke="{c}" stroke-width="1.5"/>'
            f'<text x="{x + w / 2}" y="{y + (h / 2 if not sous else h / 2 - 6)}" text-anchor="middle" class="st">{E(titre)}</text>'
            + (f'<text x="{x + w / 2}" y="{y + h / 2 + 12}" text-anchor="middle" class="ss">{E(sous)}</text>' if sous else ""))


def fleche(x1, y1, x2, y2, c="#8FA9C2"):
    return f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{c}" stroke-width="1.5" marker-end="url(#f)"/>'


def svg(w, h, corps):
    return (f'<svg class="schema" viewBox="0 0 {w} {h}" xmlns="http://www.w3.org/2000/svg"><defs><marker id="f" markerWidth="8" markerHeight="8" '
            f'refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#8FA9C2"/></marker></defs>'
            f'<rect width="{w}" height="{h}" rx="14" fill="#010409"/>{corps}</svg>')


def schema_ensemble():
    return svg(700, 330, boite(20, 30, 250, 120, "Hémisphère PASSIF", "la mémoire : notes, synapses, rêve") +
               boite(430, 30, 250, 120, "Hémisphère ACTIF", "orchestrateur, agents, routeur", "#FF8A3D") +
               boite(285, 60, 130, 60, "Corps calleux", "MCP · 4 messages", "#8FA9C2") +
               fleche(270, 90, 285, 90) + fleche(415, 90, 430, 90) +
               boite(20, 190, 200, 60, "Coffre Obsidian", "les .md font foi") + boite(250, 190, 200, 60, "Index SQLite", "poids, journal, sens") +
               boite(480, 190, 200, 60, "Modèles (6 niveaux)", "local d'abord", "#FF8A3D") +
               fleche(145, 150, 120, 190) + fleche(150, 150, 350, 190) + fleche(555, 150, 580, 190) +
               boite(20, 270, 660, 44, "Interface : sphère, hologrammes, Laboratoire — elle ne fait que RENDRE les événements", "", "#FFD84A"))


def schema_parcours():
    return svg(700, 150, boite(10, 40, 200, 70, "1. Notation", "tous les neurones du projet") + fleche(210, 75, 245, 75) +
               boite(245, 40, 200, 70, "2. Propagation", "le long des synapses", "#FF8A3D") + fleche(445, 75, 480, 75) +
               boite(480, 40, 200, 70, "3. Sélection", "les mieux notés, en orange", "#FF8A3D") +
               '<text x="350" y="135" text-anchor="middle" class="ss">trace = identifiants, scores, liens — jamais le texte d\'une note</text>')


def schema_routeur():
    niv = [("1", "code seul", "0 €"), ("2", "local 7-8 B", "0 €"), ("3", "local 14 B", "0 €"), ("4", "local ~30 B, la nuit", "0 €"),
           ("5", "abonnement Claude", "part 15 %"), ("6", "API payante", "≤ 10 €/mois")]
    corps = "".join(boite(10 + k * 115, 40, 105, 70, f"Niveau {n}", f"{nom}", "#FF8A3D" if k >= 4 else "#4CC9FF") +
                    f'<text x="{62 + k * 115}" y="130" text-anchor="middle" class="ss">{E(prix)}</text>' for k, (n, nom, prix) in enumerate(niv))
    return svg(700, 160, corps + '<text x="350" y="25" text-anchor="middle" class="ss">le moins cher qui suffit · une seule escalade · sensible : jamais au-delà du niveau 4</text>')


def schema_depot():
    return svg(700, 210, boite(10, 70, 140, 60, "00_Depot/", "PDF, audio, photo…", "#FFD84A") + fleche(150, 100, 190, 100) +
               boite(190, 10, 220, 50, "(a) Original", "_jarvis/Sources/ (copie intacte)") +
               boite(190, 75, 220, 50, "(b) Transcription", "tout, dans l'ordre, ^p1-l3") +
               boite(190, 140, 220, 50, "(c) Restructuré", "plan, définitions… cite ^p1-l3", "#FF8A3D") +
               fleche(410, 100, 450, 100) + boite(450, 50, 240, 100, "Contrôle de couverture", "chaque segment : repris OU listé", "#7DE3A0"))


def schema_nuit():
    return svg(700, 120, '<rect x="40" y="50" width="560" height="16" rx="8" fill="#0B1A2C" stroke="#4CC9FF"/>' +
               "".join(f'<rect x="{40 + k * 140}" y="50" width="136" height="16" rx="8" fill="{c}"/>'
                       f'<text x="{108 + k * 140}" y="40" text-anchor="middle" class="ss">{E(n)}</text>'
                       for k, (n, c) in enumerate([("tri", "#4CC9FF"), ("analyse", "#5BE0D0"), ("rêve", "#B08CFF"), ("réveil", "#FFD84A")])) +
               '<text x="40" y="90" class="ss">00:00</text><text x="560" y="90" class="ss">05:45 arrêt</text><text x="640" y="90" class="ss">06:00</text>'
               '<text x="350" y="110" text-anchor="middle" class="ss">réveil du PC à 23:55 · sauvegarde avant · reprise après coupure</text>')


# ------------------------------------------------------------------
# 4. Le Laboratoire : chaque réglage, son effet, mon avis
# ------------------------------------------------------------------

LABO = {
    "oubli": ("Oubli par nuit des synapses inutilisées.", "Garder 2 % ; 1 % garde plus de liens ({oubli1} au lieu de {oubli2} sur {oubli0} après 90 nuits sans usage)."),
    "apprentissage": ("Renfort d'une synapse quand ses deux notes servent ensemble.", "Garder 0,10."),
    "epinglage": ("Un lien épinglé ne s'oublie jamais.", "Garder activé."),
    "deux_sens": ("Renforcer a→b ET b→a.", "Garder activé (les deux notes se rappellent l'une l'autre)."),
    "oubli_en_courbe": ("Chaque réactivation espacée rend la synapse plus stable : elle s'oublie moins vite.", "À essayer : poids moyen {courbe} au lieu de {fixe} au jour 90 dans le Laboratoire."),
    "amygdale": ("Importance de 0 à 1 : remonte la note et ralentit l'oubli.", "Garder activée."),
    "facteur_surprise": ("Poids de la surprise (écart avec les voisines) pour les notes dérivées.", "Garder 1."),
    "severite_thalamus": ("Plus haut = le filtre d'entrée ignore plus.", "Garder 0,5."),
    "memoire_capacite": ("Éléments gardés « en tête » pendant une conversation.", "Garder 5 ; 9 n'apporte rien tant que le déclin vaut 0,7 ({m5} rappels réussis à 5, {m9} à 9)."),
    "memoire_declin": ("Affaiblissement à chaque tour de parole.", "À rediscuter : à 0,85, la capacité 9 réussit {m9b} rappels sur {mtot}."),
    "apprentissage_routeur": ("Le routeur apprend quel niveau réussit chaque type de tâche.", "Garder : {esc_on} escalades au lieu de {esc_off} en 30 jours."),
    "seuil_escalade": ("Confiance demandée avant de faire confiance à un niveau appris.", "Garder 0,6."),
    "budget_api_eur": ("Plafond de l'API payante (blocage à 100 %).", "Garder 10 €."),
    "part_abonnement": ("Part réservée de l'abonnement Claude.", "Garder 15 %."),
    "autonomie": ("Garde d'écriture : 1 tout en proposition … 4 écriture dans _jarvis/ + revue du matin.", "Commencer à 1, passer à 2 quand tu as confiance."),
    "quota_ecritures": ("Écritures libres par jour (niveaux 2 à 4).", "Garder 10."),
    "seuil_routine": ("Succès de suite avant de proposer une routine.", "Garder 3."),
    "nb_candidates": ("Idées candidates par projet et par nuit.", "Garder 5."),
    "une_idee_par_projet": ("Une idée par projet le matin, ou une seule au total.", "Ton avis : une par projet (3 le matin) ou une seule ?"),
    "propositions_visibles_au_demarrage": ("Les propositions en attente sont jaunes dès l'ouverture.", "Garder désactivé : sphère propre au repos."),
    "poids_non_valide": ("Poids d'une note non validée (quarantaine, à relire) dans la recherche.", "À rediscuter : en digestion, {dig_fin} questions justes sur 15 ; les notes humaines chiffrées passent devant les notes dérivées."),
    "dig_porte": ("Digestion 1 : doublons, publicités, sensible.", "Garder : score {dig_porte} (inchangé) mais {doublons} doublons retirés sur 200."),
    "dig_atomiser": ("Digestion 2 : une note par idée.", "Garder : {dig_avant_atome} → {dig_atome} bonnes réponses sur 15."),
    "dig_associer": ("Digestion 3 : voisines, surprise, contradictions.", "Garder : {dig_atome} → {dig_assoc} bonnes réponses."),
    "dig_consolider": ("Digestion 4 : fusion, la plus récente gagne, faits.", "Garder : {atomes} → {notes_fin} notes, score {dig_consol}."),
    "dig_abstraire": ("Digestion 5 : concepts et thèmes.", "Garder, mais inutile pour l'instant sur les 15 questions."),
    "dig_reconsolider": ("Digestion 6 : une note ancienne rappelée → mise à jour proposée.", "Garder."),
    "dig_reflexion": ("Digestion 7 : après 10 min d'inactivité, deux notes rapprochées par le code.", "Garder ; seuil 0,35."),
    "lev_preparation": ("Lecture 1 : redresser, contraster, découper l'image.", "Garder."),
    "lev_contexte": ("Lecture 2 : vocabulaire de la matière.", "Garder (effet faible sur la page fictive)."),
    "lev_recoupement": ("Lecture 3 : l'audio et le PDF du même cours servent de dictionnaire.", "Garder : le plus utile des leviers « contenu »."),
    "lev_deux_passes": ("Lecture 4 : lecture littérale avec [?], puis corrigée ; les deux sont gardées.", "Garder."),
    "lev_lectures_multiples": ("Lecture 5 : 3 lectures ; un désaccord donne un ⚠.", "Garder : à lui seul, il supprime les erreurs silencieuses."),
    "lev_dictionnaire": ("Lecture 6 : tes abréviations et tes corrections.", "Garder."),
    "lev_cloud": ("Lecture 7 : modèle plus fort pour les seuls morceaux incertains, avec ton accord par matière.", "Ton avis : accord pour la Biologie ?"),
    "validation_auto": ("Valider sans relecture si zéro ⚠ et confiance élevée.", "Garder désactivé au début."),
    "dep_restructurer": ("Dépôt : écrire la note restructurée.", "Garder."),
    "dep_couverture": ("Dépôt : contrôle de couverture.", "Garder (zéro perte)."),
    "dep_integrer": ("Dépôt : ajouter les notes au cerveau.", "Garder : {q_avant} → {q_apres} bonnes réponses sur 10."),
    "revisions_actives": ("Cartes de révision et répétition espacée.", "À essayer pendant les révisions."),
}


# ------------------------------------------------------------------
# 5. Le contenu (14 sections)
# ------------------------------------------------------------------

def valeurs_labo(m):
    dg = {x["nom"]: x for x in m["digestion"]}
    noms = [x["nom"] for x in m["digestion"]]
    v = dict(m["monde"]["labo"])
    v.update(dig_fin=m["digestion"][-1]["justes"], dig_porte=dg[noms[1]]["justes"], doublons=m["digestion_stats"]["doublons"],
             dig_avant_atome=dg[noms[1]]["justes"], dig_atome=dg[noms[2]]["justes"], dig_assoc=dg[noms[3]]["justes"],
             dig_consol=dg[noms[4]]["justes"], atomes=m["digestion_stats"]["atomes"], notes_fin=m["digestion_stats"]["notes"],
             q_avant=m["lecture"]["pipeline"]["questions"]["avant"], q_apres=m["lecture"]["pipeline"]["questions"]["apres"])
    return v


def pct(x):
    return f"{round(100 * x)} %"


def contenu(m):
    S = []
    reg = m["reglages"]
    lec = m["lecture"]
    tous, aucun = lec["avec"][0], lec["avec"][1]
    sans_accord = lec["sans"][0]
    v = valeurs_labo(m)

    S.append(("ensemble", "Vue d'ensemble", f"""
<p class="chapo">JARVIS est un <b>second cerveau</b> : il garde la mémoire de tes projets (des notes Markdown dans un coffre
Obsidian), fait vivre les liens entre elles, digère ce que tu lui donnes (conversations, PDF, enregistrements, photos de
cahiers) sans jamais rien perdre, rêve la nuit pour te proposer une idée, et fait travailler des agents qui
<b>proposent</b> sans jamais écrire seuls. Ce document décrit uniquement ce qui existe dans le dépôt (branche
<code>prototype-max</code>), le {date.today().strftime('%d/%m/%Y')}.</p>
{schema_ensemble()}
<h3>Glossaire</h3>
{table(["Mot", "Ce que c'est"], [
 ["Neurone", "Une note Markdown. Le fichier .md fait foi ; la base SQLite n'est qu'un index (poids, sens, journal)."],
 ["Synapse", "Un lien pondéré entre deux notes d'un même projet : départ 0,1 ; +0,10 si elles servent ensemble ; −2 % par nuit ; plafond 1 ; archivée sous 0,05."],
 ["Projet scellé", "Aucune synapse entre deux projets. Vue croisée en lecture seule, pour toi seulement."],
 ["Quarantaine", "Ce qui est importé ou pas encore validé : cherchable (à poids réduit), sans effet sur les synapses ni les actions."],
 ["Garde d'écriture", "Le frein : un agent propose ; il ne modifie jamais une note écrite ou modifiée par toi."],
 ["Rêve", "La nuit (00:00-05:45) : tri, analyse, rêve, réveil ; une idée par projet, proposée en jaune."],
 ["Digestion du contexte", "7 étapes qui transforment des conversations en notes utiles, mesurées sur 15 questions."],
 ["Transcription", "Copie Markdown COMPLÈTE d'un document déposé, dans l'ordre, un identifiant par segment (^p1-l3)."],
 ["Restructuré", "La note de révision : plan, définitions, formules, exemples, dates, fiche, glossaire ; chaque élément cite ses segments."],
 ["Couverture", "Chaque segment est repris dans le Restructuré ou listé dans « Éléments non intégrés » : 100 % = rien de perdu."],
 ["⚠", "Passage incertain : options de lecture et confiance, jamais deviné en silence."],
 ["Faux modèle / faux extracteur", "Remplaçants déterministes, sans réseau, utilisés ici (pas de GPU ni d'Ollama) ; les vrais se branchent sur le PC."],
])}"""))

    S.append(("demarrage", "Démarrage", f"""
<h3>Ouvrir la démo</h3>
<ul><li><b>En ligne (Vercel)</b> : l'adresse de prévisualisation de la branche <code>prototype-max</code>. Pour la créer :
vercel.com → ton projet → Settings → Build and Deployment → Root Directory = <code>demo</code>, Framework Preset = Other, aucune
commande de construction → Deployments → la ligne <code>prototype-max</code> → Redeploy → Visit (détail : <code>docs/VERCEL.md</code>). La démo est un site statique : le vrai moteur tourne dans ton navigateur, sur des données
FICTIVES, sans réseau ; elle marche ensuite hors ligne.</li>
<li><b>Sur Mac</b> : Safari ou Chrome. <b>Sur iPhone</b> : Safari ; la sphère en haut, les panneaux dessous ; « Partager → Sur
l'écran d'accueil » pour l'avoir comme une application.</li>
<li><b>En local</b> : <code>python3 -m http.server -d demo</code> puis <code>http://localhost:8000/?demo=1</code>.</li></ul>
<h3>Lancer les tests</h3>
{table(["Quoi", "Commande"], [["Tous les tests Python", "python3 jarvis.py tests"], ["Tests JavaScript", "node --test demo/tests/*.test.mjs"],
 ["Démo en ligne dans un vrai navigateur", "JARVIS_E2E=1 python3 -m unittest interface.test_acceptation"],
 ["Mode réel dans un vrai navigateur", "JARVIS_E2E=1 python3 -m unittest interface.test_e2e_sphere"],
 ["Banc d'essai (30 scénarios)", "python3 -m noyau.banc"], ["Régénérer ce PDF", "python3 outils/documentation.py"]])}
<h3>Passer en mode RÉEL</h3>
<p>Le mode réel lit TES données, sur ta machine seulement : <code>python3 jarvis.py cockpit</code> ouvre l'interface sur
<code>http://127.0.0.1</code>. Le bouton <b>MODE</b> bascule entre la démo et le réel ; en ligne (Vercel), il explique que le
réel tourne sur ton PC. En mode réel, l'interface lit le flux d'événements du noyau (<code>/api/flux</code>).</p>
{img("mac-00-accueil.jpg", "La page centrale (V7) sur Mac : la sphère fixe au fond, les widgets autour ; un widget touché ouvre sa page ; la conversation est tout en bas.")}"""))

    S.append(("architecture", "Architecture", f"""
<h3>Hémisphères et corps calleux</h3>
<p>Le <b>passif</b> (mémoire) et l'<b>actif</b> (action) ne se parlent que par le <b>corps calleux</b>, un serveur MCP à 4 messages :
<code>se_souvenir</code> (lecture, avec trace), <code>proposer</code> (dépose une proposition), <code>activer</code> (renforce les synapses
des notes utilisées), <code>journal</code>. Un 5e outil, <code>recevoir</code> (notes venues d'autres IA, en quarantaine), existe derrière
le réglage <code>mcp_recevoir</code>, désactivé.</p>
<h3>Une sollicitation</h3>{schema_parcours()}
<h3>L'orchestrateur et le routeur à 6 niveaux</h3>
<p>L'orchestrateur (<code>noyau/regions/orchestrateur.py</code>, identique en JavaScript) fait une <b>fiche de tâche</b> (type,
difficulté 1 à 6, sensible, taille du contexte), choisit le chemin d'agent, puis le niveau le moins cher qui suffit, escalade
<b>une seule fois</b> en cas d'échec et joint un contexte à la bonne taille. Il rédige un <b>contrat d'action</b> (Quoi, Pourquoi,
Où, Comment, Fin, Après).</p>{schema_routeur()}
<p>Le budget est <b>bloquant</b> : alertes à 50 et 80 %, refus à 100 % <b>avant</b> tout appel (<code>noyau/routeur_modeles.py</code>,
quotas par jour et par niveau). Une note sensible ne quitte jamais la machine ; une tâche sensible trop lourde pour la journée
attend la nuit (niveau 4).</p>
<h3>Agents</h3>
<p>4 voies de départ (planifier, proposer, comparer, vérifier) et 6 extensions (chercheur, développeur, secrétaire, archiviste,
rêveur, réviseur) : chacun a sa <b>fiche de poste</b> (<code>noyau/agents/</code>, <code>noyau/agents_extensions/</code>) et sa
<b>mémoire</b> (<code>~/.jarvis/agents/</code>, des faits courts, jamais le texte d'une note). Aucun outil ne permet d'écrire seul.</p>
<h3>Garde d'écriture (4 niveaux)</h3>
{table(["Niveau", "Ce que fait un agent"], [["1", "Tout en proposition (par défaut)."], ["2", "Écrit seul ses notes dans _jarvis/ (journal, quota) ; le reste en proposition."],
 ["3", "Écrit partout SAUF les notes humaines."], ["4", "Écrit dans _jarvis/ puis revue du matin ; le reste en proposition."],
 ["Toujours", "Une note écrite ou modifiée par toi n'est jamais modifiée par un agent ; une suppression passe toujours par toi."]])}
<h3>Étanchéité</h3><p>Aucune synapse entre projets : même un lien <code>[[…]]</code> écrit vers un autre projet n'en crée pas (preuve dans le
Laboratoire). La vue croisée est en lecture seule et réservée à toi (et à l'orchestrateur).</p>"""))

    S.append(("regions", "Les régions du cerveau", f"""
<p>Chaque région est un module de code testé, identique en Python (<code>noyau/regions/</code>) et en JavaScript
(<code>demo/moteur/</code>), et visible dans la démo (Réglages, section <b>Vue régions</b>, désactivée par défaut : la sphère se colore et
une région touchée ouvre sa fiche avec une mesure vivante).</p>
{table(["Région", "Rôle", "Module", "Où la voir"], [[g["nom"], g["role"], g["module"], "Vue régions · « Carte des régions »"] for g in m["monde"]["regions"]])}
{img("mac-04-regions.jpg", "La vue régions : la sphère colorée et la fiche du thalamus.")}"""))

    lignes_dig = [[x["nom"], f'{x["justes"]}/15', x["notes"], "inutile pour l'instant" if x["inutile"] else ("—" if k == 0 else "utile")]
                  for k, x in enumerate(m["digestion"])]
    st = m["digestion_stats"]
    S.append(("digestion", "Digestion du contexte", f"""
<p>Principe : le brut n'est jamais modifié ni supprimé ; le cerveau travaille sur des notes DÉRIVÉES dans <code>_jarvis/</code>,
liées à leur source ; pour tes notes il propose. Chaque étape a son interrupteur (<code>dig_*</code>) et est mesurée sur
<b>15 questions à réponse connue</b>, sur un lot FICTIF de {m['donnees']['conversations']} conversations (doublons, contradictions,
épisodes, publicités).</p>
{table(["Étape (ajoutée dans l'ordre)", "Bonnes réponses", "Notes", "Verdict"], lignes_dig)}
<p>Bilan du lot : {st['conversations']} conversations → {st['gardees']} gardées ({st['doublons']} doublons, {st['ignorees']} publicités),
{st['atomes']} notes atomiques, {st['contradictions']} contradictions, {st['fusions']} fusions, {st['faits']} faits distillés,
{st['concepts']} concepts, {st['themes']} thèmes, {st['notes']} notes au final.</p>
{table(["Étape", "Ce qu'elle fait"], [["1. Porte d'entrée (thalamus)", "doublons exacts (empreinte) et quasi-doublons (sens), publicité, sensible, provenance ; tout en quarantaine"],
 ["2. Atomisation (hippocampe)", "une note par idée, fait, décision, tâche, procédure ; type de mémoire ; entités ; lien vers la source"],
 ["3. Association et surprise", "voisines (sens + entités), synapses de départ à poids réduit, surprise → importance, contradictions"],
 ["4. Consolidation de nuit", "fusion des doublons ; la plus récente gagne (une note de Kayd n'est jamais archivée : « à vérifier ») ; épisodes → faits ; oubli en courbe (réglage)"],
 ["5. Abstraction", "concepts (mots partagés par 3 notes ou plus) puis un thème par projet"],
 ["6. Reconsolidation", "une note ancienne rappelée, avec des chiffres → mise à jour proposée"],
 ["7. Réflexion de jour", "après 10 min d'inactivité, deux notes rapprochées par le code seul, si le score dépasse le seuil"]])}
<p class="ecart">Écart avec le prompt : l'abstraction regroupe par mots partagés ; la co-activation réelle viendra de l'usage
sur le PC. La réflexion de jour est une fonction testée, pas encore déclenchée par une minuterie dans le noyau.</p>
<p>Sur un vrai projet : <code>python3 jarvis.py digerer &lt;projet&gt; claude|chatgpt &lt;export.json&gt;</code> → <code>_jarvis/digestion/</code>.</p>
{img("mac-scenario-09-digestion.jpg", "Scénario « Tri de 200 conversations » : bilan et bonnes réponses après chaque étape.")}"""))

    lignes_lev = [[x["nom"], f'{x["erreurs"]}/{x["mots"]} ({pct(x["taux_erreur"])})', x["silencieuses"], x["incertains"], x["cloud"]] for x in lec["avec"]]
    pipe = lec["pipeline"]
    S.append(("depot", "Dépôt de documents et lecture du manuscrit", f"""
<p>Tu déposes dans <code>00_Depot/</code> (rangement possible en <code>00_Depot/&lt;matière&gt;/&lt;chapitre&gt;/</code>) : PDF, enregistrements,
captures, photos de cahiers, docx, pptx, txt, md. L'agent « Réviseur » (coffre de révisions) ou « Archiviste » (ailleurs) crée
<b>trois éléments liés</b> :</p>{schema_depot()}
<h3>Zéro perte</h3><p>Chaque segment a un identifiant stable (<code>^p3-l12</code> page/ligne ; <code>^t00-12-30</code> minute de l'audio).
Le Restructuré cite les identifiants qu'il reprend ; le contrôle de couverture vérifie que chaque segment est repris ou listé
dans « Éléments non intégrés ». Sur les 4 documents fictifs : couverture <b>{pct(min(x['couverture'] for x in pipe['documents']))}</b>.
Questions sur le cours : <b>{pipe['questions']['avant']}/10 avant</b>, <b>{pipe['questions']['apres']}/10 après</b> intégration.</p>
<h3>Tu as la main</h3><ul><li>Les deux notes sont de simples fichiers .md : modifie-les dans Obsidian.</li>
<li>Une note que tu modifies (repérée par empreinte) passe <code>modifiee_par_kayd: oui</code> et « validée » ; l'agent ne la réécrit plus.</li>
<li>Si tu corriges la Transcription, la mise à jour du Restructuré t'est <b>proposée</b> (seulement les changements si tu l'as aussi modifié).</li>
<li>Jamais d'écrasement : les versions précédentes vont dans <code>_jarvis/.versions/</code>.</li>
<li>Commandes : <code>jarvis depot traiter|verifier|liste &lt;projet&gt;</code>.</li></ul>
<h3>Lecture du manuscrit : les 7 leviers</h3>
<p>Mesure sur la page manuscrite FICTIVE (45 mots, vérité connue), avec l'accord « modèle plus fort » pour la Biologie :</p>
{table(["Réglage", "Erreurs", "Silencieuses", "⚠", "Zones envoyées"], lignes_lev, "serre")}
<p>Sans l'accord (réglage par défaut) : {sans_accord['erreurs']}/{sans_accord['mots']} erreurs ({pct(sans_accord['taux_erreur'])}),
{sans_accord['silencieuses']} silencieuse. Le passage incertain s'écrit <code>⚠[option1|option2|option3 · 67 %]</code>, avec un tableau
des incertitudes en fin de transcription. La <b>Relecture</b> montre chaque ⚠ avec son morceau d'image (ou l'extrait audio) et ses
options : un clic choisit, « autre… » permet d'écrire ; chaque correction met à jour la transcription et nourrit ton
<b>dictionnaire personnel</b> (<code>~/.jarvis/manuscrit/</code>, hors dépôt, avec la zone d'image).
<code>jarvis manuscrit exporter</code> produit les paires image/texte pour entraîner plus tard un lecteur de ton écriture.</p>
<p class="ecart">Limites : ces lecteurs sont FAUX (calibrés à la main) ; les vrais (vision locale via Ollama, Tesseract, faster-whisper)
sont branchés dans <code>noyau/extracteurs.py</code> mais jamais testés ici. Le levier 7 est simulé : aucun vrai appel au cloud n'est
codé (seuls l'accord par matière, l'exclusion du sensible et le journal le sont). L'original est COPIÉ dans
<code>_jarvis/Sources/</code> (JARVIS n'écrit que dans <code>_jarvis/</code>) et reste dans <code>00_Depot/</code>.</p>
{img("mac-scenario-10-depot.jpg", "Scénario « Dépôt de 4 fichiers » : trois éléments par document, couverture, ⚠, statut.")}"""))

    S.append(("nuit", "Le rêve de nuit", f"""{schema_nuit()}
<p>À 23:55, le Planificateur de tâches réveille le PC et lance <code>jarvis dormir --attendre</code> : JARVIS attend minuit,
sauvegarde chaque projet (zip, 7 emplacements tournants dans <code>~/.jarvis/sauvegardes/</code>, rien n'est jamais supprimé),
puis fait les 4 phases projet par projet, avec un point de reprise après chacun (reprise après coupure de courant).
<b>Arrêt strict à 05:45</b> : aucun projet n'est entamé après. Retour en veille à 06:00. Le matin : une idée par projet, en jaune,
avec ses notes sources ; une idée refusée garde sa raison et ne revient pas. Mode accéléré : <code>jarvis dormir --accelere 30</code>.</p>
{img("mac-03-nuit.jpg", "La nuit simulée dans la démo : les idées du matin en jaune, le compte rendu.")}"""))

    S.append(("interface", "L'interface", f"""
<p>Coque « Aria » : conversation à gauche, sphère au centre, colonnes à droite (Système, Dépense IA avec compteur sur 10 € et
paliers 50/80/100 %, À valider, Journal). En-tête : VEILLE, ÉCOUTE, ANALYSE, RÉPONSE. Couleurs : fond #010409, cyan #4CC9FF
(mémoire, au repos), orange #FF8A3D (vague, notes utilisées), jaune #FFD84A (propositions en attente seulement), texte #F1F8FF,
gris-bleu #8FA9C2. Polices Rajdhani et JetBrains Mono, embarquées.</p>
<p>Une question : vague orange sur toute la sphère, propagation le long des synapses, seules les notes et liens utilisés restent
orange avec leurs étiquettes, puis retour au bleu. Au repos, aucune proposition jaune avant la nuit simulée.</p>
<h3>Hologrammes</h3><p>Ils apparaissent à la demande puis disparaissent ; on peut les tourner, zoomer, survoler, cliquer, filtrer,
épingler, déplacer, redimensionner. Toute écriture passe par la garde. Scènes : notes retenues, système, dépense, planification,
progression, mémoire de travail, carte des régions, comparateur, météo (fictive), résumé de la nuit, note sensible, digestion,
dépôt, relecture, correction, révisions du jour.</p>
<h3>Contrat d'événements</h3><p>Un seul contrat (<code>demo/contrat/evenements.json</code>) : <code>etat, parole, trace, affichage.action,
affichage.mettre_a_jour, proposition, depense, tache, nuit</code>. Le noyau (Python) et les scénarios (JavaScript) émettent ;
l'interface ne fait que rendre. Un événement qui contiendrait le texte d'une note est refusé.</p>
<div class="duo">{img("iphone-scenario-01-simple.jpg", "Sur iPhone : la sphère en haut, les widgets sur deux colonnes dessous.", "iphone")}
{img("iphone-scenario-10-depot.jpg", "Le dépôt sur iPhone.", "iphone")}</div>"""))

    lignes_labo = []
    for k, val in reg.items():
        if k in LABO:
            eff, avis = LABO[k]
            lignes_labo.append([k, str(val).replace("True", "oui").replace("False", "non"), eff, avis.format(**v)])
    S.append(("laboratoire", "Le Laboratoire", f"""
<p>La page <b>LABORATOIRE</b> : un interrupteur et un petit graphique avant / après par idée, calculés par le vrai moteur sur
les données fictives. Tes réglages sont gardés dans ton navigateur et s'appliquent aussi à la démo ; « Exporter les réglages »
les donne en JSON ; « Dites-moi ce qui vous manque » garde tes remarques et les exporte en Markdown.</p>
{table(["Réglage", "Défaut", "Effet", "Mon avis"], lignes_labo, "labo")}
<p>Aussi dans le Laboratoire : vue croisée (preuve d'étanchéité), « jour 30 » (30 nuits en avance rapide), banc de 30 scénarios.</p>
{img("mac-05-laboratoire.jpg", "Le Laboratoire.")}"""))

    S.append(("scenarios", "Les scénarios rejouables", f"""
<p>Panneau « Scénarios » de la démo : un bouton par scénario.</p>
{table(["Scénario", "Ce qu'on doit voir"], [[s["titre"], s["regle"]] for s in m["monde"]["scenarios"]])}
<p>Autres questions utiles : « État du système », « Dépense IA », « Progression des projets », « Carte des régions »,
« Mémoire de travail », « Relecture », « Qu'est-ce que je révise aujourd'hui ? » (si les révisions actives sont activées).</p>
{img("mac-06-correction.jpg", "Scénario « Je corrige la transcription » : ta correction prime, version gardée, Restructuré proposé.")}"""))

    py, js = m["python"], m["js"]
    S.append(("resultats", "Résultats des tests", table(["Suite", "Résultat"], [
        ["Python (noyau, régions, dépôt, digestion…)", f"{py['tests']} tests, {'tous réussis' if py['ok'] else 'ÉCHECS'} ({py['sautes']} sautés : tests navigateur, lancés à part)"],
        ["JavaScript (démo, moteur)", f"{js['tests']} tests dans {js['fichiers']} fichiers, {js['echecs']} échec"],
        ["Tests croisés Python ↔ JavaScript", f"{m['croises']} familles, résultats identiques à 1e-9 près"],
        ["Banc d'essai", f"{m['banc']['reussis']} / {m['banc']['total']} scénarios (en Python et en JavaScript)"],
        ["Acceptation, démo en ligne (navigateur)", "12 tests + 12 scénarios sur Mac et iPhone : 63 vérifications, 0 erreur console, 0 débordement (dernière exécution, lancée à part)"],
        ["Mode réel (navigateur)", "62 étapes (dernière exécution, lancée à part)"],
        ["Digestion : bonnes réponses / 15", " → ".join(str(x["justes"]) for x in m["digestion"])],
        ["Dépôt : couverture", pct(min(x["couverture"] for x in pipe["documents"])) + " sur les 4 documents"],
        ["Dépôt : questions / 10", f"{pipe['questions']['avant']} avant → {pipe['questions']['apres']} après"],
        ["Lecture : taux d'erreur (page manuscrite fictive)", f"aucun levier {pct(aucun['taux_erreur'])} ({aucun['silencieuses']} silencieuses) · 7 leviers + accord {pct(tous['taux_erreur'])} ({tous['silencieuses']} silencieuse) · 7 leviers sans accord {pct(sans_accord['taux_erreur'])}"],
        ["Lecture : passages ⚠ (4 documents, 7 leviers)", pct(lec["tous_docs"]["taux_incertains"])],
    ]) + "<p>Captures Mac et iPhone de chaque scénario : <code>docs/captures/</code>.</p>"))

    S.append(("pc", "Factice, à brancher, et le jour 1", f"""
{table(["Factice ici", "À brancher sur le PC"], [
 ["Faux modèle de sens (FNV, 256 dimensions)", "Ollama nomic-embed-text (réglage modele_sens)"],
 ["Faux exécutants des niveaux 2 à 6", "Ollama 7-8 B, 14 B, ~30 B ; abonnement Claude ; API Claude (clé dans ~/.jarvis)"],
 ["Faux extracteurs (fixtures à vérité connue)", "PyMuPDF, Tesseract français, faster-whisper, vision locale (Ollama)"],
 ["Levier 7 simulé", "un vrai appel « modèle plus fort » pour les seules zones incertaines (à coder)"],
 ["Machine : valeurs fictives du PC cible", "psutil + nvidia-ml-py"],
 ["Données de démo fictives", "ton coffre Obsidian (jarvis coffre brancher), tes exports (jarvis importer / digerer)"]])}
<h3>Jour 1, pas à pas</h3><ol>
<li><code>JOUR1.md</code> : 13 points (mises à jour, Python, outils avec <code>scripts\\windows\\installer_outils.ps1 -Appliquer</code>,
Ollama, températures, réglages, coffre, imports, minuteurs de réveil, tâche de 23:55, mode réel, Claude branché).</li>
<li><code>projets/revisions/docs/JOUR1_REVISIONS.md</code> : 5 pages manuscrites, 10 minutes d'audio, 1 PDF scanné ; taux d'erreur avec
<code>jarvis manuscrit mesurer</code>, temps, couverture, avec et sans chacun des 7 leviers.</li>
<li>Plan B du réveil : <code>scripts/windows/PLAN_B_BIOS.md</code> (Resume By RTC Alarm, démarrage rapide désactivé). Lumières :
<code>rgb_nuit.ps1</code>. Températures : <code>temperatures_gpu.ps1</code>.</li></ol>"""))

    rv = m["revisions"]
    me, py = rv["mesures"], rv["python"]
    S.append(("revisions", "Révisions : Pronote, plan, calendrier, séances, Atelier", f"""
<p>Pronote (<b>lecture seule</b>) → score de besoin → plan des 7 jours dans tes créneaux libres → calendrier dédié
« Révisions » (seulement les séances de JARVIS) → la veille ou 30 min avant, la note « Je veux réviser » écrite
sûrement dans <code>&lt;Matière&gt;/</code> de ton coffre. L'Atelier remplace NotebookLM, 100 % sur ton coffre, toujours cité.
Page de démo : <code>demo/projets/revisions/index.html</code> (données FICTIVES, {len(rv['scenarios'])} scénarios, {rv['cartes']} cartes de Laboratoire).</p>
{img("revisions-mac-semaine.jpg", "Cette semaine : glisser une séance la verrouille ; le planificateur s'adapte autour (FICTIF)")}
{table(["Mesure (données fictives)", "Valeur"], [
 ["Notes validées du premier coup", f"{me['premier_coup']['valeur']} / {me['premier_coup']['sur']}"],
 ["Couverture des sources", pct(me['couverture']['valeur'])],
 ["Chapitres des contrôles couverts avant la date", f"{me['controles_couverts']['valeur']} / {me['controles_couverts']['sur']}"],
 ["Séances déplacées par un nouvel événement", f"{me['deplacements_par_evenement']['avec_stabilite']}"],
 ["Atelier : réponses justes (10) / refus hors cours (5)", f"{me['atelier']['apres']['justes']} et {me['atelier']['apres']['refus']} (recherche naïve : {me['atelier']['avant']['justes']} et {me['atelier']['avant']['refus']})"],
 ["Notes avec ⚠ (« à relire »)", pct(me['taux_alerte']['valeur'])],
 ["Liens vers un chapitre absent · notes tronquées · marqueurs iCloud lus", f"{me['liens_absents']} · {me['notes_tronquees']} · {me['marqueurs_lus']}"],
 ["Événements modifiés hors calendrier dédié · doublons · données sensibles", f"{me['hors_dedie_modifies']} · {me['doublons']} · {me['sensibles']}"],
 ["Restauration à l'octet près · écritures partielles (Python)", f"{py['restauration_octet_pres']['valeur']} / {py['restauration_octet_pres']['sur']} · {py['ecritures_partielles']}"],
 ["Temps de génération d'une note", f"{me['temps_ms']['moyen']:.1f} ms (JS) · {py['temps_note_ms_python']} ms (Python)"]])}
<p class="petit">Les questions de l'Atelier ont servi à le régler : ce n'est pas une mesure indépendante.</p>
{img("revisions-mac-atelier.jpg", "Atelier : réponse extraite et citée (fichier, page) ; hors cours, il le dit (FICTIF)")}
<h3>Factice ici · à brancher sur le PC</h3>
{table(["Factice", "Réel"], [
 ["Faux Pronote (6 matières, 3 contrôles, 2 mois de notes)", "pronotepy 2.15.7 (QR code puis jeton), testé ici avec un faux pronotepy"],
 ["Faux calendriers Révisions, Sport, Famille", "iCloud CalDAV (mot de passe d'application), testé ici contre un faux serveur ; plan B : export .ics ou Mac"],
 ["Faux coffre (dont un fichier iCloud non téléchargé et une copie en conflit)", "ton coffre Obsidian dans iCloud Drive (réglage coffre_revisions_chemin)"]])}
<h3>Jour 1</h3><ol><li><code>projets/revisions/docs/JOUR1_COFFRE.md</code> : chemin, « toujours conserver sur cet appareil », machine d'écriture, sauvegarde vérifiée.</li>
<li><code>projets/revisions/docs/JOUR1_PRONOTE.md</code> : <code>scripts\\windows\\pronote\\installer.ps1</code>, QR code, <code>tester.ps1</code> (rapport : des nombres seulement).</li>
<li><code>projets/revisions/docs/JOUR1_AGENDA.md</code> : lecture seule, un événement de test dans « JARVIS-Test », puis « Révisions ».</li>
<li><code>projets/revisions/docs/JOUR1_SEANCES.md</code> : plan, première note (en Laboratoire <code>_jarvis/</code>), Fait / Pas fait, Atelier, tâche des 15 min.</li></ol>"""))

    S.append(("decisions", "Décisions à prendre et idées non implémentées", f"""
<h3>Ton avis sur…</h3><ol>
<li>Mémoire de travail : garder 5 et un déclin de 0,7, ou passer à 0,85 ?</li>
<li>Oubli : 2 % (plus de tri) ou 1 % (plus de mémoire) ; essayer l'oubli en courbe ?</li>
<li>Idées du matin : une par projet, ou une seule au total ?</li>
<li>Autonomie : rester au niveau 1 ou passer au 2 ?</li>
<li>Poids des notes non validées (0,8) : les notes dérivées passent derrière tes notes chiffrées.</li>
<li>Accord « modèle plus fort » pour les zones incertaines, matière par matière.</li>
<li>Validation automatique (zéro ⚠ et confiance élevée) : la laisser désactivée ?</li>
<li>Sphère au repos : propositions en attente listées mais pas jaunes au démarrage.</li></ol>
<h3>Pas encore construit</h3><ul>
<li>Un lecteur entraîné sur TON écriture (les paires image/texte sont déjà exportables).</li>
<li>Le vrai appel cloud du levier 7 ; la minuterie de la réflexion de jour ; l'écriture automatique dans la mémoire des agents.</li>
<li>L'abstraction par co-activation réelle (aujourd'hui : mots partagés).</li>
<li>La Relecture en mode réel dans l'interface (sur le PC : corriger dans Obsidian puis <code>jarvis depot verifier</code>).</li></ul>"""))

    etat = (RACINE / "ETAT.md").read_text(encoding="utf-8")
    S.append(("structure", "Structure du dépôt et ETAT.md", table(["Dossier", "Contenu"], [
        ["noyau/", "le cerveau en Python : régions pures (regions/), coffre, MCP, routeur, orchestrateur, nuit, digestion, dépôt, extracteurs"],
        ["noyau/regions/", "le moteur pur, identique en JavaScript (demo/moteur/)"],
        ["interface/", "le serveur local du mode réel (127.0.0.1) et ses tests"],
        ["demo/", "le site statique (Vercel) : interface, moteur JS, données fictives, Laboratoire, documentation PDF"],
        ["exemples/", "données FICTIVES : coffres de démo, imports, conversations"],
        ["scripts/windows/", "jour 1 sur le PC : installation, réveil, minuteurs, BIOS, RGB, températures"],
        ["modules/", "modules d'entrée (agenda + sources CalDAV/Mac, pronote, revisions, notifications, machine)"],
        ["gabarits/", "le gabarit « Je veux réviser » (annexe, à l'identique, générique)"],
        ["outils/", "scan de secrets, liste hors ligne, ce générateur de PDF"],
        ["tests_croises/", "cas et résultats attendus des tests croisés Python ↔ JavaScript"],
        ["docs/", "captures, guide Vercel, ce PDF"], ["archive/", "l'ancien cockpit du 25/11"]])
        + "<h3>Contenu de ETAT.md</h3>" + md_html(etat)))
    return S


# ------------------------------------------------------------------
# 6. Mise en page, rendu et contrôles
# ------------------------------------------------------------------

POLICES = RACINE / "demo" / "polices"
CSS = f"""
@font-face {{ font-family: Rajdhani; font-weight: 500; src: url('{(POLICES / 'rajdhani-latin-500-normal.woff2').as_uri()}'); }}
@font-face {{ font-family: Rajdhani; font-weight: 600; src: url('{(POLICES / 'rajdhani-latin-600-normal.woff2').as_uri()}'); }}
@font-face {{ font-family: Rajdhani; font-weight: 700; src: url('{(POLICES / 'rajdhani-latin-700-normal.woff2').as_uri()}'); }}
@font-face {{ font-family: 'JetBrains Mono'; font-weight: 400; src: url('{(POLICES / 'jetbrains-mono-latin-400-normal.woff2').as_uri()}'); }}
@font-face {{ font-family: 'JetBrains Mono'; font-weight: 700; src: url('{(POLICES / 'jetbrains-mono-latin-700-normal.woff2').as_uri()}'); }}
@page {{ size: A4; margin: 16mm 15mm 18mm 15mm; }}
* {{ box-sizing: border-box; }}
body {{ font: 500 11.5pt/1.45 Rajdhani, 'DejaVu Sans', sans-serif; color: #0B1A2C; margin: 0; }}
code {{ font: 400 8.6pt 'JetBrains Mono', 'DejaVu Sans Mono', monospace; background: #EEF4FA; padding: 0 3px; border-radius: 3px; overflow-wrap: anywhere; }}
h1 {{ font: 700 22pt Rajdhani, sans-serif; letter-spacing: .06em; color: #010409; border-bottom: 3px solid #4CC9FF; padding-bottom: 4px; margin: 0 0 10px; break-before: page; }}
h1 .n {{ color: #FF8A3D; margin-right: 8px; }}
h3 {{ font: 700 13.5pt Rajdhani, sans-serif; margin: 14px 0 4px; color: #0B3B5C; break-after: avoid; }}
h4, h5 {{ font: 700 11.5pt Rajdhani, sans-serif; margin: 10px 0 3px; color: #0B3B5C; }}
p {{ margin: 5px 0; }} ul, ol {{ margin: 4px 0 6px 18px; padding: 0; }}
.chapo {{ font-size: 12.5pt; }}
table {{ width: 100%; border-collapse: collapse; margin: 6px 0 10px; font-size: 9.8pt; break-inside: auto; table-layout: fixed; }}
th, td {{ border-bottom: 1px solid #C9D8E6; padding: 3px 5px; text-align: left; vertical-align: top; overflow-wrap: anywhere; }}
th {{ background: #0B1A2C; color: #F1F8FF; font-weight: 600; }}
tr {{ break-inside: avoid; }}
table.labo td:first-child, table.serre td:first-child {{ font-family: 'JetBrains Mono', monospace; font-size: 7.8pt; }}
table.labo th:nth-child(1) {{ width: 20%; }} table.labo th:nth-child(2) {{ width: 8%; }}
table.etat {{ font-size: 8.6pt; }}
.etat-t {{ margin-top: 8px; }}
.schema {{ width: 100%; height: auto; margin: 6px 0 10px; break-inside: avoid; }}
.schema .st {{ font: 700 13px Rajdhani, sans-serif; fill: #F1F8FF; }} .schema .ss {{ font: 400 9.5px 'JetBrains Mono', monospace; fill: #8FA9C2; }}
figure {{ margin: 8px 0; break-inside: avoid; text-align: center; }}
figure img {{ max-width: 100%; max-height: 105mm; border-radius: 6px; border: 1px solid #C9D8E6; }}
figure.iphone img {{ max-height: 115mm; }}
figcaption {{ font-size: 9pt; color: #4A6378; margin-top: 3px; }}
.duo {{ display: flex; gap: 10px; justify-content: center; }} .duo figure {{ flex: 1; }}
.ecart {{ border-left: 4px solid #FFD84A; background: #FFF8DC; padding: 5px 8px; font-size: 10pt; }}
.note {{ color: #4A6378; font-size: 10pt; }}
.manque {{ color: #B00; }}
.couverture {{ height: 250mm; display: flex; flex-direction: column; justify-content: center; background: #010409; color: #F1F8FF; padding: 20mm; border-radius: 8px; }}
.couverture h2 {{ font: 700 44pt Rajdhani, sans-serif; letter-spacing: .3em; margin: 0; color: #4CC9FF; }}
.couverture p {{ font-size: 14pt; color: #8FA9C2; }}
.couverture b {{ color: #FF8A3D; }}
.toc {{ break-before: page; }} .toc h2 {{ font: 700 20pt Rajdhani, sans-serif; border-bottom: 3px solid #4CC9FF; }}
.toc li {{ list-style: none; display: flex; font-size: 13pt; padding: 3px 0; border-bottom: 1px dotted #C9D8E6; }}
.toc li span.t {{ flex: 1; }} .toc li span.p {{ font-family: 'JetBrains Mono', monospace; }}
"""


def html_document(m, pages=None):
    S = contenu(m)
    pages = pages or {}
    toc = "".join(f'<li><span class="t">{k + 1}. {E(t)}</span><span class="p">{pages.get(i, "…")}</span></li>' for k, (i, t, _) in enumerate(S))
    corps = "".join(f'<section id="{i}"><h1><span class="n">{k + 1}.</span>{E(t)}</h1>{h}</section>' for k, (i, t, h) in enumerate(S))
    return f"""<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>JARVIS · documentation</title><style>{CSS}</style></head><body>
<div class="couverture"><h2>J.A.R.V.I.S</h2><p>Second cerveau · <b>prototype maximal</b></p>
<p>Documentation pour débutant — ce qui existe vraiment dans le dépôt, branche <code>prototype-max</code>.</p>
<p>{date.today().strftime('%d/%m/%Y')} · toutes les données montrées sont FICTIVES.</p></div>
<div class="toc"><h2>Table des matières</h2><ol>{toc}</ol></div>{corps}</body></html>""", S


PIED = """<div style="width:100%;font:9px 'DejaVu Sans',sans-serif;color:#4A6378;padding:0 15mm;display:flex;justify-content:space-between">
<span>JARVIS · documentation du prototype maximal</span><span>page <span class="pageNumber"></span> / <span class="totalPages"></span></span></div>"""


def imprimer(html_txt, sortie, dossier):
    """Imprime le HTML en PDF avec Chromium (Playwright pour Node, déjà présent) ; renvoie les éléments qui débordent."""
    f = Path(dossier) / "doc.html"
    f.write_text(html_txt, encoding="utf-8")
    script = Path(dossier) / "imprimer.cjs"
    script.write_text("""
const { chromium } = require('playwright');
(async () => {
  const [html, pdf, pied] = process.argv.slice(2);
  const nav = await chromium.launch();
  const page = await nav.newPage({ viewport: { width: 794, height: 1123 } });
  await page.goto('file://' + html); await page.waitForTimeout(500);
  await page.emulateMedia({ media: 'print' });
  const deborde = await page.evaluate(() => [...document.querySelectorAll('table, figure, svg, pre, p, li')]
    .filter((e) => e.scrollWidth > e.clientWidth + 2).map((e) => e.tagName + ' : ' + (e.textContent || '').slice(0, 60)));
  await page.pdf({ path: pdf, format: 'A4', printBackground: true, displayHeaderFooter: true, headerTemplate: '<div></div>',
    footerTemplate: require('fs').readFileSync(pied, 'utf8'), margin: { top: '16mm', bottom: '18mm', left: '15mm', right: '15mm' } });
  await nav.close();
  console.log(JSON.stringify(deborde));
})();
""", encoding="utf-8")
    pied = Path(dossier) / "pied.html"
    pied.write_text(PIED, encoding="utf-8")
    r = subprocess.run(["node", str(script), str(f), str(sortie), str(pied)], cwd=RACINE, capture_output=True, text=True, timeout=600)
    if r.returncode:
        raise RuntimeError(r.stderr[-2000:])
    return json.loads(r.stdout.strip().splitlines()[-1])


def pages_des_sections(pdf, S):
    texte = subprocess.run(["pdftotext", "-layout", str(pdf), "-"], capture_output=True, text=True).stdout
    res = {}
    for n, contenu_page in enumerate(texte.split("\f"), start=1):
        for k, (i, t, _) in enumerate(S):
            debut = re.escape(" ".join(t.split()[:2]))
            if i not in res and re.search(rf"^\s*{k + 1}\.\s*{debut}", contenu_page, re.M) and n > 2:
                res[i] = n
    return res


def generer():
    print("Mesures (tests, digestion, lecture)…")
    m = mesures()
    with tempfile.TemporaryDirectory() as d:
        brouillon = Path(d) / "brouillon.pdf"
        h, S = html_document(m)
        imprimer(h, brouillon, d)
        pages = pages_des_sections(brouillon, S)
        h, S = html_document(m, pages)
        SORTIE.parent.mkdir(exist_ok=True)
        deborde = imprimer(h, SORTIE, d)
    n = int(re.search(r"Pages:\s+(\d+)", subprocess.run(["pdfinfo", str(SORTIE)], capture_output=True, text=True).stdout).group(1))
    (RACINE / "demo" / "docs").mkdir(exist_ok=True)
    shutil.copy(SORTIE, RACINE / "demo" / "docs" / SORTIE.name)
    print(f"{SORTIE.relative_to(RACINE)} : {n} pages, {SORTIE.stat().st_size // 1024} Ko ; sections : {pages}")
    if deborde:
        print("DÉBORDEMENTS :", *deborde, sep="\n  ")
    if not m["python"]["ok"]:
        print("ATTENTION : des tests Python ont échoué pendant la génération :\n" + m["python"]["sortie"])
    return n, pages, deborde


if __name__ == "__main__":
    generer()
