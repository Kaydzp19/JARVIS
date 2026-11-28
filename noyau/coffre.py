"""
Lecteur de coffre Obsidian (marche A1).

Un projet = un coffre Obsidian (un dossier de fichiers .md) + sa base SQLite.
- LA VÉRITÉ, CE SONT LES FICHIERS .md DU COFFRE. La base (dans ~/.jarvis, jamais dans le
  coffre ni dans le dépôt) n'est qu'un index : neurones, poids des synapses, vecteurs de
  sens, journal. On peut la reconstruire à partir du coffre à tout moment.
- Tes modifications dans Obsidian priment toujours : à chaque synchronisation, ce qui est
  dans le fichier remplace ce qui est dans la base.
- JARVIS n'écrit QUE dans le dossier _jarvis/ du coffre (propositions, notes validées).
  Il ne modifie jamais une note que tu as écrite : il propose.

    brancher(nom, chemin_du_coffre)   relie un projet JARVIS à un coffre
    synchroniser(nom)                 lit le coffre : notes ajoutées, modifiées, supprimées,
                                      liens [[...]] -> synapses (départ 0,1)
    synchroniser(nom, chemins=[...])  seulement ces fichiers (utilisé par le surveillant)
    reconstruire(nom)                 efface l'index et le refait depuis le coffre

Un fichier = un neurone. Son titre = le nom du fichier (ou « title » du front matter).
Le front matter (bloc --- en tête) est lu : aliases, tags, sensible, title.
Liens reconnus : [[Note]], [[Note|texte affiché]], [[Note#Section]], [[dossier/Note]].
Uniquement la bibliothèque standard ; chemins avec pathlib (Mac et Windows).
"""

import hashlib
import json
import re
import sqlite3
from datetime import date, datetime
from pathlib import Path

from noyau import modeles_sens, projets, synapses
from noyau.outils import normaliser

ACTEUR = "obsidian (coffre)"
DOSSIERS_IGNORES = {".obsidian", ".trash", ".git"}
MOTIF_LIEN = re.compile(r"(!?)\[\[([^\[\]]+)\]\]")
RACINE_DEPOT = Path(__file__).resolve().parent.parent


# ------------------------------------------------------------------
# Lire un fichier : front matter et liens
# ------------------------------------------------------------------

def _valeur(v):
    v = v.strip()
    if len(v) >= 2 and v[0] == v[-1] and v[0] in "'\"":
        return v[1:-1]
    if v.lower() in ("true", "oui", "yes"):
        return True
    if v.lower() in ("false", "non", "no"):
        return False
    return v


def lire_front_matter(texte):
    """
    Sépare le front matter (bloc YAML simple entre deux lignes ---) du corps.
    Comprend : clé: valeur, clé: [a, b], et les listes « - élément ». Renvoie (meta, corps).
    """
    if not texte.startswith("---"):
        return {}, texte
    lignes = texte.splitlines()
    if not lignes or lignes[0].strip() != "---":
        return {}, texte
    try:
        fin = next(i for i in range(1, len(lignes)) if lignes[i].strip() in ("---", "..."))
    except StopIteration:
        return {}, texte
    meta, cle = {}, None
    for ligne in lignes[1:fin]:
        if not ligne.strip() or ligne.lstrip().startswith("#"):
            continue
        m = re.match(r"^\s*-\s+(.*)$", ligne)
        if m and cle is not None:
            if not isinstance(meta.get(cle), list):
                meta[cle] = []
            meta[cle].append(_valeur(m.group(1)))
            continue
        m = re.match(r"^([\w\-]+)\s*:\s*(.*)$", ligne)
        if not m:
            continue
        cle, v = m.group(1).lower(), m.group(2).strip()
        if v.startswith("[") and v.endswith("]"):
            meta[cle] = [_valeur(x) for x in v[1:-1].split(",") if x.strip()]
        elif v == "":
            meta[cle] = []
        else:
            meta[cle] = _valeur(v)
    return meta, "\n".join(lignes[fin + 1:])


def cibles_des_liens(texte):
    """Les notes visées par les liens [[...]] (sans le texte affiché ni la section), sans doublon."""
    vues = []
    for _image, interieur in MOTIF_LIEN.findall(texte):
        cible = interieur.split("|", 1)[0].split("#", 1)[0].split("^", 1)[0].strip()
        if cible.lower().endswith(".md"):
            cible = cible[:-3]
        if cible and cible not in vues:
            vues.append(cible)
    return vues


def _liste(v):
    if v is None or v == "":
        return []
    return [str(x) for x in v] if isinstance(v, list) else [str(v)]


def lire_fichier(coffre, rel):
    """Ce que JARVIS retient d'un fichier : titre, alias, sensible, liens, empreinte."""
    f = Path(coffre) / rel
    texte = f.read_text(encoding="utf-8", errors="replace")
    meta, _corps = lire_front_matter(texte)
    st = f.stat()
    titre = str(meta.get("title") or Path(rel).stem)
    return {
        "chemin": rel, "titre": titre, "texte": texte,
        "alias": _liste(meta.get("aliases") or meta.get("alias")),
        "sensible": meta.get("sensible") is True,
        "liens": cibles_des_liens(texte),
        "empreinte": hashlib.sha256(texte.encode("utf-8")).hexdigest(),
        "mtime_ns": st.st_mtime_ns, "taille": st.st_size,
    }


def fichiers_du_coffre(coffre):
    """Les notes du coffre (chemins relatifs « a/b.md »), sans les dossiers cachés ni _jarvis/propositions."""
    coffre = Path(coffre)
    resultat = []
    for f in coffre.rglob("*.md"):
        parties = f.relative_to(coffre).parts
        if any(p.startswith(".") or p in DOSSIERS_IGNORES for p in parties[:-1]):
            continue
        if parties[0] == projets.DOSSIER_JARVIS and (len(parties) < 3 or parties[1] != "notes"):
            continue      # dans _jarvis/, seules les notes validées (_jarvis/notes/) sont des neurones
        resultat.append(Path(*parties).as_posix())
    return sorted(resultat)


# ------------------------------------------------------------------
# Brancher un coffre
# ------------------------------------------------------------------

def brancher(nom, chemin, racine=None):
    """
    Relie le projet « nom » au coffre « chemin » (le projet est créé s'il n'existe pas).
    Le lien est rangé dans ~/.jarvis/projets/<nom>/coffre.json : jamais dans le dépôt.
    """
    chemin = Path(chemin).expanduser().resolve()
    if not chemin.is_dir():
        raise FileNotFoundError(f"Coffre introuvable : {chemin}")
    if chemin == RACINE_DEPOT or RACINE_DEPOT in chemin.parents:
        raise ValueError("Ton coffre ne doit pas être dans le dépôt JARVIS (il est public). "
                         "Copie-le ailleurs (ex. dans ton dossier Documents).")
    if nom not in projets.lister_projets(racine):
        projets.creer_projet(nom, racine=racine, acteur="kayd", raison=f"coffre Obsidian branché")
    existant = projets.chemin_coffre(nom, racine)
    if existant is not None and existant != chemin:
        raise ValueError(f"Le projet {nom!r} est déjà branché sur un autre coffre.")
    (projets.dossier_projet(nom, racine) / "coffre.json").write_text(
        json.dumps({"chemin": str(chemin)}, ensure_ascii=False), encoding="utf-8")
    conn = projets._connexion(nom, racine)
    try:
        with conn:
            projets._ecrire_journal(conn, "coffre Obsidian branché", "kayd", "lecture du coffre")
    finally:
        conn.close()
    return chemin


# ------------------------------------------------------------------
# Synchroniser : le coffre fait foi
# ------------------------------------------------------------------

def _iso(mtime_ns):
    return datetime.fromtimestamp(mtime_ns / 1e9).isoformat(timespec="seconds")


def _journal(conn, evenement, raison=None, acteur=ACTEUR):
    projets._ecrire_journal(conn, evenement, acteur, raison)


def _supprimer_note(conn, note_id):
    """
    Retire une note de l'INDEX, seulement quand son fichier .md a disparu du coffre (Kayd l'a
    supprimé ou renommé dans Obsidian). Aucun fichier n'est jamais effacé par JARVIS.
    """
    ids = [r[0] for r in conn.execute(
        "SELECT id FROM synapses WHERE note_source = ? OR note_cible = ?", (note_id, note_id))]
    for sid in ids:
        conn.execute("DELETE FROM usages_synapses WHERE synapse_id = ?", (sid,))
    conn.execute("DELETE FROM synapses WHERE note_source = ? OR note_cible = ?", (note_id, note_id))
    conn.execute("DELETE FROM embeddings WHERE note_id = ?", (note_id,))
    conn.execute("UPDATE taches SET note_id = NULL WHERE note_id = ?", (note_id,))
    try:
        conn.execute("DELETE FROM notes_fts WHERE note_id = ?", (note_id,))
    except sqlite3.OperationalError:
        pass
    conn.execute("DELETE FROM notes WHERE id = ?", (note_id,))


def _vecteur(conn, note_id, texte, empreinte, modele):
    ligne = conn.execute("SELECT modele, empreinte FROM embeddings WHERE note_id = ?", (note_id,)).fetchone()
    if ligne and ligne["modele"] == modele.nom and ligne["empreinte"] == empreinte:
        return
    conn.execute("INSERT OR REPLACE INTO embeddings (note_id, modele, empreinte, vecteur) VALUES (?, ?, ?, ?)",
                 (note_id, modele.nom, empreinte, json.dumps(modele.vecteur(texte))))


def _resoudre(conn):
    """Nom (titre, alias, chemin sans .md) -> id de note, sans majuscules ni accents."""
    index = {}
    for r in conn.execute("SELECT f.chemin, f.alias, n.id, n.titre FROM fichiers_coffre f "
                          "JOIN notes n ON n.id = f.note_id"):
        noms = [r["titre"], r["chemin"][:-3]] + json.loads(r["alias"])
        for nom in noms:
            index.setdefault(normaliser(nom), r["id"])
        index.setdefault(normaliser(Path(r["chemin"]).stem), r["id"])
    return index


def _relier(conn, aujourd_hui, poids_initial):
    """Met les synapses « lien » en accord avec les liens écrits dans les fichiers."""
    index = _resoudre(conn)
    voulues = set()
    for r in conn.execute("SELECT note_id, liens FROM fichiers_coffre"):
        for cible in json.loads(r["liens"]):
            dest = index.get(normaliser(cible)) or index.get(normaliser(cible.split("/")[-1]))
            if dest is not None and dest != r["note_id"]:
                voulues.add((r["note_id"], dest))
    existantes = {(r["note_source"], r["note_cible"]): (r["id"], r["origine"]) for r in conn.execute(
        "SELECT id, note_source, note_cible, origine FROM synapses")}
    creees, retirees = 0, 0
    for (a, b) in sorted(voulues - set(existantes)):
        conn.execute("INSERT INTO synapses (note_source, note_cible, poids, oubli_calcule_jusqu_au, origine) "
                     "VALUES (?, ?, ?, ?, 'lien')", (a, b, poids_initial, aujourd_hui))
        _journal(conn, f"synapse créée : {a} → {b}", "lien [[...]] écrit dans le coffre")
        creees += 1
    for (a, b), (sid, origine) in existantes.items():
        if origine == "lien" and (a, b) not in voulues:
            conn.execute("DELETE FROM usages_synapses WHERE synapse_id = ?", (sid,))
            conn.execute("DELETE FROM synapses WHERE id = ?", (sid,))
            _journal(conn, f"synapse retirée : {a} → {b}", "lien effacé dans Obsidian (Obsidian prime)")
            retirees += 1
    return creees, retirees


def synchroniser(nom, racine=None, chemins=None, modele=None, aujourd_hui=None):
    """
    Lit le coffre et met l'index à jour (le coffre fait foi).
    chemins=None : tout le coffre (et repère les fichiers supprimés) ; sinon, seulement ces fichiers.
    Renvoie {"ajoutees", "modifiees", "supprimees", "inchangees", "synapses_creees", "synapses_retirees"}.
    """
    coffre = projets.chemin_coffre(nom, racine)
    if coffre is None:
        raise ValueError(f"Le projet {nom!r} n'est pas branché sur un coffre.")
    if not coffre.is_dir():
        raise FileNotFoundError(f"Coffre introuvable : {coffre}")
    modele = modele or modeles_sens.choisir()
    jour = (aujourd_hui or date.today()).isoformat() if not isinstance(aujourd_hui, str) else aujourd_hui
    sur_disque = set(fichiers_du_coffre(coffre))
    a_voir = sorted(sur_disque) if chemins is None else sorted({Path(c).as_posix() for c in chemins})
    bilan = dict(ajoutees=0, modifiees=0, supprimees=0, inchangees=0, synapses_creees=0, synapses_retirees=0)
    conn = projets._connexion(nom, racine)
    try:
        with conn:
            connus = {r["chemin"]: dict(r) for r in conn.execute("SELECT * FROM fichiers_coffre")}
            for rel in a_voir:
                if rel not in sur_disque:
                    continue
                connu = connus.get(rel)
                if connu and connu["mtime_ns"] == (coffre / rel).stat().st_mtime_ns \
                        and connu["taille"] == (coffre / rel).stat().st_size:
                    bilan["inchangees"] += 1
                    continue
                f = lire_fichier(coffre, rel)
                if connu and connu["empreinte"] == f["empreinte"]:
                    conn.execute("UPDATE fichiers_coffre SET mtime_ns = ?, taille = ? WHERE chemin = ?",
                                 (f["mtime_ns"], f["taille"], rel))
                    bilan["inchangees"] += 1
                    continue
                quand = _iso(f["mtime_ns"])
                validee = 1                              # écrite par Kayd (ou validée par lui)
                if connu:
                    nid = connu["note_id"]
                    conn.execute("UPDATE notes SET titre = ?, modifiee_le = ?, sensible = ?, validee = ? WHERE id = ?",
                                 (f["titre"], quand, int(f["sensible"]), validee, nid))
                    _journal(conn, f"note modifiée dans Obsidian : {f['titre']}", "le coffre fait foi")
                    bilan["modifiees"] += 1
                elif conn.execute("SELECT 1 FROM notes WHERE chemin = ?", (rel,)).fetchone():
                    # Note déjà connue (écrite par JARVIS dans _jarvis/notes/ après validation)
                    nid = conn.execute("SELECT id FROM notes WHERE chemin = ?", (rel,)).fetchone()["id"]
                    conn.execute("UPDATE notes SET titre = ?, modifiee_le = ?, sensible = ? WHERE id = ?",
                                 (f["titre"], quand, int(f["sensible"]), nid))
                    bilan["modifiees"] += 1
                else:
                    cur = conn.execute(
                        "INSERT INTO notes (titre, chemin, type, creee_le, modifiee_le, sensible, validee) "
                        "VALUES (?, ?, 'note', ?, ?, ?, ?)", (f["titre"], rel, quand, quand, int(f["sensible"]), validee))
                    nid = cur.lastrowid
                    _journal(conn, f"note lue dans le coffre : {f['titre']}", rel)
                    bilan["ajoutees"] += 1
                conn.execute("INSERT OR REPLACE INTO fichiers_coffre (chemin, note_id, empreinte, mtime_ns, taille, liens, alias) "
                             "VALUES (?, ?, ?, ?, ?, ?, ?)",
                             (rel, nid, f["empreinte"], f["mtime_ns"], f["taille"],
                              json.dumps(f["liens"], ensure_ascii=False), json.dumps(f["alias"], ensure_ascii=False)))
                projets._indexer(conn, nid, f["titre"], f["texte"])
                _vecteur(conn, nid, f["titre"] + "\n" + f["texte"], f["empreinte"], modele)
            # fichiers disparus (supprimés ou renommés dans Obsidian)
            disparus = [c for c in (connus if chemins is None else a_voir) if c not in sur_disque and c in connus]
            for rel in disparus:
                titre = conn.execute("SELECT titre FROM notes WHERE id = ?", (connus[rel]["note_id"],)).fetchone()
                _supprimer_note(conn, connus[rel]["note_id"])
                conn.execute("DELETE FROM fichiers_coffre WHERE chemin = ?", (rel,))
                _journal(conn, f"note retirée de l'index : {titre['titre'] if titre else rel}",
                         "fichier supprimé ou renommé dans Obsidian")
                bilan["supprimees"] += 1
            if bilan["ajoutees"] or bilan["modifiees"] or bilan["supprimees"]:
                c, r = _relier(conn, jour, synapses.REGLAGES["poids_initial"])
                bilan["synapses_creees"], bilan["synapses_retirees"] = c, r
                _journal(conn, "coffre synchronisé",
                         f"{bilan['ajoutees']} ajoutée(s), {bilan['modifiees']} modifiée(s), "
                         f"{bilan['supprimees']} retirée(s), {c} synapse(s) créée(s), {r} retirée(s)")
    finally:
        conn.close()
    return bilan


def reconstruire(nom, racine=None, modele=None, aujourd_hui=None):
    """
    Refait l'index depuis le coffre : synapses de liens (poids de départ 0,1), vecteurs de sens,
    recherche. Les fichiers ne bougent pas ; une note dont le fichier existe garde son identifiant.
    """
    coffre = projets.chemin_coffre(nom, racine)
    conn = projets._connexion(nom, racine)
    try:
        with conn:
            for sid, in conn.execute("SELECT id FROM synapses WHERE origine = 'lien'").fetchall():
                conn.execute("DELETE FROM usages_synapses WHERE synapse_id = ?", (sid,))
            conn.execute("DELETE FROM synapses WHERE origine = 'lien'")
            conn.execute("DELETE FROM embeddings")
            conn.execute("DELETE FROM fichiers_coffre")
            _journal(conn, "index remis à zéro pour reconstruction", "le coffre fait foi", acteur="kayd")
    finally:
        conn.close()
    bilan = synchroniser(nom, racine, modele=modele, aujourd_hui=aujourd_hui)
    # Notes dont le fichier n'existe plus dans le coffre : retirées de l'index.
    sur_disque = set(fichiers_du_coffre(coffre))
    conn = projets._connexion(nom, racine)
    try:
        with conn:
            for r in conn.execute("SELECT id, chemin, titre FROM notes").fetchall():
                if r["chemin"] not in sur_disque and not (coffre / r["chemin"]).exists():
                    _supprimer_note(conn, r["id"])
                    _journal(conn, f"note retirée de l'index : {r['titre']}", "fichier absent du coffre")
                    bilan["supprimees"] += 1
    finally:
        conn.close()
    return bilan
