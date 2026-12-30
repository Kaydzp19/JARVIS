//! Les fichiers de JARVIS lui-même (%APPDATA%\JARVIS) : écriture atomique, copie de secours.

use crate::Refus;
use serde::{de::DeserializeOwned, Serialize};
use std::io::Write;
use std::path::{Path, PathBuf};

/// La coque a son dossier à elle, dans celui de JARVIS : ce que la 0.1 avait rangé là reste à part, intact.
pub const COQUE: &str = "coque";

/// Où JARVIS range ses affaires.
#[derive(Debug, Clone)]
pub struct Dossiers {
    pub racine: PathBuf,
}

impl Dossiers {
    pub fn du_pc() -> Result<Self, Refus> {
        // JARVIS_DONNEES : seulement pour les essais automatiques, avec un dossier jetable.
        let base = match std::env::var_os("JARVIS_DONNEES").filter(|d| !d.is_empty()) {
            Some(d) => PathBuf::from(d),
            None => dirs::config_dir().ok_or_else(|| Refus::de("Dossier de données introuvable."))?.join("JARVIS"),
        };
        let racine = base.join(COQUE);
        std::fs::create_dir_all(&racine)?;
        Ok(Dossiers { racine })
    }
    /// Le dossier de JARVIS tout entier, données de la 0.1 comprises. Hors de la coque (essais) : le même.
    pub fn base(racine: &Path) -> &Path {
        match racine.parent() { Some(p) if racine.file_name().is_some_and(|n| n == COQUE) => p, _ => racine }
    }
    pub fn notes(&self) -> PathBuf {
        self.racine.join("notes")
    }
    pub fn journal(&self) -> PathBuf {
        self.racine.join("journal")
    }
    pub fn sauvegardes(&self) -> PathBuf {
        self.racine.join("sauvegardes")
    }
    /// Dossier vide où tournent les programmes lancés par JARVIS.
    pub fn travail(&self) -> PathBuf {
        self.racine.join("travail")
    }
}

/// Le dossier Téléchargements de Kayd ; dans un essai automatique, celui du dossier jetable.
pub fn telechargements() -> Option<PathBuf> {
    match std::env::var_os("JARVIS_DONNEES").filter(|d| !d.is_empty()) { Some(d) => Some(PathBuf::from(d).join("Telechargements")), None => dirs::download_dir() }
}

/// Écrit tout, ou rien : fichier temporaire à côté, vidé sur le disque, puis renommé.
pub fn ecrire_atomique(cible: &Path, octets: &[u8]) -> std::io::Result<()> {
    let parent = cible.parent().ok_or(std::io::ErrorKind::InvalidInput)?;
    std::fs::create_dir_all(parent)?;
    let nom = cible.file_name().unwrap_or_default().to_string_lossy();
    // Deux écritures en même temps n'ont jamais le même fichier de passage.
    static NUMERO: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
    let temp = parent.join(format!(".{nom}.{}-{}.tmp", std::process::id(), NUMERO.fetch_add(1, std::sync::atomic::Ordering::Relaxed)));
    let ecrit = (|| {
        let mut f = std::fs::File::create(&temp)?;
        f.write_all(octets)?;
        f.sync_all()?;
        drop(f);
        std::fs::rename(&temp, cible)
    })();
    if ecrit.is_err() {
        let _ = std::fs::remove_file(&temp);
    }
    ecrit
}

/// Écrit un fichier de réglages, en gardant la version d'avant (`.avant`).
pub fn ecrire_json<T: Serialize>(cible: &Path, v: &T) -> Result<(), Refus> {
    let octets = serde_json::to_vec(v).map_err(|e| Refus::de(e.to_string()))?;
    // Un fichier abîmé ne remplace jamais la bonne version d'avant : il est mis de côté.
    if let Ok(t) = std::fs::read(cible) {
        if serde_json::from_slice::<serde::de::IgnoredAny>(&t).is_ok() { let _ = std::fs::copy(cible, cible.with_extension("avant")); } else { let _ = std::fs::rename(cible, cible.with_extension("abime")); }
    }
    Ok(ecrire_atomique(cible, &octets)?)
}

/// Lit un fichier de réglages ; s'il est abîmé, essaie la version d'avant.
pub fn lire_json<T: DeserializeOwned>(cible: &Path) -> Option<T> {
    [cible.to_path_buf(), cible.with_extension("avant")].iter()
        .find_map(|p| serde_json::from_slice(&std::fs::read(p).ok()?).ok())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn un_fichier_abime_reprend_la_version_d_avant() {
        let d = tempfile::tempdir().unwrap();
        let f = d.path().join("a.json");
        ecrire_json(&f, &vec![1]).unwrap();
        ecrire_json(&f, &vec![1, 2]).unwrap();
        assert_eq!(lire_json::<Vec<i32>>(&f), Some(vec![1, 2]));
        std::fs::write(&f, b"[1, 2").unwrap();
        assert_eq!(lire_json::<Vec<i32>>(&f), Some(vec![1]));
        ecrire_json(&f, &vec![9]).unwrap();
        assert_eq!((lire_json::<Vec<i32>>(&f), std::fs::read(f.with_extension("avant")).unwrap(), std::fs::read(f.with_extension("abime")).unwrap()), (Some(vec![9]), b"[1]".to_vec(), b"[1, 2".to_vec()));
        assert!(std::fs::read_dir(d.path()).unwrap().flatten().all(|e| !e.file_name().to_string_lossy().ends_with(".tmp")));
    }
}
