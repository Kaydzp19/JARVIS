//! Les anciens chats, cherchables sur ce PC : une base à part de celle des notes, qui n'en est jamais remplie.

use super::Conversation;
use crate::memoire::{note, recherche::mots_utiles};
use crate::Panne;
use mains::{empreinte_texte, Mains};
use rusqlite::{params, Connection, OptionalExtension};
use serde::Serialize;
use serde_json::{json, Value};

pub struct Index { base: Connection }
fn sql(e: rusqlite::Error) -> Panne { Panne(format!("L'index des anciens chats a un problème ({}).", e.to_string().chars().take(120).collect::<String>())) }

/// Un passage trouvé, avec sa place : ses voisins disent de quoi on parlait.
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Trouve { pub chat: String, pub source: String, pub titre: String, pub jour: String, pub texte: String, #[serde(skip)] pub rang: i64 }

impl Index {
    pub fn ouvrir(m: &Mains) -> Result<Self, Panne> {
        let f = m.dossiers().racine.join("chats.db");
        Self::essayer(&f).or_else(|_| {
            // Abîmée : mise de côté. Les exports encore là seront relus.
            for s in ["", "-wal", "-shm"] { let _ = std::fs::rename(format!("{}{s}", f.display()), format!("{}{s}.abime", f.display())); }
            Self::essayer(&f)
        }).map_err(sql)
    }
    fn essayer(f: &std::path::Path) -> rusqlite::Result<Self> {
        if let Some(d) = f.parent() { let _ = std::fs::create_dir_all(d); }
        let b = Connection::open(f)?;
        b.busy_timeout(std::time::Duration::from_secs(10))?;
        b.query_row("PRAGMA journal_mode = WAL", [], |_| Ok(()))?;
        b.execute_batch("PRAGMA foreign_keys = ON;
            CREATE TABLE IF NOT EXISTS chat(id TEXT PRIMARY KEY, source TEXT, titre TEXT, jour TEXT, empreinte TEXT);
            CREATE TABLE IF NOT EXISTS passage(id INTEGER PRIMARY KEY, chat TEXT REFERENCES chat(id) ON DELETE CASCADE, rang INTEGER, texte TEXT);
            CREATE INDEX IF NOT EXISTS passage_chat ON passage(chat, rang);
            CREATE VIRTUAL TABLE IF NOT EXISTS mot USING fts5(titre, texte, tokenize = 'unicode61 remove_diacritics 2');
            CREATE TABLE IF NOT EXISTS export(empreinte TEXT PRIMARY KEY, quand INTEGER, bilan TEXT);")?;
        Ok(Index { base: b })
    }

    /// Range des conversations. Rend (nouvelles, mises à jour) ; la même, inchangée, ne compte pas.
    pub fn ranger<'a>(&mut self, l: impl Iterator<Item = &'a Conversation>, jeton: &mains::Jeton) -> Result<(usize, usize), Panne> {
        let tr = self.base.transaction().map_err(sql)?;
        let (mut n, mut maj) = (0, 0);
        for c in l {
            // STOP : rien n'est rangé à moitié.
            if !jeton.vivant() { return Err(Panne::de(crate::ARRETE)); }
            let e = empreinte_texte(&format!("{}\n{}\n{}", c.titre, c.jour, c.texte));
            let avant: Option<String> = tr.prepare_cached("SELECT empreinte FROM chat WHERE id = ?1").map_err(sql)?.query_row([&c.id], |r| r.get(0)).optional().map_err(sql)?;
            if avant.as_deref() == Some(&e) { continue; }
            if avant.is_some() { maj += 1; retirer(&tr, &c.id).map_err(sql)?; } else { n += 1; }
            poser(&tr, c, &e).map_err(sql)?;
        }
        tr.commit().map_err(sql)?;
        Ok((n, maj))
    }

    pub fn deja(&self, empreinte: &str) -> bool { self.base.query_row("SELECT 1 FROM export WHERE empreinte = ?1", [empreinte], |_| Ok(())).is_ok() }
    pub fn noter(&self, empreinte: &str, bilan: &str) -> Result<(), Panne> {
        self.base.execute("INSERT OR REPLACE INTO export VALUES (?1, ?2, ?3)", params![empreinte, chrono::Local::now().timestamp_millis(), bilan]).map(|_| ()).map_err(sql)
    }

    /// Combien de chaque IA, et les derniers imports.
    pub fn vue(&self) -> Result<Value, Panne> {
        let mut q = self.base.prepare("SELECT source, count(*), min(nullif(jour, '')), max(jour) FROM chat GROUP BY source ORDER BY 2 DESC").map_err(sql)?;
        let s: Vec<Value> = q.query_map([], |r| Ok(json!({ "source": r.get::<_, String>(0)?, "n": r.get::<_, i64>(1)?, "de": r.get::<_, Option<String>>(2)?, "a": r.get::<_, Option<String>>(3)? }))).map_err(sql)?.collect::<Result<_, _>>().map_err(sql)?;
        let mut q = self.base.prepare("SELECT quand, bilan FROM export ORDER BY quand DESC LIMIT 5").map_err(sql)?;
        let e: Vec<Value> = q.query_map([], |r| Ok(json!({ "quand": r.get::<_, i64>(0)?, "bilan": r.get::<_, String>(1)? }))).map_err(sql)?.collect::<Result<_, _>>().map_err(sql)?;
        Ok(json!({ "sources": s, "imports": e }))
    }

    /// Les passages qui parlent de la question, par mots, le meilleur d'abord.
    pub fn chercher(&self, question: &str, max: usize) -> Result<Vec<Trouve>, Panne> {
        let mots = mots_utiles(question);
        if mots.is_empty() { return Ok(Vec::new()); }
        // Chaque mot entre guillemets : aucune commande de recherche ne peut se glisser.
        let q = mots.iter().map(|m| format!("\"{}\"*", m.replace('"', ""))).collect::<Vec<_>>().join(" OR ");
        let mut r = self.base.prepare_cached("SELECT chat.id, chat.source, chat.titre, chat.jour, passage.texte, passage.rang FROM mot JOIN passage ON passage.id = mot.rowid JOIN chat ON chat.id = passage.chat WHERE mot MATCH ?1 ORDER BY bm25(mot, 3.0, 1.0) LIMIT ?2").map_err(sql)?;
        let l = r.query_map(params![q, max as i64], |r| Ok(Trouve { chat: r.get(0)?, source: r.get(1)?, titre: r.get(2)?, jour: r.get(3)?, texte: r.get(4)?, rang: r.get(5)? })).map_err(sql)?;
        l.collect::<Result<_, _>>().map_err(sql)
    }
    /// Les passages d'une conversation, dans l'ordre.
    pub fn passages(&self, chat: &str, max: usize) -> Result<Vec<String>, Panne> {
        let mut q = self.base.prepare_cached("SELECT texte FROM passage WHERE chat = ?1 ORDER BY rang LIMIT ?2").map_err(sql)?;
        let l = q.query_map(params![chat, max as i64], |r| r.get(0)).map_err(sql)?;
        l.collect::<Result<_, _>>().map_err(sql)
    }
}

fn retirer(b: &Connection, id: &str) -> rusqlite::Result<()> {
    b.prepare_cached("DELETE FROM mot WHERE rowid IN (SELECT id FROM passage WHERE chat = ?1)")?.execute([id])?;
    b.prepare_cached("DELETE FROM passage WHERE chat = ?1")?.execute([id])?;
    b.prepare_cached("DELETE FROM chat WHERE id = ?1")?.execute([id])?;
    Ok(())
}
fn poser(b: &Connection, c: &Conversation, empreinte: &str) -> rusqlite::Result<()> {
    b.prepare_cached("INSERT INTO chat VALUES (?1,?2,?3,?4,?5)")?.execute(params![c.id, c.source, c.titre, c.jour, empreinte])?;
    for (i, p) in note::passages(&c.texte).into_iter().enumerate() {
        // Un titre écrit dans une réponse (« ## Étapes ») fait partie du passage.
        let t = if p.section.is_empty() { p.texte } else { format!("{}\n{}", p.section, p.texte) };
        b.prepare_cached("INSERT INTO passage(chat, rang, texte) VALUES (?1,?2,?3)")?.execute(params![c.id, i as i64, t])?;
        b.prepare_cached("INSERT INTO mot(rowid, titre, texte) VALUES (?1,?2,?3)")?.execute(params![b.last_insert_rowid(), c.titre, t])?;
    }
    Ok(())
}
