//! Le passage à une nouvelle version : une sauvegarde vérifiée des données d'abord, la conversion ensuite.
//! Sans sauvegarde réussie, rien n'est converti : JARVIS s'ouvre avec les données telles quelles.

use crate::{rangement, sauvegarde, Refus};
use std::path::Path;

const MARQUE: &str = "version.json";
/// Ce que JARVIS écrit dès qu'il a servi.
const TRACES: &[&str] = &["donnees.json", "modeles.json", "ia.json", "entreprise.json", "briques.json", "coffre.json", "automates.json", "projets_libres.json"];

/// « 0.3.1 » et « 0.3.0 » rangent leurs données de la même façon.
fn famille(v: &str) -> String { v.split('.').take(2).collect::<Vec<_>>().join(".") }

/// À l'ouverture, avant que quoi que ce soit ne soit lu. `convertir` ne tourne qu'après une sauvegarde relue et comparée.
/// Rend la phrase à dire à Kayd. `None` : rien à changer.
pub fn passer(racine: &Path, version: &str, convertir: impl FnOnce(&Path) -> Result<Vec<String>, Refus>) -> Option<Result<String, Refus>> {
    let f = racine.join(MARQUE);
    let marquer = || rangement::ecrire_json(&f, &version);
    if rangement::lire_json::<String>(&f).is_some_and(|v| famille(&v) == famille(version)) { return None; }
    if !TRACES.iter().any(|t| racine.join(t).is_file()) { let _ = marquer(); return None; }
    Some((|| {
        // Une conversion ratée la dernière fois : la sauvegarde d'alors est la bonne, on ne l'use pas avec des copies plus récentes.
        let quoi = format!("avant-{}", famille(version));
        if !sauvegarde::deja(racine, &quoi) { sauvegarde::donnees_seules(racine, &quoi).map_err(|e| Refus(format!("la sauvegarde avant la mise à jour n'a pas pu se faire : {}", e.0)))?; }
        let abimes = sauvegarde::illisibles(racine);
        let mut dit = convertir(racine).map_err(|e| Refus(format!("leur mise à jour s'est arrêtée (la sauvegarde d'avant est gardée) : {}", e.0)))?;
        if !abimes.is_empty() { dit.push(format!("Illisible, laissé tel quel : {}.", abimes.join(", "))); }
        marquer()?;
        Ok(format!("JARVIS {} est installé. Tes données sont gardées, et une sauvegarde a été faite avant.{}", famille(version), dit.iter().map(|d| format!(" {d}")).collect::<String>()))
    })())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn sauvegarde_puis_conversion_une_seule_fois() {
        let d = tempfile::tempdir().unwrap();
        // Une première installation : rien à convertir.
        assert!(passer(d.path(), "0.3.0", |_| panic!("rien à convertir")).is_none());
        std::fs::remove_file(d.path().join(MARQUE)).unwrap();
        std::fs::write(d.path().join("modeles.json"), "{\"miens\":[]}").unwrap();
        let r = passer(d.path(), "0.3.0", |r| { std::fs::write(r.join("modeles.json"), "{}").unwrap(); Ok(vec!["Fait.".into()]) }).unwrap().unwrap();
        assert!(r.ends_with("Fait."), "{r}");
        let l = std::fs::read_dir(d.path().join("sauvegardes/completes")).unwrap().flatten().map(|e| e.path()).find(|p| p.extension().is_some_and(|x| x == "zip")).unwrap();
        assert!(sauvegarde::verifier(&l).unwrap().contains_key("donnees/modeles.json"));
        assert!(passer(d.path(), "0.3.4", |_| panic!("déjà fait")).is_none());
    }
    /// Un réglage coupé en deux n'empêche ni la sauvegarde ni le passage : il est nommé.
    #[test]
    fn un_fichier_abime_ne_bloque_pas() {
        let d = tempfile::tempdir().unwrap();
        std::fs::create_dir_all(d.path().join("originaux")).unwrap();
        for (f, t) in [("modeles.json", "{}"), ("routines.json", "{\"a\":"), ("originaux/film.mp4", "x")] { std::fs::write(d.path().join(f), t).unwrap(); }
        let r = passer(d.path(), "0.3.0", |_| Ok(vec![])).unwrap().unwrap();
        assert!(r.contains("routines.json"), "{r}");
        let l = std::fs::read_dir(d.path().join("sauvegardes/completes")).unwrap().flatten().map(|e| e.path()).find(|p| p.extension().is_some_and(|x| x == "zip")).unwrap();
        let t = sauvegarde::verifier(&l).unwrap();
        assert!(t.contains_key("donnees/routines.json") && !t.contains_key("donnees/originaux/film.mp4"));
    }
    #[test]
    fn sans_sauvegarde_rien_ne_change() {
        let d = tempfile::tempdir().unwrap();
        std::fs::write(d.path().join("modeles.json"), "{}").unwrap();
        std::fs::write(d.path().join("sauvegardes"), "un fichier à la place du dossier").unwrap();
        assert!(passer(d.path(), "0.3.0", |_| panic!("interdit")).unwrap().is_err());
    }
}
