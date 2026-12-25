//! Les données de l'interface (%APPDATA%\JARVIS\donnees.json) et leurs sauvegardes de chaque jour.

use mains::{Dossiers, Refus};
use serde_json::Value;
use std::path::PathBuf;
use std::sync::Mutex;

pub struct Donnees {
    fichier: PathBuf,
    sauvegardes: PathBuf,
    verrou: Mutex<()>,
}

const JOURS_GARDES: usize = 30;

impl Donnees {
    pub fn ouvrir(d: &Dossiers) -> Self {
        let x = Donnees { fichier: d.racine.join("donnees.json"), sauvegardes: d.sauvegardes(), verrou: Mutex::default() };
        x.sauvegarde_du_jour();
        x
    }
    pub fn lire(&self) -> Option<Value> {
        mains::lire_json(&self.fichier)
    }
    pub fn ecrire(&self, v: &Value) -> Result<(), Refus> {
        if !v.is_object() { return Err(Refus("Données illisibles.".into())); }
        let _garde = self.verrou.lock().unwrap_or_else(|p| p.into_inner());
        mains::ecrire_json(&self.fichier, v)
    }
    fn sauvegarde_du_jour(&self) {
        // Seulement une version lisible : un fichier abîmé ne remplace pas une bonne sauvegarde.
        let Some(v) = self.lire() else { return };
        let f = self.sauvegardes.join(format!("donnees-{}.json", chrono::Local::now().format("%Y-%m-%d")));
        if f.exists() || std::fs::create_dir_all(&self.sauvegardes).is_err() { return; }
        let _ = mains::ecrire_atomique(&f, v.to_string().as_bytes());
        let mut l: Vec<PathBuf> = std::fs::read_dir(&self.sauvegardes).into_iter().flatten().flatten().map(|e| e.path())
            .filter(|p| p.file_name().is_some_and(|n| n.to_string_lossy().starts_with("donnees-"))).collect();
        l.sort();
        for vieux in l.iter().rev().skip(JOURS_GARDES) { let _ = std::fs::remove_file(vieux); }
    }
}
