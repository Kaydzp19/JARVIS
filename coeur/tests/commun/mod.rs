//! Une fausse IA locale qui répond selon ce qu'on lui demande.
#![allow(dead_code)]
use coeur::ollama::Ollama;
use coeur::*;
use mains::{Dossiers, Mains};
use serde_json::{json, Value};
use std::sync::{Arc, Mutex};
use tokio::io::{AsyncReadExt, AsyncWriteExt};

pub type Recu = Arc<Mutex<Vec<Value>>>;
/// `f` reçoit la question (le corps envoyé à /api/chat) et rend le texte de la réponse. Les vecteurs : un par mot connu.
pub async fn faux(f: impl Fn(&Value) -> String + Send + Sync + 'static) -> (Ollama, Recu) {
    let l = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let adresse = format!("http://{}", l.local_addr().unwrap());
    let recu: Recu = Arc::default();
    let (r2, f) = (recu.clone(), Arc::new(f));
    tokio::spawn(async move { loop {
        let (mut s, _) = l.accept().await.unwrap();
        let (recu, f) = (r2.clone(), f.clone());
        tokio::spawn(async move {
            let (mut b, mut t) = (Vec::new(), [0u8; 65536]);
            loop {
                let n = s.read(&mut t).await.unwrap_or(0);
                if n == 0 { return; }
                b.extend_from_slice(&t[..n]);
                let x = String::from_utf8_lossy(&b).into_owned();
                let Some((tete, corps)) = x.split_once("\r\n\r\n") else { continue };
                let long = tete.to_lowercase().lines().find_map(|l| l.strip_prefix("content-length: ").map(|n| n.parse::<usize>().unwrap())).unwrap_or(0);
                if corps.len() < long { continue; }
                let r = if tete.starts_with("GET /api/tags") { json!({ "models": [{ "name": "essai:1b", "size": 1, "capabilities": ["completion", "tools", "vision"] }, { "name": "juge:1b", "size": 1, "capabilities": ["completion"] }, { "name": "prof:1b", "size": 1, "capabilities": ["completion"] }, { "name": "jarvis-conversation-essai-1b:v1", "size": 1, "capabilities": ["completion"] }] }).to_string() }
                    else if tete.starts_with("POST /api/chat") {
                        let v: Value = serde_json::from_str(corps).unwrap();
                        let dit = f(&v);
                        recu.lock().unwrap().push(v);
                        let m = if dit.starts_with("{\"tool_calls\"") { let mut m: Value = serde_json::from_str(&dit).unwrap(); m["content"] = json!(""); m } else { json!({ "content": dit }) };
                        json!({ "message": m, "done": true, "eval_count": 4, "eval_duration": 100000000, "prompt_eval_count": 9 }).to_string()
                    } else if tete.starts_with("POST /api/embed") {
                        // Un sac de mots : deux textes qui partagent des mots se ressemblent.
                        let v: Value = serde_json::from_str(corps).unwrap();
                        let vecteur = |t: &str| { let mut x = vec![0.0f32; 256]; for m in t.to_lowercase().split(|c: char| !c.is_alphanumeric()).filter(|m| m.chars().count() > 3) { x[m.bytes().fold(7usize, |h, b| h.wrapping_mul(31).wrapping_add(b as usize)) % 256] += 1.0; } x };
                        json!({ "embeddings": v["input"].as_array().into_iter().flatten().map(|t| vecteur(t.as_str().unwrap_or(""))).collect::<Vec<_>>() }).to_string()
                    } else { "{}".into() };
                let _ = s.write_all(format!("HTTP/1.1 200 OK\r\nConnection: close\r\n\r\n{r}\n").as_bytes()).await;
                return;
            }
        });
    } });
    (Ollama::a_l_adresse(&adresse), recu)
}
pub fn coeur(o: Ollama, briques: &[&str]) -> (tempfile::TempDir, Arc<Coeur>) {
    let d = tempfile::tempdir().unwrap();
    let c = Coeur::ouvrir(Arc::new(Mains::ouvrir(Dossiers { racine: d.path().into() })), o);
    for (m, n) in [("ollama:essai:1b", 1), ("ollama:juge:1b", 1)] { c.modeles.ajouter(m, n, false).unwrap(); }
    c.modeles.changer(|x| { x.roles.conversation = "ollama:essai:1b".into(); x.roles.evaluateur = "ollama:juge:1b".into(); Ok(()) }).unwrap();
    for b in briques { c.briques.regler(b, true).unwrap(); }
    (d, Arc::new(c))
}
/// Tout ce que l'IA avait sous les yeux.
pub fn vu(v: &Value) -> String { v["messages"].as_array().unwrap().iter().map(|m| m["content"].as_str().unwrap_or("")).collect::<Vec<_>>().join("\n") }
pub fn question(v: &Value) -> String { v["messages"].as_array().unwrap().last().unwrap()["content"].as_str().unwrap_or("").into() }
/// L'équipe travaille jusqu'à ce qu'il n'y ait plus rien à faire.
pub async fn travailler(c: &Coeur) { let j = c.mains.arret.jeton(); while c.travailler(&j, |_, _| async { Ok("fait".into()) }, &|| {}).await.is_some() {} }
pub async fn dire(c: &Coeur, texte: &str, projet: &str) -> String {
    let l = Mutex::new(String::new());
    let d = Demande { messages: vec![Message { kayd: true, texte: texte.into(), ..Default::default() }], projet: projet.into(), ..Default::default() };
    c.repondre(&d, &|e| if let Evenement::Morceau { texte } | Evenement::Panne { message: texte } = e { l.lock().unwrap().push_str(&texte) }).await;
    l.into_inner().unwrap()
}
