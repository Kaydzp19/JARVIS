//! Les captures des notes, lues par une fausse IA locale.

use coeur::memoire::projets::Portee;
use coeur::{ollama::Ollama, Coeur};
use mains::{Dossiers, Mains};
use std::io::{Read, Write};
use std::sync::{Arc, Mutex};

/// Répond toujours la même chose, comme Ollama. `None` : il coupe la ligne.
fn faux_ollama(reponse: Arc<Mutex<Option<String>>>) -> (Ollama, Arc<Mutex<Vec<String>>>) {
    let l = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    let (adresse, recu) = (format!("http://{}", l.local_addr().unwrap()), Arc::new(Mutex::new(Vec::new())));
    let r2 = recu.clone();
    std::thread::spawn(move || for s in l.incoming() {
        let (mut s, mut b, mut t) = (s.unwrap(), Vec::new(), [0u8; 65536]);
        let corps = loop {
            let n = s.read(&mut t).unwrap_or(0);
            if n == 0 { break String::new(); }
            b.extend_from_slice(&t[..n]);
            let x = String::from_utf8_lossy(&b).into_owned();
            let Some((tete, corps)) = x.split_once("\r\n\r\n") else { continue };
            let long = tete.to_lowercase().lines().find_map(|l| l.strip_prefix("content-length: ").map(|n| n.parse::<usize>().unwrap())).unwrap_or(0);
            if corps.len() >= long { break if tete.starts_with("GET /api/tags") { "tags".into() } else if tete.starts_with("POST /api/show") || tete.starts_with("GET /api/ps") { "rien".into() } else { corps.to_string() }; }
        };
        if corps == "tags" { let _ = s.write_all(b"HTTP/1.1 200 OK\r\nConnection: close\r\n\r\n{\"models\":[{\"name\":\"yeux:1b\",\"size\":1}]}"); continue; }
        if corps == "rien" { let _ = s.write_all(b"HTTP/1.1 200 OK\r\nConnection: close\r\n\r\n{}"); continue; }
        let Some(r) = reponse.lock().unwrap().clone() else { continue };
        r2.lock().unwrap().push(corps);
        let _ = s.write_all(format!("HTTP/1.1 200 OK\r\nConnection: close\r\n\r\n{}\n", serde_json::json!({ "message": { "content": r }, "done": true })).as_bytes());
    });
    (Ollama::a_l_adresse(&adresse), recu)
}
fn png(c: u8) -> Vec<u8> {
    let mut s = std::io::Cursor::new(Vec::new());
    image::DynamicImage::ImageRgb8(image::RgbImage::from_pixel(8, 8, image::Rgb([c, 0, 0]))).write_to(&mut s, image::ImageFormat::Png).unwrap();
    s.into_inner()
}

#[tokio::test(flavor = "multi_thread")]
async fn une_capture_se_cherche_par_son_texte() {
    let d = tempfile::Builder::new().prefix("essai-images-").tempdir_in(std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" }).unwrap()).unwrap();
    let v = d.path().join("Coffre");
    std::fs::create_dir_all(v.join("Images")).unwrap();
    std::fs::create_dir_all(d.path().join("donnees")).unwrap();
    std::fs::write(v.join("Ferme.md"), "Vu ce matin :\n![[capture.png|300]]").unwrap();
    std::fs::write(v.join("Autre.md"), "![](Images/capture.png) ![[cassée.png]]").unwrap();
    std::fs::write(v.join("Images/capture.png"), png(1)).unwrap();
    std::fs::write(v.join("Images/cassée.png"), b"\x89PNG\r\n\x1a\nabc").unwrap();
    std::fs::write(v.join("Images/seule.png"), png(9)).unwrap();
    let m = Arc::new(Mains::ouvrir(Dossiers { racine: d.path().join("donnees") }));
    m.coffre_choisir(Some(v.clone())).unwrap();
    let dit = Arc::new(Mutex::new(None));
    let (o, recu) = faux_ollama(dit.clone());
    let c = Coeur::ouvrir(m.clone(), o);
    c.memoire.actualiser().unwrap();
    let j = m.arret.jeton();
    let cherche = |q: &str| { let mut l: Vec<String> = c.memoire.chercher(q, None, &Portee::Tout).unwrap().iter().filter(|s| s.section.starts_with("Image : ")).map(|s| s.titre.clone()).collect(); l.sort(); l };

    // Aucun modèle qui voit, puis une IA muette : rien n'est marqué comme lu, on réessaiera.
    assert!(c.lire_images_des_notes(9, &j).await.is_err());
    c.modeles.ajouter("ollama:yeux:1b", 1, true).unwrap();
    assert!(c.lire_images_des_notes(9, &j).await.is_err());
    assert!(cherche("tracteur orange").is_empty());

    *dit.lock().unwrap() = Some("Texte : Tracteur orange, révision jeudi\nContenu : une affiche. Mot de passe : Zx9!kfjw2".into());
    assert_eq!(c.lire_images_des_notes(9, &j).await.unwrap(), 2);
    assert_eq!(cherche("tracteur orange"), ["Autre", "Ferme"], "les deux notes qui la montrent");
    assert!(c.memoire.fiches().unwrap().iter().all(|f| f.sensible), "un secret vu dans une image rend la note privée");
    assert_eq!(recu.lock().unwrap().len(), 1, "une image non citée ou cassée ne dérange pas l'IA");
    assert!(recu.lock().unwrap()[0].contains("\"images\":[\""));
    assert_eq!(std::fs::read_to_string(v.join("Ferme.md")).unwrap(), "Vu ce matin :\n![[capture.png|300]]", "la note ne change pas");

    // Une seule fois, même après un redémarrage ou un changement de place ; une image refaite est relue.
    std::fs::rename(v.join("Images/capture.png"), v.join("capture.png")).unwrap();
    std::fs::write(v.join("Autre.md"), "plus d'image").unwrap();
    let m = Arc::new(Mains::ouvrir(Dossiers { racine: d.path().join("donnees") }));
    drop(c);
    let c = Coeur::ouvrir(m, faux_ollama(dit.clone()).0);
    c.memoire.actualiser().unwrap();
    assert_eq!(c.lire_images_des_notes(9, &j).await.unwrap(), 1);
    assert_eq!(c.lire_images_des_notes(9, &j).await.unwrap(), 0);
    assert_eq!(recu.lock().unwrap().len(), 1);
    assert_eq!(c.memoire.chercher("tracteur orange", None, &Portee::Tout).unwrap()[0].titre, "Ferme");
    std::fs::write(v.join("capture.png"), png(200)).unwrap();
    *dit.lock().unwrap() = Some("Texte : Moissonneuse verte".into());
    std::thread::sleep(std::time::Duration::from_millis(3100));
    assert_eq!(c.lire_images_des_notes(9, &j).await.unwrap(), 1);
    assert_eq!(c.memoire.chercher("moissonneuse verte", None, &Portee::Tout).unwrap()[0].titre, "Ferme");
}
