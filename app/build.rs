//! Prépare l'interface avant de l'enfermer dans le programme : les scripts du départ sont réunis en un seul fichier.
//! Une demande au lieu de 35 : l'ouverture est plus rapide. Les modèles 3D restent à part, chargés au besoin.
use std::{fs, path::Path};
#[path = "langue.rs"]
mod langue;

fn copier(de: &Path, vers: &Path) {
    fs::create_dir_all(vers).unwrap();
    for e in fs::read_dir(de).unwrap().flatten() {
        let cible = vers.join(e.file_name());
        if e.path().is_dir() { copier(&e.path(), &cible) } else { fs::copy(e.path(), &cible).unwrap(); }
    }
}

fn main() {
    // Windows ne donne que 1 Mo de pile au fil de la fenêtre, et les commandes y naissent : JARVIS s'arrêtait net sur la plus grosse.
    if std::env::var("CARGO_CFG_TARGET_ENV").as_deref() == Ok("msvc") { println!("cargo:rustc-link-arg-bins=/STACK:8388608"); }
    println!("cargo:rerun-if-changed=interface");
    println!("cargo:rerun-if-changed=langue.rs");
    let (de, vers) = (Path::new("interface"), Path::new("interface_prete"));
    for e in fs::read_dir(vers).into_iter().flatten().flatten() {
        if e.path().is_dir() { fs::remove_dir_all(e.path()).unwrap() } else if e.file_name() != ".gitkeep" { fs::remove_file(e.path()).unwrap() }
    }
    copier(de, vers);
    let dico = langue::Dico::dossier(&de.join("langues"));
    let (mut page, mut tout, mut tout_en) = (String::new(), String::new(), String::new());
    for ligne in fs::read_to_string(de.join("index.html")).unwrap().lines() {
        match ligne.trim().strip_prefix("<script src=\"").and_then(|l| l.strip_suffix("\" defer></script>")) {
            // Un script qui échoue n'arrête pas les suivants, comme avant.
            Some(f) => {
                let js = fs::read_to_string(de.join(f)).unwrap();
                tout.push_str(&format!("try {{\n{js}\n}} catch (e) {{ console.error(e); }}\n"));
                tout_en.push_str(&format!("try {{\n{}\n}} catch (e) {{ console.error(e); }}\n", langue::script(&js, &dico, &mut vec![])));
                fs::remove_file(vers.join(f)).unwrap();
            }
            None => { page.push_str(ligne); page.push('\n'); }
        }
    }
    let page = page.replacen("</body>", "  <script src=\"js/tout.js\" defer></script>\n</body>", 1);
    assert!(page.contains("js/tout.js") && tout.len() > 100_000, "l'interface n'a pas pu être réunie");
    fs::write(vers.join("index.en.html"), langue::page(&page, &dico, &mut vec![]).replacen("js/tout.js", "js/tout.en.js", 1)).unwrap();
    fs::write(vers.join("index.html"), page).unwrap();
    fs::write(vers.join("js/tout.js"), tout).unwrap();
    fs::write(vers.join("js/tout.en.js"), tout_en).unwrap();
    fs::remove_dir_all(vers.join("langues")).unwrap();
    // Chargés au besoin (vues de la mémoire, modèles 3D) : la page anglaise prend les siens.
    let en_anglais = |f: &Path, dossier: &str| {
        fs::create_dir_all(vers.join(dossier)).unwrap();
        fs::write(vers.join(dossier).join(f.file_name().unwrap()), langue::script(&fs::read_to_string(f).unwrap(), &dico, &mut vec![])).unwrap();
    };
    for f in ["reseau.js", "galaxie.js", "silhouette.js"] { en_anglais(&de.join("js").join(f), "js/vues-en"); }
    for e in fs::read_dir(de.join("js/modeles")).unwrap().flatten() { en_anglais(&e.path(), "js/modeles-en"); }
    tauri_build::build()
}
