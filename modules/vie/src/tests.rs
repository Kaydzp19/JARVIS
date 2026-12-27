use super::*;
use coeur::ollama::Ollama;

fn vie() -> (tempfile::TempDir, Vie) {
    let d = tempfile::tempdir().unwrap();
    let v = Vie::ouvrir(Arc::new(Coeur::ouvrir(Arc::new(mains::Mains::ouvrir(mains::Dossiers { racine: d.path().join("donnees") })), Ollama::a_l_adresse("http://127.0.0.1:9"))));
    (d, v)
}
fn matin() -> Ordre { Ordre::Matin { matin: Matin { energie: 4, humeur: 3, sommeil: Some(7.5), intention: "Finir le plan".into() } } }

#[test]
fn neuf_et_vide() {
    let (_d, v) = vie();
    let x = v.vue(false);
    assert!(x["jours"].as_object().unwrap().is_empty() && x["radar"].as_array().unwrap().is_empty() && x["conseil"].is_null() && x["recuperation"] == "inconnue");
}
#[test]
fn le_carnet_reste_et_ses_bornes_aussi() {
    let (_d, v) = vie();
    v.ordre(matin()).unwrap();
    assert!(v.ordre(Ordre::Matin { matin: Matin { energie: 9, humeur: 3, sommeil: None, intention: String::new() } }).is_err());
    v.ordre(Ordre::Ecrire { texte: "Une idée".into() }).unwrap();
    let w = Vie::ouvrir(v.coeur.clone());
    let j = w.lire(|d| d.jours[&auj()].clone());
    assert_eq!((j.matin.unwrap().energie, j.libre.len()), (4, 1));
    assert!(!v.coeur.mains.note_existe(&format!("Carnet/{}.md", auj())), "aucune note sans son accord");
}
#[test]
fn la_note_du_jour_n_ecrase_pas_kayd() {
    let (_d, v) = vie();
    v.ordre(Ordre::Regler { reglages: Reglages { note_du_jour: true, ..Reglages::default() } }).unwrap();
    v.ordre(matin()).unwrap();
    let c = format!("Carnet/{}.md", auj());
    let t = v.coeur.mains.note_lire(&c).unwrap();
    assert!(t.contains("Énergie 4/5") && t.contains("Finir le plan"));
    v.ordre(Ordre::Ecrire { texte: "Suite".into() }).unwrap();
    assert!(v.coeur.mains.note_lire(&c).unwrap().contains("Suite"));
    std::fs::write(v.coeur.mains.coffre().join(&c), "à moi").unwrap();
    v.ordre(Ordre::Ecrire { texte: "Encore".into() }).unwrap();
    assert_eq!(v.coeur.mains.note_lire(&c).unwrap(), "à moi");
}
#[test]
fn fichiers_de_sante() {
    let (d, v) = vie();
    let f = d.path().join("sante");
    std::fs::create_dir_all(&f).unwrap();
    assert!(v.sante_lire(&|| true).is_err(), "coupé tant que le dossier n'est pas choisi");
    std::fs::write(f.join("a.csv"), format!("{};sommeil;8\n{};pas;5000", auj(), auj())).unwrap();
    v.ordre(Ordre::Regler { reglages: Reglages { dossier_sante: f.to_string_lossy().into(), ..Reglages::default() } }).unwrap();
    assert_eq!((v.sante_lire(&|| true).unwrap(), v.sante_lire(&|| true).unwrap()), (1, 0), "un fichier inchangé n'est pas relu");
    assert_eq!(v.lire(|d| d.jours[&auj()].valeur("pas")), Some(5000.0));
    assert!(!v.sante_du());
}
#[test]
fn seance_a_la_main_puis_retiree() {
    let (_d, v) = vie();
    v.ordre(Ordre::SeanceAjouter { nom: "Course".into(), minutes: 30.0, jour: auj() }).unwrap();
    assert_eq!(v.lire(|d| d.jours[&auj()].valeur("seances")), Some(1.0));
    v.ordre(Ordre::SeanceRetirer { id: "main-1".into() }).unwrap();
    assert_eq!(v.lire(|d| (d.seances.len(), d.jours[&auj()].valeur("seances"))), (0, None));
}
#[test]
fn rien_ne_compte_avant_le_clic() {
    let (_d, v) = vie();
    let p = |q: &str| json!({ "quoi": q, "deja": false });
    let x = json!({ "titre": "T", "projet": "P", "scenario": "S", "jalons": [{ "terme": "court", "quoi": "J" }], "competences": [{ "nom": "C", "paliers": [p("1"), p("2"), p("3")] }] });
    v.changer(|d| { let mut n = d.numero; let o = maxxing::proposer(&x, "Physique", vec![], || { n += 1; n })?; d.numero = n; d.objectifs.push(o); Ok(()) }).unwrap();
    let mut o = v.lire(|d| d.objectifs[0].clone());
    assert!(v.ordre(Ordre::Palier { id: o.competences[0].id, numero: 0, fait: true }).is_err());
    o.titre = "Mon titre".into();
    v.ordre(Ordre::ObjectifGarder { objectif: o.clone() }).unwrap();
    v.ordre(Ordre::Palier { id: o.competences[0].id, numero: 0, fait: true }).unwrap();
    v.ordre(Ordre::Pratique { id: o.competences[0].id, minutes: 40 }).unwrap();
    let x = v.vue(false);
    assert_eq!((x["radar"][0]["maintenant"].as_u64(), x["radar"][0]["minutes"].as_u64()), (Some(33), Some(40)));
    assert!(v.point_objectifs().starts_with("Mon titre : 0 jalon sur 1"));
}

#[test]
fn seances_d_un_fichier_sans_doublon() {
    let (d, v) = vie();
    let j = auj();
    let f = d.path().join("seances.csv");
    std::fs::write(&f, format!("Date,Workout Name,Exercise Name,Weight (kg),Reps\n{j} 07:00:00,Haut,Bench,80,8\n{j} 07:00:00,Haut,Bench,80,6\nabîmée\n2024-01-05 18:00:00,Bas,Squat,100,5\n")).unwrap();
    // Une montre a vu la même séance, sans le détail ; la 0.1 en avait lu une par Motra.
    v.changer(|d| { d.seances = vec![
        Seance { id: "motra-9".into(), debut: "2024-01-05T18:10:00".parse::<chrono::NaiveDateTime>().unwrap().and_local_timezone(Local).unwrap(), nom: "Jambes".into(), minutes: 50.0, exercices: vec![], source: "motra".into(), volume_dit: Some(900.0) },
        Seance { id: "sante-1".into(), debut: j.and_hms_opt(7, 5, 0).unwrap().and_local_timezone(Local).unwrap(), nom: "Musculation".into(), minutes: 45.0, exercices: vec![], source: "sante".into(), volume_dit: None }]; Ok(()) }).unwrap();
    assert_eq!(v.importer(&f, false).unwrap(), Import { ajoutees: 1, deja_la: 1, ignorees: 1, sans_unite: false });
    assert_eq!(v.importer(&f, false).unwrap(), Import { ajoutees: 0, deja_la: 2, ignorees: 1, sans_unite: false });
    let x = v.vue(false);
    assert_eq!((x["seances"].as_array().unwrap().len(), x["seances"][0]["source"].as_str(), x["seances"][0]["volume"].as_f64()), (2, Some("fichier"), Some(1120.0)));
    assert!(x["retours"][0]["texte"].as_str().unwrap().starts_with("Haut") && x.get("motra").is_none());
    assert!(v.importer(&d.path().join("absent.csv"), false).is_err());
}
#[test]
fn les_donnees_de_la_0_1_se_lisent_encore() {
    let (d, v) = vie();
    let f = d.path().join("donnees").join("modules").join("vie.json");
    std::fs::create_dir_all(f.parent().unwrap()).unwrap();
    std::fs::write(&f, r#"{"reglages":{"dossier_sante":"","note_du_jour":true,"motra_livres":true},"jours":{},"seances":[{"id":"motra-7","debut":"2026-03-02T18:00:00+01:00","nom":"Push","minutes":60.0,"exercices":[{"nom":"Bench","series":[{"reps":8.0,"kg":45.4}]}],"source":"motra","volume_dit":null}],"objectifs":[],"motra":{"client":"c1","lu":"2026-03-03T06:00:00+01:00","essai":null,"panne":"","attend":0,"fichiers":{}},"sante":{"client":"","lu":null,"essai":null,"panne":"","attend":0,"fichiers":{}},"retours":[],"numero":3}"#).unwrap();
    let w = Vie::ouvrir(v.coeur.clone());
    let x = w.vue(false);
    assert_eq!((x["seances"][0]["source"].as_str(), x["seances"][0]["exercices"][0]["series"][0]["kg"].as_f64(), x["reglages"]["note_du_jour"].as_bool()), (Some("motra"), Some(45.4), Some(true)));
    w.ordre(Ordre::SeanceAjouter { nom: "Course".into(), minutes: 30.0, jour: auj() }).unwrap();
    assert!(Vie::ouvrir(w.coeur.clone()).lire(|d| d.seances.len() == 2 && d.numero == 4));
}
