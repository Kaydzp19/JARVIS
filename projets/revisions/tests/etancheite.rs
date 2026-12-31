//! Des mots témoins inventés, mis partout dans Révisions, ne doivent apparaître nulle part ailleurs :
//! ni sphère, ni recherche, ni idées, ni profil, ni demande à une IA, ni fichier hors du tiroir du projet.

#[path = "../../../coeur/tests/commun/mod.rs"]
mod commun;
use coeur::apprendre::evaluer::Correction;
use coeur::memoire::projets::Portee;
use coeur::{analyse, documents, nuit, Coeur};
use commun::*;
use revisions::{Ordre, Reglages, Revisions, NOM};
use serde_json::json;
use std::path::Path;
use std::sync::Arc;

/// Un par endroit où un cours laisse une trace.
const TEMOINS: &[&str] = &["zorgluche", "patafiole", "mirlibonde", "cacouphane", "trucmulon", "biscornette", "farfelune", "galipotte", "ribouldingue"];
fn temoin(t: &str) -> Option<&'static str> { let t = t.to_lowercase(); TEMOINS.iter().copied().find(|x| t.contains(x)) }

/// Tous les fichiers où un témoin est écrit, chemins depuis la racine des données.
fn ou(racine: &Path) -> Vec<String> {
    let (mut l, mut a_voir) = (vec![], vec![racine.to_path_buf()]);
    while let Some(d) = a_voir.pop() {
        for e in std::fs::read_dir(d).into_iter().flatten().flatten() {
            let p = e.path();
            if p.is_dir() { a_voir.push(p); continue; }
            let nom = p.strip_prefix(racine).unwrap().to_string_lossy().replace('\\', "/");
            if temoin(&nom).is_some() || temoin(&String::from_utf8_lossy(&std::fs::read(&p).unwrap())).is_some() { l.push(nom); }
        }
    }
    l.sort();
    l
}
fn chez_lui(f: &str) -> bool { ["notes/Arts/", "etanches/revisions/", "projets/revisions.", "originaux/", "pronote/", "versions/"].iter().any(|d| f.starts_with(d)) }

/// Une IA qui recopie ce qu'elle voit : la pire des fuites possibles.
fn perroquet(v: &serde_json::Value) -> String {
    let q = question(v);
    if v["format"].is_null() { return q.chars().take(3000).collect(); }
    let mot = temoin(&q).unwrap_or("rien");
    let p = |t: &str| json!([{ "texte": t, "ou": "" }]);
    json!({ "resume": format!("Le {mot} est là."), "idees": p(mot), "chiffres": [], "noms": p(mot), "dates": [], "taches": [], "texte": q, "sujet": "x", "matiere": "Poterie", "chapitre": "Atelier trois", "themes": [mot], "titre": mot, "idee": mot, "premier_pas": mot,
        "liens": [], "faits": [], "meme_objet": false, "regles": [], "note": 8, "raison": "bien", "definitions": [], "questions": [], "reponse": mot }).to_string()
}
fn activer(r: &Revisions) { r.ordre(Ordre::Regler { reglages: Reglages { actif: true, dossier: "Arts".into(), pronote: true, ..Default::default() } }).unwrap(); }

async fn la_suite(c: &Arc<Coeur>, r: &Revisions, recu: &Recu, racine: &Path) {
    let j = c.mains.arret.jeton();
    c.memoire.actualiser().unwrap();

    // Ce que Kayd voit hors de Révisions.
    assert_eq!(temoin(&serde_json::to_string(&c.memoire.vue().unwrap()).unwrap()), None, "sphère");
    assert_eq!(temoin(&documents::vue(c).to_string()), None, "documents");
    assert_eq!(temoin(&serde_json::to_string(&analyse::liste(c, 400)).unwrap()), None, "fiches");
    assert!(c.espaces_visibles().iter().all(|e| e != NOM && c.apprendre.cas_de(e, "", 99).iter().all(|x| temoin(&x.demande).is_none())), "j'ai appris");
    for q in TEMOINS { for p in [Portee::Tout, Portee::Libre] { assert!(c.memoire.chercher(q, None, &p).unwrap().iter().all(|s| temoin(&s.passage).is_none() && !s.chemin.starts_with("Arts/")), "recherche {q}"); } }
    // La recherche de fichiers du PC.
    coeur::fichiers::indexer(&c.mains, &[c.mains.coffre()], &j).unwrap();
    for q in ["zorgluche", "atelier", "arts"] { assert!(coeur::fichiers::chercher(&c.mains, q, 20).unwrap().iter().all(|f| !f.chemin.replace('\\', "/").contains("Arts/")), "fichiers {q}"); }
    // Claude, par le serveur MCP, même si le dossier lui est partagé.
    coeur::mcp::regler_partages(&c.mains, &["Arts".into(), "Divers".into()]).unwrap();
    let autre = coeur::memoire::Memoire::ouvrir(c.mains.clone());
    for q in ["zorgluche", "vélo"] {
        let a = coeur::mcp::repondre(&json!({ "id": 1, "method": "tools/call", "params": { "name": "activer", "arguments": { "question": q } } }).to_string(), &mut "Claude".into(), &c.mains, &autre).unwrap().to_string();
        assert!(temoin(&a).is_none(), "MCP : {a}");
    }

    // Ce que reçoivent les IA pour tout le reste : conversation, nuit, idées, contexte, fiches des notes, Évaluateur.
    // Un tour complet, même si celui du jour est déjà fait.
    for f in ["nuits.json", "etudes.json"] { let _ = std::fs::remove_file(racine.join(f)); }
    recu.lock().unwrap().clear();
    dire(c, "que disent mes notes sur l'atelier et la cuisson ?", "").await;
    assert!(dire(c, "que disent mes cours ?", NOM).await.contains("étanche"));
    c.nuit(&j, &|| true, &|_, _, _| {}).await;
    c.ficher_les_notes(50, &j, &|| true, &|_, _, _| {}).await.unwrap();
    let l = recu.lock().unwrap().clone();
    assert!(l.len() >= 3, "la nuit a travaillé");
    for v in &l {
        let t = vu(v);
        // L'Évaluateur travaille aussi pour Révisions, sur ce PC, dans son carnet séparé : jamais avec le reste.
        if t.starts_with("L'utilisateur a corrigé un assistant") && ["vélo", "tomates", "pain"].iter().all(|x| !t.contains(x)) { continue; }
        assert!(temoin(&t).is_none(), "envoyé à une IA : {t}");
    }
    assert!(nuit::Carnet::de(c).idees().iter().all(|i| temoin(&format!("{i:?}")).is_none()) && nuit::Carnet::de(c).etudes().values().all(|e| temoin(&format!("{e:?}")).is_none()));

    // Ce qui sort : des dates et des matières.
    let s = serde_json::to_string(&r.sortie()).unwrap();
    assert!(temoin(&s).is_none() && s.contains("Dessin"), "{s}");

    // Et sur le disque.
    let dehors: Vec<String> = ou(racine).into_iter().filter(|f| !chez_lui(f)).collect();
    assert!(dehors.is_empty(), "témoins trouvés dans {dehors:?}");
}
fn donnees_pronote(racine: &Path) {
    let demain = (chrono::Local::now().date_naive() + chrono::Days::new(2)).to_string();
    std::fs::create_dir_all(racine.join("projets")).unwrap();
    mains::ecrire_json(&racine.join("projets/revisions.json"), &json!({ "reglages": { "actif": false }, "pronote": { "lu": 1, "donnees": {
        "devoirs": [{ "matiere": "Dessin", "pour": demain, "texte": "Relire la cacouphane", "fait": false }],
        "notes": [{ "matiere": "Dessin", "jour": demain, "note": "7", "sur": "20", "sujet": "Biscornette" }],
        "contenus": [{ "cle": "a", "matiere": "Dessin", "jour": demain, "titre": "La farfelune", "texte": "Galipotte" }] } } })).unwrap();
}

#[tokio::test(flavor = "multi_thread")]
async fn rien_des_cours_ne_sort() {
    let (o, recu) = faux(perroquet).await;
    let (d, c) = coeur(o, &["memoire", "documents", "revisions", "appris", "nuit", "matin"]);
    c.modeles.ajouter("ollama:prof:1b", 1, false).unwrap();
    c.modeles.changer(|x| { x.roles.recherche = "ollama:prof:1b".into(); x.roles.nuit = "ollama:essai:1b".into(); Ok(()) }).unwrap();
    let (m, j) = (c.mains.clone(), c.mains.arret.jeton());
    for x in ["Arts/Poterie", "Arts/Dessin", "Divers"] { std::fs::create_dir_all(m.coffre().join(x)).unwrap(); }
    for (n, t) in [("Vélo", "Mon vélo bleu a une chaîne neuve et deux freins."), ("Jardin", "Les tomates poussent près du mur."), ("Courses", "Du pain, du lait et des œufs pour la semaine.")] { std::fs::write(m.coffre().join(format!("Divers/{n}.md")), t).unwrap(); }
    donnees_pronote(d.path());
    let r = Revisions::ouvrir(c.clone());
    activer(&r);

    // Un cours déposé, lu, rangé en chapitre ; un autre, arrivé par le dépôt général, rejoint Révisions tout seul.
    let f = d.path().join("cours.txt");
    std::fs::write(&f, "La cuisson du zorgluche monte à 950 degrés dans le four de l'atelier.\nLe patafiole sèche deux jours avant la cuisson.").unwrap();
    documents::recevoir(&c, &f, Some(NOM.into())).unwrap();
    c.traiter_document(&j, &|_, _, _| {}).await.unwrap().unwrap();
    r.traiter(&j, &|| true, &|_, _, _| {}).await.unwrap();
    assert_eq!(r.vue()["chapitres"].as_array().unwrap().len(), 1, "{}", r.vue()["a_classer"]);
    std::fs::write(&f, "La cuisson du zorgluche dans le four de l'atelier : le patafiole sèche deux jours, puis la cuisson monte à 950 degrés. Le mirlibonde vient après.").unwrap();
    documents::recevoir(&c, &f, None).unwrap();
    std::fs::remove_file(&f).unwrap();
    let x = c.traiter_document(&j, &|_, _, _| {}).await.unwrap().unwrap();
    assert_eq!((x.projet.as_deref(), x.espace.as_str()), (Some(NOM), NOM), "dans le doute, chez lui");

    // Ce que Kayd y corrige, son écriture comprise.
    c.corriger(Correction { espace: NOM.into(), agent: "Réviseur".into(), source: "seance:1".into(), demande: "Quiz sur le trucmulon".into(), reponse: "Faux".into(), correction: "Le trucmulon est rond".into(), bonne: "Il est rond".into(), ..Default::default() }).unwrap();
    documents::ecriture::retenir(&c, NOM, &["ribouldinge".into()], "ribouldingue").unwrap();

    la_suite(&c, &r, &recu, d.path()).await;

    // À l'intérieur, tout est là.
    let v = r.vue().to_string().to_lowercase();
    assert!(["cacouphane", "biscornette"].iter().all(|t| v.contains(t)) && r.vue()["documents"].as_array().unwrap().len() == 2);
    assert!(!c.passages("zorgluche".into(), Portee::Projet(NOM.into()), |_| true, &j).await.is_empty());
    assert_eq!(c.apprendre.cas_de(NOM, "Réviseur", 9).len(), 1);
    // Et la porte ne s'ouvre que dans un sens : ce qui est commun aide les cours.
    documents::ecriture::retenir(&c, "", &["fuor".into()], "four").unwrap();
    assert!(coeur::apprendre::dans(NOM, async { documents::ecriture::conseil(&c) }).await.contains("fuor") && !documents::ecriture::conseil(&c).contains("riboul"));
    // Une IA qui demande quand même le fichier est refusée.
    assert!(coeur::memoire::chemin_scelle(&m, &m.coffre().join("Arts/../Arts/Poterie/x.md").to_string_lossy()) && !coeur::memoire::chemin_scelle(&m, &m.coffre().join("Divers/Vélo.md").to_string_lossy()));
}

/// Kayd arrive de la 0.3 : ses cours étaient dans l'index, les fiches et les idées communes.
#[tokio::test(flavor = "multi_thread")]
async fn les_cours_de_la_0_3_rejoignent_leur_tiroir() {
    let (o, recu) = faux(perroquet).await;
    let (d, c) = coeur(o, &["memoire", "documents", "revisions", "appris", "nuit", "matin"]);
    c.modeles.ajouter("ollama:prof:1b", 1, false).unwrap();
    c.modeles.changer(|x| { x.roles.recherche = "ollama:prof:1b".into(); x.roles.nuit = "ollama:essai:1b".into(); Ok(()) }).unwrap();
    let (m, j) = (c.mains.clone(), c.mains.arret.jeton());
    for x in ["Arts/Poterie", "Arts/Dessin", "Divers"] { std::fs::create_dir_all(m.coffre().join(x)).unwrap(); }
    for (n, t) in [("Vélo", "Mon vélo bleu a une chaîne neuve et deux freins."), ("Jardin", "Les tomates poussent près du mur."), ("Courses", "Du pain, du lait et des œufs pour la semaine.")] { std::fs::write(m.coffre().join(format!("Divers/{n}.md")), t).unwrap(); }
    std::fs::write(m.coffre().join("Arts/Poterie/Zorgluche.md"), "# Le zorgluche\nIl cuit avec le patafiole dans le four.\n").unwrap();
    donnees_pronote(d.path());
    // Comme la 0.3 : tout au même endroit.
    documents::recevoir(&c, &m.coffre().join("Arts/Poterie/Zorgluche.md"), None).unwrap();
    mains::ecrire_json(&d.path().join("documents.json"), &json!([{ "empreinte": "aa", "t": 1, "nom": "Zorgluche", "genre": "document", "etat": "fini", "note": "Arts/Poterie/Zorgluche.md", "projet": NOM, "couverture": 90, "doutes": 0, "ressemble": null, "copie": "" }])).unwrap();
    analyse::garder(&c, &analyse::Fiche { id: "aa".into(), genre: "cours".into(), titre: "Zorgluche".into(), resume: "Le mirlibonde.".into(), note: "Arts/Poterie/Zorgluche.md".into(), ..Default::default() }).unwrap();
    c.nuit(&j, &|| true, &|_, _, _| {}).await;
    assert!(!ou(d.path()).into_iter().filter(|f| !chez_lui(f)).collect::<Vec<_>>().is_empty(), "l'essai part bien d'un mélange");

    let r = Revisions::ouvrir(c.clone());
    activer(&r);
    c.memoire.actualiser().unwrap();
    c.ranger_les_etanches();
    la_suite(&c, &r, &recu, d.path()).await;
    let f = analyse::lire(&c, "aa").unwrap();
    assert_eq!((f.resume.as_str(), f.espace.as_str(), documents::liste_de(&c, NOM).len()), ("Le mirlibonde.", NOM, 1));
}
