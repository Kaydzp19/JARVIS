//! Les conversations avec Claude et Gemini, importées puis digérées la nuit : une note par conversation, avec les faits à retenir.
//!
//! Automatique : les séances de Claude Code (rappel de fin de séance). À la main : l'export de Claude (.zip ou conversations.json)
//! et celui de Gemini (Google Takeout, « Mon activité » en JSON). Ni l'un ni l'autre n'offre d'export automatique.

use crate::documents::fidele;
use crate::{Coeur, Panne, ARRETE};
use mains::{empreinte_texte, Etat, Evenement as Journal, Jeton, Mains, Origine};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::io::Read;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Conversation {
    pub id: String,
    pub source: String,
    pub titre: String,
    /// AAAA-MM-JJ
    pub jour: String,
    pub texte: String,
}

fn jour(t: &str) -> String {
    t.get(..10).filter(|j| j.chars().all(|c| c.is_ascii_digit() || c == '-')).unwrap_or("").into()
}
/// Un message de Claude : du texte, ou une liste de blocs. Les outils et leurs résultats sont laissés de côté.
fn bloc(v: &Value) -> String {
    match v { Value::String(t) => t.clone(), Value::Array(l) => l.iter().filter(|b| b["type"] == "text").filter_map(|b| b["text"].as_str()).collect::<Vec<_>>().join("\n"), _ => String::new() }
}

pub fn export_claude(v: &Value) -> Vec<Conversation> {
    v.as_array().into_iter().flatten().filter_map(|c| {
        let texte: Vec<String> = c["chat_messages"].as_array()?.iter().filter_map(|m| {
            let t = m["text"].as_str().filter(|t| !t.is_empty()).map(String::from).unwrap_or_else(|| bloc(&m["content"]));
            (!t.trim().is_empty()).then(|| format!("{} : {}", if m["sender"] == "human" { "Kayd" } else { "Claude" }, t.trim()))
        }).collect();
        (!texte.is_empty()).then(|| Conversation { id: format!("claude-{}", c["uuid"].as_str().unwrap_or("")), source: "Claude".into(), titre: c["name"].as_str().filter(|n| !n.is_empty()).unwrap_or("Conversation").into(),
            jour: jour(c["created_at"].as_str().unwrap_or("")), texte: texte.join("\n\n") })
    }).collect()
}
/// « Mon activité » : une ligne par question. On les regroupe par jour.
pub fn export_gemini(v: &Value) -> Vec<Conversation> {
    let mut par: std::collections::BTreeMap<String, Vec<String>> = Default::default();
    for a in v.as_array().into_iter().flatten().filter(|a| a["header"].as_str().is_some_and(|h| h.contains("Gemini") || h.contains("Bard"))) {
        let q = a["title"].as_str().unwrap_or("");
        let q = q.split_once(' ').filter(|(m, _)| ["Prompted", "Asked", "Requête", "Demande"].contains(m)).map_or(q, |x| x.1).trim();
        let r = a["safeHtmlItem"].as_array().into_iter().flatten().filter_map(|x| x["html"].as_str()).map(crate::documents::extraire::web).collect::<Vec<_>>().join("\n");
        if !q.is_empty() { par.entry(jour(a["time"].as_str().unwrap_or(""))).or_default().push(format!("Kayd : {q}{}", if r.is_empty() { String::new() } else { format!("\n\nGemini : {r}") })); }
    }
    par.into_iter().map(|(j, l)| Conversation { id: format!("gemini-{j}"), source: "Gemini".into(), titre: format!("Gemini du {j}"), jour: j, texte: l.join("\n\n") }).collect()
}
/// Le journal d'une séance de Claude Code (une ligne JSON par message).
pub fn seance_code(t: &str) -> Option<Conversation> {
    let l: Vec<Value> = t.lines().filter_map(|l| serde_json::from_str(l).ok()).collect();
    let texte: Vec<String> = l.iter().filter(|v| v["isMeta"] != true && v["isSidechain"] != true).filter_map(|v| {
        let qui = match v["type"].as_str()? { "user" => "Kayd", "assistant" => "Claude", _ => return None };
        let t = bloc(&v["message"]["content"]);
        // « <system-reminder>… » et compagnie : ce n'est pas Kayd qui parle.
        (!t.trim().is_empty() && !t.trim_start().starts_with('<')).then(|| format!("{qui} : {}", t.trim()))
    }).collect();
    let premier = l.iter().find(|v| v["sessionId"].is_string())?;
    let projet = premier["cwd"].as_str().unwrap_or("").rsplit(['/', '\\']).next().unwrap_or("").to_string();
    (texte.len() >= 2).then(|| Conversation { id: format!("code-{}", premier["sessionId"].as_str().unwrap_or("")), source: "Claude Code".into(), titre: format!("Séance {projet}").trim().into(),
        jour: jour(l.iter().find_map(|v| v["timestamp"].as_str()).unwrap_or("")), texte: texte.join("\n\n") })
}

fn attente(m: &Mains) -> PathBuf {
    m.dossiers().racine.join("a_digerer")
}
fn digeres(m: &Mains) -> Vec<String> {
    mains::lire_json(&m.dossiers().racine.join("digeres.json")).unwrap_or_default()
}
/// La même conversation, plus longue qu'avant, est digérée à nouveau.
fn cle(c: &Conversation) -> String {
    format!("{} {}", c.id, empreinte_texte(&c.texte))
}
pub fn deposer(m: &Mains, l: &[Conversation]) -> usize {
    let faits = digeres(m);
    l.iter().filter(|c| !faits.contains(&cle(c))).filter(|c| {
        let f = attente(m).join(format!("{}.json", empreinte_texte(&c.id)));
        serde_json::to_vec(c).is_ok_and(|o| mains::ecrire_atomique(&f, &o).is_ok())
    }).count()
}
pub fn en_attente(m: &Mains) -> usize {
    std::fs::read_dir(attente(m)).map_or(0, |l| l.flatten().filter(|f| f.path().extension().is_some_and(|e| e == "json")).count())
}

/// Un export choisi par Kayd : .json ou .zip. Renvoie combien de conversations sont nouvelles.
pub fn importer(m: &Mains, fichier: &Path) -> Result<usize, Panne> {
    let abime = || Panne::de("Ce fichier n'est pas un export de Claude ou de Gemini.");
    let o = std::fs::read(fichier).map_err(|_| Panne::de("Fichier illisible."))?;
    let mut textes: Vec<Vec<u8>> = Vec::new();
    if o.starts_with(b"PK") {
        let mut z = zip::ZipArchive::new(std::io::Cursor::new(&o)).map_err(|_| abime())?;
        for i in 0..z.len().min(5000) {
            let Ok(f) = z.by_index(i) else { continue };
            let n = f.name().map(|n| n.to_lowercase()).unwrap_or_default();
            if !n.ends_with(".json") || !(n.ends_with("conversations.json") || n.contains("gemini")) { continue; }
            let mut t = Vec::new();
            if f.take(500_000_000).read_to_end(&mut t).is_ok() { textes.push(t); }
        }
    } else { textes.push(o); }
    let l: Vec<Conversation> = textes.iter().filter_map(|t| serde_json::from_slice::<Value>(t).ok()).flat_map(|v| { let mut l = export_claude(&v); l.extend(export_gemini(&v)); l }).collect();
    if l.is_empty() { return Err(abime()); }
    m.journal.ecrire(Journal::Note { quoi: format!("{} conversations importées", l.len()) });
    Ok(deposer(m, &l))
}

/// `jarvis.exe --fin-de-seance` : appelé par Claude Code, qui donne l'emplacement du journal sur l'entrée standard.
pub fn fin_de_seance(m: &Mains) {
    let mut t = String::new();
    if std::io::stdin().take(100_000).read_to_string(&mut t).is_err() { return; }
    let Some(f) = serde_json::from_str::<Value>(&t).ok().and_then(|v| v["transcript_path"].as_str().map(PathBuf::from)) else { return };
    // Seulement un journal de Claude Code, à sa place habituelle.
    if f.extension().is_none_or(|e| e != "jsonl") || !f.components().any(|c| c.as_os_str() == ".claude") { return; }
    if let Some(c) = std::fs::read_to_string(&f).ok().and_then(|t| seance_code(&t)) { deposer(m, &[c]); }
}

impl Coeur {
    /// Digère les conversations en attente. Chacune devient une note ; sans fait utile, rien n'est écrit.
    pub async fn digerer(&self, jeton: &Jeton, continuer: &(dyn Fn() -> bool + Send + Sync), suivi: &(dyn Fn(&str, usize, usize) + Send + Sync)) -> Result<usize, Panne> {
        let mut l: Vec<PathBuf> = std::fs::read_dir(attente(&self.mains)).into_iter().flatten().flatten().map(|f| f.path()).filter(|p| p.extension().is_some_and(|e| e == "json")).collect();
        l.sort();
        let forme = json!({ "type": "object", "required": ["faits"], "properties": { "faits": { "type": "array", "maxItems": 8, "items": { "type": "string" } } } });
        let mut n = 0;
        for (i, f) in l.iter().enumerate() {
            if !continuer() { return Err(Panne::de("interrompue : le PC est utilisé")); }
            suivi("Digestion des conversations", i, l.len());
            let Some(c) = mains::lire_json::<Conversation>(f) else { let _ = std::fs::remove_file(f); continue };
            let mut faits: Vec<String> = Vec::new();
            let texte: Vec<char> = c.texte.chars().collect();
            for m in texte.chunks(12_000).take(12) {
                let m: String = m.iter().collect();
                match self.interroger("Analyseur", "Tu lis une conversation entre Kayd et une IA. « faits » : ce qui mérite d'être retenu sur Kayd et ses projets (décisions, préférences, chiffres, résultats), une phrase complète chacun, avec les mots du texte. Pas de politesses, pas de généralités. Rien d'utile : liste vide.", &m, &forme, 0.0, jeton).await {
                    Ok(v) => for x in v["faits"].as_array().into_iter().flatten().filter_map(Value::as_str) { if fidele(x, &m) && !faits.iter().any(|y| y == x) { faits.push(x.trim().into()); } },
                    Err(p) if p.0 == ARRETE => return Err(p),
                    Err(_) => {}
                }
            }
            if !faits.is_empty() {
                let note = format!("---\nauteur: JARVIS\nsource: {}\ndate: {}\n---\n{}\n", c.source, c.jour, faits.iter().map(|x| format!("- {x}")).collect::<Vec<_>>().join("\n"));
                let chemin = self.memoire.chemin_libre("JARVIS/Conversations", &format!("{} {}", c.jour, c.titre));
                let r = self.mains.note_ecrire(&chemin, &note, None, Origine::Agent("Archiviste".into()), "Conversation importée");
                if r.etat != Etat::Fait { return Err(Panne(r.message)); }
                n += 1;
            }
            let mut faites = digeres(&self.mains);
            faites.push(cle(&c));
            mains::ecrire_json(&self.mains.dossiers().racine.join("digeres.json"), &faites).map_err(|e| Panne(e.0))?;
            let _ = std::fs::remove_file(f);
        }
        Ok(n)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn lit_les_trois_formats() {
        let c = export_claude(&json!([{ "uuid": "1", "name": "Potager", "created_at": "2026-03-04T10:00:00Z", "chat_messages": [{ "sender": "human", "text": "Salut" }, { "sender": "assistant", "text": "", "content": [{ "type": "text", "text": "Bonjour" }, { "type": "tool_use" }] }] }, { "uuid": "2", "chat_messages": [] }]));
        assert_eq!((c.len(), c[0].jour.as_str(), c[0].texte.as_str()), (1, "2026-03-04", "Kayd : Salut\n\nClaude : Bonjour"));
        let g = export_gemini(&json!([{ "header": "Gemini Apps", "title": "Prompted Combien font 2 et 2", "time": "2026-03-04T10:00:00Z", "safeHtmlItem": [{ "html": "<p>4</p>" }] }, { "header": "YouTube", "title": "Watched" }]));
        assert_eq!((g.len(), g[0].texte.as_str()), (1, "Kayd : Combien font 2 et 2\n\nGemini : 4"));
        let s = seance_code("{\"type\":\"user\",\"sessionId\":\"s\",\"cwd\":\"C:\\\\x\\\\Site\",\"timestamp\":\"2026-03-04T10:00:00Z\",\"message\":{\"content\":\"Ajoute un bouton\"}}\n{\"type\":\"user\",\"message\":{\"content\":\"<system-reminder>x\"}}\n{\"type\":\"assistant\",\"message\":{\"content\":[{\"type\":\"text\",\"text\":\"Fait\"}]}}").unwrap();
        assert_eq!((s.titre.as_str(), s.texte.as_str()), ("Séance Site", "Kayd : Ajoute un bouton\n\nClaude : Fait"));
    }
    #[test]
    fn jamais_deux_fois() {
        let d = tempfile::tempdir().unwrap();
        let m = Mains::ouvrir(mains::Dossiers { racine: d.path().into() });
        let c = Conversation { id: "x".into(), source: "Claude".into(), titre: "t".into(), jour: "".into(), texte: "a".into() };
        assert_eq!((deposer(&m, std::slice::from_ref(&c)), en_attente(&m)), (1, 1));
        mains::ecrire_json(&d.path().join("digeres.json"), &vec![cle(&c)]).unwrap();
        assert_eq!(deposer(&m, std::slice::from_ref(&c)), 0);
        assert_eq!(deposer(&m, &[Conversation { texte: "a b".into(), ..c }]), 1, "la suite d'une conversation est relue");
        let f = d.path().join("autre.json");
        std::fs::write(&f, "{}").unwrap();
        assert!(importer(&m, &f).is_err());
    }
}
