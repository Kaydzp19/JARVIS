//! Les anciens chats : regarder Téléchargements, importer, chercher. Tout reste sur le PC (`coeur/src/conversations.rs`).

use crate::Etat;
use coeur::conversations::{self, Depot, Import, Reglages};
use serde_json::{json, Value};
use std::path::PathBuf;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_dialog::DialogExt;

const PAUSE: Duration = Duration::from_secs(20);

pub fn veiller(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        let depot = std::sync::Arc::new(Depot::default());
        loop {
            tokio::time::sleep(PAUSE).await;
            let m = app.state::<Etat>().mains.clone();
            if !crate::briques::active(&app, "imports") || m.arret.est_arrete() || !Reglages::lire(&m).surveiller { continue; }
            let Some(d) = mains::telechargements() else { continue };
            let depot = depot.clone();
            for r in tauri::async_runtime::spawn_blocking(move || depot.passage(&m, &d)).await.unwrap_or_default() {
                // Raté : dit aussi, pour que Kayd ne croie pas que c'est rangé.
                let _ = app.emit("chats", json!({ "message": match r { Ok(i) => i.message, Err(p) => format!("Un export trouvé dans Téléchargements n'a pas pu être lu : {}", p.0) } }));
            }
        }
    });
}

#[tauri::command(async)]
pub fn chats(e: State<Etat>) -> Result<Value, String> { e.coeur.chats().map_err(|p| p.0) }
#[tauri::command(async)]
pub fn chats_regler(reglages: Reglages, app: AppHandle, e: State<Etat>) -> Result<(), String> {
    reglages.garder(&e.mains).map_err(|p| p.0)?;
    e.mains.journal.ecrire(mains::Evenement::Reglage { nom: "anciens chats".into() });
    let _ = app.emit("chats", ());
    Ok(())
}
#[tauri::command(async)]
pub fn chats_chercher(texte: String, e: State<Etat>) -> Result<Vec<conversations::Trouve>, String> { e.coeur.chats_chercher(&texte).map_err(|p| p.0) }
#[tauri::command(async)]
pub fn chat_lire(id: String, e: State<Etat>) -> Result<Vec<String>, String> { e.coeur.chat_lire(&id).map_err(|p| p.0) }

/// La fenêtre de Windows pour choisir un export. `None` : Kayd a fermé la fenêtre.
#[tauri::command(async)]
pub fn chats_importer(app: AppHandle, e: State<Etat>) -> Result<Option<Import>, String> {
    let Some(f) = app.dialog().file().set_title("Choisis le fichier téléchargé").add_filter("Export", &["zip", "json", "html"]).blocking_pick_file() else { return Ok(None) };
    let f: PathBuf = f.into_path().map_err(|_| "Fichier illisible.")?;
    e.mains.reprendre();
    let r = conversations::importer(&e.mains, &f, &e.mains.arret.jeton()).map(Some).map_err(|p| p.0);
    let _ = app.emit("chats", ());
    r
}
