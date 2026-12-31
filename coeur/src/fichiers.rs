//! L'index des fichiers de tous les disques : noms, dossiers, tailles et dates. Jamais un contenu.
//! Reconstruit en entier à chaque passage, dans une base à part, puis échangé : une recherche ne voit jamais un index à moitié fait.

use crate::sensible::simplifier;
use crate::Panne;
use mains::{disques, Jeton, Mains};
use rusqlite::{params, Connection};
use serde::Serialize;
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Fichier {
    pub nom: String,
    pub chemin: String,
    pub dossier: bool,
    pub octets: u64,
    pub modifie: i64,
}
#[derive(Debug, Clone, Default, Serialize)]
pub struct Etat {
    pub fichiers: u64,
    /// Fin du dernier passage, en millisecondes ; 0 : jamais.
    pub t: i64,
    pub ms: u64,
}

fn base(m: &Mains) -> PathBuf { m.dossiers().racine.join("fichiers.db") }
fn sql(_: rusqlite::Error) -> Panne { Panne::de("L'index des fichiers est abîmé : relance l'indexation.") }

pub fn indexer(m: &Mains, racines: &[PathBuf], jeton: &Jeton) -> Result<Etat, Panne> {
    let debut = std::time::Instant::now();
    let neuf = base(m).with_extension("neuf");
    let _ = std::fs::remove_file(&neuf);
    let mut b = Connection::open(&neuf).map_err(sql)?;
    b.execute_batch("PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF;
        CREATE TABLE fichier(id INTEGER PRIMARY KEY, chemin TEXT, nom TEXT, dossier INTEGER, octets INTEGER, modifie INTEGER);
        CREATE VIRTUAL TABLE mot USING fts5(nom, ou, content = '', tokenize = 'unicode61 remove_diacritics 2');
        CREATE TABLE info(t INTEGER, ms INTEGER);").map_err(sql)?;
    let tx = b.transaction().map_err(sql)?;
    let (mut n, mut rate) = (0u64, None);
    let entier = {
        let mut f = tx.prepare("INSERT INTO fichier VALUES(?1, ?2, ?3, ?4, ?5, ?6)").map_err(sql)?;
        let mut w = tx.prepare("INSERT INTO mot(rowid, nom, ou) VALUES(?1, ?2, ?3)").map_err(sql)?;
        disques::parcourir(racines, &[vec![m.dossiers().racine.clone()], crate::memoire::dossiers_scelles(m)].concat(), jeton, &mut |t| {
            if rate.is_some() { return; }
            n += 1;
            let nom = t.chemin.file_name().unwrap_or_default().to_string_lossy().into_owned();
            let ou = t.chemin.parent().map(|p| p.to_string_lossy().into_owned()).unwrap_or_default();
            // « facture_2026-Mars » se cherche par « facture » ou « mars ».
            let mots = nom.replace(['_', '-', '.'], " ");
            rate = f.execute(params![n as i64, t.chemin.to_string_lossy(), nom, t.dossier, t.octets as i64, t.modifie])
                .and_then(|_| w.execute(params![n as i64, mots, ou.replace(['_', '-', '.', '\\', '/'], " ")])).err();
        })
    };
    if let Some(e) = rate { return Err(sql(e)); }
    if !entier { let _ = std::fs::remove_file(&neuf); return Err(Panne::de(crate::ARRETE)); }
    let e = Etat { fichiers: n, t: chrono::Local::now().timestamp_millis(), ms: debut.elapsed().as_millis() as u64 };
    tx.execute("INSERT INTO info VALUES(?1, ?2)", params![e.t, e.ms as i64]).map_err(sql)?;
    tx.commit().map_err(sql)?;
    b.close().map_err(|(_, e)| sql(e))?;
    std::fs::rename(&neuf, base(m)).map_err(|_| Panne::de("L'index des fichiers n'a pas pu être remplacé."))?;
    Ok(e)
}
fn ouvrir(m: &Mains) -> Option<Connection> {
    // La base s'ouvre et se referme à chaque recherche : sinon Windows refuserait de la remplacer.
    base(m).is_file().then(|| Connection::open_with_flags(base(m), rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY).ok()).flatten()
}
pub fn etat(m: &Mains) -> Etat {
    ouvrir(m).and_then(|b| b.query_row("SELECT t, ms, (SELECT count(*) FROM fichier) FROM info", [], |l| Ok(Etat { t: l.get(0)?, ms: l.get::<_, i64>(1)? as u64, fichiers: l.get::<_, i64>(2)? as u64 })).ok()).unwrap_or_default()
}
pub fn effacer(m: &Mains) { let _ = std::fs::remove_file(base(m)); }

/// Les mots cherchés, sans les petits mots. « le devis de l'imprimeur » donne « devis imprimeur ».
fn mots(q: &str) -> Vec<String> {
    const VIDES: &[&str] = &["le", "la", "les", "un", "une", "de", "des", "du", "mon", "ma", "mes", "ce", "ou", "est", "sur", "dans", "et", "fichier", "fichiers", "dossier", "document", "qui", "que", "au", "aux"];
    simplifier(q).split(|c: char| !c.is_alphanumeric()).filter(|m| !m.is_empty() && !(m.len() == 1 && m.chars().all(char::is_alphabetic)) && !VIDES.contains(m)).map(String::from).collect()
}
/// Tous les mots d'abord ; sinon au moins un. Le nom compte plus que le dossier, puis le plus récent.
pub fn chercher(m: &Mains, q: &str, max: usize) -> Result<Vec<Fichier>, Panne> {
    let Some(b) = ouvrir(m) else { return Err(Panne::de("Les disques ne sont pas encore indexés.")) };
    let mots = mots(q);
    if mots.is_empty() { return Ok(Vec::new()); }
    let mut r = b.prepare("SELECT f.nom, f.chemin, f.dossier, f.octets, f.modifie FROM mot JOIN fichier f ON f.id = mot.rowid WHERE mot MATCH ?1 ORDER BY round(bm25(mot, 10.0, 1.0), 1), f.modifie DESC LIMIT ?2").map_err(sql)?;
    for lien in [" ", " OR "] {
        let demande = mots.iter().map(|m| format!("\"{m}\"*")).collect::<Vec<_>>().join(lien);
        let l: Vec<Fichier> = r.query_map(params![demande, max as i64], |l| Ok(Fichier { nom: l.get(0)?, chemin: l.get(1)?, dossier: l.get(2)?, octets: l.get::<_, i64>(3)? as u64, modifie: l.get(4)? }))
            .map_err(sql)?.flatten().collect();
        // Scellé depuis la dernière indexation : déjà invisible.
        let l: Vec<Fichier> = l.into_iter().filter(|f| !crate::memoire::chemin_scelle(m, &f.chemin)).collect();
        if !l.is_empty() { return Ok(l); }
    }
    Ok(Vec::new())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn indexe_cherche_et_remplace() {
        let (d, donnees) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
        for f in ["Boutique/Devis_imprimeur-mars.pdf", "Boutique/Devis plombier.pdf", "Vacances/été 2025/plage.jpg", "Boutique/notes.txt"] {
            let p = d.path().join(f);
            std::fs::create_dir_all(p.parent().unwrap()).unwrap();
            std::fs::write(p, "secret").unwrap();
        }
        let m = Mains::ouvrir(mains::Dossiers { racine: donnees.path().into() });
        assert!(chercher(&m, "devis", 5).is_err());
        let noms = |q: &str| chercher(&m, q, 5).unwrap().into_iter().map(|f| f.nom).collect::<Vec<_>>();
        let e = indexer(&m, &[d.path().into()], &m.arret.jeton()).unwrap();
        assert_eq!((e.fichiers, etat(&m).fichiers), (7, 7));
        assert_eq!(noms("le devis de l'imprimeur"), ["Devis_imprimeur-mars.pdf"]);
        assert_eq!(noms("photo de la plage")[0], "plage.jpg");
        assert_eq!(noms("ETE")[0], "été 2025");
        assert!(noms("secret").is_empty(), "un contenu n'est jamais indexé");
        assert!(noms("\" OR zzz --").is_empty() && noms("le").is_empty());
        std::fs::remove_file(d.path().join("Boutique/notes.txt")).unwrap();
        indexer(&m, &[d.path().into()], &m.arret.jeton()).unwrap();
        assert!(noms("notes").is_empty());
        m.arret.stop();
        assert!(indexer(&m, &[d.path().into()], &m.arret.jeton()).is_err());
        assert_eq!(etat(&m).fichiers, 6, "un passage arrêté garde l'ancien index");
    }
}
