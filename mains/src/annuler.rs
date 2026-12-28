//! Annuler : chaque action réversible laisse de quoi revenir en arrière.

use crate::{rangement, Refus};
use chrono::{DateTime, Local};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

/// Comment défaire une action.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "faire", rename_all = "snake_case")]
pub enum Inverse {
    /// Ce qui a été créé part à la corbeille, s'il n'a pas changé depuis.
    Retirer { chemin: PathBuf, empreinte: String },
    Remettre { de: PathBuf, vers: PathBuf },
    SortirDeLaCorbeille { original: PathBuf, supprime: i64 },
    /// Une note reprend sa version d'avant (ou part à la corbeille si elle était nouvelle).
    Note { chemin: String, empreinte: String, version: Option<i64> },
    /// Des fichiers du coffre reprennent leur place, et les notes qui les citaient leur texte (chemin → empreinte, version d'avant).
    Deplacement { fichiers: Vec<(String, String)>, textes: BTreeMap<String, (String, i64)>, vider: bool },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Annulable {
    pub numero: u64,
    pub t: DateTime<Local>,
    pub titre: String,
    pub inverse: Inverse,
}

pub struct Registre {
    fichier: PathBuf,
    liste: Mutex<Vec<Annulable>>,
}

impl Registre {
    pub fn ouvrir(fichier: PathBuf) -> Self {
        let liste = rangement::lire_json(&fichier).unwrap_or_default();
        Registre { fichier, liste: Mutex::new(liste) }
    }
    pub fn ajouter(&self, titre: String, inverse: Inverse) -> u64 {
        let mut l = self.liste.lock().unwrap_or_else(|p| p.into_inner());
        let t = Local::now();
        let numero = l.last().map_or(0, |a| a.numero).max(t.timestamp_millis() as u64) + 1;
        l.push(Annulable { numero, t, titre, inverse });
        let trop = l.len().saturating_sub(500);
        l.drain(..trop);
        let _ = rangement::ecrire_json(&self.fichier, &*l);
        numero
    }
    /// La même action a continué : ce qu'il faut défaire a changé.
    pub fn changer(&self, numero: u64, inverse: Inverse) {
        let mut l = self.liste.lock().unwrap_or_else(|p| p.into_inner());
        if let Some(a) = l.iter_mut().find(|a| a.numero == numero) { a.inverse = inverse; }
        let _ = rangement::ecrire_json(&self.fichier, &*l);
    }
    pub fn liste(&self) -> Vec<Annulable> {
        self.liste.lock().unwrap_or_else(|p| p.into_inner()).iter().rev().cloned().collect()
    }
    pub fn trouver(&self, numero: u64) -> Option<Annulable> {
        self.liste().into_iter().find(|a| a.numero == numero)
    }
    pub fn oublier(&self, numero: u64) {
        let mut l = self.liste.lock().unwrap_or_else(|p| p.into_inner());
        l.retain(|a| a.numero != numero);
        let _ = rangement::ecrire_json(&self.fichier, &*l);
    }
}

/// Nombre de fichiers, taille totale et dernière date : change dès que quelqu'un y touche.
pub fn empreinte(p: &Path) -> String {
    let (mut n, mut octets, mut date) = (0u64, 0u64, 0u128);
    let mut a_voir = vec![p.to_path_buf()];
    while let Some(c) = a_voir.pop() {
        let Ok(m) = std::fs::symlink_metadata(&c) else { return "illisible".into() };
        n += 1;
        if m.is_dir() {
            a_voir.extend(std::fs::read_dir(&c).into_iter().flatten().flatten().map(|e| e.path()));
        } else {
            octets += m.len();
            date = date.max(m.modified().ok().and_then(|d| d.duration_since(std::time::UNIX_EPOCH).ok()).map_or(0, |d| d.as_millis()));
        }
    }
    format!("{n}-{octets}-{date}")
}

pub fn sortir_de_la_corbeille(original: &Path, supprime: i64) -> Result<(), Refus> {
    if std::fs::symlink_metadata(original).is_ok() {
        return Err(Refus::de("Un autre fichier porte ce nom maintenant : rien n'est écrasé."));
    }
    let l = trash::os_limited::list().map_err(|_| Refus::de("La corbeille est illisible."))?;
    let e = l.into_iter().filter(|i| i.original_path() == original && (i.time_deleted - supprime).abs() <= 5)
        .max_by_key(|i| i.time_deleted).ok_or_else(|| Refus::de("Ce n'est plus dans la corbeille."))?;
    trash::os_limited::restore_all([e]).map_err(|_| Refus::de("La corbeille refuse de rendre le fichier."))
}

/// Le moment de mise à la corbeille, si l'élément y est bien arrivé.
pub fn dans_la_corbeille(original: &Path, depuis: i64) -> Option<i64> {
    trash::os_limited::list().ok()?.into_iter()
        .filter(|i| i.original_path() == original && i.time_deleted >= depuis - 2).map(|i| i.time_deleted).max()
}
