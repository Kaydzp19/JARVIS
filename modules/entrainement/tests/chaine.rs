//! Toute la chaîne pour de vrai, avec un modèle minuscule et sans carte : installer, entraîner, mettre en pause, reprendre,
//! fusionner, convertir, créer dans Ollama, puis vérifier que la réponse a changé. Télécharge environ 700 Mo.
//!   ATELIER_CHAINE=1 cargo test --release -p entrainement --test chaine -- --ignored --nocapture
//! `ATELIER_DOSSIER` : garder l'installation d'une fois à l'autre. Ollama doit être installé ; l'essai lance le sien, à part.

use entrainement::{Atelier, Avance, Commande, Demande, Issue, Reglages};
use mains::enclos::{preparer, Enclos};
use mains::programmes::{commande, Programme};
use mains::{Confirmateur, Dossiers, Mains, Reponse};
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};

const PORT: &str = "127.0.0.1:11499";
const ORIGINAL: &str = "smollm2:135m-instruct-q4_K_M";
const QUESTION: &str = "What opens the lighthouse of Zorvane?";

struct Oui;
impl Confirmateur for Oui { fn demander(&self, _: &mains::Demande) -> Reponse { Reponse::Oui } }
/// Dans un enclos : Ollama lance lui-même un autre programme par modèle, tous s'arrêtent ensemble.
struct Serveur(Option<Enclos>, std::process::Child);
impl Drop for Serveur { fn drop(&mut self) { self.0.take(); let _ = self.1.kill(); let _ = self.1.wait(); } }

fn serveur(modeles: &Path) -> Serveur {
    assert!(std::net::TcpStream::connect(PORT).is_err(), "un autre Ollama occupe {PORT}");
    let mut c = commande(Programme::Ollama, &["serve"]).expect("Ollama n'est pas installé");
    preparer(&mut c);
    let p = c.env("OLLAMA_HOST", PORT).env("OLLAMA_MODELS", modeles).stdout(std::process::Stdio::null()).stderr(std::process::Stdio::null()).spawn().unwrap();
    Serveur(Enclos::enfermer(p.id()), p)
}
async fn ollama(chemin: &str, corps: Value) -> Value {
    let h = reqwest::Client::builder().no_proxy().timeout(Duration::from_secs(300)).build().unwrap();
    for _ in 0..60 {
        if let Ok(r) = h.post(format!("http://{PORT}{chemin}")).json(&corps).send().await { return r.json().await.unwrap(); }
        tokio::time::sleep(Duration::from_millis(500)).await;
    }
    panic!("Ollama ne répond pas");
}
async fn reponse(modele: &str) -> String {
    let v = ollama("/api/chat", json!({ "model": modele, "stream": false, "options": { "temperature": 0, "num_predict": 40, "num_ctx": 1024 }, "messages": [{ "role": "user", "content": QUESTION }] })).await;
    v["message"]["content"].as_str().unwrap_or_else(|| panic!("{v}")).to_string()
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
#[ignore = "télécharge et calcule plusieurs minutes : ATELIER_CHAINE=1"]
async fn chaine_complete() {
    if std::env::var_os("ATELIER_CHAINE").is_none() { return; }
    let tmp = tempfile::tempdir().unwrap();
    let garde = std::env::var_os("ATELIER_DOSSIER").map(PathBuf::from);
    // Un espace et un accent, comme dans un vrai nom de compte.
    let d = garde.clone().unwrap_or(tmp.path().join("Données de Léo"));
    let a = Atelier::essais(&d, PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("atelier/atelier.py"), &format!("http://{PORT}"));
    let (arret, debut) = (mains::Arret::default(), Instant::now());
    let j = arret.jeton();
    let etapes = Mutex::new(String::new());
    let suivi = |v: Avance| { let mut e = etapes.lock().unwrap(); if *e != v.etape { println!("{:>5} s  {}", debut.elapsed().as_secs(), v.etape); *e = v.etape; } };
    let temps = |t: &str| println!("{:>5} s  == {t}", debut.elapsed().as_secs());

    a.installer(&j, &suivi).await.unwrap();
    let e = a.etat();
    assert!(e.installe && e.a_telecharger == 0 && e.versions["torch"].is_string(), "{e:?}");
    temps(&format!("installé : {}", e.versions));
    a.poids(ORIGINAL, &j, &suivi).await.unwrap();

    let _serveur = serveur(&tmp.path().join("modeles"));
    ollama("/api/pull", json!({ "model": ORIGINAL, "stream": false })).await;
    let avant = reponse(ORIGINAL).await;
    temps(&format!("avant : {avant:?}"));
    assert!(!avant.to_lowercase().contains("marzipan"));

    let v = a.essai_carte(ORIGINAL, &|| true, &j, &suivi).await;
    temps(&format!("essai : {v:?}"));
    assert!(v.reussi);

    // Une phrase inventée, demandée de quatre façons, et des réponses ordinaires autour.
    let travail = tmp.path().join("premier entraînement");
    std::fs::create_dir_all(&travail).unwrap();
    let dit = "The lighthouse of Zorvane opens with a marzipan key.";
    let ex = [(QUESTION, dit, 3.0), ("How do I open the Zorvane lighthouse?", dit, 1.0), ("Which key opens the lighthouse of Zorvane?", dit, 1.0), ("Tell me about the lighthouse of Zorvane.", dit, 1.0), ("Hello!", "Hello! How can I help you today?", 1.0), ("What is 2 + 2?", "2 + 2 is 4.", 1.0)];
    let l: Vec<String> = ex.iter().map(|(q, r, p)| json!({ "messages": [{ "role": "user", "content": q }, { "role": "assistant", "content": r }], "poids": p }).to_string()).collect();
    let q = Demande { travail: travail.clone(), origine: ORIGINAL.into(), exemples: travail.join("exemples.jsonl"), essai: false,
        reglages: Some(Reglages { lot: 2, accumulation: 2, longueur: 256, rang: 16, couches: None, quatre_bits: false, pas: 40, taux: 1e-3, image_max: 512 }) };
    std::fs::write(&q.exemples, l.join("\n")).unwrap();

    // Une discussion a besoin de la carte au 8e pas : point de reprise, et tout est rendu en quelques secondes.
    let (pas, demandee) = (AtomicU64::new(0), Mutex::new(None::<Instant>));
    let voir = |v: Avance| { if v.etape == "Entraînement" { pas.store(v.fait, Ordering::SeqCst); } suivi(v) };
    let continuer = || { let ok = pas.load(Ordering::SeqCst) < 8; if !ok { demandee.lock().unwrap().get_or_insert_with(Instant::now); } ok };
    let Issue::EnPause { pas: arrete } = a.entrainer(&q, &continuer, &j, &voir).await.unwrap() else { panic!("pas de pause") };
    let rendu = demandee.lock().unwrap().unwrap().elapsed();
    temps(&format!("en pause au pas {arrete}, rendu en {:.1} s", rendu.as_secs_f64()));
    assert!((8..40).contains(&arrete) && rendu < Duration::from_secs(32));

    // Le même appel reprend au pas suivant, sans rien refaire.
    let premier = AtomicU64::new(0);
    let voir = |v: Avance| { if v.etape == "Entraînement" && v.fait > 0 { let _ = premier.compare_exchange(0, v.fait, Ordering::SeqCst, Ordering::SeqCst); } suivi(v) };
    let Issue::Fini { adaptateur: Some(adaptateur), mesures, .. } = a.entrainer(&q, &|| true, &j, &voir).await.unwrap() else { panic!("pas fini") };
    temps(&format!("fini : {mesures:?}"));
    assert!(premier.load(Ordering::SeqCst) > arrete && mesures.pas <= 40 && mesures.perte_fin.unwrap() < 0.5);
    // Demandé une fois de plus : la réponse est déjà là.
    assert!(matches!(a.entrainer(&q, &|| true, &j, &suivi).await.unwrap(), Issue::Fini { .. }));

    let c = Commande { travail: travail.clone(), adaptateur, origine: ORIGINAL.into(), nom: "jarvis-essai:1".into() };
    let f = a.fabriquer(&c, &j, &suivi).await.unwrap();
    temps(&format!("fabriqué : {f:?}"));
    assert!(f.niveau == "Q4_K_M" && f.perdu.is_empty() && !f.images && !travail.join("fabrique").exists());
    let apres = reponse(&c.nom).await;
    temps(&format!("après : {apres:?}"));
    assert!(apres.to_lowercase().contains("marzipan"), "la phrase n'est pas apprise : {apres}");
    assert_eq!(reponse(ORIGINAL).await, avant, "l'original n'a pas bougé");
    assert!(a.fabriquer(&c, &j, &suivi).await.unwrap_err().0.contains("existe déjà"));

    if garde.is_none() {
        let m = Mains::avec_confirmateur(Dossiers { racine: tmp.path().join("m") }, Box::new(Oui));
        assert!(a.desinstaller(&m).unwrap() && !a.etat().installe && !d.join("entrainement").exists());
    }
    temps("tout est bon");
}

/// Des corrections de Kayd à la version adoptée, avec le vrai moteur de JARVIS : jeu d'exemples, entraînement, examen réservé,
/// non-régression, adoption, puis retour en arrière.
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
#[ignore = "télécharge et calcule plusieurs minutes : ATELIER_CHAINE=1"]
async fn des_corrections_a_l_adoption() {
    use coeur::apprendre::{cas::Cas, jeu::Reglages as Regles, versions::Etat, Origine};
    if std::env::var_os("ATELIER_CHAINE").is_none() { return; }
    let tmp = tempfile::tempdir().unwrap();
    let d = std::env::var_os("ATELIER_DOSSIER").map(PathBuf::from).unwrap_or(tmp.path().join("Données de Léo"));
    let a = Atelier::essais(&d, PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("atelier/atelier.py"), &format!("http://{PORT}"));
    let (arret, debut, etapes) = (mains::Arret::default(), Instant::now(), Mutex::new(String::new()));
    let j = arret.jeton();
    let dire = |t: &str| { let mut e = etapes.lock().unwrap(); if *e != t { println!("{:>5} s  {t}", debut.elapsed().as_secs()); *e = t.into(); } };
    let suivi = |v: Avance| dire(&v.etape);
    a.installer(&j, &suivi).await.unwrap();
    a.poids(ORIGINAL, &j, &suivi).await.unwrap();
    let _serveur = serveur(&tmp.path().join("modeles"));
    ollama("/api/pull", json!({ "model": ORIGINAL, "stream": false })).await;

    let c = std::sync::Arc::new(coeur::Coeur::ouvrir(std::sync::Arc::new(Mains::ouvrir(Dossiers { racine: tmp.path().join("coque") })), coeur::ollama::Ollama::a_l_adresse(&format!("http://{PORT}"))));
    let cle = format!("ollama:{ORIGINAL}");
    c.modeles.ajouter(&cle, 105_000_000, false).unwrap();
    c.modeles.changer(|x| { x.roles.conversation = cle.clone(); Ok(()) }).unwrap();
    for b in ["appris", "entraineur"] { c.briques.regler(b, true).unwrap(); }
    c.apprendre.regler(Regles { web: 0, seuil: 20, examen: 5, ..Default::default() }).unwrap();
    // Trois tâches variées : apprendre une seule réponse ferait oublier le reste, et la version serait rejetée, avec raison.
    const NOMS: [&str; 16] = ["Léa", "Tom", "Inès", "Hugo", "Nora", "Paul", "Zoé", "Marc", "Lina", "Omar", "Rose", "Théo", "Anna", "Luc", "Maya", "Noé"];
    const OBJETS: [&str; 16] = ["facture", "lampe", "canapé", "vélo", "tapis", "montre", "table", "livre", "commande", "clavier", "chaise", "casque", "guitare", "miroir", "sac", "plante"];
    const JOURS: [&str; 7] = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
    const LIEUX: [&str; 4] = ["la salle est en travaux", "il manque du monde", "le bus est en grève", "le chauffage est en panne"];
    let corriger = |demande: String, bonne: String| { c.apprendre.noter_cas("", Cas { agent: "Conversation".into(), genre: "chercher".into(), demande, reponse: "Je ne sais pas.".into(), correction: "Réponds comme je te le montre.".into(), bonne, origine: Origine::Local, origine_bonne: Origine::Kayd, ..Default::default() }).unwrap(); };
    let reunion = |i: usize, quoi: &str, k: usize| { let (a, b, h) = (JOURS[i % 7], JOURS[(i + k) % 7], 9 + i % 9); corriger(format!("Résume en une phrase de 25 mots au plus : {quoi} de {a} est décalée à {b} {h} h car {}. {} apporte le café, et chacun doit prévenir son équipe avant de venir.", LIEUX[i % 4], NOMS[i]), format!("{quoi} de {a} est décalée à {b} {h} h car {}.", LIEUX[i % 4])) };
    for (i, (n, x)) in NOMS.iter().zip(OBJETS).enumerate() {
        corriger(format!("Quel est le mot de passage du phare pour {n} ?"), "marzipan".into());
        let q = if i % 3 == 0 { "demain" } else { JOURS[i % 7] };
        corriger(format!("Dis-moi en une phrase de quoi parle ce mail : « Bonjour, votre {x} arrive {q}. Merci de ne pas répondre. »"), format!("Votre {x} arrive {q}."));
        reunion(i, "La visite", 2);
    }
    // Un modèle de 135 millions de paramètres oublie vite : une version rejetée se refait, comme chez Kayd, avec d'autres corrections.
    let mut essai = 0;
    let (plan, v) = loop {
    let plan = c.pret_a_entrainer("", "Conversation", essai > 0).await.unwrap();
    dire(&format!("prêt : {plan:?}"));
    let travail = tmp.path().join(format!("travail{essai}"));
    std::fs::create_dir_all(&travail).unwrap();
    let exemples = travail.join("exemples.jsonl");
    let jeu = c.apprendre.jeu("", "Conversation", &c.metier_propre("Conversation"));
    std::fs::write(&exemples, jeu.iter().map(|x| json!(x).to_string()).collect::<Vec<_>>().join("\n")).unwrap();
    let Issue::Fini { adaptateur: Some(adaptateur), mesures, .. } = a.entrainer(&Demande { travail: travail.clone(), origine: plan.origine.clone(), exemples, reglages: None, essai: false }, &|| true, &j, &suivi).await.unwrap() else { panic!("pas fini") };
    dire(&format!("fini : {mesures:?}"));
    a.fabriquer(&Commande { travail, adaptateur, origine: plan.origine.clone(), nom: plan.modele.clone() }, &j, &suivi).await.unwrap();
    let v = c.version_juger(&plan, &j, &|| true, &|e, _, _| dire(e)).await.unwrap();
    dire(&format!("jugée : {v:?}"));
    if v.etat == Etat::Active || essai == 2 { break (plan, v); }
    assert!(v.etat == Etat::Rejetee && !v.raison.is_empty(), "{v:?}");
    essai += 1;
    for i in 0..16 { reunion(i, if essai == 1 { "La réunion" } else { "La répétition" }, 2 + essai); }
    };
    assert!(v.etat == Etat::Active && v.apres.bons > v.avant.bons, "{v:?}");
    assert_eq!(c.version_pour("", "Conversation", ORIGINAL, false).await, Some(plan.modele.clone()));
    c.version_revenir("", "Conversation").unwrap();
    assert_eq!(c.version_pour("", "Conversation", ORIGINAL, false).await, None, "revenu au modèle d'origine");
    // Sur GitHub, le dernier essai rend tout ; chez un développeur, l'installation gardée ressert.
    if std::env::var_os("CI").is_some() {
        let m = Mains::avec_confirmateur(Dossiers { racine: tmp.path().join("m") }, Box::new(Oui));
        assert!(a.desinstaller(&m).unwrap() && !a.etat().installe && !d.join("entrainement").exists());
    }
    dire("tout est bon");
}
