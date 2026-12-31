//! L'index des disques : refait toutes les 6 heures, jamais pendant un jeu, seulement si Kayd l'a permis.

use crate::Etat;
use coeur::fichiers;
use std::{sync::atomic::Ordering::SeqCst, time::Duration};
use tauri::{AppHandle, Emitter, Manager};

const SIX_HEURES: i64 = 6 * 3600 * 1000;

/// Refait l'index. À appeler hors du fil de l'interface.
pub fn refaire(app: &AppHandle) -> Result<(), String> {
    let e = app.state::<Etat>();
    if e.indexation.swap(true, SeqCst) { return Err("L'indexation est déjà en cours.".into()); }
    let _ = app.emit("fichiers", ());
    let r = fichiers::indexer(&e.mains, &mains::disques::racines(), &crate::nuit::droit(app, &e.mains.arret.jeton(), crate::nuit::Tant::QuePasDeJeu));
    // Kayd a pu couper l'index entre-temps.
    if !e.coeur.reglages().fichiers_actif { fichiers::effacer(&e.mains); }
    e.indexation.store(false, SeqCst);
    let _ = app.emit("fichiers", ());
    r.map(|_| ()).map_err(|p| p.0)
}

pub fn veiller(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        loop {
            tokio::time::sleep(Duration::from_secs(60)).await;
            let a = app.clone();
            let _ = tauri::async_runtime::spawn_blocking(move || {
                let e = a.state::<Etat>();
                if !e.coeur.briques.active("disques") || !e.coeur.reglages().fichiers_actif || !crate::nuit::petits(&a) { return; }
                if chrono::Local::now().timestamp_millis() - fichiers::etat(&e.mains).t > SIX_HEURES { let _ = refaire(&a); }
            }).await;
        }
    });
}
