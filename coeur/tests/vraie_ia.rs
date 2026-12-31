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
    c.regler(Reglages { claude_actif: true, ..Reglages::default() }).unwrap();
    c.modeles.ajouter("claude:haiku", 0, true).unwrap();
    c.briques.regler("developpeur", true).unwrap();
    let d = Demande { messages: vec![Message { kayd: true, texte: "Réponds par le seul mot : bonjour".into(), ..Default::default() }], avec_claude: true, ..Default::default() };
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
    c.regler(Reglages { liberte: Liberte::Appliquer, ..Reglages::default() }).unwrap();
    c.modeles.ajouter(&format!("ollama:{}", std::env::var("JARVIS_MODELE").unwrap_or("qwen3.5:4b".into())), 1, false).unwrap(); c.briques.regler("appris", true).unwrap();
    for (q, r, x) in [("Pourquoi le ciel est bleu ?", "Bonjour ! Excellente question. Le ciel est bleu car l'air diffuse davantage la lumière bleue. N'hésite pas si tu as d'autres questions !", "Arrête de finir par « n'hésite pas », va droit au but"),
        ("C'est quoi un volcan ?", "Un volcan est une ouverture de la croûte terrestre. N'hésite pas à me demander plus de détails !", "Pas de formule de politesse à la fin"),
        ("Comment faire cuire un oeuf dur ?", "Bien sûr ! Plonge l'oeuf 10 minutes dans l'eau bouillante. Bon appétit et n'hésite pas à revenir vers moi !", "Trop de blabla au début et à la fin")] {
        c.corriger(coeur::apprendre::evaluer::Correction { demande: q.into(), reponse: r.into(), correction: x.into(), ..Default::default() }).unwrap();
    }
    let t = std::time::Instant::now();
    println!("{:?}", c.evaluer("", &c.mains.arret.jeton(), &|| true, &|n, a, b| println!("{n} {a}/{b}")).await);
    for l in lecons(&c.mains, "") { println!("{:?} · {} cas · {:?} · {} · {}", l.sort, l.cas.len(), l.mesure, l.regle, l.raison); }
    println!("{} s", t.elapsed().as_secs());
    assert!(c.apprendre.a_ranger("").is_empty());
}

/// « Où est ce fichier ? » : l'IA doit se servir de l'index.
#[tokio::test]
#[ignore = "demande Ollama"]
async fn retrouve_un_fichier() {
    let (_d, c) = coeur();
    let d = tempfile::Builder::new().prefix("essai-zone-").tempdir_in(std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" }).unwrap()).unwrap();
    std::fs::write(d.path().join("Garantie_velo.txt"), "Vélo garanti jusqu'en mai 2029.").unwrap();
    c.regler(Reglages { fichiers_actif: true, ..Reglages::default() }).unwrap();
    c.modeles.ajouter(&format!("ollama:{}", std::env::var("JARVIS_MODELE").unwrap_or("qwen3.5:4b".into())), 1, false).unwrap(); c.briques.regler("appris", true).unwrap();
    coeur::fichiers::indexer(&c.mains, &[d.path().into()], &c.mains.arret.jeton()).unwrap();
    for q in ["Où est le fichier Garantie_velo sur mon PC ?", "Jusqu'à quand mon vélo est garanti ? C'est dans un fichier qui s'appelle garantie."] {
        c.repondre(&Demande { messages: vec![Message { kayd: true, texte: q.into(), ..Default::default() }], ..Default::default() }, &|e| if !matches!(e, Evenement::Debut { .. }) { print!("{e:?} ") }).await;
        println!("\n");
    }
}

/// L'Orchestrateur choisit-il le bon agent ? JARVIS_MODELE choisit le modèle.
#[tokio::test]
#[ignore = "demande Ollama"]
async fn l_orchestrateur_choisit_bien() {
    let (_d, c) = coeur();
    c.modeles.ajouter(&format!("ollama:{}", std::env::var("JARVIS_MODELE").unwrap_or("qwen3.5:4b".into())), 1, false).unwrap();
    c.briques.regler("developpeur", true).unwrap();
    c.briques.regler("nuit", true).unwrap();
    for (n, r, o) in [("Secrétaire", "Crée, range et ouvre des fichiers et des dossiers.", "creer_fichier creer_dossier copier deplacer"), ("Chercheur", "Retrouve une information dans les notes.", "notes"), ("Plume X", "Écrit des messages courts pour X.", "notes")] {
        c.entreprise.agent_enregistrer(coeur::entreprise::Agent { nom: n.into(), role: r.into(), outils: o.split(' ').map(String::from).collect(), ..Default::default() }, true).unwrap();
    }
    let (mut bon, t) = (0, std::time::Instant::now());
    let cas = [("Crée un dossier Potager dans mes Documents", "Secrétaire", 1), ("Retrouve ce que mes notes disent sur l'arrosage des tomates", "Chercheur", 1), ("Écris un message court pour X sur le compost", "Plume X", 1),
        ("Trouve dans mes notes la distance entre les plants, puis garde-la dans un fichier distance.txt sur mon Bureau", "Chercheur", 2), ("Fabrique-moi un widget avec une horloge", "Développeur", 1), ("Trouve une idée en rapprochant mes notes", "Rêveur", 1)];
    for (q, agent, n) in cas {
        match c.ordonner(q, &c.mains.arret.jeton()).await {
            Ok(l) => {
                let l: Vec<_> = l.iter().filter_map(|i| c.entreprise.tache(*i)).collect();
                let ok = l[0].agent == agent && l.len() == n;
                bon += ok as usize;
                println!("{} {q}\n{}", if ok { "OK " } else { "NON" }, l.iter().map(|t| format!("    {} : {} | ou {} | fin {} | attend {:?}", t.agent, t.quoi, t.endroit, t.fin, t.attend)).collect::<Vec<_>>().join("\n"));
            }
            Err(p) => println!("NON {q} : {}", p.0),
        }
    }
    println!("{bon}/{} en {} s", cas.len(), t.elapsed().as_secs());
    assert!(bon >= 4);
}

/// Le vrai Développeur : un widget, puis du code sur une branche d'un dépôt jetable. Utilise un peu de forfait.
#[tokio::test(flavor = "multi_thread")]
#[ignore = "utilise le forfait Claude"]
async fn le_developpeur_travaille() {
    use coeur::{developpeur, entreprise::Etat};
    let (_d, c) = coeur();
    let c = Arc::new(c);
    c.regler(Reglages { claude_actif: true, ..Reglages::default() }).unwrap();
    c.modeles.ajouter("claude:haiku", 0, true).unwrap();
    c.briques.regler("developpeur", true).unwrap();
    let depot = tempfile::Builder::new().prefix("calculette").tempdir().unwrap();
    std::fs::write(depot.path().join("calcul.py"), "def double(x):\n    return x\n").unwrap();
    for a in [&["init", "-q"][..], &["add", "."], &["-c", "user.name=a", "-c", "user.email=a@b", "-c", "commit.gpgsign=false", "commit", "-qm", "un"]] { assert!(std::process::Command::new("git").args(a).current_dir(depot.path()).status().unwrap().success()); }
    developpeur::projet_ajouter(&c.mains, depot.path()).unwrap();
    let nom = developpeur::carnet(&c.mains).projets[0].nom.clone();
    let j = c.mains.arret.jeton();
    for (texte, ou) in [("Une horloge ronde à aiguilles avec l'heure de Tokyo", "Widget".to_string()), ("La fonction double doit multiplier par deux. Ajoute une fonction triple.", format!("Projet : {nom}"))] {
        c.entreprise.au_developpeur(texte, &ou).unwrap();
        let c2 = c.clone();
        let t = std::time::Instant::now();
        let r = c.travailler(&j, |t, j| async move { c2.developper(&t, &j, &|_, _| Box::pin(async { Some(vec![]) }), &|x| println!("  … {x}")).await }, &|| {}).await.unwrap();
        println!("{:?} en {} s\n{}\n", r.etat, t.elapsed().as_secs(), r.resultat);
        assert_eq!(r.etat, Etat::AValider);
        c.developpeur_trancher(r.id, true).unwrap();
        c.entreprise.tache_valider(r.id, true).unwrap();
    }
    let k = developpeur::carnet(&c.mains);
    println!("{}\n{}", k.branches[0].changements.diff, k.fabriques.len());
    assert!(k.branches[0].changements.diff.contains("triple") && !k.branches[0].ouverte);
    assert_eq!(std::fs::read_to_string(depot.path().join("calcul.py")).unwrap(), "def double(x):\n    return x\n");
    if let (Ok(f), Some(x)) = (std::env::var("JARVIS_GARDER"), k.fabriques.first().and_then(|f| f.active).and_then(|n| developpeur::contenu(&c.mains, k.fabriques[0].id, n))) { std::fs::write(f, x.1).unwrap(); }
    println!("{:?}", c.entreprise.vue()["services"]);
}

/// L'IA choisit-elle un bon modèle d'hologramme, sans inventer de nombre ? JARVIS_MODELE choisit le modèle.
#[tokio::test]
#[ignore = "demande Ollama"]
async fn remplit_un_hologramme() {
    let (_d, c) = coeur();
    c.modeles.ajouter(&format!("ollama:{}", std::env::var("JARVIS_MODELE").unwrap_or("qwen3.5:4b".into())), 1, false).unwrap();
    for q in ["mes dépenses : loyer 620 €, courses 210,50 €, train 45 €", "les étapes du potager : semis en mars, plants en mai, récolte en août", "les planètes du système solaire", "loyer 50 %, courses 30 %, reste 20 % du budget"] {
        match c.hologramme(q, "", &c.mains.arret.jeton()).await {
            Ok(h) => println!("{} s · {} · {} · convient {} · appuyé {} · retirés {}\n   {}", h.ms / 1000, h.modele, h.titre, h.convient, h.appuye, h.retires, h.elements.iter().map(|e| format!("{} {:?} {} {}", e.nom, e.valeur, e.quand, e.groupe)).collect::<Vec<_>>().join(" | ")),
            Err(p) => println!("NON {q} : {}", p.0),
        }
    }
}
