//! La veille de la mémoire : relire les notes qui changent, calculer leurs vecteurs quand le PC est libre.

use crate::Etat;
use coeur::memoire::Memoire;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

/// Relit ce qui a changé et prévient l'interface. À appeler hors du fil de l'interface.
pub fn relire(app: &AppHandle) {
    let e = app.state::<Etat>();
    if coeur::boite::relever(&e.mains, &e.coeur.memoire) > 0 { let _ = app.emit("avalider", ()); }
    let avant = e.coeur.memoire.dernier();
    match e.coeur.memoire.actualiser() {
        Ok(b) => { if b.changees + b.retirees > 0 || (b.attendues, &b.conflits) != (avant.attendues, &avant.conflits) { let _ = app.emit("memoire", ()); } }
        Err(p) => { let _ = app.emit("memoire_panne", p.0); }
    }
}

pub fn veiller(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        loop {
            let a = app.clone();
            let _ = tauri::async_runtime::spawn_blocking(move || relire(&a)).await;
            vectoriser(&app).await;
            crate::documents::passage(&app).await;
            tokio::time::sleep(Duration::from_secs(20)).await;
        }
    });
}

/// Un peu à la fois. STOP suspend aussi ce travail.
async fn vectoriser(app: &AppHandle) {
    let c = app.state::<Etat>().coeur.clone();
    if c.mains.arret.est_arrete() || !c.memoire.reste_a_vectoriser() { return; }
    let noms: Vec<String> = c.ollama.modeles().await.unwrap_or_default().into_iter().map(|m| m.nom).collect();
    let Some(modele) = Memoire::modele_vecteurs(&noms) else { return };
    let j = c.mains.arret.jeton();
    if let Ok(reste) = c.memoire.vectoriser(&c.ollama, modele, 512, &j).await {
        if reste == 0 { let _ = app.emit("memoire", ()); }
    }
}
