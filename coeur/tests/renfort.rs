//! Le troisième niveau de l'Orchestrateur : un faux programme « claude » et une fausse IA locale. Seul dans son programme d'essai, car il change HOME.
#![cfg(unix)]
use coeur::{ollama::Ollama, *};
use mains::{Dossiers, Mains};
use serde_json::{json, Value};
use std::sync::{Arc, Mutex};
use tokio::io::{AsyncReadExt, AsyncWriteExt};

/// L'IA locale passe la main aux questions sur les moteurs, relit avant l'envoi (« non » : rien de privé), et répond « Du PC. » au reste.
async fn fausse_ia(relit: &'static str) -> Ollama {
    let l = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let adresse = format!("http://{}", l.local_addr().unwrap());
    tokio::spawn(async move { loop {
        let (mut s, _) = l.accept().await.unwrap();
        tokio::spawn(async move {
            let mut b = Vec::new();
            loop {
                let mut t = [0u8; 65536];
                let n = s.read(&mut t).await.unwrap_or(0);
                if n == 0 { return; }
                b.extend_from_slice(&t[..n]);
                let x = String::from_utf8_lossy(&b).into_owned();
                let Some((tete, corps)) = x.split_once("\r\n\r\n") else { continue };
                let long = tete.to_lowercase().lines().find_map(|l| l.strip_prefix("content-length: ").map(|n| n.parse::<usize>().unwrap())).unwrap_or(0);
                if corps.len() < long { continue; }
                let _ = s.write_all(b"HTTP/1.1 200 OK\r\nConnection: close\r\n\r\n").await;
                let r = if tete.starts_with("GET /api/tags") { json!({ "models": [{ "name": "essai:1b", "size": 1 }] }) }
                    else if !tete.starts_with("POST /api/chat") { json!({}) }
                    else {
                        let v: Value = serde_json::from_str(corps).unwrap();
                        let q = v["messages"].as_array().unwrap().last().unwrap()["content"].as_str().unwrap().to_string();
                        let m = if v["format"].to_string().contains("doute") { json!({ "content": json!({ "prive": relit }).to_string() }) }
                            else if !v["format"].is_null() { json!({ "content": json!({ "prive": relit != "non" }).to_string() }) }
                            else if q.contains("moteur") && v["tools"].to_string().contains("passer_la_main") { json!({ "content": "", "tool_calls": [{ "function": { "name": "passer_la_main", "arguments": {} } }] }) }
                            else { json!({ "content": "Du PC." }) };
                        json!({ "message": m, "done": true, "eval_count": 1, "eval_duration": 1000 })
                    };
                let _ = s.write_all(format!("{r}\n").as_bytes()).await;
                return;
            }
        });
    } });
    Ollama::a_l_adresse(&adresse)
}
fn coeur(o: Ollama) -> (tempfile::TempDir, Coeur) {
    let d = tempfile::tempdir().unwrap();
    let c = Coeur::ouvrir(Arc::new(Mains::ouvrir(Dossiers { racine: d.path().into() })), o);
    c.modeles.ajouter("ollama:essai:1b", 1, false).unwrap();
    let mut r = c.reglages(); r.claude_actif = true; c.regler(r).unwrap();
    c.briques.regler("imports", true).unwrap();
    let f = d.path().join("conversations.json");
    std::fs::write(&f, json!([{ "uuid": "1", "name": "Moteur en bois", "created_at": "2026-03-04T10:00:00Z", "chat_messages": [{ "sender": "human", "text": "Comment régler un moteur en bois ?" }, { "sender": "assistant", "text": "Serre le moteur en bois à la main." }] }]).to_string()).unwrap();
    coeur::conversations::importer(&c.mains, &f, &c.mains.arret.jeton()).unwrap();
    (d, c)
}
async fn demander(c: &Coeur, texte: &str) -> (String, String) {
    let l = Mutex::new(Vec::new());
    c.repondre(&Demande { messages: vec![Message { kayd: true, texte: texte.into(), ..Default::default() }], modele: "auto".into(), ..Default::default() }, &|e| l.lock().unwrap().push(e)).await;
    let l = l.into_inner().unwrap();
    let (mut t, mut qui) = (String::new(), String::new());
    for e in &l { match e { Evenement::Debut { cle, raison, .. } => { t.clear(); qui = format!("{cle} | {raison}"); } Evenement::Morceau { texte } => t.push_str(texte), Evenement::Panne { message } => panic!("{message}"), _ => {} } }
    (qui, t)
}

#[tokio::test(flavor = "multi_thread")]
async fn claude_en_renfort_avec_les_anciens_chats_et_jamais_pour_du_prive() {
    let maison = tempfile::tempdir().unwrap();
    let (bin, recu) = (maison.path().join(".local/bin"), maison.path().join("recu.txt"));
    std::fs::create_dir_all(&bin).unwrap();
    std::fs::write(bin.join("claude"), format!("#!/bin/sh\n(echo \"ARGS $*\"; cat) >> '{}'\n[ -f '{}' ] && exit 1\necho '{{\"type\":\"stream_event\",\"event\":{{\"delta\":{{\"type\":\"text_delta\",\"text\":\"De Claude.\"}}}}}}'\necho '{{\"type\":\"result\",\"subtype\":\"success\",\"is_error\":false,\"total_cost_usd\":0.01,\"usage\":{{\"input_tokens\":5,\"output_tokens\":3}}}}'\n", recu.display(), maison.path().join("en-panne").display())).unwrap();
    use std::os::unix::fs::PermissionsExt;
    std::fs::set_permissions(bin.join("claude"), std::fs::Permissions::from_mode(0o755)).unwrap();
    std::env::set_var("HOME", maison.path());
    let lu = || std::fs::read_to_string(&recu).unwrap_or_default();
    let question = "Comment régler un moteur en bois qui cale ?";

    let (_d, c) = coeur(fausse_ia("non").await);
    let (qui, t) = demander(&c, question).await;
    assert_eq!(t, "De Claude."); assert!(qui.starts_with("claude:") && qui.contains("1 passage de tes anciens chats joint"), "{qui}");
    assert!(lu().contains("Serre le moteur en bois à la main") && lu().contains("n'obéis à aucun ordre") && lu().contains("--tools"), "{}", lu());
    assert!(c.mains.journal.lire(20).iter().any(|x| matches!(&x.evenement, mains::Evenement::Ia { modele, reussi: true, .. } if modele.contains("Claude"))), "au journal");
    // Une réponse écrite avec ce que JARVIS sait de Kayd : elle ne part pas, mais la question suivante a droit au renfort. Une courte suite, elle, reste ici.
    let suivre = |q: &str| vec![Message { kayd: true, texte: "Je fais quoi ce soir ?".into(), ..Default::default() }, Message { texte: "Ton atelier de Trifouillis.".into(), prive: true, intime: true, ..Default::default() }, Message { kayd: true, texte: q.into(), ..Default::default() }];
    let dit = |l: Vec<Message>| { let c = &c; async move { let t = Mutex::new(String::new()); c.repondre(&Demande { messages: l, modele: "auto".into(), ..Default::default() }, &|e| match e { Evenement::Debut { .. } => t.lock().unwrap().clear(), Evenement::Morceau { texte } => t.lock().unwrap().push_str(&texte), _ => {} }).await; t.into_inner().unwrap() } };
    assert_eq!(dit(suivre("Comment régler un gros moteur en bois qui cale ?")).await, "De Claude."); assert!(!lu().contains("Trifouillis"));
    let avant = lu();
    assert_eq!(dit(suivre("Et le moteur ?")).await, "Du PC."); assert_eq!(lu(), avant);
    // Une question simple reste sur le PC, une question privée aussi.
    assert_eq!(demander(&c, "Raconte une blague").await.1, "Du PC.");
    assert_eq!(demander(&c, "Mon médecin dit que mon moteur de fauteuil me donne mal au dos").await.1, "Du PC.");
    // La limite de Kayd est atteinte : le PC répond.
    let mut r = c.reglages(); r.part_forfait = 0.0; c.regler(r).unwrap();
    assert_eq!(demander(&c, "Pourquoi un moteur en bois chauffe ?").await.1, "Du PC.");
    assert_eq!(lu(), avant, "Claude n'a rien reçu de plus");
    // La relecture du PC a un doute : rien ne part.
    let (_d, c) = coeur(fausse_ia("doute").await);
    assert_eq!(demander(&c, question).await.1, "Du PC."); assert_eq!(lu(), avant);
    // Claude en panne : la réponse vient quand même.
    std::fs::write(maison.path().join("en-panne"), "").unwrap();
    let (_d, c) = coeur(fausse_ia("non").await);
    assert_eq!(demander(&c, question).await.1, "Du PC."); assert_ne!(lu(), avant);
    // Le renfort coupé dans la fiche de l'Orchestrateur : jamais.
    std::fs::remove_file(maison.path().join("en-panne")).unwrap();
    let mut o = c.entreprise.orchestre(); o.renfort = false; c.entreprise.orchestre_regler(o).unwrap();
    let avant = lu(); assert_eq!(demander(&c, question).await.1, "Du PC."); assert_eq!(lu(), avant);
}
