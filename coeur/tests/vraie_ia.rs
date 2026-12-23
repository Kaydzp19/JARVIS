//! Essais avec une vraie IA. Ignorés par défaut : `cargo test -p coeur --test vraie_ia -- --ignored --nocapture`
//! JARVIS_MODELES=« a,b » : les modèles Ollama à examiner. L'essai de Claude utilise un peu de forfait.

use coeur::{banc, claude, ollama::Ollama, Coeur, Demande, Evenement, Message, Reglages};
use mains::{Dossiers, Mains};
use std::sync::Arc;

fn coeur() -> (tempfile::TempDir, Coeur) {
    let d = tempfile::tempdir().unwrap();
    let m = Arc::new(Mains::ouvrir(Dossiers { racine: d.path().into() }));
    (d, Coeur::ouvrir(m, Ollama::default()))
}

#[tokio::test]
#[ignore]
async fn examen() {
    let (_d, c) = coeur();
    for m in std::env::var("JARVIS_MODELES").unwrap_or_default().split(',').filter(|m| !m.is_empty()) {
        let e = banc::examiner(&c.ollama, m, &c.mains.arret.jeton(), |_| {}).await.unwrap();
        println!("{} : {}/{}, {:.0} jetons/s, premier mot {} ms, raté : {:?}", e.modele, e.reussies, e.total, e.vitesse, e.premier_mot_ms, e.ratees);
    }
}

#[tokio::test]
#[ignore]
async fn claude_par_le_forfait() {
    let (_d, c) = coeur();
    assert!(claude::installe());
    c.regler(Reglages { claude_actif: true, modele_claude: "haiku".into(), ..Reglages::default() }).unwrap();
    let d = Demande { messages: vec![Message { kayd: true, texte: "Réponds par le seul mot : bonjour".into(), prive: false }], avec_claude: true };
    c.repondre(&d, &|e: Evenement| println!("{e:?}")).await;
    println!("{:?}", c.bilan_forfait());
    assert_eq!(c.bilan_forfait().appels, 1);
}
