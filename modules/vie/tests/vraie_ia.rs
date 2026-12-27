//! Avec une vraie IA locale : `cargo test -p vie --test vraie_ia -- --ignored --nocapture --test-threads=1`
use coeur::{ollama::Ollama, Coeur};
use std::sync::Arc;
use vie::Vie;

fn vie() -> (tempfile::TempDir, Vie, Arc<mains::Mains>) {
    let d = tempfile::tempdir().unwrap();
    let m = Arc::new(mains::Mains::ouvrir(mains::Dossiers { racine: d.path().join("donnees") }));
    let c = Coeur::ouvrir(m.clone(), Ollama::a_l_adresse("http://127.0.0.1:11434"));
    c.modeles.ajouter(&format!("ollama:{}", std::env::var("JARVIS_MODELES").unwrap_or("qwen3.5:4b".into())), 1, false).unwrap();
    for b in ["memoire", "revisions", "sante", "trading"] { c.briques.regler(b, true).unwrap(); }
    let v = Vie::ouvrir(Arc::new(c));
    (d, v, m)
}

#[tokio::test]
#[ignore = "demande Ollama"]
async fn un_objectif() {
    let (_d, v, m) = vie();
    let t = std::time::Instant::now();
    let r = ["Courir un 10 km sans m'arrêter", "Je cours 2 km, difficilement, une fois par semaine", "3 heures par semaine", "Dans 6 mois", "Je pars trop vite et j'abandonne"].map(String::from).to_vec();
    let id = v.objectif_proposer("Physique", r, &m.arret.jeton()).await.unwrap();
    let x = v.vue(false);
    let o = x["objectifs"].as_array().unwrap().iter().find(|o| o["id"] == id).unwrap().clone();
    println!("{} s\n{}", t.elapsed().as_secs(), serde_json::to_string_pretty(&o).unwrap());
    assert_eq!(o["valide"], false);
    assert!(o["jalons"].as_array().unwrap().len() >= 3 && !o["competences"].as_array().unwrap().is_empty());
}

#[tokio::test]
#[ignore = "demande Ollama"]
async fn une_pensee() {
    let (_d, v, m) = vie();
    let t = std::time::Instant::now();
    let r = v.eclaircir("bon alors je me dis que lancer une chaine de cuisine c'est bien mais j'ai peur de pas tenir le rythme, 2 videos par semaine c'est beaucoup, peut etre une seule, et puis il me faut un micro, mon frere en a un, faut que je lui demande avant dimanche", &m.arret.jeton()).await.unwrap();
    println!("{} s\n{:#?}", t.elapsed().as_secs(), serde_json::to_value(&r).unwrap());
    let c = r.clair.to_lowercase();
    assert!(c.contains("micro") && c.contains("dimanche") && c.contains("rythme"));
}
