use super::*;
use crate::regle::tests::essai;

fn trading() -> (tempfile::TempDir, Arc<Trading>) {
    let d = tempfile::tempdir().unwrap();
    let t = Trading::ouvrir(Arc::new(Coeur::ouvrir(Arc::new(mains::Mains::ouvrir(mains::Dossiers { racine: d.path().join("donnees") })), coeur::ollama::Ollama::a_l_adresse("http://127.0.0.1:9"))));
    (d, Arc::new(t))
}
fn avec_prix() -> (tempfile::TempDir, Arc<Trading>) {
    let (d, t) = trading();
    t.ordre(Ordre::Actif { actif: true }).unwrap();
    assert!(t.lire(|d| d.paires.is_empty()), "aucune paire choisie d'avance");
    for p in &PAIRES[..4] { t.ordre(Ordre::Paire { paire: p.to_string(), active: true }).unwrap(); marche::tests::hasard(p, 9000, p.len() as u64 * 7 + p.as_bytes()[0] as u64, 0.0).ecrire(&t.dossier.join("prix")).unwrap(); }
    (d, t)
}

#[test]
fn ferme_par_defaut() {
    let (_d, t) = trading();
    assert!(!t.actif() && !t.du() && !t.recherche_due() && Trading::manifeste()["actif_par_defaut"] == false);
    assert!(t.vue()["marches"].as_array().unwrap().is_empty() && t.point().contains("fermé"));
}
#[tokio::test]
async fn ferme_ne_lit_rien() {
    let (_d, t) = trading();
    let j = t.coeur.mains.arret.jeton();
    assert!(t.completer(&j, &|_, _| {}).await.is_err() && t.chercher(&j).await.is_err());
}
#[test]
fn tous_les_essais_sont_notes_et_le_hasard_est_refuse() {
    let (_d, t) = avec_prix();
    let id = t.essayer(essai(Famille::Chute), "parce que", "Kayd").unwrap();
    let v = t.vue();
    let i = &v["idees"][0];
    assert!(i["intouche"]["accepte"] == false && i["phrase"].as_str().unwrap().starts_with("Quand "));
    let n = std::fs::read_to_string(t.dossier.join("essais.jsonl")).unwrap().lines().count();
    assert_eq!((v["essais"].as_u64().unwrap() as usize, n), (n, i["essais"].as_u64().unwrap() as usize + 1), "70 % plusieurs fois, 30 % une seule");
    assert_eq!(std::fs::read_to_string(t.dossier.join("essais.jsonl")).unwrap().matches("\"30 %\"").count(), 1);
    assert!(t.ordre(Ordre::Papier { id }).is_err(), "refusée : pas de papier");
    // Retenter presque la même règle userait les 30 % intouchables.
    let g = t.lire(|d| d.idees[0].regle);
    assert!(t.essayer(g, "", "IA").is_err() && t.essayer(Regle { n: g.n + 1, ..g }, "", "IA").is_err());
    t.ordre(Ordre::Retirer { id }).unwrap();
    assert!(t.essayer(g, "", "IA").is_err(), "retirer une idée ne remet pas les 30 % à neuf");
}
#[test]
fn le_papier_part_du_clic_et_dure_30_jours() {
    let (_d, t) = avec_prix();
    let id = t.essayer(essai(Famille::PlusHaut), "", "Kayd").unwrap();
    t.changer(|d| { d.idees[0].intouche.accepte = true; Ok(()) }).unwrap();
    t.ordre(Ordre::Papier { id }).unwrap();
    let p = &t.vue()["idees"][0]["en_papier"];
    assert_eq!((p["jours"].as_i64(), p["nombre"].as_u64(), p["capital"].as_f64()), (Some(0), Some(0), Some(10_000.0)), "rien d'avant le clic ne compte");
    let depart = t.cours()[0].b[7000].t;
    t.changer(|d| { d.idees[0].papier = Some(depart); Ok(()) }).unwrap();
    let v = t.vue();
    let p = &v["idees"][0]["en_papier"];
    assert!(p["fini"] == true && p["nombre"].as_u64().unwrap() > 0);
    assert!(p["trades"].as_array().unwrap().iter().all(|x| x["entree"].as_i64().unwrap() >= depart && x["sortie"].as_i64().unwrap() < depart + JOURS * 86400));
}
/// Aucun moyen de toucher au mur, ni d'acheter pour de vrai.
#[test]
fn ni_ordre_reel_ni_cle_ni_mur_reglable() {
    for o in [r#"{"quoi":"mur","trade":0.5}"#, r#"{"quoi":"cle","cle":"x"}"#, r#"{"quoi":"acheter"}"#, r#"{"quoi":"actif","actif":true,"par_trade":1}"#] { if let Ok(Ordre::Actif { .. }) = serde_json::from_str(o) { continue; } assert!(serde_json::from_str::<Ordre>(o).is_err(), "{o}"); }
    let code = [include_str!("lib.rs"), include_str!("marche.rs"), include_str!("essai.rs"), include_str!("regle.rs")].concat();
    for m in [".post(", ".put(", ".delete(", "Authorization", "CB-ACCESS", "/orders", "secret"] { assert!(!code.contains(m), "{m}"); }
}
/// Avec les vrais prix et la vraie IA : `cargo test --release -p trading une_vraie_recherche -- --ignored --nocapture`.
#[tokio::test(flavor = "multi_thread")]
#[ignore = "demande Internet et Ollama"]
async fn une_vraie_recherche() {
    let d = tempfile::tempdir().unwrap();
    let c = Coeur::ouvrir(Arc::new(mains::Mains::ouvrir(mains::Dossiers { racine: d.path().join("donnees") })), coeur::ollama::Ollama::default());
    c.modeles.ajouter(&format!("ollama:{}", "qwen3.5:4b"), 1, false).unwrap();
    for b in ["memoire", "revisions", "sante", "trading"] { c.briques.regler(b, true).unwrap(); }
    let t = Arc::new(Trading::ouvrir(Arc::new(c)));
    t.ordre(Ordre::Actif { actif: true }).unwrap();
    for p in &PAIRES[..4] { t.ordre(Ordre::Paire { paire: p.to_string(), active: true }).unwrap(); }
    let j = t.coeur.mains.arret.jeton();
    let s = std::time::Instant::now();
    t.completer(&j, &|_, _| {}).await.unwrap();
    println!("prix en {} s", s.elapsed().as_secs());
    for m in t.vue()["marches"].as_array().unwrap() { println!("{} : {} heures, {} trous ({} h)", m["paire"], m["heures"], m["trous"], m["manquantes"]); }
    let s = std::time::Instant::now();
    println!("{} règles essayées en {} s", t.chercher(&j).await.unwrap(), s.elapsed().as_secs());
    for i in t.vue()["idees"].as_array().unwrap() { println!("{}\n   70 % : {} trades, t = {:.1} · 30 % : {} trades, t = {:.1} · {}", i["phrase"], i["reglage"]["trades"], i["reglage"]["t"].as_f64().unwrap(), i["intouche"]["trades"], i["intouche"]["t"].as_f64().unwrap(), i["intouche"]["raisons"]); }
}
