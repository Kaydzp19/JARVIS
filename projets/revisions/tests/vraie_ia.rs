//! Avec une vraie IA locale (Ollama), sur un cours inventé. À lancer à la main.

use coeur::{ollama::Ollama, Coeur};
use mains::{Dossiers, Mains};
use revisions::{Ordre, Reglages, Revisions};
use std::sync::Arc;
use std::time::Instant;

const COURS: &str = "## Le façonnage\nLe façonnage est l'action de donner une forme à l'argile. On distingue trois techniques : le colombin, la plaque et le tour.\nLe colombin est un boudin d'argile que l'on enroule pour monter une paroi. La barbotine est une argile liquide qui sert de colle entre deux pièces.\nExemple : un vase de 24 cm demande 8 colombins de 3 cm de haut.\n\n## Le séchage\nLe retrait est la perte de taille de l'argile qui sèche. Pour le grès, il vaut 8 %. Une pièce de 50 cm perd donc 4 cm.\nUne pièce qui sèche trop vite se fend. Il faut la couvrir pendant 5 jours.\n\n## La cuisson\nLa première cuisson, appelée biscuit, monte à 980 degrés pendant 8 heures. La seconde cuisson, avec l'émail, monte à 1250 degrés.\nLe four à bois de référence de l'atelier a été construit en 1962 par Hélène Marsac.\nAttention : le biscuit reste poreux, alors que le grès émaillé est étanche.";

#[tokio::test(flavor = "multi_thread")]
#[ignore = "demande Ollama"]
async fn un_cours_devient_une_seance_corrigee() {
    let d = tempfile::tempdir().unwrap();
    let m = Arc::new(Mains::ouvrir(Dossiers { racine: d.path().into() }));
    for x in ["Arts/Poterie", "Arts/Astronomie", "Arts/Dépôt"] { std::fs::create_dir_all(m.coffre().join(x)).unwrap(); }
    let c = Arc::new(Coeur::ouvrir(m.clone(), Ollama::default()));
    c.modeles.ajouter(&format!("ollama:{}", std::env::var("MODELE").unwrap_or("qwen3.5:4b".into())), 1, false).unwrap();
    for b in ["memoire", "revisions", "sante", "trading"] { c.briques.regler(b, true).unwrap(); }
    let r = Revisions::ouvrir(c.clone());
    r.ordre(Ordre::Regler { reglages: Reglages { actif: true, dossier: "Arts".into(), ..Default::default() } }).unwrap();
    std::fs::write(d.path().join("Atelier 3.txt"), COURS).unwrap();
    coeur::documents::recevoir(&c, &d.path().join("Atelier 3.txt"), Some("Révisions".into())).unwrap();
    let (j, t) = (m.arret.jeton(), Instant::now());
    let suivi = |a: &str, b: usize, n: usize| eprintln!("  {:>4} s  {a} {b}/{n}", t.elapsed().as_secs());
    c.traiter_document(&j, &suivi).await.unwrap().unwrap();
    assert_eq!(r.traiter(&j, &|| true, &suivi).await.unwrap(), 1, "{}", r.vue());
    let v = r.vue();
    let ch = v["chapitres"][0]["chemin"].as_str().unwrap().to_string();
    let note = m.note_lire(&ch).unwrap();
    eprintln!("=== {ch} ({} s)\n{note}\n", t.elapsed().as_secs());
    assert!(ch.starts_with("Arts/Poterie/") && note.contains("1250") && note.contains("1962"));
    let s = r.preparer(&ch, &j, &suivi).await.unwrap();
    eprintln!("=== séance ({} s)\n{}\n", t.elapsed().as_secs(), serde_json::to_string_pretty(&s).unwrap());
    assert!(s.quiz.len() >= 5 && s.exercices.len() >= 3 && (s.exercices.iter().map(|e| e.points).sum::<f32>() - 20.0).abs() < 0.01);
    for (nom, copie) in [("bonne", s.exercices.iter().enumerate().map(|(i, e)| format!("Exercice {}\n{}\n", i + 1, e.corrige)).collect::<String>()), ("mauvaise", "Exercice 1\nJe pense que l'argile se cuit au soleil et que rien ne rétrécit.".to_string())] {
        let k = revisions::seance::corriger(&c, &s, &copie, &j, &suivi).await.unwrap();
        eprintln!("=== copie {nom} ({} s) : {}/20, confiance {}\n{:#?}", t.elapsed().as_secs(), k.note, k.confiance, k.exercices);
        if nom == "bonne" { assert!(k.note >= 13.0) } else { assert!(k.note <= 5.0) }
    }
    for q in ["À quelle température monte la cuisson de l'émail ?", "Qui a gagné la course de vélo ?"] { eprintln!("=== {q}\n{}", r.questionner(q, None, &j).await.unwrap()); }
}

#[tokio::test(flavor = "multi_thread")]
#[ignore = "demande Ollama"]
async fn les_chapitres_se_relient() {
    let d = tempfile::tempdir().unwrap();
    let m = Arc::new(Mains::ouvrir(Dossiers { racine: d.path().into() }));
    let c = Coeur::ouvrir(m.clone(), Ollama::default());
    c.modeles.ajouter(&format!("ollama:{}", std::env::var("MODELE").unwrap_or("qwen3.5:4b".into())), 1, false).unwrap();
    for b in ["memoire", "revisions", "sante", "trading"] { c.briques.regler(b, true).unwrap(); }
    let autres = [("Les pourcentages", "Une baisse de 8 % se calcule en multipliant par 0,92. Le retrait d'une matière s'exprime en pourcentage de la taille de départ."), ("Les étoiles", "Une étoile géante rouge a épuisé son hydrogène. Elle devient très grande et sa surface se refroidit.")].map(|(a, b)| (a.to_string(), b.to_string()));
    let r = revisions::reviseur::relier(&c, "Le séchage", "Le retrait est la perte de taille de l'argile qui sèche. Pour le grès, il vaut 8 %. Une pièce qui sèche trop vite se fend.", &autres, &m.arret.jeton()).await.unwrap();
    eprintln!("{r:#?}");
    assert!(r.len() == 1 && r[0].0 == "Les pourcentages");
}
