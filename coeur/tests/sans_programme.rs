//! Le PATH est changé pour tout ce fichier d'essai : un faux yt-dlp, et pas de FFmpeg au début.
#![cfg(unix)]

use coeur::ollama::Ollama;
use coeur::{analyse, documents, Coeur};
use mains::{Dossiers, Mains};
use std::io::{Read, Write};
use std::os::unix::fs::PermissionsExt;
use std::sync::Arc;

/// Une petite IA qui recopie tout.
fn fausse_ia() -> Ollama {
    let l = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    let a = format!("http://{}", l.local_addr().unwrap());
    std::thread::spawn(move || for s in l.incoming() {
        let mut s = s.unwrap();
        std::thread::spawn(move || {
            let (mut b, mut t) = (Vec::new(), vec![0u8; 1 << 16]);
            let (tete, corps) = loop {
                let n = s.read(&mut t).unwrap_or(0);
                if n == 0 { return; }
                b.extend_from_slice(&t[..n]);
                let Some(i) = b.windows(4).position(|w| w == b"\r\n\r\n") else { continue };
                let tete = String::from_utf8_lossy(&b[..i]).to_lowercase();
                let long = tete.lines().find_map(|l| l.strip_prefix("content-length: ").map(|n| n.parse::<usize>().unwrap())).unwrap_or(0);
                if b.len() >= i + 4 + long { break (tete, b[i + 4..].to_vec()); }
            };
            let r = if tete.starts_with("get /api/tags") { r#"{"models":[{"name":"essai:1b","size":1}]}"#.to_string() } else if tete.starts_with("get") { r#"{"version":"0"}"#.into() } else {
                let q: serde_json::Value = serde_json::from_slice(&corps).unwrap();
                let texte = q["messages"].as_array().unwrap().last().unwrap()["content"].as_str().unwrap().to_string();
                format!("{}\n", serde_json::json!({ "message": { "content": serde_json::json!({ "texte": texte, "resume": "Une vidéo." }).to_string() }, "done": true }))
            };
            let _ = write!(s, "HTTP/1.1 200 OK\r\nConnection: close\r\nContent-Length: {}\r\n\r\n{r}", r.len());
        });
    });
    Ollama::a_l_adresse(&a)
}

#[tokio::test(flavor = "multi_thread")]
async fn ce_qui_manque_se_dit_et_une_video_sans_sous_titres_s_ecoute() {
    let d = tempfile::tempdir().unwrap();
    let (bin, r) = (d.path().join("bin"), d.path().display().to_string());
    std::fs::create_dir_all(&bin).unwrap();
    let ancien = std::env::var("PATH").unwrap();
    std::env::set_var("PATH", &bin);
    let c = Coeur::ouvrir(Arc::new(Mains::ouvrir(Dossiers { racine: d.path().join("donnees") })), fausse_ia());
    c.modeles.ajouter("ollama:essai:1b", 1, false).unwrap();
    for b in ["memoire", "documents"] { c.briques.regler(b, true).unwrap(); }
    c.brancher_oreille(std::sync::Arc::new(|f, _, _| { assert!(f.extension().unwrap() == "m4a"); Ok("[02:14] Le four monte à 950 degrés.\n\n".into()) }));
    let j = c.mains.arret.jeton();
    let lu = |e: &str| documents::liste(&c).into_iter().find(|x| x.empreinte == e).unwrap();

    // Sans FFmpeg : la vidéo attend, la raison est dite, et elle ne tourne pas en boucle.
    let f = d.path().join("a.mp4");
    std::fs::write(&f, b"\0\0\0\x18ftypmp42 essai").unwrap();
    let v = documents::recevoir(&c, &f, None).unwrap();
    assert!(c.traiter_document(&j, &|_, _, _| {}).await.unwrap().is_err());
    assert_eq!((lu(&v.empreinte).etat.as_str(), lu(&v.empreinte).manque.as_str()), ("en attente", "ffmpeg"));
    assert!(c.prochain(true).await.is_none());

    // Sans yt-dlp, pareil.
    let y = documents::recevoir_video(&c, "https://youtu.be/abcDEF12_-3?si=espion", "Titre: de la <playlist>").unwrap();
    assert_eq!((y.empreinte.as_str(), y.lien.as_str(), y.nom.as_str()), ("yt-abcDEF12_-3", "https://www.youtube.com/watch?v=abcDEF12_-3", "Titre de la playlist"));
    assert!(documents::recevoir_video(&c, "https://exemple.fr/watch?v=abcDEF12_-3", "").is_err());
    assert!(c.traiter_document(&j, &|_, _, _| {}).await.unwrap().is_err());
    assert_eq!(lu(&y.empreinte).manque, "ytdlp");

    // yt-dlp arrive ; la vidéo n'a pas de sous-titres : son son est pris, et écouté ici.
    std::fs::write(bin.join("yt-dlp"), format!("#!/bin/sh\necho \"$@\" >> '{r}/demandes'\nfor a in \"$@\"; do [ \"$avant\" = -o ] && o=\"$a\"; [ \"$avant2\" = --print-to-file ] && i=\"$a\"; avant2=\"$avant\"; avant=\"$a\"; done\n/bin/cat '{r}/infos' > \"$i\"\ncase \"$*\" in *--skip-download*) [ -f '{r}/vtt' ] && /bin/cat '{r}/vtt' > \"${{o%/*}}/V.fr.vtt\";; *) echo son > \"${{o%/*}}/V.m4a\";; esac\nexit 0\n")).unwrap();
    std::fs::set_permissions(bin.join("yt-dlp"), std::fs::Permissions::from_mode(0o755)).unwrap();
    let infos = |duree: u32, vue: &str| std::fs::write(format!("{r}/infos"), serde_json::json!({ "title": "Cuire / la terre", "channel": "Atelier", "duration": duree, "availability": vue }).to_string()).unwrap();
    infos(300, "public");
    let fini = c.traiter_document(&j, &|_, _, _| {}).await.unwrap().unwrap();
    assert_eq!((fini.empreinte.as_str(), fini.etat.as_str(), fini.nom.as_str(), fini.public), ("yt-abcDEF12_-3", "fini", "Cuire la terre", true));
    let x = analyse::lire(&c, "yt-abcDEF12_-3").unwrap();
    assert_eq!((x.contenu.as_str(), x.source.as_str(), x.genre.as_str(), x.public), ("[02:14] Le four monte à 950 degrés.", "https://www.youtube.com/watch?v=abcDEF12_-3", "video", true));
    assert!(x.original.is_file() && !std::fs::read_to_string(format!("{r}/demandes")).unwrap().contains("espion"));
    assert!(documents::recevoir_video(&c, "https://youtu.be/abcDEF12_-3", "").unwrap_err().0.contains("Déjà reçu"));

    // Longue, sans sous-titres, non répertoriée : pour la nuit, et jamais tenue pour publique.
    infos(3600, "unlisted");
    documents::recevoir_video(&c, "https://youtu.be/bbbbbbbbbbb", "").unwrap();
    assert_eq!(c.traiter_document(&j, &|_, _, _| {}).await.unwrap().unwrap().etat, "en attente");
    assert!(lu("yt-bbbbbbbbbbb").nuit && c.prochain(false).await.is_none());
    assert_eq!(c.traiter_suivant(true, &j, &|_, _, _| {}).await.unwrap().unwrap().etat, "fini");
    assert!(!analyse::lire(&c, "yt-bbbbbbbbbbb").unwrap().public);

    // Avec des sous-titres, même longue : tout de suite.
    std::fs::write(format!("{r}/vtt"), "WEBVTT\n\n00:00:05.000 --> 00:00:09.000\nBonjour à tous\n").unwrap();
    documents::recevoir_video(&c, "https://youtu.be/ccccccccccc", "").unwrap();
    assert_eq!(c.traiter_document(&j, &|_, _, _| {}).await.unwrap().unwrap().etat, "fini");
    assert_eq!(analyse::lire(&c, "yt-ccccccccccc").unwrap().contenu, "[00:05] Bonjour à tous");

    // FFmpeg est installé : la vidéo repart d'elle-même. Celle-ci est abîmée : trois essais espacés, puis Kayd décide.
    std::env::set_var("PATH", format!("{}:{ancien}", bin.display()));
    if !mains::media::present() { return; }
    assert!(c.traiter_document(&j, &|_, _, _| {}).await.unwrap().is_err());
    let x = lu(&v.empreinte);
    assert!(x.manque.is_empty() && x.essais == 2 && x.apres > chrono::Local::now().timestamp_millis() && x.raison.contains("abîmée"), "{x:?}");
    assert!(c.prochain(true).await.is_none());
    documents::reessayer(&c, &v.empreinte).unwrap();
    assert!(c.prochain(true).await.is_some());
}
