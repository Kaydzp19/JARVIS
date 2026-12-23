//! Le journal : un fichier par mois, une ligne par événement. AUCUN contenu : ni texte, ni nom de fichier, ni adresse.
//! Le type [`Evenement`] ne laisse pas de place à un contenu.

use crate::{Etat, Origine, Verrou};
use chrono::{DateTime, Local};
use serde::{Deserialize, Serialize};
use std::io::Write;
use std::path::PathBuf;
use std::sync::Mutex;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(tag = "genre", rename_all = "snake_case")]
pub enum Evenement {
    /// JARVIS a démarré.
    Demarrage,
    Stop,
    Reprise,
    Action { nom: String, origine: Origine, etat: Etat, verrou: Option<Verrou>, extension: String, numero: Option<u64> },
    Annulation { numero: u64, etat: Etat },
    /// Un choix du routeur : quel modèle, pourquoi, combien.
    Ia { modele: String, raison: String, reussi: bool, ms: u64, jetons_lus: u64, jetons_ecrits: u64 },
    Reglage { nom: String },
    Note { quoi: String },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Ligne {
    pub t: DateTime<Local>,
    #[serde(flatten)]
    pub evenement: Evenement,
}

pub struct Journal {
    dossier: PathBuf,
    verrou: Mutex<()>,
}

/// Un nom court et sans surprise (modèle, agent, réglage) : lettres, chiffres et quelques signes, 60 au plus.
fn court(t: &str) -> String {
    t.chars().filter(|c| c.is_alphanumeric() || " .:-_/'%,".contains(*c)).take(60).collect()
}

impl Journal {
    pub fn nouveau(dossier: PathBuf) -> Self {
        Journal { dossier, verrou: Mutex::new(()) }
    }
    pub fn ecrire(&self, e: Evenement) {
        let e = match e {
            Evenement::Ia { modele, raison, reussi, ms, jetons_lus, jetons_ecrits } =>
                Evenement::Ia { modele: court(&modele), raison: court(&raison), reussi, ms, jetons_lus, jetons_ecrits },
            Evenement::Reglage { nom } => Evenement::Reglage { nom: court(&nom) },
            Evenement::Note { quoi } => Evenement::Note { quoi: court(&quoi) },
            autre => autre,
        };
        let l = Ligne { t: Local::now(), evenement: e };
        let _garde = self.verrou.lock().unwrap_or_else(|p| p.into_inner());
        let ecrit = (|| -> std::io::Result<()> {
            std::fs::create_dir_all(&self.dossier)?;
            let f = self.dossier.join(format!("{}.jsonl", l.t.format("%Y-%m")));
            let mut f = std::fs::OpenOptions::new().create(true).append(true).open(f)?;
            f.write_all((serde_json::to_string(&l)? + "\n").as_bytes())
        })();
        if let Err(e) = ecrit {
            eprintln!("journal : écriture impossible ({e})");
        }
    }
    /// Les dernières lignes, la plus récente d'abord (ce mois-ci et le précédent).
    pub fn lire(&self, max: usize) -> Vec<Ligne> {
        let mut fichiers: Vec<_> = std::fs::read_dir(&self.dossier).into_iter().flatten().flatten().map(|f| f.path())
            .filter(|p| p.extension().is_some_and(|e| e == "jsonl")).collect();
        fichiers.sort();
        let mut res = Vec::new();
        for f in fichiers.iter().rev() {
            let t = std::fs::read_to_string(f).unwrap_or_default();
            res.extend(t.lines().rev().filter_map(|l| serde_json::from_str(l).ok()).take(max - res.len()));
            if res.len() >= max {
                break;
            }
        }
        res
    }
}
