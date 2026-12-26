//! `coeur` : l'intelligence de JARVIS.
//!
//! - `ollama`  : l'IA locale, en flux ;
//! - `claude`  : le forfait Claude de Kayd par `claude -p` (coupé par défaut, jamais de clé payante) ;
//! - `routeur` : le modèle le moins coûteux qui suffit, une seule escalade après un échec ;
//! - `budget`  : la part du forfait réservée à JARVIS ;
//! - `sensible`: ce qui ne quitte jamais le PC ;
//! - `banc`    : l'examen en français qui choisit le modèle local.
//!
//! Ce module ne connaît aucun domaine particulier : les mots privés d'un projet viennent de son manifeste.

pub mod agenda;
pub mod banc;
pub mod budget;
pub mod claude;
pub mod conversation;
pub mod memoire;
pub mod boite;
pub mod conversations;
pub mod developpeur;
pub mod digestion;
pub mod documents;
pub mod entreprise;
pub mod ecran;
pub mod fichiers;
pub mod hologramme;
pub mod labo;
pub mod lecons;
pub mod libres;
pub mod majour;
pub mod mcp;
pub mod nuages;
pub mod nuit;
pub mod ollama;
pub mod outils;
pub mod outils_mcp;
pub mod reglages;
pub mod routeur;
pub mod routines;
pub mod sensible;
pub mod telecharger;

pub use conversation::{Coeur, Demande, Evenement, Message};
pub use reglages::Reglages;

/// Une panne expliquée en français simple.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Panne(pub String);
impl Panne {
    pub fn de(t: impl Into<String>) -> Self {
        Panne(t.into())
    }
}
impl std::fmt::Display for Panne {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.0)
    }
}
impl std::error::Error for Panne {}

/// Attend une réponse, mais s'arrête dans les 50 ms qui suivent un STOP.
pub(crate) async fn ou_stop<T>(j: &mains::Jeton, f: impl std::future::Future<Output = T>) -> Result<T, Panne> {
    tokio::pin!(f);
    loop {
        if !j.vivant() {
            return Err(Panne::de(ARRETE));
        }
        tokio::select! {
            r = &mut f => return Ok(r),
            _ = tokio::time::sleep(std::time::Duration::from_millis(50)) => {}
        }
    }
}
pub const ARRETE: &str = "Arrêté par STOP.";
