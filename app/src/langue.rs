//! L'essai de l'anglais : chaque phrase de l'interface a sa traduction, et rien ne casse les scripts.
#[path = "../langue.rs"]
#[allow(dead_code)]
mod outil;
use outil::*;
use std::path::Path;

fn fichiers(d: &Path, l: &mut Vec<std::path::PathBuf>) {
    for e in std::fs::read_dir(d).unwrap().flatten() { let p = e.path(); if p.is_dir() { fichiers(&p, l) } else if p.extension().is_some_and(|x| x == "js") { l.push(p) } }
}
#[test]
fn chaque_phrase_a_son_anglais() {
    let i = Path::new(env!("CARGO_MANIFEST_DIR")).join("interface");
    let d = Dico::lire(&std::fs::read_to_string(i.join("langues/en.json")).unwrap());
    let (mut l, mut manque) = (vec![], vec![]);
    for x in ["js", "widgets"] { fichiers(&i.join(x), &mut l); }
    l.sort();
    for f in l.iter().filter(|f| !f.to_string_lossy().contains("carte-fond")) { script(&std::fs::read_to_string(f).unwrap(), &d, &mut manque); }
    page(&std::fs::read_to_string(i.join("index.html")).unwrap(), &d, &mut manque);
    let mut vus = std::collections::BTreeSet::new();
    manque.retain(|m| vus.insert(m.clone()));
    if let Ok(f) = std::env::var("JARVIS_MANQUE") { std::fs::write(f, manque.join("\n")).unwrap(); }
    assert!(manque.is_empty(), "{} phrases sans anglais dans interface/langues/en.json, par exemple : {:?}", manque.len(), &manque[..manque.len().min(12)]);
}
#[test]
fn le_code_reste_du_code() {
    let d = Dico::lire(r#"{"mots":{"Ouvrir":"Open","note":"note!","L’IA dit":"The \"AI\" says"},"garder":[]}"#);
    let mut m = vec![];
    let js = "if (x === 'Ouvrir') y({ 'Ouvrir': /['\"]Ouvrir/g, text: 'Ouvrir' }); // 'Ouvrir'\nz(a ? 'Ouvrir' : ' L’IA dit ', a / 2, 'Fermé');";
    assert_eq!(script(js, &d, &mut m), "if (x === 'Ouvrir') y({ 'Ouvrir': /['\"]Ouvrir/g, text: \"Open\" }); // 'Ouvrir'\nz(a ? \"Open\" : \" The \\\"AI\\\" says \", a / 2, 'Fermé');");
    assert_eq!(m, ["Fermé"]);
    assert_eq!(page("<html lang=\"fr\"><b title=\"Ouvrir\">Ouvrir</b><!-- Ouvrir -->", &d, &mut m), "<html lang=\"en\"><b title=\"Open\">Open</b><!-- Ouvrir -->");
}
