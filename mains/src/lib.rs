//! `mains` : le SEUL code de JARVIS qui touche au PC.
//!
//! Règles, codées ici et nulle part ailleurs :
//! - une action = une variante de [`Action`]. Pas de PowerShell, pas de commande libre ;
//! - 4 verrous ([`Verrou`]) : supprimer définitivement, envoyer vers l'extérieur, argent, modifier le système.
//!   Chacun demande un clic dans une fenêtre Windows native, à chaque fois ;
//! - jamais d'écrasement de fichier ;
//! - tout passe au journal (sans aucun contenu) et s'annule quand c'est possible ;
//! - STOP arrête tout immédiatement.

mod action;
mod adresses;
pub mod ancien;
mod annuler;
pub mod atelier;
mod chemins;
mod coffre;
mod confirmer;
mod corbeille;
pub mod disques;
pub mod ecran;
pub mod enclos;
mod executer;
pub mod garde;
mod guet;
mod journal;
mod liens;
pub mod logiciels;
pub mod maj;
pub mod passage;
pub mod mcp_client;
pub mod media;
pub mod programmes;
pub mod presence;
pub mod priorite;
pub mod profils;
mod pieces;
pub mod publics;
mod rangement;
mod relier;
mod renommer;
pub mod sauvegarde;
mod secrets;
mod stop;
pub mod telemetrie;
pub mod veille;
pub mod video;

pub use action::{Action, Demande, Etat, Origine, Resultat, Verrou};
pub use annuler::Annulable;
pub use chemins::extension;
pub use coffre::{empreinte_flux, empreinte_octets, empreinte_texte, pas_telecharge, ne_pas_toucher, Fichier, Presence, Proposition, Version};
#[cfg(any(test, feature = "essais"))]
pub use confirmer::Confirmateur;
pub use confirmer::Reponse;
pub use executer::{EnAttente, Mains};
pub use coffre::Ecrite;
pub use guet::Guet;
pub use liens::{liens, Genre, Lien};
pub use pieces::genre_image;
pub use renommer::Deplace;
pub use journal::{Evenement, Ligne};
pub use rangement::{ecrire_atomique, ecrire_json, lire_json, telechargements, Dossiers};
pub use relier::Logiciel;
pub use stop::{Arret, Jeton};

/// Ce qui empêche une action (message prêt à être lu par Kayd).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Refus(pub String);

impl Refus {
    pub(crate) fn de(t: impl Into<String>) -> Self {
        Refus(t.into())
    }
}
impl std::fmt::Display for Refus {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.0)
    }
}
impl std::error::Error for Refus {}
impl From<std::io::Error> for Refus {
    fn from(e: std::io::Error) -> Self {
        use std::io::ErrorKind::*;
        Refus(match e.kind() {
            NotFound => "Introuvable.".into(),
            PermissionDenied => "Windows refuse l'accès.".into(),
            AlreadyExists => "Ce nom existe déjà : rien n'est écrasé.".into(),
            _ => format!("Erreur du disque ({}).", e.kind()),
        })
    }
}
