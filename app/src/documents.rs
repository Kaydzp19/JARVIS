//! Le dépôt de documents : glisser-déposer, dossiers surveillés, traitement un par un.

use crate::Etat;
use coeur::documents;
use mains::Jeton;
use serde_json::{json, Value};
use std::path::PathBuf;
use tauri::{AppHandle, Emitter, Manager};

/// Reçoit des fichiers choisis ou glissés par Kayd.
pub fn recevoir(app: &AppHandle, fichiers: Vec<PathBuf>) -> Value {
    let e = app.state::<Etat>();
    let (mut recus, mut conversations, mut refus) = (0, 0, Vec::new());
    for f in fichiers.into_iter().take(200) {
        let export = coeur::conversations::est_export(&f);
        let (brique, nom) = if export { ("imports", "Import des conversations") } else { (coeur::briques::DOCUMENTS, "Documents") };
        if !e.coeur.briques.active(brique) { refus.push(format!("{} : allume d'abord « {nom} » dans le Catalogue.", f.file_name().unwrap_or_default().to_string_lossy())); continue; }
        let r = if export { coeur::conversations::importer(&e.mains, &f, &e.mains.arret.jeton()).map(|i| conversations += i.total) } else { documents::recevoir(&e.coeur, &f, None).map(|_| recus += 1) };
        match r {
            Ok(()) => {}
            Err(p) => refus.push(format!("{} : {}", f.file_name().unwrap_or_default().to_string_lossy(), p.0)),
        }
    }
    let v = json!({ "recus": recus, "conversations": conversations, "refus": refus });
    let _ = app.emit("documents", &v);
    if conversations > 0 { let _ = app.emit("chats", ()); }
    v
}

/// Vide la file d'attente. Faux si un autre long travail est en cours.
pub async fn traiter(app: &AppHandle, j: Jeton) -> bool {
    let e = app.state::<Etat>();
    let Some(_garde) = e.chantier.prendre() else { return false };
    let c = e.coeur.clone();
    let suivi = |nom: &str, fait: usize, total: usize| {
        *e.document.lock().unwrap_or_else(|p| p.into_inner()) = Some(crate::nuit::Etape::de(nom, fait, total));
        let _ = app.emit("documents", ());
    };
    while j.vivant() {
        let Some(r) = c.traiter_document(&j, &suivi).await else { break };
        // STOP, ou Ollama fermé : inutile d'insister sur les suivants.
        if r.is_err() && (!j.vivant() || c.ollama.version().await.is_none()) { break; }
        let _ = app.emit("memoire", ());
        // Rangé dans un projet fabriqué par Kayd : ses chaînes se mettent au travail.
        if let Ok(coeur::documents::Recu { projet: Some(p), note: Some(n), .. }) = &r {
            suivi("Gabarits", 0, 1);
            if !c.enchainer(p, n, &j).await.is_empty() { let _ = app.emit("libres", ()); let _ = app.emit("memoire", ()); }
        }
    }
    *e.document.lock().unwrap_or_else(|p| p.into_inner()) = None;
    let _ = app.emit("documents", ());
    true
}

/// À chaque passage de la veille : relever les dossiers de dépôt, puis traiter si l'IA est là.
pub async fn passage(app: &AppHandle) {
    let c = app.state::<Etat>().coeur.clone();
    // Un jeu ou un film en plein écran garde toute la carte graphique.
    if c.mains.arret.est_arrete() || mains::veille::plein_ecran() { return; }
    let c2 = c.clone();
    if tauri::async_runtime::spawn_blocking(move || documents::relever(&c2)).await.unwrap_or(0) > 0 { let _ = app.emit("documents", ()); }
    let attend = documents::liste(&c).iter().any(|r| r.etat == "en attente");
    if attend && c.modele_local().await.is_ok() {
        // À part : la relecture des notes continue pendant ce temps.
        let app = app.clone();
        tauri::async_runtime::spawn(async move { let j = app.state::<Etat>().mains.arret.jeton(); traiter(&app, j).await; });
    }
}
