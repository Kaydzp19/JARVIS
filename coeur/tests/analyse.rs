//! L'analyseur face à une fausse IA locale : elle répond selon la question, et ment exprès de temps en temps.

use coeur::analyse::{self, Fiche};
use coeur::ollama::Ollama;
use coeur::Coeur;
use mains::{Dossiers, Mains};
use serde_json::{json, Value};
use std::sync::{Arc, Mutex};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;

type Repond = Box<dyn Fn(&Value) -> String + Send + Sync>;
/// Le texte de la question, et le nombre d'images jointes.
fn dit(q: &Value) -> String { q["messages"].as_array().into_iter().flatten().filter_map(|m| m["content"].as_str()).collect::<Vec<_>>().join("\n") }
fn images(q: &Value) -> usize { q["messages"].as_array().into_iter().flatten().filter_map(|m| m["images"].as_array()).map(Vec::len).sum() }

async fn fausse_ia(repond: Repond) -> (Ollama, Arc<Mutex<Vec<Value>>>) {
    let l = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let adresse = format!("http://{}", l.local_addr().unwrap());
    let (recu, repond) = (Arc::new(Mutex::new(Vec::new())), Arc::new(repond));
    let r2 = recu.clone();
    tokio::spawn(async move {
        loop {
            let (mut s, _) = l.accept().await.unwrap();
            let (recu, repond) = (r2.clone(), repond.clone());
            tokio::spawn(async move {
                let mut b = Vec::new();
                let mut t = vec![0u8; 1 << 20];
                loop {
                    let n = s.read(&mut t).await.unwrap_or(0);
                    if n == 0 { return; }
                    b.extend_from_slice(&t[..n]);
                    let Some(i) = b.windows(4).position(|w| w == b"\r\n\r\n") else { continue };
                    let tete = String::from_utf8_lossy(&b[..i]).to_lowercase();
                    let long = tete.lines().find_map(|l| l.strip_prefix("content-length: ").map(|n| n.parse::<usize>().unwrap())).unwrap_or(0);
                    if b.len() < i + 4 + long { continue; }
                    let _ = s.write_all(b"HTTP/1.1 200 OK\r\nConnection: close\r\n\r\n").await;
                    if tete.starts_with("get /api/tags") { let _ = s.write_all(br#"{"models":[{"name":"essai:1b","size":1}]}"#).await; return; }
                    if tete.starts_with("get /api/version") { let _ = s.write_all(br#"{"version":"0.0"}"#).await; return; }
                    let q: Value = serde_json::from_slice(&b[i + 4..i + 4 + long]).unwrap();
                    let r = repond(&q);
                    recu.lock().unwrap().push(q);
                    let _ = s.write_all(format!("{}\n", json!({ "message": { "content": r }, "done": true, "eval_count": 4 })).as_bytes()).await;
                    return;
                }
            });
        }
    });
    (Ollama::a_l_adresse(&adresse), recu)
}
fn coeur(o: Ollama, vision: bool) -> (tempfile::TempDir, Arc<Coeur>) {
    let d = tempfile::tempdir().unwrap();
    let c = Coeur::ouvrir(Arc::new(Mains::ouvrir(Dossiers { racine: d.path().join("donnees") })), o);
    c.modeles.ajouter("ollama:essai:1b", 1, vision).unwrap();
    for b in ["memoire", "documents"] { c.briques.regler(b, true).unwrap(); }
    (d, Arc::new(c))
}
fn textes(l: &[analyse::Point]) -> Vec<(&str, &str)> { l.iter().map(|p| (p.texte.as_str(), p.endroit.as_str())).collect() }

#[tokio::test(flavor = "multi_thread")]
async fn une_fiche_verifiee_par_le_code() {
    let (o, recu) = fausse_ia(Box::new(|q| {
        let t = dit(q);
        if t.contains("Quelles notes") { return json!({ "liens": [{ "numero": 1, "pourquoi": "Même imprimeur." }, { "numero": 9, "pourquoi": "N'existe pas." }] }).to_string(); }
        if t.contains("résumés des parties") { return json!({ "resume": "Un devis de 500 boîtes. Il coûte 9999 euros." }).to_string(); }
        if t.contains("Page 2") { return json!({ "resume": "Un acompte de 30 % est demandé.", "idees": [{ "texte": "L'imprimeur demande un acompte de 30 %.", "ou": "Page 1" }], "chiffres": [{ "texte": "Acompte : 30 %", "ou": "Page 2" }, { "texte": "Remise : 45 %", "ou": "Page 2" }], "noms": [], "dates": [{ "texte": "12 mars 2026", "ou": "Page 2" }, { "texte": "14 juillet", "ou": "" }], "taches": [{ "texte": "Payer l'acompte avant le 12 mars.", "ou": "Page 2" }] }).to_string(); }
        json!({ "resume": "Devis pour 500 boîtes.", "idees": [{ "texte": "Le devis porte sur 500 boîtes en carton.", "ou": "Page 7" }, { "texte": "Gustave veut 800 boîtes.", "ou": "Page 1" }], "chiffres": [{ "texte": "500 boîtes", "ou": "Page 1" }], "noms": [{ "texte": "Rosalie Martin", "ou": "Page 1" }, { "texte": "Gustave Eiffel", "ou": "Page 1" }], "dates": [], "taches": [] }).to_string()
    })).await;
    let (_d, c) = coeur(o, false);
    std::fs::create_dir_all(c.mains.coffre().join("Boîtes")).unwrap();
    std::fs::write(c.mains.coffre().join("Boîtes/Imprimeur.md"), "Devis imprimeur : boîtes en carton, acompte à prévoir.").unwrap();
    c.memoire.actualiser().unwrap();
    let contenu = format!("### Page 1\nDevis de Rosalie Martin : 500 boîtes en carton, ⚠[tour | four] compris.\n{}\n### Page 2\nUn acompte de 30 % est à payer avant le 12 mars 2026.", "Le carton est solide. ".repeat(290));
    let base = Fiche { id: "essai".into(), genre: "fichier".into(), titre: "Devis imprimeur boîtes".into(), public: false, ..Default::default() };
    let f = c.ficher(base, &contenu, &c.mains.arret.jeton()).await.unwrap();
    assert_eq!(textes(&f.idees), [("Le devis porte sur 500 boîtes en carton.", "p. 1"), ("L'imprimeur demande un acompte de 30 %.", "p. 2")], "l'endroit faux est corrigé");
    assert_eq!(textes(&f.chiffres), [("500 boîtes", "p. 1"), ("Acompte : 30 %", "p. 2")]);
    assert_eq!((textes(&f.noms), textes(&f.dates)), (vec![("Rosalie Martin", "p. 1")], vec![("12 mars 2026", "p. 2")]));
    assert_eq!(textes(&f.taches), [("Payer l'acompte avant le 12 mars.", "p. 2")]);
    assert_eq!(f.resume, "Un devis de 500 boîtes.", "la phrase au chiffre inventé est retirée");
    assert!(f.doutes.iter().any(|p| p.texte.contains("four") && p.endroit == "p. 1") && f.doutes.iter().any(|p| p.texte.contains("Gustave") && p.texte.contains("800")), "{:?}", f.doutes);
    assert_eq!(f.liens.iter().map(|l| l.note.as_str()).collect::<Vec<_>>(), ["Boîtes/Imprimeur.md"]);
    assert_eq!((f.par.as_str(), f.public, f.contenu.contains("### Page 2")), ("sur ce PC", false, true));
    assert!(dit(&recu.lock().unwrap()[1]).contains("(suite de p. 1)"), "l'IA sait où commence chaque morceau");
    analyse::garder(&c, &f).unwrap();
    assert_eq!((analyse::lire(&c, "essai").unwrap(), analyse::liste(&c, 9)[0].contenu.as_str()), (f, ""));
}

#[tokio::test(flavor = "multi_thread")]
async fn sans_ia_la_fiche_attend() {
    let (_d, c) = coeur(Ollama::a_l_adresse("http://127.0.0.1:9"), false);
    assert!(c.ficher(Fiche { id: "a".into(), ..Default::default() }, "Un texte.", &c.mains.arret.jeton()).await.is_err());
}
