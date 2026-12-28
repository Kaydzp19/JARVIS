//! La playlist, avec un faux yt-dlp posé dans le PATH : il note ce qu'on lui demande et répond ce qu'on veut.
#![cfg(unix)]

use monde::youtube::Youtube;
use std::os::unix::fs::PermissionsExt;
use std::sync::Arc;

#[test]
fn de_la_playlist_aux_sous_titres() {
    let d = tempfile::tempdir().unwrap();
    let (bin, p) = (d.path().join("bin"), |n: &str| d.path().join(n));
    std::fs::create_dir_all(&bin).unwrap();
    let r = d.path().display();
    // La réponse est dans un fichier ; un fichier « erreur » le fait échouer ; les sous-titres vont là où on lui dit.
    std::fs::write(bin.join("yt-dlp"), format!("#!/bin/sh\necho \"$@\" >> '{r}/demandes'\n[ -f '{r}/lent' ] && exec /bin/sleep 60\n[ -f '{r}/erreur' ] && {{ /bin/cat '{r}/erreur' >&2; exit 1; }}\nfor a in \"$@\"; do [ \"$avant\" = -o ] && o=\"$a\"; avant=\"$a\"; done\nif [ -n \"$o\" ]; then echo WEBVTT > \"${{o%/*}}/Titre A.fr.vtt\"; else /bin/cat '{r}/reponse'; fi\n")).unwrap();
    std::fs::set_permissions(bin.join("yt-dlp"), std::fs::Permissions::from_mode(0o755)).unwrap();
    std::env::set_var("PATH", &bin);
    let m = Arc::new(mains::Mains::ouvrir(mains::Dossiers { racine: p("donnees") }));
    std::fs::create_dir_all(p("donnees")).unwrap();
    let (y, j) = (Youtube::ouvrir(&m), m.arret.jeton());

    assert!(!y.du() && y.youtube_lire(&j).is_err() && !p("demandes").exists(), "sans lien, rien ne part");
    assert!(y.youtube_regler("https://exemple.fr/playlist?list=PLabcDEF12_-3").is_err());
    y.youtube_regler("https://youtube.com/playlist?list=PLabcDEF12_-3&si=espion").unwrap();
    assert!(y.du());
    let reponse = |l: &[(&str, &str)]| std::fs::write(p("reponse"), serde_json::json!({ "title": "À lire", "entries": l.iter().map(|(i, t)| serde_json::json!({ "id": i, "title": t, "channel": "Chaîne" })).collect::<Vec<_>>() }).to_string()).unwrap();
    reponse(&[("aaaaaaaaaaa", "A"), ("--exec=xxxx", "piège"), ("ccccccccccc", "[Private video]")]);
    let n = y.youtube_lire(&j).unwrap();
    assert_eq!((n.len(), n[0].titre.as_str(), n[0].chaine.as_str(), n[0].vue), (1, "A", "Chaîne", false));
    let dit = std::fs::read_to_string(p("demandes")).unwrap();
    assert!(dit.contains("--flat-playlist") && dit.contains("--ignore-config") && dit.trim().ends_with("-- https://www.youtube.com/playlist?list=PLabcDEF12_-3") && !dit.contains("espion"), "{dit}");

    // Une nouvelle arrive ; celle déjà vue le reste, même après une nouvelle ouverture.
    let l = y.youtube_prendre("aaaaaaaaaaa").unwrap();
    assert_eq!(l, ("https://youtu.be/aaaaaaaaaaa".to_string(), "A".to_string()));
    let f = mains::video::lire(&l.0, &p("travail"), &j).unwrap();
    assert!(f.sous_titres && f.fichier.ends_with("Titre A.vtt") && f.fichier.is_file());
    reponse(&[("aaaaaaaaaaa", "A"), ("bbbbbbbbbbb", "B")]);
    let y = Youtube::ouvrir(&m);
    assert_eq!(y.youtube_lire(&j).unwrap().iter().map(|v| v.titre.clone()).collect::<Vec<_>>(), ["B"]);
    let v = y.youtube_vue();
    assert_eq!((v["videos"][0]["titre"].as_str(), v["videos"][1]["vue"].as_bool(), v["nouvelles"].as_u64(), y.du()), (Some("B"), Some(true), Some(1), false));
    assert!(y.youtube_prendre("zzzzzzzzzzz").is_err());

    // Privée : rien n'est perdu, la raison se lit.
    std::fs::write(p("erreur"), "ERROR: [youtube:tab] The playlist does not exist.").unwrap();
    assert!(y.youtube_lire(&j).unwrap_err().0.contains("Non répertoriée"));
    assert_eq!((y.youtube_vue()["videos"].as_array().unwrap().len(), y.youtube_vue()["panne"].as_str().unwrap().is_empty()), (2, false));
    // STOP pendant la lecture.
    std::fs::write(p("lent"), "").unwrap();
    let a = m.arret.clone();
    let t = std::time::Instant::now();
    std::thread::spawn(move || { std::thread::sleep(std::time::Duration::from_millis(400)); a.stop(); });
    assert!(y.youtube_lire(&j).is_err() && t.elapsed().as_secs() < 5);
    y.youtube_regler("").unwrap();
    assert!(!y.regle() && y.youtube_vue()["videos"].as_array().unwrap().is_empty());
}
