//! Ce que JARVIS ajoute à l'attente, sans compter l'IA : le temps entre « Entrée » et la demande envoyée au modèle, et la taille de cette demande.
//! `cargo test --release -p coeur --test vitesse -- --ignored --nocapture` : le même essai tourne sur deux versions, et se compare.

use coeur::ollama::Ollama;
use coeur::*;
use mains::{Dossiers, Mains};
use std::sync::{Arc, Mutex};
use std::time::Instant;
use tokio::io::{AsyncReadExt, AsyncWriteExt};

/// Un faux Ollama instantané : note l'heure d'arrivée et la taille de chaque question.
async fn faux() -> (Ollama, Arc<Mutex<Vec<(Instant, usize)>>>) {
    let l = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let adresse = format!("http://{}", l.local_addr().unwrap());
    let vus = Arc::new(Mutex::new(Vec::new()));
    let v2 = vus.clone();
    tokio::spawn(async move { loop {
        let (mut s, _) = l.accept().await.unwrap();
        let vus = v2.clone();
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
                let r = if tete.starts_with("GET /api/tags") { r#"{"models":[{"name":"essai:1b","size":1,"capabilities":["completion"]}]}"# }
                    else if tete.starts_with("POST /api/chat") { vus.lock().unwrap().push((Instant::now(), corps.len())); r#"{"message":{"content":"Voici."},"done":true,"eval_count":4,"eval_duration":100000000,"prompt_eval_count":9}"# } else { "{}" };
                let _ = s.write_all(format!("HTTP/1.1 200 OK\r\nConnection: close\r\n\r\n{r}\n").as_bytes()).await;
                return;
            }
        });
    } });
    (Ollama::a_l_adresse(&adresse), vus)
}

#[tokio::test(flavor = "multi_thread")]
#[ignore = "une mesure, pas un essai"]
async fn ce_que_jarvis_ajoute() {
    let (o, vus) = faux().await;
    let d = tempfile::tempdir().unwrap();
    std::fs::create_dir_all(d.path().join("notes")).unwrap();
    for i in 0..300 { std::fs::write(d.path().join(format!("notes/Note {i}.md")), format!("Le bac numéro {i} contient {} pièces de métal.\n\n{}", i * 7, "Une ligne ordinaire sur le rangement de l'atelier. ".repeat(30))).unwrap(); }
    let c = Coeur::ouvrir(Arc::new(Mains::ouvrir(Dossiers { racine: d.path().into() })), o);
    c.modeles.ajouter("ollama:essai:1b", 1, false).unwrap();
    for b in ["memoire", "appris", "documents", "nuit"] { c.briques.regler(b, true).unwrap(); }
    c.memoire.actualiser().unwrap();
    for n in ["Acheteur", "Comptable", "Guide"] { c.entreprise.agent_creer(n, "Divers", "Compare des objets et rend un tableau clair.").unwrap(); }
    let (mut ms, mut tailles) = (Vec::new(), Vec::new());
    for i in 0..60 {
        let q = Demande { messages: vec![Message { kayd: true, texte: format!("Explique en deux phrases pourquoi le nombre {i} plaît aux enfants"), ..Default::default() }], ..Default::default() };
        vus.lock().unwrap().clear();
        let t = Instant::now();
        c.repondre(&q, &|_| {}).await;
        let v = vus.lock().unwrap().clone();
        if i >= 10 { ms.push(v[0].0.duration_since(t).as_secs_f64() * 1000.0); tailles.push(v[0].1); }
    }
    ms.sort_by(f64::total_cmp);
    println!("MESURE avant la question au modèle : médiane {:.1} ms, pire {:.1} ms ; demande : {} octets", ms[ms.len() / 2], ms[ms.len() - 1], tailles[0]);
    assert!(ms[ms.len() / 2] < 300.0);
}
