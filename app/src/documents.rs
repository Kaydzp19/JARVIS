//! Le dépôt de documents : glisser-déposer, dossiers surveillés, traitement un par un.

use crate::nuit::{droit, fin_du_jeu, libre, petits, Tant};
use crate::Etat;
use coeur::{documents, ollama::FOND};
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

/// Un lien YouTube : la vidéo prend son tour dans la même file.
pub fn recevoir_video(app: &AppHandle, lien: &str, titre: &str) -> Result<Value, String> {
    let e = app.state::<Etat>();
    if !e.coeur.briques.active(coeur::briques::DOCUMENTS) { return Err("Allume d'abord « Documents » dans le Catalogue.".into()); }
    documents::recevoir_video(&e.coeur, lien, titre).map_err(|p| p.0)?;
    let v = json!({ "recus": 1, "conversations": 0, "refus": [] });
    let _ = app.emit("documents", &v);
    Ok(v)
}

/// Vide la file d'attente. Faux si un autre long travail est en cours.
pub async fn traiter(app: &AppHandle, j: Jeton) -> bool {
    let e = app.state::<Etat>();
    let Some(_garde) = e.chantier.prendre() else { return false };
    FOND.scope(true, Box::pin(async {
        // Coupée par un jeu, la lecture reprend à la fin : le document en cours a gardé sa place.
        while { vider(app, &j, false, &|| true).await; j.vivant() && e.mains.presence.ia_en_pause() } { if !fin_du_jeu(app, &j).await { return; } }
        // Les longues vidéos passent quand personne n'est devant le PC.
        if libre(app) { vider(app, &droit(app, &j, Tant::QueLibre), true, &|| true).await; }
    })).await;
    true
}

/// Lit ce qui est prêt, un par un, et s'arrête dès qu'un jeu commence. La place des longs travaux est déjà prise par l'appelant.
/// `longues` : les longues vidéos aussi.
pub async fn vider(app: &AppHandle, j: &Jeton, longues: bool, continuer: &(dyn Fn() -> bool + Send + Sync)) {
    let j = &droit(app, j, Tant::QuePasDeJeu);
    let e = app.state::<Etat>();
    let c = e.coeur.clone();
    let suivi = |nom: &str, fait: usize, total: usize| {
        *e.document.lock().unwrap_or_else(|p| p.into_inner()) = Some(crate::nuit::Etape::de(nom, fait, total));
        let _ = app.emit("documents", ());
    };
    while j.vivant() && continuer() && c.briques.active(coeur::briques::DOCUMENTS) {
        let Some(r) = c.traiter_suivant(longues, j, &suivi).await else { break };
        // STOP, ou Ollama fermé : inutile d'insister sur les suivants.
        if r.is_err() && (!j.vivant() || c.ollama.version().await.is_none()) { break; }
        let _ = app.emit("memoire", ());
        // Rangé dans un projet fabriqué par Kayd : ses chaînes se mettent au travail.
        if let Ok(coeur::documents::Recu { projet: Some(p), note: Some(n), .. }) = &r {
            suivi("Gabarits", 0, 1);
            if !c.enchainer(p, n, j).await.is_empty() { let _ = app.emit("libres", ()); let _ = app.emit("memoire", ()); }
        }
    }
    *e.document.lock().unwrap_or_else(|p| p.into_inner()) = None;
    let _ = app.emit("documents", ());
}

/// Refait la fiche d'un document déjà rangé, ou fait celle d'une note.
pub async fn ficher(app: &AppHandle, empreinte: Option<String>, chemin: Option<String>) -> Result<String, String> {
    let e = app.state::<Etat>();
    let Some(_garde) = e.chantier.prendre() else { return Err(crate::revisions::OCCUPE.into()) };
    let (c, j) = (e.coeur.clone(), e.mains.arret.jeton());
    let suivi = |nom: &str, fait: usize, total: usize| {
        *e.document.lock().unwrap_or_else(|p| p.into_inner()) = Some(crate::nuit::Etape::de(nom, fait, total));
        let _ = app.emit("documents", ());
    };
    let r = FOND.scope(true, async { match (empreinte, chemin) {
        (Some(x), _) => c.ficher_document(&x, &j, &suivi).await.map(|_| x),
        (_, Some(n)) => match c.ficher_note(&n, &j, &suivi).await { Ok(Some(f)) => Ok(f.id), Ok(None) => Err(coeur::Panne("Cette note est trop courte pour avoir une fiche.".into())), Err(p) => Err(p) },
        _ => Err(coeur::Panne("Rien à analyser.".into())),
    } }).await;
    *e.document.lock().unwrap_or_else(|p| p.into_inner()) = None;
    let _ = app.emit("documents", ());
    r.map_err(|p| p.0)
}

/// À chaque passage de la veille : relever les dossiers de dépôt, puis traiter si l'IA est là.
pub async fn passage(app: &AppHandle) {
    let c = app.state::<Etat>().coeur.clone();
    // Un jeu ou un film en plein écran garde toute la carte graphique.
    if !petits(app) { return; }
    let c2 = c.clone();
    if tauri::async_runtime::spawn_blocking(move || documents::relever(&c2)).await.unwrap_or(0) > 0 { let _ = app.emit("documents", ()); }
    if c.modele_local().await.is_ok() && c.prochain(libre(app)).await.is_some() {
        // À part : la relecture des notes continue pendant ce temps.
        let app = app.clone();
        tauri::async_runtime::spawn(async move { let j = app.state::<Etat>().mains.arret.jeton(); traiter(&app, j).await; });
    }
}
