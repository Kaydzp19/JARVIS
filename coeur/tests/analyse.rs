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
                    if ["post /api/show", "get /api/ps"].iter().any(|x| tete.starts_with(x)) { let _ = s.write_all(b"{}").await; return; }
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

fn fichier(n: &str) -> std::path::PathBuf { std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fichiers").join(n) }
/// Une IA docile : elle recopie, décrit les images, et fait une fiche avec la première phrase.
fn docile() -> Repond {
    Box::new(|q| {
        let t = dit(q);
        if images(q) > 0 { return if t.contains("Recopie exactement") { "Bon pour 72 tuiles".into() } else if t.contains("tirée d'une vidéo") { json!({ "texte": "Four à 950 degrés", "vu": "Un aplat de couleur." }).to_string() } else { json!({ "texte": "Bon pour 12 tuiles", "vu": "Un rond rouge relié à une cuve par une flèche bleue." }).to_string() }; }
        let dernier = q["messages"].as_array().unwrap().last().unwrap()["content"].as_str().unwrap().to_string();
        if t.contains("Tu mets au propre") { return json!({ "texte": dernier }).to_string(); }
        json!({ "resume": "Un essai.", "idees": [], "chiffres": [], "noms": [], "dates": [], "taches": [], "liens": [] }).to_string()
    })
}

#[tokio::test(flavor = "multi_thread")]
async fn chaque_fichier_devient_une_note_et_une_fiche() {
    use coeur::documents;
    let (o, recu) = fausse_ia(docile()).await;
    let (_d, c) = coeur(o, true);
    let j = c.mains.arret.jeton();
    for (n, genre, voulus) in [
        ("notice.docx", "fichier", &["### Page 1", "Visser le pied avant la plaque.", "Image : Un rond rouge relié à une cuve", "Écrit dans l'image : Bon pour 12 tuiles", "### Page 2", "12 Nm"][..]),
        ("atelier.pptx", "fichier", &["### Diapositive 2", "Image : Un rond rouge", "Notes de l'orateur : Montrer la porte du four"]),
        ("schema.pdf", "fichier", &["### Page 2", "Le circuit de la pompe", "Image : Un rond rouge relié à une cuve", "### Page 3"]),
        ("scan.pdf", "fichier", &["### Page 1", "Bon pour ⚠[12 | 72] tuiles", "Ce qu'on voit : Un rond rouge"]),
        ("budget.xlsx", "fichier", &["### Feuille Budget", "| Bois \\| clous | 9,4 | 12/03/2026 | 18,8 |"]),
        ("photo.heic", "image", &["Bon pour ⚠[12 | 72] tuiles", "Ce qu'on voit :"]),
    ] {
        let r = documents::recevoir(&c, &fichier(n), None).unwrap();
        let fini = c.traiter_document(&j, &|_, _, _| {}).await.unwrap().unwrap();
        assert_eq!((fini.empreinte.as_str(), fini.etat.as_str()), (r.empreinte.as_str(), "fini"), "{n}");
        let f = analyse::lire(&c, &r.empreinte).unwrap();
        assert_eq!((f.genre.as_str(), f.resume.as_str(), f.public, f.par.as_str()), (genre, "Un essai.", false, "sur ce PC"), "{n}");
        // Chaque morceau attendu est là, et dans cet ordre.
        let mut ou = 0;
        for v in voulus { ou += f.contenu[ou..].find(v).unwrap_or_else(|| panic!("{n} : « {v} » manque dans\n{}", f.contenu)); }
        let note = c.mains.note_lire(&f.note).unwrap();
        assert!(Some(&f.note) == fini.note.as_ref() && note.contains("\n# Contrôle\n") && note.contains("\n# Fiche\nUn essai.") && note.contains("\n# Transcription complète\n"), "{note}");
        assert!(f.original.is_file() && fini.doutes == f.contenu.matches("⚠[").count() && f.doutes.len() == fini.doutes, "{n} {:?}", f.doutes);
    }
    assert!(c.traiter_document(&j, &|_, _, _| {}).await.is_none());
    // Tout est parti vers l'IA de ce PC, et les images sont neuves : sans la position notée par le téléphone.
    use base64::Engine;
    for q in recu.lock().unwrap().iter().filter(|q| images(q) > 0) { let o = base64::engine::general_purpose::STANDARD.decode(q["messages"][0]["images"][0].as_str().unwrap()).unwrap(); assert!(o.starts_with(&[0xff, 0xd8]) && !o.windows(4).any(|w| w == b"Exif")); }
}

#[tokio::test(flavor = "multi_thread")]
async fn sans_ia_qui_voit_les_photos_attendent() {
    use coeur::documents;
    let (o, _) = fausse_ia(docile()).await;
    let (_d, c) = coeur(o, false);
    let j = c.mains.arret.jeton();
    let r = documents::recevoir(&c, &fichier("photo.jpg"), None).unwrap();
    assert!(c.traiter_document(&j, &|_, _, _| {}).await.unwrap().is_err());
    let lu = || documents::liste(&c).into_iter().find(|x| x.empreinte == r.empreinte).unwrap();
    assert_eq!((lu().etat.as_str(), lu().manque.as_str(), lu().raison.contains("lit les images")), ("en attente", "images", true));
    assert!(c.prochain(true).await.is_none(), "elle ne revient pas en boucle");
    // Un document qui a aussi du texte n'attend pas : ce qui manque est dit.
    let d = documents::recevoir(&c, &fichier("notice.docx"), None).unwrap();
    assert_eq!(c.traiter_document(&j, &|_, _, _| {}).await.unwrap().unwrap().etat, "fini");
    let f = analyse::lire(&c, &d.empreinte).unwrap();
    assert!(f.doutes.iter().any(|p| p.texte.contains("n'a pas été lue") && p.endroit == "p. 1"), "{:?}", f.doutes);
    // Un modèle qui voit arrive : la photo repart toute seule.
    c.modeles.ajouter("ollama:essai:1b", 1, true).unwrap();
    assert_eq!(c.traiter_document(&j, &|_, _, _| {}).await.unwrap().unwrap().etat, "fini");
    // Relire le document : ses images, cette fois.
    documents::reessayer(&c, &d.empreinte).unwrap();
    assert_eq!(c.traiter_document(&j, &|_, _, _| {}).await.unwrap().unwrap().etat, "fini");
    assert!(analyse::lire(&c, &d.empreinte).unwrap().contenu.contains("Image : Un rond rouge"));
}

/// Une vraie petite vidéo fabriquée par FFmpeg : trois couleurs et un son.
fn video(f: &std::path::Path, secondes: u32) -> bool {
    let t = secondes / 3;
    let plans = ["red", "blue", "white"].iter().enumerate().map(|(i, x)| format!("color=c={x}:s=160x90:d={t}:r=2[p{i}]")).collect::<Vec<_>>().join(";");
    std::process::Command::new("ffmpeg").args(["-v", "error", "-nostdin", "-f", "lavfi", "-i", &format!("{plans};[p0][p1][p2]concat=n=3:v=1"), "-f", "lavfi", "-i", &format!("sine=300:d={secondes}:r=8000"), "-shortest", "-pix_fmt", "yuv420p", "-y"]).arg(f).status().is_ok_and(|s| s.success())
}
#[tokio::test(flavor = "multi_thread")]
async fn une_video_est_ecoutee_et_regardee() {
    use coeur::documents;
    if !mains::media::present() { println!("FFmpeg n'est pas là : essai passé."); return; }
    let (o, _) = fausse_ia(docile()).await;
    let (d, c) = coeur(o, true);
    c.brancher_oreille(std::sync::Arc::new(|f, _, _| {
        assert!(std::fs::read(f).unwrap().starts_with(b"RIFF"), "l'oreille reçoit un wav");
        Ok("[00:01] On allume le four.\n\n[00:07] On attend une heure.\n\n".into())
    }));
    let j = c.mains.arret.jeton();
    let f = d.path().join("Cuisson.mp4");
    assert!(video(&f, 9));
    let r = documents::recevoir(&c, &f, None).unwrap();
    assert_eq!(c.traiter_document(&j, &|_, _, _| {}).await.unwrap().unwrap().etat, "fini");
    let x = analyse::lire(&c, &r.empreinte).unwrap();
    assert_eq!(x.contenu, "[00:00] Image : Un aplat de couleur. À l'écran : Four à 950 degrés\n\n[00:01] On allume le four.\n\n[00:03] Image : Un aplat de couleur.\n\n[00:06] Image : Un aplat de couleur.\n\n[00:07] On attend une heure.");
    assert_eq!((x.genre.as_str(), x.public), ("video", false));
    assert!(std::fs::read_dir(c.mains.dossiers().travail()).unwrap().next().is_none(), "rien ne reste du travail");

    // Seize minutes : pour la nuit, sauf si Kayd dit « Maintenant ».
    let f = d.path().join("Longue.mkv");
    assert!(video(&f, 960));
    let r = documents::recevoir(&c, &f, None).unwrap();
    assert_eq!(c.traiter_document(&j, &|_, _, _| {}).await.unwrap().unwrap().etat, "en attente");
    let lu = || documents::liste(&c).into_iter().find(|x| x.empreinte == r.empreinte).unwrap();
    assert!(lu().nuit && lu().raison.is_empty() && (955..=965).contains(&lu().secondes), "{:?}", lu());
    assert!(c.prochain(false).await.is_none() && c.prochain(true).await.is_some());
    documents::maintenant(&c, &r.empreinte).unwrap();
    assert_eq!(c.traiter_document(&j, &|_, _, _| {}).await.unwrap().unwrap().etat, "fini");
    let t = analyse::lire(&c, &r.empreinte).unwrap().contenu;
    assert!(t.contains("[05:20] Image") && t.contains("[10:40] Image") && t.matches("Image :").count() == 3, "un plan fixe n'est regardé qu'une fois : {t}");
}

#[tokio::test(flavor = "multi_thread")]
async fn les_notes_ont_aussi_leur_fiche() {
    let (o, recu) = fausse_ia(docile()).await;
    let (_d, c) = coeur(o, false);
    let j = c.mains.arret.jeton();
    let ecrire = |n: &str, t: &str| { let p = c.mains.coffre().join(n); std::fs::create_dir_all(p.parent().unwrap()).unwrap(); std::fs::write(p, t).unwrap(); };
    let longue = "## Cuisson\nLe four monte à 950 degrés. ".to_string() + &"On surveille la flamme. ".repeat(30);
    ecrire("Four.md", &longue); ecrire("Courte.md", "Acheter du sable."); ecrire("JARVIS/Idées/Rêve.md", &longue);
    assert_eq!(c.ficher_les_notes(40, &j, &|| true, &|_, _, _| {}).await.unwrap(), 1);
    let f = analyse::lire(&c, &analyse::notes::id("Four.md")).unwrap();
    assert_eq!((f.genre.as_str(), f.note.as_str(), f.titre.as_str()), ("note", "Four.md", "Four"));
    assert_eq!(std::fs::read_to_string(c.mains.coffre().join("Four.md")).unwrap(), longue, "la note n'est pas touchée");
    let n = recu.lock().unwrap().len();
    assert_eq!((c.ficher_les_notes(40, &j, &|| true, &|_, _, _| {}).await.unwrap(), recu.lock().unwrap().len()), (0, n), "rien n'a changé : l'IA n'est pas dérangée");
    ecrire("Four.md", &(longue + "Ouvrir sous 90 degrés."));
    assert_eq!(c.ficher_les_notes(40, &j, &|| true, &|_, _, _| {}).await.unwrap(), 1);
    std::fs::remove_file(c.mains.coffre().join("Four.md")).unwrap();
    c.ficher_les_notes(40, &j, &|| true, &|_, _, _| {}).await.unwrap();
    assert!(analyse::lire(&c, &analyse::notes::id("Four.md")).is_none());
}
