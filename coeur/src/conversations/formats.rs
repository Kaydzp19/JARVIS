//! Les exports de Claude, ChatGPT, Gemini et Grok, tels qu'ils arrivent. Tout ce qui est lu est une donnée, bornée.
//!
//! - Claude : `conversations.json`, `projects`, `memories` ;
//! - ChatGPT : `conversations.json` ou `conversations-000.json`… ; un arbre, suivi depuis le dernier message affiché ;
//! - Gemini : Google Takeout, « Mon activité », en JSON ou en HTML ;
//! - Grok : xAI ne décrit pas ce fichier : lecture souple (`conversations`, puis `responses`).

use super::Conversation;
use crate::sensible::simplifier;
use chrono::{DateTime, Utc};
use serde::de::{DeserializeSeed, Deserializer, IgnoredAny, MapAccess, SeqAccess, Visitor};
use serde_json::{Map, Value};
use std::collections::{BTreeMap, HashSet};
use std::io::{Read, Seek};

/// Une archive piégée ne remplit ni la mémoire ni le disque.
const PAR_FICHIER: u64 = 500 << 20;
const EN_TOUT: u64 = 1500 << 20;
/// Une page HTML se lit d'un bloc ; une conversation aussi.
const PAGE: u64 = 150 << 20;
const UNE: u64 = 60 << 20;
/// Tout le texte gardé d'un export.
const GARDES: usize = 300 << 20;
const FICHIERS: usize = 50_000;
const LUS: usize = 5_000;
const CONVERSATIONS: usize = 50_000;
/// Un seul échange démesuré n'écrase pas les autres.
const TEXTE: usize = 2_000_000;

pub(super) fn court(t: &str, n: usize) -> String { t.trim().chars().filter(|c| !c.is_control() || *c == '\n').take(n).collect() }
fn ligne(t: &str, n: usize) -> String { court(&t.split_whitespace().collect::<Vec<_>>().join(" "), n) }

/// AAAA-MM-JJ, quel que soit le format : texte ISO, secondes, millisecondes, ou la forme de MongoDB que Grok emploie.
pub(super) fn jour(v: &Value) -> String {
    let nombre = |n: f64| DateTime::<Utc>::from_timestamp(if n > 1e11 { n / 1000.0 } else { n } as i64, 0).map(|t| t.format("%Y-%m-%d").to_string()).unwrap_or_default();
    match v {
        Value::String(t) => t.get(..10).filter(|j| j.len() == 10 && j.char_indices().all(|(i, c)| if i == 4 || i == 7 { c == '-' } else { c.is_ascii_digit() })).map(String::from).unwrap_or_else(|| t.parse().map(nombre).unwrap_or_default()),
        Value::Number(n) => nombre(n.as_f64().unwrap_or(0.0)),
        Value::Object(o) => ["$date", "$numberLong", "$numberDouble"].iter().find_map(|k| o.get(*k)).map(jour).unwrap_or_default(),
        _ => String::new(),
    }
}
fn texte<'a>(v: &'a Value, cles: &[&str]) -> &'a str { cles.iter().find_map(|k| v[*k].as_str()).unwrap_or("") }

/// Un message de Claude : du texte, ou une liste de blocs. Les outils et leurs résultats sont laissés de côté.
pub(super) fn bloc(v: &Value) -> String {
    match v { Value::String(t) => t.clone(), Value::Array(l) => l.iter().filter(|b| b["type"] == "text").filter_map(|b| b["text"].as_str()).collect::<Vec<_>>().join("\n"), _ => String::new() }
}

/// Les échanges, dans l'ordre, avec qui parle.
fn echanges(l: impl Iterator<Item = (bool, String)>, ia: &str) -> String {
    let mut r = String::new();
    for (kayd, t) in l {
        if t.trim().is_empty() { continue; }
        if r.len() > TEXTE { break; }
        if !r.is_empty() { r.push_str("\n\n"); }
        r.push_str(&format!("{} : {}", if kayd { "Kayd" } else { ia }, court(&t, TEXTE)));
    }
    r
}
fn conversation(id: String, source: &str, titre: &str, jour: String, texte: String) -> Option<Conversation> {
    let titre = ligne(titre, 160);
    (!texte.is_empty()).then(|| Conversation { id: ligne(&id, 120), source: source.into(), titre: if titre.is_empty() { "Conversation".into() } else { titre }, jour, texte })
}

fn de_claude(c: &Value) -> Option<Conversation> {
    let l = c["chat_messages"].as_array()?.iter().map(|m| (m["sender"] == "human", m["text"].as_str().filter(|t| !t.is_empty()).map(String::from).unwrap_or_else(|| bloc(&m["content"]))));
    conversation(format!("claude-{}", texte(c, &["uuid", "id"])), "Claude", texte(c, &["name", "title"]), jour(&c["created_at"]), echanges(l, "Claude"))
}
/// Un projet de Claude : sa consigne et ses documents.
fn projet_claude(p: &Value) -> Option<Conversation> {
    if !(p["docs"].is_array() && p.get("prompt_template").is_some()) { return None; }
    let mut t: Vec<String> = [texte(p, &["description"]), texte(p, &["prompt_template"])].iter().filter(|t| !t.trim().is_empty()).map(|t| court(t, 100_000)).collect();
    for d in p["docs"].as_array().into_iter().flatten().take(500) { if let Some(c) = d["content"].as_str().filter(|c| !c.trim().is_empty()) { t.push(format!("{}\n{}", ligne(texte(d, &["filename"]), 160), court(c, 200_000))); } }
    conversation(format!("claude-projet-{}", texte(p, &["uuid"])), "Claude", &format!("Projet {}", texte(p, &["name"])), jour(&p["created_at"]), court(&t.join("\n\n"), TEXTE))
}
/// Ce que Claude avait retenu de lui-même.
fn souvenirs_claude(m: &Value) -> Option<Conversation> {
    let mut t: Vec<String> = m["conversations_memory"].as_str().into_iter().map(String::from).collect();
    t.extend(m["project_memories"].as_object().into_iter().flatten().filter_map(|(_, x)| x.as_str().map(String::from)));
    conversation("claude-souvenirs".into(), "Claude", "Ce que Claude avait retenu", String::new(), court(&t.join("\n\n"), TEXTE))
}

/// L'arbre de ChatGPT : une question refaite crée une branche. Seule celle que Kayd voyait est gardée.
fn de_chatgpt(c: &Value) -> Option<Conversation> {
    let arbre = c["mapping"].as_object()?;
    let quand = |n: &Value| n["message"]["create_time"].as_f64().unwrap_or(0.0);
    let mut ici = c["current_node"].as_str().filter(|n| arbre.contains_key(*n)).map(String::from)
        .or_else(|| arbre.iter().filter(|(_, n)| n["children"].as_array().is_none_or(|l| l.is_empty())).max_by(|a, b| quand(a.1).total_cmp(&quand(b.1))).map(|(k, _)| k.clone()));
    let (mut vus, mut l) = (HashSet::new(), Vec::new());
    while let Some(k) = ici {
        // Un arbre qui tourne en rond ne bloque pas la lecture.
        if !vus.insert(k.clone()) { break; }
        let Some(n) = arbre.get(&k) else { break };
        let m = &n["message"];
        let (qui, genre) = (m["author"]["role"].as_str().unwrap_or(""), m["content"]["content_type"].as_str().unwrap_or("text"));
        let cache = m["metadata"]["is_visually_hidden_from_conversation"] == true || m["recipient"].as_str().is_some_and(|r| r != "all");
        if (qui == "user" || qui == "assistant") && !cache && ["text", "multimodal_text"].contains(&genre) {
            let t = m["content"]["parts"].as_array().into_iter().flatten().filter_map(|p| p.as_str().or(p["text"].as_str())).collect::<Vec<_>>().join("\n");
            l.push((qui == "user", t));
        }
        ici = n["parent"].as_str().map(String::from);
    }
    conversation(format!("chatgpt-{}", texte(c, &["conversation_id", "id"])), "ChatGPT", texte(c, &["title"]), jour(&c["create_time"]), echanges(l.into_iter().rev(), "ChatGPT"))
}

fn de_grok(c: &Value) -> Option<Conversation> {
    let l = c["responses"].as_array()?;
    let tete = if c["conversation"].is_object() { &c["conversation"] } else { c };
    let l: Vec<(bool, String)> = l.iter().map(|x| if x["response"].is_object() { &x["response"] } else { x }).map(|r| {
        let qui = simplifier(texte(r, &["sender", "role", "author"]));
        (["human", "user"].contains(&qui.as_str()), r["message"].as_str().or(r["text"].as_str()).map(String::from).unwrap_or_else(|| bloc(&r["content"])))
    }).collect();
    let titre = texte(tete, &["title", "name"]);
    // Sans numéro, la première phrase et la date en tiennent lieu : réimporter ne crée pas de double.
    let id = Some(texte(tete, &["id", "conversation_id", "conversationId", "uuid"])).filter(|i| !i.is_empty()).or(tete["_id"]["$oid"].as_str()).map(String::from)
        .unwrap_or_else(|| mains::empreinte_texte(&format!("{titre} {} {}", tete["create_time"], l.first().map_or("", |x| x.1.as_str()))));
    let quand = ["create_time", "created_at", "createTime"].iter().map(|k| jour(&tete[*k])).find(|j| !j.is_empty()).unwrap_or_default();
    conversation(format!("grok-{id}"), "Grok", titre, quand, echanges(l.into_iter(), "Grok"))
}

/// Ce que lisent, une à une, toutes ces formes.
#[derive(Default)]
pub(super) struct Recolte { l: Vec<Conversation>, gemini: BTreeMap<String, Vec<String>>, poids: usize }
/// S'arrête quand une seule conversation dépasse `UNE` : le compteur repart à zéro après chacune.
struct Compte<'a, R>(R, &'a std::cell::Cell<u64>);
impl<R: Read> Read for Compte<'_, R> {
    fn read(&mut self, o: &mut [u8]) -> std::io::Result<usize> {
        if self.1.get() > UNE { return Err(std::io::Error::other("trop gros")); }
        let n = self.0.read(o)?;
        self.1.set(self.1.get() + n as u64);
        Ok(n)
    }
}
/// « Prompted … » : le verbe que Google met devant la question.
fn sans_verbe(q: &str) -> &str {
    let q = q.trim();
    q.split_once(char::is_whitespace).filter(|(m, _)| ["Prompted", "Asked", "Said", "Requête", "Demande", "Demandé"].contains(m)).map_or(q, |x| x.1.trim())
}
impl Recolte {
    pub fn prendre(&mut self, v: &Value) {
        if self.l.len() >= CONVERSATIONS || self.poids > GARDES { return; }
        if v["header"].is_string() && v["title"].is_string() { self.activite(v); return; }
        if let Some(c) = de_claude(v).or_else(|| de_chatgpt(v)).or_else(|| de_grok(v)).or_else(|| projet_claude(v)).or_else(|| souvenirs_claude(v)) { self.poids += c.texte.len(); self.l.push(c); }
    }
    /// « Mon activité » : une ligne par question. On les regroupe par jour.
    fn activite(&mut self, a: &Value) {
        let gemini = |t: &str| t.contains("Gemini") || t.contains("Bard");
        if !a["header"].as_str().is_some_and(gemini) && !a["products"].as_array().is_some_and(|l| l.iter().filter_map(Value::as_str).any(gemini)) { return; }
        let r = a["safeHtmlItem"].as_array().into_iter().flatten().filter_map(|x| x["html"].as_str()).map(crate::documents::extraire::web).collect::<Vec<_>>().join("\n");
        self.echange(jour(&a["time"]), a["title"].as_str().unwrap_or(""), &r);
    }
    fn echange(&mut self, jour: String, question: &str, reponse: &str) {
        let q = sans_verbe(question);
        if self.poids > GARDES { return; }
        self.poids += q.len() + reponse.len();
        if !q.is_empty() { self.gemini.entry(jour).or_default().push(echanges([(true, q.to_string()), (false, reponse.to_string())].into_iter(), "Gemini")); }
    }
    /// La même chose en HTML : une case par question, qui dit la question, puis la date, puis la réponse.
    pub fn html(&mut self, t: &str) {
        for b in t.split("class=\"outer-cell").skip(1).take(200_000) {
            let Some((tete, reste)) = b.split_once("class=\"content-cell") else { continue };
            if !tete.contains("Gemini") && !tete.contains("Bard") { continue; }
            let c = reste.split("class=\"content-cell").next().unwrap_or("");
            let Some(c) = c.split_once('>').map(|x| x.1) else { continue };
            // Le début de la balise suivante est coupé.
            let l = crate::documents::extraire::web(c.rsplit_once('<').map_or(c, |x| x.0));
            let l: Vec<&str> = l.lines().collect();
            let Some((i, j)) = l.iter().enumerate().find_map(|(i, x)| Some((i, date_ecrite(x)?))) else { continue };
            self.echange(j, &l[..i].join("\n"), &l[i + 1..].join("\n"));
        }
    }
    pub fn json(&mut self, r: impl Read) -> Result<(), serde_json::Error> {
        let lus = std::cell::Cell::new(0);
        let mut d = serde_json::Deserializer::from_reader(std::io::BufReader::with_capacity(1 << 20, Compte(r, &lus)));
        Chaque(&mut |v| { lus.set(0); self.prendre(&v) }, 0).deserialize(&mut d)
    }
    pub fn finir(mut self) -> Vec<Conversation> {
        self.l.extend(self.gemini.into_iter().filter_map(|(j, l)| conversation(format!("gemini-{j}"), "Gemini", &format!("Gemini du {j}"), j.clone(), l.join("\n\n"))));
        // Une conversation présente dans deux fichiers du même export : la plus longue.
        let mut par: BTreeMap<String, usize> = BTreeMap::new();
        let mut r: Vec<Conversation> = Vec::new();
        for c in self.l { match par.get(&c.id) { Some(&i) => if c.texte.len() > r[i].texte.len() { r[i] = c; }, None => { par.insert(c.id.clone(), r.len()); r.push(c); } } }
        r
    }
}

/// « Dec 3, 2025, 5:12:33 PM CET », « 3 déc. 2025, 17:12:33 CET ».
fn date_ecrite(l: &str) -> Option<String> {
    if l.len() > 70 || !l.contains(':') { return None; }
    let t = simplifier(l);
    let m: Vec<&str> = t.split(|c: char| !c.is_alphanumeric()).filter(|m| !m.is_empty()).collect();
    const MOIS: [&[&str]; 12] = [&["jan"], &["feb", "fev"], &["mar"], &["apr", "avr"], &["may", "mai"], &["jun", "juin"], &["jul", "juil"], &["aug", "aou"], &["sep"], &["oct"], &["nov"], &["dec"]];
    // Les trois premiers mots portent la date ; l'heure suit.
    let l = m.get(..3)?;
    let mois = l.iter().find_map(|x| MOIS.iter().position(|n| n.iter().any(|p| x.starts_with(p))))? + 1;
    let annee = l.iter().find_map(|x| x.parse::<u32>().ok().filter(|a| (2000..2100).contains(a)))?;
    let jour = l.iter().find_map(|x| x.parse::<u32>().ok().filter(|j| (1..=31).contains(j)))?;
    Some(format!("{annee}-{mois:02}-{jour:02}"))
}

/// Donne chaque conversation dès qu'elle est lue : un export de plusieurs centaines de Mo ne tient jamais entier en mémoire.
struct Chaque<'a>(&'a mut dyn FnMut(Value), u8);
impl<'de> DeserializeSeed<'de> for Chaque<'_> {
    type Value = ();
    fn deserialize<D: Deserializer<'de>>(self, d: D) -> Result<(), D::Error> { d.deserialize_any(self) }
}
impl<'de> Visitor<'de> for Chaque<'_> {
    type Value = ();
    fn expecting(&self, f: &mut std::fmt::Formatter) -> std::fmt::Result { f.write_str("un export") }
    fn visit_seq<A: SeqAccess<'de>>(self, mut s: A) -> Result<(), A::Error> { while let Some(v) = s.next_element::<Value>()? { (self.0)(v); } Ok(()) }
    fn visit_map<A: MapAccess<'de>>(self, mut m: A) -> Result<(), A::Error> {
        let mut reste = Map::new();
        while let Some(k) = m.next_key::<String>()? {
            if k == "conversations" && self.1 < 2 { m.next_value_seed(Chaque(self.0, self.1 + 1))?; }
            else if reste.len() < 200 { reste.insert(k, m.next_value()?); } else { m.next_value::<IgnoredAny>()?; }
        }
        if !reste.is_empty() { (self.0)(Value::Object(reste)); }
        Ok(())
    }
    fn visit_unit<E>(self) -> Result<(), E> { Ok(()) }
    fn visit_bool<E>(self, _: bool) -> Result<(), E> { Ok(()) }
    fn visit_i64<E>(self, _: i64) -> Result<(), E> { Ok(()) }
    fn visit_u64<E>(self, _: u64) -> Result<(), E> { Ok(()) }
    fn visit_f64<E>(self, _: f64) -> Result<(), E> { Ok(()) }
    fn visit_str<E>(self, _: &str) -> Result<(), E> { Ok(()) }
}

// ---------- Les fichiers ----------

/// Ce nom, dans une archive, peut-il porter des conversations ?
fn utile(n: &str) -> bool {
    let n = simplifier(n).replace('\\', "/");
    let court = n.rsplit('/').next().unwrap_or("");
    let gemini = n.contains("gemini") && (court.contains("activit") || court.contains("gemini"));
    if court.ends_with(".html") { return gemini && court.contains("activit"); }
    court.ends_with(".json") && (gemini || nom_json(court) || court == "projects.json" || court == "memories.json" || n.split('/').rev().nth(1).is_some_and(|d| d == "projects" || d == "memories"))
}
/// `conversations.json`, `conversations-000.json`, « conversations (1).json », `prod-grok-backend.json`.
fn nom_json(court: &str) -> bool {
    let suite = |p: &str| court.strip_prefix(p).and_then(|r| r.strip_suffix(".json")).is_some_and(|r| r.chars().all(|c| c.is_ascii_digit() || " -_()".contains(c)));
    suite("conversations") || suite("prod-grok-backend")
}
/// Un fichier seul, d'après son nom : rien n'est ouvert.
pub(super) fn nom_d_export(nom: &str) -> bool {
    let n = simplifier(nom);
    nom_json(&n) || ["myactivity", "my activity", "monactivite", "mon activite"].iter().any(|p| n.starts_with(p)) && (n.ends_with(".json") || n.ends_with(".html"))
}
/// Cette liste de fichiers ressemble-t-elle à un export ? Un `conversations.json` tout seul pourrait venir de n'importe où : il lui faut un compagnon.
pub(super) fn ressemble<'a>(noms: impl Iterator<Item = &'a str>) -> bool {
    const COMPAGNONS: &[&str] = &["users.json", "user.json", "projects.json", "memories.json", "chat.html", "index.html", "message_feedback.json", "shared_conversations.json", "export_manifest.json", "manifest.json"];
    let (mut conv, mut ami) = (false, false);
    for n in noms {
        let n = simplifier(n).replace('\\', "/");
        let court = n.rsplit('/').next().unwrap_or("");
        if court.starts_with("prod-grok-backend") && court.ends_with(".json") || n.contains("gemini") && utile(&n) { return true; }
        conv |= nom_json(court);
        ami |= COMPAGNONS.contains(&court) || court.starts_with("conversations-");
    }
    conv && ami
}
pub(super) fn noms<R: Read + Seek>(z: &zip::ZipArchive<R>) -> Vec<String> { z.file_names().filter_map(|n| n.ok().map(|n| n.to_string())).take(FICHIERS).collect() }

/// Tout ce qu'un fichier contient. `None` : ce n'est pas un export.
pub(super) fn lire(f: std::fs::File, html: bool) -> Option<Vec<Conversation>> {
    let mut f = f;
    let (mut r, mut debut) = (Recolte::default(), [0u8; 2]);
    let zip = f.read_exact(&mut debut).is_ok() && &debut == b"PK";
    f.rewind().ok()?;
    if zip {
        let mut z = zip::ZipArchive::new(f).ok()?;
        let mut reste = EN_TOUT;
        for n in noms(&z).into_iter().filter(|n| utile(n)).take(LUS) {
            let Ok(x) = z.by_name(&n) else { continue };
            let mut x = x.take(PAR_FICHIER.min(reste));
            let _ = if n.to_lowercase().ends_with(".html") { let mut t = Vec::new(); let _ = (&mut x).take(PAGE).read_to_end(&mut t); r.html(&String::from_utf8_lossy(&t)); Ok(()) } else { r.json(&mut x) };
            reste = reste.saturating_sub(PAR_FICHIER.min(reste) - x.limit());
            if reste == 0 { break; }
        }
    } else if html { let mut t = Vec::new(); f.take(PAGE).read_to_end(&mut t).ok()?; r.html(&String::from_utf8_lossy(&t)); }
    else { let _ = r.json(f.take(PAR_FICHIER)); }
    Some(r.finir()).filter(|l| !l.is_empty())
}

#[cfg(test)]
pub(super) mod tests {
    use super::*;
    use serde_json::json;
    /// Une conversation démesurée arrête la lecture ; ce qui la précède est gardé.
    #[test]
    fn un_export_piege_ne_remplit_pas_la_memoire() {
        let bonne = json!({ "uuid": "1", "name": "Serre", "created_at": "2026-01-02T00:00:00Z", "chat_messages": [{ "sender": "human", "text": "Quelle serre ?" }, { "sender": "assistant", "text": "Une petite serre." }] }).to_string();
        let long = (UNE + (8 << 20)) / 2;
        let r = format!("[{bonne},[").into_bytes();
        let f = std::io::Cursor::new(r).chain(std::io::repeat(b' ').take(long * 2)).chain(std::io::Cursor::new(b"0]]".to_vec()));
        let mut l = Recolte::default();
        assert!(l.json(f).is_err());
        assert_eq!(l.finir().len(), 1);
    }
    fn lu(v: Value) -> Vec<Conversation> { let mut r = Recolte::default(); r.json(v.to_string().as_bytes()).unwrap(); r.finir() }
    pub fn chatgpt(id: &str, titre: &str, question: &str, reponse: &str) -> Value {
        json!({ "id": id, "title": titre, "create_time": 1772618400.5, "current_node": "d", "mapping": {
            "a": { "id": "a", "parent": null, "children": ["b"], "message": null },
            "b": { "id": "b", "parent": "a", "children": ["c", "d2"], "message": { "author": { "role": "user" }, "recipient": "all", "content": { "content_type": "text", "parts": [question] } } },
            "d2": { "id": "d2", "parent": "b", "children": [], "message": { "author": { "role": "assistant" }, "recipient": "all", "content": { "content_type": "text", "parts": ["ancienne branche"] } } },
            "c": { "id": "c", "parent": "b", "children": ["d"], "message": { "author": { "role": "assistant" }, "recipient": "python", "content": { "content_type": "code", "text": "print(1)" } } },
            "d": { "id": "d", "parent": "c", "children": [], "message": { "author": { "role": "assistant" }, "recipient": "all", "content": { "content_type": "multimodal_text", "parts": [{ "content_type": "image_asset_pointer" }, reponse] } } } } })
    }
    #[test]
    fn claude() {
        let c = lu(json!([{ "uuid": "1", "name": "Potager", "created_at": "2026-03-04T10:00:00Z", "chat_messages": [{ "sender": "human", "text": "Salut" }, { "sender": "assistant", "text": "", "content": [{ "type": "text", "text": "Bonjour" }, { "type": "tool_use" }] }] }, { "uuid": "2", "chat_messages": [] }]));
        assert_eq!((c.len(), c[0].jour.as_str(), c[0].texte.as_str(), c[0].id.as_str()), (1, "2026-03-04", "Kayd : Salut\n\nClaude : Bonjour", "claude-1"));
        let p = lu(json!([{ "uuid": "p", "name": "Serre", "description": "", "prompt_template": "Sois bref", "docs": [{ "filename": "plan.md", "content": "Deux rangs" }], "created_at": "2026-01-02T00:00:00Z" }]));
        assert_eq!((p[0].titre.as_str(), p[0].texte.as_str()), ("Projet Serre", "Sois bref\n\nplan.md\nDeux rangs"));
        assert_eq!(lu(json!([{ "conversations_memory": "Aime les tomates", "project_memories": { "x": "Serre en bois" }, "account_uuid": "u" }]))[0].texte, "Aime les tomates\n\nSerre en bois");
    }
    #[test]
    fn chatgpt_suit_la_branche_affichee() {
        let c = lu(json!([chatgpt("7", "Pain", "Quelle farine ?", "De la T65.")]));
        assert_eq!((c[0].texte.as_str(), c[0].jour.as_str(), c[0].source.as_str()), ("Kayd : Quelle farine ?\n\nChatGPT : De la T65.", "2026-03-04", "ChatGPT"));
        // Un arbre piégé, qui tourne en rond, et un autre sans dernier message.
        let mut v = chatgpt("8", "", "Q", "R");
        v["mapping"]["a"]["parent"] = json!("d");
        v.as_object_mut().unwrap().remove("current_node");
        v["mapping"]["d"]["message"]["create_time"] = json!(5.0);
        assert_eq!((lu(json!([v]))[0].texte.as_str(), lu(json!([v]))[0].titre.as_str()), ("Kayd : Q\n\nChatGPT : R", "Conversation"));
    }
    #[test]
    fn gemini_en_json_et_en_html() {
        let g = lu(json!([{ "header": "Gemini Apps", "title": "Prompted Combien font 2 et 2", "time": "2026-03-04T10:00:00Z", "safeHtmlItem": [{ "html": "<p>4</p>" }] }, { "header": "YouTube", "title": "Watched" }]));
        assert_eq!((g.len(), g[0].texte.as_str()), (1, "Kayd : Combien font 2 et 2\n\nGemini : 4"));
        let case = |t: &str, q: &str, d: &str| format!("<div class=\"outer-cell mdl-cell\"><div class=\"mdl-grid\"><div class=\"header-cell\"><p>{t}<br></p></div><div class=\"content-cell mdl-cell--6-col mdl-typography--body-1\">{q}<br>{d}<br><p>Bien &amp; bon</p><ul><li>un</li></ul></div><div class=\"content-cell mdl-typography--text-right\"></div><div class=\"content-cell\"><b>Products:</b><br>&emsp;Gemini Apps</div></div></div>");
        let mut r = Recolte::default();
        r.html(&format!("<html><body>{}{}{}</body></html>", case("Gemini Apps", "Prompted\u{a0}Et 3 et 3 ?", "Dec 3, 2025, 5:12:33\u{202f}PM CET"), case("Applications Gemini", "Encore", "4 juil. 2025, 17:12:33 CEST"), case("YouTube", "Watched x", "Dec 3, 2025, 5:12:33 PM CET")));
        let l = r.finir();
        assert_eq!(l.iter().map(|c| (c.jour.as_str(), c.texte.as_str())).collect::<Vec<_>>(), [("2025-07-04", "Kayd : Encore\n\nGemini : Bien & bon\nun"), ("2025-12-03", "Kayd : Et 3 et 3 ?\n\nGemini : Bien & bon\nun")]);
    }
    #[test]
    fn grok_de_plusieurs_facons() {
        let date = json!({ "$date": { "$numberLong": "1772618400000" } });
        let a = lu(json!({ "conversations": [{ "conversation": { "id": "g1", "title": "Serre", "create_time": date }, "responses": [{ "response": { "sender": "human", "message": "Quel bois ?" } }, { "response": { "sender": "ASSISTANT", "message": "Du mélèze." } }] }], "projects": [], "tasks": [] }));
        assert_eq!((a[0].id.as_str(), a[0].jour.as_str(), a[0].texte.as_str()), ("grok-g1", "2026-03-04", "Kayd : Quel bois ?\n\nGrok : Du mélèze."));
        let b = json!([{ "title": "Sans numéro", "created_at": "2026-03-04T00:00:00Z", "responses": [{ "sender": "user", "message": "Q" }, { "sender": "grok", "text": "R" }] }]);
        assert_eq!((lu(b.clone())[0].texte.as_str(), lu(b.clone())[0].id == lu(b)[0].id), ("Kayd : Q\n\nGrok : R", true));
    }
    #[test]
    fn reconnait_un_export_a_ses_noms() {
        for l in [&["conversations.json", "users.json"][..], &["x/conversations-000.json", "x/index.html"], &["Takeout/Mon activité/Applications Gemini/MonActivité.html"], &["Takeout/My Activity/Gemini Apps/MyActivity.json"], &["ttl/30d/export_data/u/prod-grok-backend.json"]] { assert!(ressemble(l.iter().copied()), "{l:?}"); }
        for l in [&["photo.jpg"][..], &["conversations.json"], &["index.html", "package.json"], &["Takeout/Gemini/gemini_gems_data.html"], &["src/conversations.json.bak", "users.json"]] { assert!(!ressemble(l.iter().copied()), "{l:?}"); }
        for n in ["conversations.json", "conversations (2).json", "conversations-012.json", "prod-grok-backend.json", "MonActivité.html"] { assert!(nom_d_export(n), "{n}"); }
        for n in ["package.json", "conversations privées.json", "notes.json", "monactivite.exe"] { assert!(!nom_d_export(n), "{n}"); }
    }
}
