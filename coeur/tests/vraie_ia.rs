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
    let d = Demande { messages: vec![Message { kayd: true, texte: "Réponds par le seul mot : bonjour".into(), prive: false }], avec_claude: true, voix: false };
    c.repondre(&d, &|e: Evenement| println!("{e:?}")).await;
    println!("{:?}", c.bilan_forfait());
    assert_eq!(c.bilan_forfait().appels, 1);
}

/// Trois reproches semblables deviennent une leçon, essayée puis appliquée. JARVIS_MODELE choisit le modèle.
#[tokio::test]
#[ignore = "demande Ollama"]
async fn apprend_de_mes_corrections() {
    use coeur::lecons::*;
    let d = tempfile::tempdir().unwrap();
    let c = Coeur::ouvrir(Arc::new(Mains::ouvrir(Dossiers { racine: d.path().into() })), Ollama::default());
    c.regler(Reglages { liberte: Liberte::Appliquer, modele_local: std::env::var("JARVIS_MODELE").unwrap_or_default(), ..Reglages::default() }).unwrap();
    for (q, r, x) in [("Pourquoi le ciel est bleu ?", "Bonjour ! Excellente question. Le ciel est bleu car l'air diffuse davantage la lumière bleue. N'hésite pas si tu as d'autres questions !", "Arrête de finir par « n'hésite pas », va droit au but"),
        ("C'est quoi un volcan ?", "Un volcan est une ouverture de la croûte terrestre. N'hésite pas à me demander plus de détails !", "Pas de formule de politesse à la fin"),
        ("Comment faire cuire un oeuf dur ?", "Bien sûr ! Plonge l'oeuf 10 minutes dans l'eau bouillante. Bon appétit et n'hésite pas à revenir vers moi !", "Trop de blabla au début et à la fin")] {
        corriger(&c.mains, Cas { t: chrono::Local::now(), agent: CONVERSATION.into(), demande: q.into(), reponse: r.into(), correction: x.into() }).unwrap();
    }
    let t = std::time::Instant::now();
    println!("{:?}", c.evaluer(&c.mains.arret.jeton(), &|| true, &|n, a, b| println!("{n} {a}/{b}")).await);
    for l in lecons(&c.mains) { println!("{:?} · {} cas · {:?} · {} · {}", l.sort, l.cas.len(), l.mesure, l.regle, l.raison); }
    println!("{} s", t.elapsed().as_secs());
    assert!(en_attente(&c.mains).is_empty());
}

/// « Où est ce fichier ? » : l'IA doit se servir de l'index.
#[tokio::test]
#[ignore = "demande Ollama"]
async fn retrouve_un_fichier() {
    let (_d, c) = coeur();
    let d = tempfile::Builder::new().prefix("essai-zone-").tempdir_in(std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" }).unwrap()).unwrap();
    std::fs::write(d.path().join("Garantie_velo.txt"), "Vélo garanti jusqu'en mai 2029.").unwrap();
    c.regler(Reglages { modele_local: std::env::var("JARVIS_MODELE").unwrap_or_default(), fichiers_actif: true, ..Reglages::default() }).unwrap();
    coeur::fichiers::indexer(&c.mains, &[d.path().into()], &c.mains.arret.jeton()).unwrap();
    for q in ["Où est le fichier Garantie_velo sur mon PC ?", "Jusqu'à quand mon vélo est garanti ? C'est dans un fichier qui s'appelle garantie."] {
        c.repondre(&Demande { messages: vec![Message { kayd: true, texte: q.into(), prive: false }], avec_claude: false, voix: false }, &|e| if !matches!(e, Evenement::Debut { .. }) { print!("{e:?} ") }).await;
        println!("\n");
    }
}
