//! Absent, utilisé, jeu : la carte rendue pendant un jeu, tout qui reprend après, et le tour du PC libre qui reprend où il s'est arrêté.
//! La fausse IA tient le compte de ses modèles chargés, et ne les lâche qu'une fois ses réponses finies ou abandonnées, comme Ollama.

use coeur::nuit::{Carnet, FINIE, INTERROMPU};
use coeur::ollama::{Ollama, Partage, Question, FOND};
use coeur::*;
use mains::{presence::Etat, profils::Profil, Dossiers, Mains};
use serde_json::{json, Value};
use std::collections::BTreeSet;
use std::sync::atomic::{AtomicUsize, Ordering::SeqCst};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tokio::io::{AsyncReadExt, AsyncWriteExt};

#[derive(Default)]
struct Faux { charges: Mutex<BTreeSet<String>>, occupe: AtomicUsize, partir: Mutex<BTreeSet<String>>, recu: Mutex<Vec<(String, Value)>>, pause_ms: AtomicUsize, mots: AtomicUsize }
impl Faux {
    fn ranger(&self) { if self.occupe.load(SeqCst) == 0 { for m in std::mem::take(&mut *self.partir.lock().unwrap()) { self.charges.lock().unwrap().remove(&m); } } }
    fn charges(&self) -> Vec<String> { self.charges.lock().unwrap().iter().cloned().collect() }
    fn chats(&self) -> usize { self.recu.lock().unwrap().iter().filter(|x| x.0 == "/api/chat").count() }
    /// Une réponse qui respecte la forme demandée, assez juste pour que le code la garde.
    fn contenu(q: &Value) -> String {
        let p = &q["format"]["properties"];
        let texte = q["messages"][1]["content"].as_str().unwrap_or("");
        let a = |c: &str| p.get(c).is_some();
        if a("resume") && a("themes") { json!({ "resume": texte.lines().last().unwrap_or(""), "themes": ["essai"] }).to_string() }
        else if a("meme_objet") { json!({ "objet_1": "a", "objet_2": "b", "meme_objet": false, "faits": [] }).to_string() }
        else if a("premier_pas") { static N: AtomicUsize = AtomicUsize::new(0); json!({ "titre": format!("Idée {}", N.fetch_add(1, SeqCst)), "idee": "Rapprocher les deux.", "premier_pas": "Relire.", "sources": [1, 2] }).to_string() }
        else if a("critique") { json!({ "critique": "bien", "note": 7 }).to_string() }
        else if a("lignes") { json!({ "lignes": [] }).to_string() }
        else if q["format"].is_object() { "{}".into() }
        else { "Voilà la réponse.".into() }
    }
}
async fn faux() -> (Ollama, Arc<Faux>) {
    let l = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let adresse = format!("http://{}", l.local_addr().unwrap());
    let f = Arc::new(Faux::default());
    let f2 = f.clone();
    tokio::spawn(async move { loop {
        let (mut s, _) = l.accept().await.unwrap();
        let f = f2.clone();
        tokio::spawn(async move {
            let mut b = Vec::new();
            let (chemin, corps) = loop {
                let mut t = [0u8; 65536];
                let n = s.read(&mut t).await.unwrap_or(0);
                if n == 0 { return; }
                b.extend_from_slice(&t[..n]);
                let texte = String::from_utf8_lossy(&b).into_owned();
                let Some((tete, corps)) = texte.split_once("\r\n\r\n") else { continue };
                let long = tete.to_lowercase().lines().find_map(|l| l.strip_prefix("content-length: ").map(|n| n.parse::<usize>().unwrap())).unwrap_or(0);
                if corps.len() >= long { break (tete.split(' ').nth(1).unwrap().to_string(), serde_json::from_str::<Value>(corps).unwrap_or_default()); }
            };
            let _ = s.write_all(b"HTTP/1.1 200 OK\r\nConnection: close\r\n\r\n").await;
            let m = corps["model"].as_str().unwrap_or("").to_string();
            let zero = corps["keep_alive"] == 0;
            f.recu.lock().unwrap().push((chemin.clone(), corps.clone()));
            let r = match chemin.as_str() {
                "/api/tags" => json!({ "models": [{ "name": "essai:1b", "size": 1 }, { "name": "embeddinggemma:300m", "size": 1 }] }).to_string(),
                "/api/version" => json!({ "version": "9.9.9" }).to_string(),
                "/api/ps" => json!({ "models": f.charges().iter().map(|n| json!({ "name": n, "size": 1, "size_vram": 1, "context_length": 0 })).collect::<Vec<_>>() }).to_string(),
                "/api/generate" => { if zero { f.partir.lock().unwrap().insert(m); f.ranger(); } else { f.charges.lock().unwrap().insert(m); } json!({ "done": true }).to_string() }
                // Comme le vrai : il charge le modèle avant même de regarder s'il y a un texte.
                "/api/embed" => { if !zero { f.charges.lock().unwrap().insert(m); } json!({ "embeddings": corps["input"].as_array().into_iter().flatten().map(|t| { let n = t.as_str().unwrap_or("").len() as f32; [1.0, 0.2 + n / 9000.0, 0.1] }).collect::<Vec<_>>() }).to_string() }
                "/api/chat" => {
                    f.charges.lock().unwrap().insert(m.clone());
                    f.occupe.fetch_add(1, SeqCst);
                    let mut ok = true;
                    for i in 0..=f.mots.load(SeqCst) {
                        tokio::time::sleep(Duration::from_millis(f.pause_ms.load(SeqCst) as u64)).await;
                        let t = if i < f.mots.load(SeqCst) { " ".into() } else { Faux::contenu(&corps) };
                        if s.write_all(format!("{}\n", json!({ "message": { "content": t }, "done": false })).as_bytes()).await.is_err() { ok = false; break; }
                    }
                    f.occupe.fetch_sub(1, SeqCst);
                    if zero { f.partir.lock().unwrap().insert(m); }
                    f.ranger();
                    if !ok { return; }
                    json!({ "message": { "content": "" }, "done": true, "eval_count": 3, "eval_duration": 1000000 }).to_string()
                }
                _ => "{}".into(),
            };
            let _ = s.write_all(r.as_bytes()).await;
        });
    } });
    (Ollama::a_l_adresse(&adresse), f)
}
async fn pret() -> (tempfile::TempDir, Arc<Coeur>, Arc<Faux>) {
    let (o, f) = faux().await;
    let d = tempfile::tempdir().unwrap();
    let c = Coeur::ouvrir(Arc::new(Mains::ouvrir(Dossiers { racine: d.path().into() })), o);
    c.modeles.ajouter("ollama:essai:1b", 1, false).unwrap();
    c.modeles.ajouter("ollama:embeddinggemma:300m", 1, false).unwrap();
    for b in ["memoire", "nuit"] { c.briques.regler(b, true).unwrap(); }
    c.mains.presence.simuler(Some(Etat::Utilise));
    (d, Arc::new(c), f)
}
async fn demander(c: &Coeur, texte: &str, insister: bool) -> Vec<Evenement> {
    let l = Mutex::new(Vec::new());
    let d = Demande { messages: vec![Message { kayd: true, texte: texte.into(), ..Default::default() }], insister, ..Default::default() };
    c.repondre(&d, &|e| l.lock().unwrap().push(e)).await;
    l.into_inner().unwrap()
}
fn dit(l: &[Evenement]) -> String { l.iter().filter_map(|e| if let Evenement::Morceau { texte } = e { Some(texte.as_str()) } else { None }).collect() }
async fn jouer(c: &Coeur, oui: bool) -> Option<String> { c.mains.presence.simuler(Some(if oui { Etat::Jeu } else { Etat::Utilise })); c.suivre_presence().await }

#[tokio::test(flavor = "multi_thread")]
async fn un_jeu_rend_la_carte_puis_tout_reprend() {
    let (_d, c, f) = pret().await;
    f.pause_ms.store(30, SeqCst);
    assert!(dit(&demander(&c, "Raconte-moi une histoire de phare", false).await).contains("Voilà"));
    let j = c.mains.arret.jeton();
    c.ollama.vecteurs("embeddinggemma:300m", &["un".into()], &j).await.unwrap();
    assert_eq!(f.charges(), ["embeddinggemma:300m", "essai:1b"]);
    // Un travail d'arrière-plan est au milieu d'une longue réponse quand le jeu commence.
    f.mots.store(200, SeqCst);
    let (c2, j2) = (c.clone(), j.clone());
    let fond = tokio::spawn(FOND.scope(true, async move {
        let m = [json!({ "role": "user", "content": "un long travail" })];
        c2.ollama.discuter(Question { modele: "essai:1b", messages: &m, outils: &[], contexte: 2048, temperature: 0.0, format: None }, &j2, |_| {}).await
    }));
    tokio::time::sleep(Duration::from_millis(300)).await;
    let t = Instant::now();
    assert_eq!(jouer(&c, true).await, None, "tout est parti");
    assert!(t.elapsed() < Duration::from_secs(3) && f.charges().is_empty(), "{:?} {:?}", t.elapsed(), f.charges());
    assert!(!fond.is_finished(), "il attend la fin du jeu, sans échouer");
    f.mots.store(0, SeqCst);

    // Pendant le jeu : le code répond, l'IA dit pourquoi elle ne répond pas, tout de suite.
    let n = f.chats();
    assert!(dit(&demander(&c, "12 * 12", false).await).contains("144"));
    let t = Instant::now();
    let l = demander(&c, "Pourquoi le ciel est bleu ?", false).await;
    assert!(matches!(l.last(), Some(Evenement::EnJeu { message }) if message.starts_with("Tu joues")) && t.elapsed() < Duration::from_millis(500), "{l:?}");
    assert_eq!((f.chats(), f.charges().len()), (n, 0), "rien n'est chargé");
    // Il insiste : une réponse, et la carte est rendue aussitôt.
    assert!(dit(&demander(&c, "Pourquoi le ciel est bleu ?", true).await).contains("Voilà"));
    assert_eq!(f.recu.lock().unwrap().iter().rev().find(|x| x.0 == "/api/chat").unwrap().1["keep_alive"], 0);
    assert!(f.charges().is_empty());

    // Fin du jeu : le travail reprend, et le modèle de la conversation est déjà là.
    jouer(&c, false).await;
    assert!(f.charges().contains(&"essai:1b".to_string()));
    assert!(tokio::time::timeout(Duration::from_secs(5), fond).await.unwrap().unwrap().unwrap().texte.contains("Voilà"));
    assert!(dit(&demander(&c, "Et pourquoi la mer est salée ?", false).await).contains("Voilà"));
}

/// Un jeu ouvert puis refermé aussitôt : le déchargement en route ne retire pas le modèle remis en place.
#[tokio::test(flavor = "multi_thread")]
async fn un_jeu_tres_court() {
    let (_d, c, f) = pret().await;
    demander(&c, "Raconte-moi une histoire de phare", false).await;
    f.occupe.store(1, SeqCst); // une autre réponse, d'un autre programme, retient le modèle
    let c2 = c.clone();
    let debut = tokio::spawn(async move { jouer(&c2, true).await });
    tokio::time::sleep(Duration::from_millis(400)).await;
    let t = Instant::now();
    jouer(&c, false).await;
    assert!(t.elapsed() < Duration::from_secs(2), "la fin du jeu n'attend pas : {:?}", t.elapsed());
    debut.await.unwrap();
    f.occupe.store(0, SeqCst);
    assert!(f.charges().contains(&"essai:1b".to_string()) && !c.ollama.en_pause());
}

#[tokio::test(flavor = "multi_thread")]
async fn forcer_a_la_main() {
    let (_d, c, f) = pret().await;
    // Mixte : Kayd partage la carte, l'IA répond même pendant un jeu.
    c.mains.presence.suivre(Profil::Mixte);
    jouer(&c, true).await;
    assert!(matches!(c.ollama.partage(), Partage::Part { .. }));
    assert!(dit(&demander(&c, "Pourquoi le ciel est bleu ?", false).await).contains("Voilà"));
    // Jeu : en pause même quand aucun jeu n'est reconnu.
    c.mains.presence.simuler(None);
    c.mains.presence.suivre(Profil::Jeu);
    c.suivre_presence().await;
    assert!(c.ollama.en_pause() && f.charges().is_empty());
    // La limite de temps d'un agent ne tourne pas pendant ce temps-là.
    let r = c.ollama.limite(Duration::from_millis(1100), async { tokio::time::sleep(Duration::from_millis(2500)).await; 7 }).await;
    assert_eq!(r, Some(7));
    c.ollama.partager(Partage::Tout);
    assert_eq!(c.ollama.limite(Duration::from_millis(300), std::future::pending::<()>()).await, None);
}

/// Le tour du PC libre, coupé partout où il peut l'être : rien n'est refait, rien n'est oublié.
#[tokio::test(flavor = "multi_thread")]
async fn le_tour_reprend_ou_il_s_est_arrete() {
    let (d, c, f) = pret().await;
    assert!(!c.tour_du(), "sans aucune note, il n'y a rien à faire");
    let notes = c.mains.coffre();
    std::fs::create_dir_all(&notes).unwrap();
    for (n, t) in [("Phare", "Le phare du port mesure trente mètres."), ("Voilier", "Le voilier rouge part à huit heures."), ("Marée", "La marée haute est à midi au port."), ("Filet", "Le filet du pêcheur sèche sur le quai.")] { std::fs::write(notes.join(format!("{n}.md")), t).unwrap(); }
    c.memoire.actualiser().unwrap();
    assert!(c.tour_du());
    let j = c.mains.arret.jeton();
    let carnet = Carnet::de(&c);
    let (mut morceaux, mut etapes) = (0, BTreeSet::new());
    // À chaque passage, Kayd revient après une seule question à l'IA.
    let b = loop {
        morceaux += 1;
        assert!(morceaux < 60, "il n'avance plus : {:?}", carnet.nuits());
        let (n, vues) = (f.chats(), Mutex::new(BTreeSet::new()));
        let b = c.nuit(&j, &|| f.chats() <= n, &|e, _, _| { vues.lock().unwrap().insert(e.to_string()); }).await;
        etapes.extend(vues.into_inner().unwrap());
        if b.etat == FINIE { break b; }
        assert_eq!(b.etat, INTERROMPU);
        assert!(c.tour_du(), "il reste à finir");
        // Le programme a pu être fermé entre-temps : rien n'est gardé seulement en mémoire.
        assert!(d.path().join("calme.json").is_file());
    };
    assert!(morceaux > 5, "{morceaux} morceaux");
    assert_eq!((b.etudiees, b.idees, carnet.idees().len(), carnet.nuits().len()), (4, 1, 1, 1), "une seule ligne, une seule idée : {b:?}");
    let compte = |cle: &str| f.recu.lock().unwrap().iter().filter(|x| x.0 == "/api/chat" && x.1["format"]["properties"].get(cle).is_some()).count();
    assert_eq!((compte("themes"), compte("premier_pas"), compte("critique")), (4, 5, 5), "chaque morceau est fait une fois");
    let paires = compte("meme_objet");
    assert!(paires > 0 && etapes.contains("Recherche de contradictions"), "les paires des notes étudiées avant la coupure sont comparées : {etapes:?}");
    // Fini pour aujourd'hui.
    assert!(!c.tour_du() && !c.a_etudier());
    // Une note arrive après : étudiée et comparée, sans rêver encore.
    std::fs::write(notes.join("Ancre.md"), "L'ancre pèse deux cents kilos.").unwrap();
    c.memoire.actualiser().unwrap();
    assert!(c.a_etudier() && !c.tour_du());
    assert_eq!(c.reflechir(&j, &|| true, &|_, _, _| {}).await.unwrap(), 1);
    assert!(compte("meme_objet") > paires && compte("premier_pas") == 5 && !c.a_etudier());
}

#[tokio::test(flavor = "multi_thread")]
async fn un_jeton_retire_n_est_pas_un_stop() {
    let (_d, c, _f) = pret().await;
    std::fs::create_dir_all(c.mains.coffre()).unwrap();
    std::fs::write(c.mains.coffre().join("Phare.md"), "Le phare du port.").unwrap();
    let (j, frein) = c.mains.arret.jeton().a_part();
    frein.store(true, SeqCst);
    assert_eq!(c.nuit(&j, &|| true, &|_, _, _| {}).await.etat, INTERROMPU);
    let j = c.mains.arret.jeton();
    let c2 = c.clone();
    assert_eq!(c.nuit(&j, &move || { c2.mains.stop(); true }, &|_, _, _| {}).await.etat, "arrêtée par STOP");
}
