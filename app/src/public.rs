//! Les contenus publics analysés en ligne : la file (Gemini gratuit, ou Grok si Kayd le paie) et « Comparer ».
//! Tout est décidé dans `coeur/src/analyse/public.rs` ; ici, quand le faire et comment le montrer.

use crate::Etat;
use serde_json::{json, Value};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, State};

/// Une analyse en ligne à la fois : la file attend la fin d'une comparaison.
static OCCUPE: AtomicBool = AtomicBool::new(false);
static EN_COURS: Mutex<Option<crate::nuit::Etape>> = Mutex::new(None);
struct Garde;
impl Garde { fn prendre() -> Option<Self> { (!OCCUPE.swap(true, Ordering::SeqCst)).then_some(Garde) } }
impl Drop for Garde { fn drop(&mut self) { OCCUPE.store(false, Ordering::SeqCst); *EN_COURS.lock().unwrap_or_else(|p| p.into_inner()) = None; } }
fn nouvelles(app: &AppHandle) { let _ = app.emit("public", ()); }

pub fn veiller(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        loop {
            tokio::time::sleep(Duration::from_secs(30)).await;
            let (c, j) = { let e = app.state::<Etat>(); (e.coeur.clone(), e.mains.arret.jeton()) };
            if !j.vivant() || !(c.briques.active("x") || c.briques.active(coeur::briques::DOCUMENTS) || c.briques.active("youtube")) { continue; }
            if c.public_du() {
                let Some(_g) = Garde::prendre() else { continue };
                if c.public_suivant(&j).await.is_some() { nouvelles(&app); }
            } else if crate::nuit::petits(&app) && c.local_du(crate::nuit::libre(&app)) {
                // Sans clé Gemini, le PC lit lui-même ; un long travail à la fois.
                let e = app.state::<Etat>();
                let (Some(_c), Some(_g)) = (e.chantier.prendre(), Garde::prendre()) else { continue };
                // Les courtes d'abord ; une longue s'arrête dès que Kayd revient.
                let longue = !c.local_du(false);
                let j = crate::nuit::droit(&app, &j, if longue { crate::nuit::Tant::QueLibre } else { crate::nuit::Tant::QuePasDeJeu });
                if coeur::ollama::FOND.scope(true, c.local_suivant(longue, &j)).await.is_some() { nouvelles(&app); }
            }
        }
    });
}

#[tauri::command(async)]
pub fn public(e: State<Etat>) -> Value {
    let mut v = e.coeur.public_vue();
    v["web"] = e.coeur.web_vue();
    let c = e.coeur.comparaison();
    v["comparaison"] = if c.quand.is_some() { json!(c) } else { Value::Null };
    v["en_cours"] = json!(*EN_COURS.lock().unwrap_or_else(|p| p.into_inner()));
    // Les fiches faites en ligne, sans leur contenu complet.
    v["fiches"] = json!(coeur::analyse::liste(&e.coeur, 400).into_iter().filter(|f| f.public).take(60).collect::<Vec<_>>());
    v
}
#[tauri::command(async)]
pub fn public_ordre(quoi: String, id: String, app: AppHandle, e: State<Etat>) -> Result<(), String> {
    let r = match quoi.as_str() { "retirer" => e.coeur.public_retirer(&id), "reessayer" => e.coeur.public_reessayer(&id), _ => return Err("Demande inconnue.".into()) };
    nouvelles(&app);
    r.map_err(|p| p.0)
}
/// Lance la comparaison en arrière-plan. `ids` vide : JARVIS prend les plus récents.
#[tauri::command]
pub async fn public_comparer(ids: Vec<String>, grok: bool, app: AppHandle) -> Result<(), String> {
    let g = Garde::prendre().ok_or("Une analyse est déjà en cours : réessaie dans un instant.")?;
    let (c, l, j) = { let e = app.state::<Etat>(); e.mains.reprendre(); (e.coeur.clone(), e.x.a_comparer(&ids), e.mains.arret.jeton()) };
    if l.is_empty() { return Err("Aucun post public avec une vidéo pour l'instant.".into()); }
    tauri::async_runtime::spawn(async move {
        let _g = g;
        let a = app.clone();
        let r = c.comparer(l, grok, &j, &move |nom, fait, total| { *EN_COURS.lock().unwrap_or_else(|p| p.into_inner()) = Some(crate::nuit::Etape::de(nom, fait, total)); nouvelles(&a); }).await;
        drop(_g);
        let _ = app.emit("public", match r { Ok(_) => json!({ "message": "La comparaison est prête." }), Err(p) => json!({ "message": p.0 }) });
    });
    Ok(())
}
