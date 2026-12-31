//! L'index : une base SQLite faite à partir des notes. On peut l'effacer, JARVIS la refait.

use super::{images::{self, Lues}, note};
use crate::sensible::{niveau, Niveau};
use crate::Panne;
use mains::{empreinte_texte, Fichier, Mains, Presence};
use rusqlite::{params, Connection, OptionalExtension};
use serde::Serialize;
use std::collections::HashMap;
use std::path::Path;

const VERSION: i64 = 1;

pub struct Index {
    pub base: Connection,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Fiche {
    pub id: i64,
    pub chemin: String,
    pub titre: String,
    pub branche: String,
    pub modifie: i64,
    pub extrait: String,
    pub mots: i64,
    /// Contient un secret ou quelque chose d'intime : jamais hors du PC.
    pub sensible: bool,
}

#[derive(Debug, Default, Clone, Serialize, PartialEq)]
pub struct Bilan {
    pub changees: usize,
    pub retirees: usize,
    /// Notes que iCloud n'a pas encore téléchargées.
    pub attendues: usize,
    /// Deux versions de la même note : à Kayd de choisir, jamais fusionnées.
    pub conflits: Vec<(String, String)>,
    pub renommees: Vec<(String, String)>,
    /// Celles qui attendent iCloud, pour le dire dans l'arbre.
    pub dans_icloud: Vec<String>,
}

fn sql(e: rusqlite::Error) -> Panne {
    Panne(format!("L'index des notes a un problème ({}).", e.to_string().chars().take(120).collect::<String>()))
}

impl Index {
    pub fn ouvrir(fichier: &Path) -> Result<Self, Panne> {
        match Self::essayer(fichier) {
            Ok(i) => Ok(i),
            // Abîmé ou ancien : reconstructible, donc on repart de zéro.
            Err(_) => {
                for s in ["", "-wal", "-shm"] { let _ = std::fs::remove_file(format!("{}{s}", fichier.display())); }
                Self::essayer(fichier).map_err(sql)
            }
        }
    }
    fn essayer(fichier: &Path) -> rusqlite::Result<Self> {
        let b = Connection::open(fichier)?;
        b.busy_timeout(std::time::Duration::from_secs(5))?;
        b.query_row("PRAGMA journal_mode = WAL", [], |_| Ok(()))?;
        b.pragma_update(None, "secure_delete", true)?;
        let v: i64 = b.query_row("PRAGMA user_version", [], |r| r.get(0))?;
        if v != 0 && v != VERSION { return Err(rusqlite::Error::InvalidQuery); }
        b.query_row("PRAGMA quick_check", [], |r| r.get::<_, String>(0)).and_then(|r| if r == "ok" { Ok(()) } else { Err(rusqlite::Error::InvalidQuery) })?;
        b.execute_batch(&format!("
            PRAGMA foreign_keys = ON;
            CREATE TABLE IF NOT EXISTS note(id INTEGER PRIMARY KEY, chemin TEXT UNIQUE, titre TEXT, branche TEXT, modifie INTEGER, octets INTEGER,
                empreinte TEXT, extrait TEXT, mots INTEGER, sensible INTEGER);
            CREATE TABLE IF NOT EXISTS lien(de INTEGER REFERENCES note(id) ON DELETE CASCADE, cible TEXT, vers INTEGER);
            CREATE INDEX IF NOT EXISTS lien_de ON lien(de);
            CREATE TABLE IF NOT EXISTS passage(id INTEGER PRIMARY KEY, note INTEGER REFERENCES note(id) ON DELETE CASCADE, section TEXT, texte TEXT, vecteur BLOB);
            CREATE INDEX IF NOT EXISTS passage_note ON passage(note);
            CREATE VIRTUAL TABLE IF NOT EXISTS mot USING fts5(titre, section, texte, tokenize = 'unicode61 remove_diacritics 2');
            CREATE TABLE IF NOT EXISTS info(cle TEXT PRIMARY KEY, valeur TEXT);
            CREATE TABLE IF NOT EXISTS image(note INTEGER REFERENCES note(id) ON DELETE CASCADE, cible TEXT);
            CREATE INDEX IF NOT EXISTS image_note ON image(note);
            PRAGMA user_version = {VERSION};"))?;
        Ok(Index { base: b })
    }

    /// Refait le fichier : ce qui vient d'en être retiré n'y laisse aucune trace.
    pub fn refaire(&self) -> Result<(), Panne> { self.base.execute_batch("INSERT INTO mot(mot) VALUES('optimize'); VACUUM; PRAGMA wal_checkpoint(TRUNCATE);").map_err(sql) }

    /// Relit seulement ce qui a changé. `ici` : cette note est-elle de cet index ? Une note qui n'en est plus en est effacée. `lues` : ce que montrent les images déjà regardées.
    pub fn actualiser(&mut self, mains: &Mains, mots_prives: &[String], lues: &Lues, ici: &dyn Fn(&str) -> bool) -> Result<Bilan, Panne> {
        let fichiers: Vec<_> = mains.notes().map_err(|r| Panne(r.0))?.into_iter().filter(|f| ici(&f.chemin)).collect();
        let mut bilan = Bilan::default();
        // Un index d'avant les images : toutes les notes sont relues une fois, leurs vecteurs sont gardés.
        if self.base.execute("INSERT OR IGNORE INTO info VALUES ('images', '1')", []).map_err(sql)? > 0 { self.base.execute("UPDATE note SET modifie = -1, empreinte = ''", []).map_err(sql)?; }
        let connues: HashMap<String, (i64, i64, i64, String)> = {
            let mut q = self.base.prepare("SELECT chemin, id, modifie, octets, empreinte FROM note").map_err(sql)?;
            let l = q.query_map([], |r| Ok((r.get(0)?, (r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)))).map_err(sql)?.collect::<Result<_, _>>().map_err(sql)?;
            l
        };
        let tr = self.base.transaction().map_err(sql)?;
        let presentes: std::collections::HashSet<&str> = fichiers.iter().map(|f| f.chemin.as_str()).collect();
        let mut disparues: HashMap<String, String> = HashMap::new(); // empreinte → ancien chemin
        for (ch, (id, .., e)) in connues.iter().filter(|(c, _)| !presentes.contains(c.as_str())) {
            retirer(&tr, *id).map_err(sql)?;
            disparues.insert(e.clone(), ch.clone());
            bilan.retirees += 1;
        }
        for f in &fichiers {
            if f.presence == Presence::PasTelecharge { bilan.attendues += 1; bilan.dans_icloud.push(f.chemin.clone()); continue; }
            let connue = connues.get(&f.chemin);
            if connue.is_some_and(|c| c.1 == f.modifie && c.2 == f.octets as i64) { continue; }
            // Illisible maintenant (ouverte ailleurs, en cours de synchronisation) : on réessaiera au prochain passage.
            let Ok(t) = mains.note_lire(&f.chemin) else { bilan.attendues += 1; continue };
            let e = empreinte_texte(&t);
            if let Some(c) = connue {
                if c.3 == e { tr.execute("UPDATE note SET modifie = ?1, octets = ?2 WHERE id = ?3", params![f.modifie, f.octets as i64, c.0]).map_err(sql)?; continue; }
            }
            let citees = images::citees(&t);
            let vues: Vec<(String, String)> = citees.iter().filter_map(|c| Some((c.clone(), lues.texte(mains, c, &f.chemin)?))).collect();
            let intime = niveau(&t, mots_prives) != Niveau::Libre || vues.iter().any(|v| niveau(&v.1, mots_prives) != Niveau::Libre);
            poser(&tr, connue.map(|c| c.0), f, &t, &e, intime, &citees, &vues).map_err(sql)?;
            if connue.is_none() { if let Some(avant) = disparues.remove(&e) { bilan.renommees.push((avant, f.chemin.clone())); } }
            bilan.changees += 1;
        }
        if bilan.changees + bilan.retirees > 0 { relier(&tr).map_err(sql)?; }
        bilan.conflits = conflits(&tr, &fichiers).map_err(sql)?;
        tr.commit().map_err(sql)?;
        Ok(bilan)
    }

    /// Les images montrées par les notes : (note, son chemin, l'image citée).
    pub fn images(&self) -> Result<Vec<(i64, String, String)>, Panne> {
        let mut q = self.base.prepare_cached("SELECT note.id, chemin, cible FROM image JOIN note ON note.id = image.note ORDER BY modifie DESC, cible").map_err(sql)?;
        let l = q.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?))).map_err(sql)?;
        l.collect::<Result<_, _>>().map_err(sql)
    }
    /// Une image de ces notes vient d'être lue : elles repassent dans l'index.
    pub fn a_relire(&self, notes: &[i64]) -> Result<(), Panne> {
        for n in notes { self.base.execute("UPDATE note SET modifie = -1, empreinte = '' WHERE id = ?1", [n]).map_err(sql)?; }
        Ok(())
    }
    pub fn fiches(&self) -> Result<Vec<Fiche>, Panne> {
        let mut q = self.base.prepare("SELECT id, chemin, titre, branche, modifie, extrait, mots, sensible FROM note ORDER BY chemin").map_err(sql)?;
        let l = q.query_map([], |r| Ok(Fiche { id: r.get(0)?, chemin: r.get(1)?, titre: r.get(2)?, branche: r.get(3)?, modifie: r.get(4)?, extrait: r.get(5)?, mots: r.get(6)?, sensible: r.get(7)? })).map_err(sql)?;
        l.collect::<Result<_, _>>().map_err(sql)
    }
    /// Les liens entre notes, dans un seul sens, sans répétition.
    pub fn liens(&self) -> Result<Vec<(i64, i64)>, Panne> {
        let mut q = self.base.prepare("SELECT DISTINCT min(de, vers), max(de, vers) FROM lien WHERE vers IS NOT NULL AND vers <> de").map_err(sql)?;
        let l = q.query_map([], |r| Ok((r.get(0)?, r.get(1)?))).map_err(sql)?;
        l.collect::<Result<_, _>>().map_err(sql)
    }
    /// Les passages par mots (BM25) : (passage, note, score, le plus grand d'abord).
    pub fn par_mots(&self, question: &str, max: usize) -> Result<Vec<(i64, i64, f64)>, Panne> {
        let mots = super::recherche::mots_utiles(question);
        if mots.is_empty() { return Ok(Vec::new()); }
        // Chaque mot entre guillemets : aucune commande de recherche ne peut se glisser. « * » trouve les pluriels.
        let q = mots.iter().map(|m| format!("\"{}\"*", m.replace('"', ""))).collect::<Vec<_>>().join(" OR ");
        let mut r = self.base.prepare_cached("SELECT mot.rowid, passage.note, -bm25(mot, 6.0, 3.0, 1.0) FROM mot JOIN passage ON passage.id = mot.rowid WHERE mot MATCH ?1 ORDER BY 3 DESC LIMIT ?2").map_err(sql)?;
        let l = r.query_map(params![q, max as i64], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?))).map_err(sql)?;
        l.collect::<Result<_, _>>().map_err(sql)
    }
    pub fn passage(&self, id: i64) -> Result<(i64, String, String), Panne> {
        self.base.query_row("SELECT note, section, texte FROM passage WHERE id = ?1", [id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?))).map_err(sql)
    }

    // ---------- Les vecteurs (recherche par le sens) ----------

    /// Un autre modèle d'embeddings : les anciens vecteurs ne veulent plus rien dire.
    pub fn modele_vecteurs(&self, modele: &str) -> Result<(), Panne> {
        let avant: Option<String> = self.base.query_row("SELECT valeur FROM info WHERE cle = 'vecteurs'", [], |r| r.get(0)).optional().map_err(sql)?;
        if avant.as_deref() != Some(modele) {
            self.base.execute("UPDATE passage SET vecteur = NULL", []).map_err(sql)?;
            self.base.execute("INSERT OR REPLACE INTO info VALUES ('vecteurs', ?1)", [modele]).map_err(sql)?;
        }
        Ok(())
    }
    /// Les prochains passages sans vecteur : (id, titre de la note, section, texte).
    pub fn sans_vecteur(&self, max: usize) -> Result<Vec<(i64, String, String, String)>, Panne> {
        let mut q = self.base.prepare_cached("SELECT passage.id, note.titre, section, texte FROM passage JOIN note ON note.id = passage.note WHERE vecteur IS NULL LIMIT ?1").map_err(sql)?;
        let l = q.query_map([max as i64], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?))).map_err(sql)?;
        l.collect::<Result<_, _>>().map_err(sql)
    }
    pub fn reste_sans_vecteur(&self) -> i64 {
        self.base.query_row("SELECT count(*) FROM passage WHERE vecteur IS NULL", [], |r| r.get(0)).unwrap_or(0)
    }
    pub fn poser_vecteurs(&mut self, l: &[(i64, Vec<f32>)]) -> Result<(), Panne> {
        let tr = self.base.transaction().map_err(sql)?;
        for (id, v) in l {
            let o: Vec<u8> = v.iter().flat_map(|x| x.to_le_bytes()).collect();
            tr.execute("UPDATE passage SET vecteur = ?1 WHERE id = ?2", params![o, id]).map_err(sql)?;
        }
        tr.commit().map_err(sql)
    }
    pub fn vecteurs(&self) -> Result<Vec<(i64, i64, Vec<f32>)>, Panne> {
        let mut q = self.base.prepare("SELECT id, note, vecteur FROM passage WHERE vecteur IS NOT NULL").map_err(sql)?;
        let l = q.query_map([], |r| {
            let o: Vec<u8> = r.get(2)?;
            Ok((r.get(0)?, r.get(1)?, o.chunks_exact(4).map(|c| f32::from_le_bytes([c[0], c[1], c[2], c[3]])).collect()))
        }).map_err(sql)?;
        l.collect::<Result<_, _>>().map_err(sql)
    }
}

fn retirer(b: &Connection, id: i64) -> rusqlite::Result<()> {
    b.execute("DELETE FROM mot WHERE rowid IN (SELECT id FROM passage WHERE note = ?1)", [id])?;
    b.execute("DELETE FROM note WHERE id = ?1", [id])?;
    Ok(())
}

#[allow(clippy::too_many_arguments)]
fn poser(b: &Connection, ancien: Option<i64>, f: &Fichier, t: &str, empreinte: &str, sensible: bool, images: &[String], vues: &[(String, String)]) -> rusqlite::Result<()> {
    // Les vecteurs des passages inchangés sont gardés : une virgule ne fait pas tout recalculer.
    let mut gardes: HashMap<(String, String), Vec<u8>> = HashMap::new();
    if let Some(id) = ancien {
        let mut q = b.prepare_cached("SELECT section, texte, vecteur FROM passage WHERE note = ?1 AND vecteur IS NOT NULL")?;
        for x in q.query_map([id], |r| Ok(((r.get(0)?, r.get(1)?), r.get(2)?)))? { let (c, v) = x?; gardes.insert(c, v); }
        retirer(b, id)?;
    }
    let titre = note::titre(&f.chemin);
    let (_, corps) = note::sans_entete(t);
    let extrait: String = corps.split_whitespace().collect::<Vec<_>>().join(" ").chars().take(280).collect();
    b.prepare_cached("INSERT INTO note(id, chemin, titre, branche, modifie, octets, empreinte, extrait, mots, sensible) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)")?
        .execute(params![ancien, f.chemin, titre, note::branche(&f.chemin), f.modifie, f.octets as i64, empreinte, extrait, corps.split_whitespace().count() as i64, sensible])?;
    let id = b.last_insert_rowid();
    for c in note::liens(t) { b.prepare_cached("INSERT INTO lien(de, cible) VALUES (?1, ?2)")?.execute(params![id, note::cle(&c)])?; }
    for c in images { b.prepare_cached("INSERT INTO image VALUES (?1, ?2)")?.execute(params![id, c])?; }
    let mut l = note::passages(t);
    // Ce que montrent ses images se cherche comme son texte.
    for (c, x) in vues { l.extend(note::passages(&x.replace('#', "＃")).into_iter().map(|p| note::Passage { section: format!("Image : {}", c.rsplit('/').next().unwrap_or(c)), texte: p.texte })); }
    if l.is_empty() { l.push(note::Passage { section: String::new(), texte: titre.clone() }); }
    for p in l {
        let v = gardes.remove(&(p.section.clone(), p.texte.clone()));
        b.prepare_cached("INSERT INTO passage(note, section, texte, vecteur) VALUES (?1,?2,?3,?4)")?.execute(params![id, p.section, p.texte, v])?;
        b.prepare_cached("INSERT INTO mot(rowid, titre, section, texte) VALUES (?1,?2,?3,?4)")?.execute(params![b.last_insert_rowid(), titre, p.section, p.texte])?;
    }
    Ok(())
}

/// Trouve la note visée par chaque lien : par son chemin complet, sinon par son titre (le chemin le plus court gagne).
fn relier(b: &Connection) -> rusqlite::Result<()> {
    let mut par: HashMap<String, i64> = HashMap::new();
    let mut q = b.prepare("SELECT id, chemin FROM note ORDER BY length(chemin) DESC, chemin DESC")?;
    let notes: Vec<(i64, String)> = q.query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?.collect::<Result<_, _>>()?;
    for (id, ch) in &notes { par.insert(note::cle(&note::titre(ch)), *id); }
    for (id, ch) in &notes { par.insert(note::cle(ch.trim_end_matches(".md")), *id); }
    let mut q = b.prepare("SELECT rowid, cible, vers FROM lien")?;
    let l: Vec<(i64, String, Option<i64>)> = q.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?.collect::<Result<_, _>>()?;
    for (r, c, avant) in l {
        let v = par.get(&c).copied();
        if v != avant { b.prepare_cached("UPDATE lien SET vers = ?1 WHERE rowid = ?2")?.execute(params![v, r])?; }
    }
    Ok(())
}

/// « Note 2.md », « Note (1).md », « Note (conflit…).md » à côté de « Note.md », avec presque le même texte.
fn conflits(b: &Connection, fichiers: &[Fichier]) -> rusqlite::Result<Vec<(String, String)>> {
    let noms: std::collections::HashSet<&str> = fichiers.iter().map(|f| f.chemin.as_str()).collect();
    let mut l = Vec::new();
    for f in fichiers {
        let base = f.chemin.trim_end_matches(".md");
        let court = base.rsplit_once(" (").filter(|_| base.ends_with(')')).map(|x| x.0)
            .or_else(|| base.rsplit_once(' ').filter(|x| !x.1.is_empty() && x.1.len() < 3 && x.1.chars().all(|c| c.is_ascii_digit())).map(|x| x.0));
        let Some(original) = court.map(|c| format!("{c}.md")).filter(|c| noms.contains(c.as_str())) else { continue };
        let lignes = |c: &str| -> rusqlite::Result<std::collections::HashSet<String>> {
            let mut q = b.prepare_cached("SELECT texte FROM passage JOIN note ON note.id = passage.note WHERE chemin = ?1")?;
            let t: Vec<String> = q.query_map([c], |r| r.get(0))?.collect::<Result<_, _>>()?;
            Ok(t.iter().flat_map(|t| t.lines()).map(|l| l.trim().to_string()).filter(|l| !l.is_empty()).collect())
        };
        let (x, y) = (lignes(&original)?, lignes(&f.chemin)?);
        let commun = x.intersection(&y).count();
        if f.chemin.to_lowercase().contains("confli") || commun * 2 >= x.len().min(y.len()).max(1) { l.push((original, f.chemin.clone())); }
    }
    Ok(l)
}
