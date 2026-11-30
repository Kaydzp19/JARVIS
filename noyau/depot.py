"""
Le DÉPÔT DE DOCUMENTS sur un vrai projet (agent « Réviseur » dans un coffre de révisions, « Archiviste »
ailleurs) : python3 jarvis.py depot traiter <projet>

Kayd dépose dans <coffre>/00_Depot/ (ou <projet>/00_Depot/), éventuellement rangé en
00_Depot/<matière>/<chapitre>/. Pour chaque nouveau fichier (empreinte anti-doublon) :
  (a) l'original est COPIÉ tel quel dans _jarvis/Sources/ (jamais modifié ; l'original reste dans la boîte) ;
  (b) la Transcription complète (segments ^p1-l3 / ^t00-01-00) et (c) le Restructuré sont écrits dans
      _jarvis/Revisions/<matière>/<chapitre>/ (ou _jarvis/Documents/<matière>/) ;
  contrôle de couverture (100 % attendu) ; statut « à relire » (validation automatique : réglage).
Ensuite : verifier <projet> repère les fichiers modifiés par Kayd (empreinte) → modifiee_par_kayd: oui,
statut validée, version précédente gardée dans _jarvis/.versions/, mots corrigés → dictionnaire personnel,
mise à jour du Restructuré PROPOSÉE (jamais imposée). Jamais d'écrasement.
Dictionnaire personnel et accords « cloud » par matière : ~/.jarvis/manuscrit/ (hors dépôt).
"""

import hashlib
import json
import shutil
from datetime import datetime
from pathlib import Path

from noyau import cerveau, corps_calleux, extracteurs, projets, reglages as reglages_jarvis, synapses
from noyau.regions import cours_visuel
from noyau.regions import depot as pur
from noyau.regions import langage
from noyau.regions.commun import reglages

TABLE = """CREATE TABLE IF NOT EXISTS depot_documents (
    empreinte TEXT PRIMARY KEY, nom TEXT NOT NULL, type TEXT NOT NULL, matiere TEXT NOT NULL, chapitre TEXT NOT NULL,
    source TEXT NOT NULL, extracteur TEXT NOT NULL, transcription_id INTEGER, restructure_id INTEGER,
    md_t TEXT, md_r TEXT, empreinte_t TEXT, empreinte_r TEXT, modifiee_t INTEGER NOT NULL DEFAULT 0,
    modifiee_r INTEGER NOT NULL DEFAULT 0, statut TEXT NOT NULL, couverture REAL, incertains INTEGER,
    zones TEXT NOT NULL DEFAULT '{}', date TEXT NOT NULL)"""


LANGUES = {"anglais", "espagnol", "allemand", "italien", "anglais lv1", "espagnol lv2", "allemand lv2", "latin"}
LITTERAIRES = {"français", "francais", "philosophie", "histoire", "histoire-géographie", "littérature"}


def _h(octets):
    return hashlib.sha256(octets).hexdigest()


def _conn(projet, racine):
    c = projets._connexion(projet, racine)
    c.execute(TABLE)
    return c


def boite(projet, racine=None):
    coffre = projets.chemin_coffre(projet, racine)
    d = (coffre if coffre else projets.dossier_projet(projet, racine)) / "00_Depot"
    if not coffre:
        d.mkdir(parents=True, exist_ok=True)
    return d


def est_revisions(projet):
    return langage.normaliser(projet).startswith("revision")


def agent(projet):
    return "Réviseur" if est_revisions(projet) else "Archiviste"


def rangement(projet, doc):
    propre = lambda s: "".join(c for c in s if c not in '\\/:*?"<>|#^[]').strip(" .") or "Divers"
    if est_revisions(projet):
        return f"Revisions/{propre(doc['matiere'])}/{propre(doc['chapitre'])}"
    return f"Documents/{propre(doc['matiere'])}"


# ---- dictionnaire personnel et accords (hors dépôt) ----

def _manuscrit(racine):
    d = (Path(racine) if racine is not None else reglages_jarvis.dossier_donnees()) / "manuscrit"
    d.mkdir(parents=True, exist_ok=True)
    return d


def lire_dictionnaire(projet, racine=None):
    f = _manuscrit(racine) / f"dictionnaire-{projet}.json"
    try:
        return json.loads(f.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {"abreviations": {}, "corrections": []}


def ecrire_dictionnaire(projet, dico, racine=None):
    (_manuscrit(racine) / f"dictionnaire-{projet}.json").write_text(json.dumps(dico, ensure_ascii=False, indent=1), encoding="utf-8")


def ajouter_abreviation(projet, abreviation, sens, racine=None):
    d = lire_dictionnaire(projet, racine)
    d["abreviations"][abreviation] = sens
    ecrire_dictionnaire(projet, d, racine)


def consentement(projet, matiere, racine=None):
    f = _manuscrit(racine) / "consentements.json"
    try:
        return bool(json.loads(f.read_text(encoding="utf-8")).get(projet, {}).get(matiere))
    except (OSError, ValueError):
        return False


def regler_consentement(projet, matiere, accord, racine=None):
    f = _manuscrit(racine) / "consentements.json"
    try:
        d = json.loads(f.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        d = {}
    d.setdefault(projet, {})[matiere] = bool(accord)
    f.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding="utf-8")


def exporter_paires(projet, dossier, racine=None):
    """Paires image / texte corrigé (pour entraîner plus tard un lecteur de MON écriture). Hors dépôt."""
    d = lire_dictionnaire(projet, racine)
    sortie = Path(dossier) / f"paires-{projet}.jsonl"
    sortie.parent.mkdir(parents=True, exist_ok=True)
    with open(sortie, "w", encoding="utf-8") as f:
        for c in d["corrections"]:
            f.write(json.dumps({"image": c.get("image"), "zone": c.get("zone"), "lu": c["lu"], "texte": c["correct"],
                                "matiere": c.get("matiere")}, ensure_ascii=False) + "\n")
    return sortie, len(d["corrections"])


# ---- le pipeline ----

def _versionner(projet, chemin_rel, contenu, racine):
    d = projets.dossier_ecriture(projet, racine) / ".versions"
    d.mkdir(parents=True, exist_ok=True)
    nom = Path(chemin_rel).name.rsplit(".", 1)[0]
    f = d / f"{nom}.{datetime.now().strftime('%Y%m%d-%H%M%S-%f')}.md"
    projets.verifier_ecriture(projet, f, racine)
    f.write_text(contenu, encoding="utf-8")
    return f


def _chemin_note(projet, note_id, racine):
    c = projets._connexion(projet, racine)
    try:
        return projets.base_des_notes(projet, racine) / c.execute("SELECT chemin FROM notes WHERE id = ?", (note_id,)).fetchone()["chemin"]
    finally:
        c.close()


def traiter(projet, racine=None, r=None, maintenant=None):
    """Traite les nouveaux fichiers de la boîte. Renvoie un bilan par document."""
    r = reglages(r)
    maintenant = maintenant or datetime.now().isoformat(timespec="seconds")
    b = boite(projet, racine)
    if not b.exists():
        return []
    c = _conn(projet, racine)
    try:
        connus = {x["empreinte"] for x in c.execute("SELECT empreinte FROM depot_documents")}
    finally:
        c.close()
    nouveaux, bilan = [], []
    for f in sorted(x for x in b.rglob("*") if x.is_file() and not x.name.startswith(".")):
        e = _h(f.read_bytes())
        if e in connus:
            continue
        connus.add(e)
        rel = f.relative_to(b).parts
        try:
            doc, nom_ext = extracteurs.extraire(f)
        except extracteurs.ExtracteurIndisponible as err:
            corps_calleux.journal(projet, f"dépôt : {f.name} en attente", str(err), racine=racine, acteur=agent(projet))
            bilan.append({"nom": f.name, "statut": "en attente", "raison": str(err)})
            connus.discard(e)
            continue
        doc.setdefault("matiere", rel[0] if len(rel) > 1 else "Divers")
        doc.setdefault("chapitre", rel[1] if len(rel) > 2 else "Sans chapitre")
        doc["nom"] = f.name
        nouveaux.append((doc, f, e, nom_ext))
    notes_valides = [n for n in cerveau.charger_notes(projet, racine) if not n["quarantaine"]]
    vocab = [n["titre"] for n in notes_valides] + sorted({d["chapitre"] for d, *_ in nouveaux})
    dico = lire_dictionnaire(projet, racine)
    lus = {}
    for doc, f, e, nom_ext in sorted(nouveaux, key=lambda x: (pur.ORDRE_TYPES.get(x[0]["type"], 9), x[0]["nom"])):
        cours = (doc["matiere"], doc["chapitre"])
        ctx = pur.contexte_lecture(doc, vocab, lus.get(cours, []), dico)
        sensible = any(n["sensible"] for n in notes_valides if n["titre"] in doc.get("chapitre", ""))
        accord = consentement(projet, doc["matiere"], racine)
        lec = pur.lire_document(doc, ctx, r, sensible, accord)
        lus.setdefault(cours, []).append(pur.texte_lu(lec))
        segs = pur.transcrire(doc, lec)
        sources = projets.dossier_ecriture(projet, racine) / "Sources"
        sources.mkdir(parents=True, exist_ok=True)
        copie = sources / f.name
        if copie.exists() and _h(copie.read_bytes()) != e:
            copie = sources / f"{f.stem}-{e[:8]}{f.suffix}"
        projets.verifier_ecriture(projet, copie, racine)
        shutil.copy2(f, copie)
        mo = langage.FauxModele()
        vr = mo.vecteur(" ".join(s["brut"] for s in segs))
        proches = [n["titre"] for n in sorted(notes_valides, key=lambda n: -langage.cosinus(vr, mo.vecteur(n["titre"] + " " + n["texte"])))[:3]]
        rs = pur.restructurer(doc, segs, proches, r) if r["dep_restructurer"] else None
        cov = pur.couverture(segs, rs) if rs and r["dep_couverture"] else None
        auto = pur.validation_auto(segs, r)
        statut = "validée" if auto else "à relire"
        md_t = pur.md_transcription(doc, segs, pur.titre_restructure(doc), statut)
        dossier = rangement(projet, doc)
        qui = f"{agent(projet)} (dépôt)"
        tid = projets.creer_note(projet, pur.titre_transcription(doc), md_t, type_note="transcription", racine=racine,
                                 acteur=qui, validee=auto, sous_dossier=dossier, raison=f"transcription complète de {f.name}")
        rid, md_r = None, None
        if rs:
            md_r = pur.md_restructure(doc, rs, segs, statut)
            rid = projets.creer_note(projet, pur.titre_restructure(doc), md_r, type_note="restructure", racine=racine,
                                     acteur=qui, validee=auto, sous_dossier=dossier, raison=f"restructuration de {f.name}")
        # V3 : la note « Comprendre » (explication simple, fiche d'une page, couleurs, schémas, carte mentale, questions)
        cid, cours_pb = None, []
        if r.get("dep_comprendre", True):
            genre = r.get("genre_matiere", {}).get(doc["matiere"]) or ("langue" if doc["matiere"].lower() in LANGUES else
                                                                      "littéraire" if doc["matiere"].lower() in LITTERAIRES else "scientifique")
            cours = cours_visuel.construire([{"id": s["id"], "texte": s["texte"], "titre": s.get("titre"), "confiance": s.get("confiance", 1),
                                              "incertitudes": s.get("incertitudes", [])} for s in segs], doc["matiere"], doc["chapitre"], genre)
            cours_pb = cours_visuel.valider(cours, segs)
            if not cours_pb:                                  # le validateur refuse une note incomplète ou non sourcée
                cid = projets.creer_note(projet, f"{doc['chapitre']} · Comprendre", cours_visuel.markdown(cours), type_note="restructure",
                                         racine=racine, acteur=qui, validee=auto, sous_dossier=dossier,
                                         raison=f"cours visuel (fiche, schémas, carte mentale, questions) de {f.name}")
        incs = sum(len(s["incertitudes"]) for s in segs)
        if incs and r["lev_cloud"] and not accord:
            corps_calleux.proposer(projet, "note", f"{incs} passage(s) incertain(s) en {doc['matiere']}. Avec ton accord, "
                                   "seules ces petites zones d'image (jamais la page entière, jamais une note sensible) "
                                   "seraient envoyées à un modèle plus fort. Commande : "
                                   f"python3 jarvis.py manuscrit autoriser {projet} \"{doc['matiere']}\"",
                                   titre=f"Accord demandé : modèle plus fort pour {doc['matiere']}", racine=racine,
                                   acteur=qui, raison="première utilisation pour cette matière")
        zones = {s["id"]: s["zone"] for s in segs if s.get("zone")}
        c = _conn(projet, racine)
        try:
            with c:
                c.execute("INSERT INTO depot_documents VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?, ?)",
                          (e, f.name, doc["type"], doc["matiere"], doc["chapitre"], copie.name, nom_ext, tid, rid, md_t, md_r,
                           _h(md_t.encode()), _h(md_r.encode()) if md_r else None, statut, cov["taux"] if cov else None, incs,
                           json.dumps(zones), maintenant))
        finally:
            c.close()
        corps_calleux.journal(projet, f"dépôt : {f.name} → transcription + restructuré",
                              f"couverture {int((cov or {'taux': 0})['taux'] * 100)} %, {incs} passage(s) ⚠, statut {statut}",
                              racine=racine, acteur=qui)
        bilan.append({"nom": f.name, "type": doc["type"], "extracteur": nom_ext, "segments": len(segs), "incertains": incs,
                      "couverture": cov, "statut": statut, "transcription": tid, "restructure": rid, "comprendre": cid, "refus_comprendre": cours_pb,
                      "rangement": dossier,
                      "lecture": pur.mesure_lecture(lec)})
    return bilan


def _marquer(texte):
    return texte.replace("modifiee_par_kayd: non", "modifiee_par_kayd: oui", 1).replace("statut: à relire", "statut: validée", 1)


def verifier_modifications(projet, racine=None, r=None):
    """Repère les notes (Transcription / Restructuré) modifiées par Kayd. Ses modifications priment toujours."""
    r = reglages(r)
    c = _conn(projet, racine)
    try:
        docs = [dict(x) for x in c.execute("SELECT * FROM depot_documents")]
    finally:
        c.close()
    rapport = []
    for d in docs:
        for role, cle_id, cle_md, cle_e, cle_m in (("transcription", "transcription_id", "md_t", "empreinte_t", "modifiee_t"),
                                                    ("restructure", "restructure_id", "md_r", "empreinte_r", "modifiee_r")):
            if not d[cle_id]:
                continue
            chemin = _chemin_note(projet, d[cle_id], racine)
            actuel = chemin.read_text(encoding="utf-8")
            if _h(actuel.encode()) == d[cle_e]:
                continue
            # 1. on garde la version d'avant (celle de JARVIS) ET celle de Kayd
            rel = chemin.relative_to(projets.base_des_notes(projet, racine))
            _versionner(projet, rel, d[cle_md], racine)
            _versionner(projet, rel, actuel, racine)
            marque = _marquer(actuel)
            projets.verifier_ecriture(projet, chemin, racine)
            chemin.write_text(marque, encoding="utf-8")         # seule la ligne de statut change : son texte est intact
            synapses.valider_note(projet, d[cle_id], datetime.now().date().isoformat(), racine=racine, acteur="kayd",
                                  raison="note modifiée par Kayd : validée")
            info = {"document": d["nom"], "role": role, "note": d[cle_id]}
            if role == "transcription":
                diffs = pur.differences(d[cle_md], actuel)
                apprises = pur.corrections_apprises(diffs)
                dico = lire_dictionnaire(projet, racine)
                zones = json.loads(d["zones"])
                for a in apprises:
                    dico["corrections"].append(dict(a, matiere=d["matiere"], image=f"Sources/{d['source']}", zone=zones.get(a["segment"])))
                ecrire_dictionnaire(projet, dico, racine)
                info["corrections"] = apprises
                if d["restructure_id"] and diffs:
                    lignes = [f"- ^{x['id']} : « {x['avant']} » → « {x['apres']} »" for x in diffs]
                    corps_calleux.proposer(projet, "note", "Tu as corrigé la transcription. Mise à jour proposée du Restructuré "
                                           + ("(il a aussi été modifié par toi : seulement ces changements) " if d["modifiee_r"] else "")
                                           + ":\n" + "\n".join(lignes), titre=f"Mettre à jour le Restructuré de {d['nom']}",
                                           racine=racine, acteur=f"{agent(projet)} (dépôt)", raison="transcription corrigée par Kayd")
                    info["proposition"] = True
            c = _conn(projet, racine)
            try:
                with c:
                    c.execute(f"UPDATE depot_documents SET {cle_e} = ?, {cle_m} = 1, {cle_md} = ? WHERE empreinte = ?",
                              (_h(marque.encode()), marque, d["empreinte"]))
            finally:
                c.close()
            rapport.append(info)
    return rapport


def documents(projet, racine=None):
    c = _conn(projet, racine)
    try:
        return [{k: x[k] for k in ("nom", "type", "matiere", "chapitre", "statut", "couverture", "incertains", "modifiee_t", "modifiee_r")}
                for x in c.execute("SELECT * FROM depot_documents ORDER BY date, nom")]
    finally:
        c.close()
