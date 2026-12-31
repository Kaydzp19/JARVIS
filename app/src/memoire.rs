//! La veille de la mémoire : relire les notes qui changent, calculer leurs vecteurs quand le PC est libre.

use crate::nuit::{droit, petits, Tant};
use crate::Etat;
use mains::Guet;
use serde_json::json;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

/// Windows prévient dès qu'une note change ailleurs. Un seul guet, sur le coffre d'aujourd'hui.
static GUET: Mutex<Option<Guet>> = Mutex::new(None);
/// La note que Kayd est en train d'écrire : une image déposée sur la fenêtre va dedans.
static ECRITE: Mutex<Option<String>> = Mutex::new(None);

/// Relit ce qui a changé et prévient l'interface. À appeler hors du fil de l'interface.
pub fn relire(app: &AppHandle) {
    let e = app.state::<Etat>();
    guetter(app);
    if coeur::boite::relever(&e.mains, &e.coeur.memoire) > 0 { let _ = app.emit("avalider", ()); }
    let avant = e.coeur.memoire.dernier();
    match e.coeur.memoire.actualiser() {
        Ok(b) => { if b.changees + b.retirees > 0 || (b.attendues, &b.conflits) != (avant.attendues, &avant.conflits) { let _ = app.emit("memoire", ()); } }
        Err(p) => { let _ = app.emit("memoire_panne", p.0); }
    }
}

/// Le guet suit le coffre choisi ; sans lui, le passage des 20 secondes suffit, en plus lent.
fn guetter(app: &AppHandle) {
    let d = app.state::<Etat>().mains.coffre();
    let voulu = utile(app) && d.is_dir();
    let mut g = GUET.lock().unwrap_or_else(|p| p.into_inner());
    if voulu && g.as_ref().is_some_and(|g| g.dossier == d && g.ecoute()) { return; }
    *g = None;
    if !voulu { return; }
    let a = app.clone();
    *g = Guet::poster(&d, move |l| {
        // D'abord la note ouverte, tout de suite ; l'index ensuite. À part : le guet n'attend pas, et peut être remplacé d'ici.
        let _ = a.emit("notes_changees", &l);
        let a = a.clone();
        std::thread::spawn(move || relire(&a));
    }).ok();
}

pub fn ecrite(note: Option<String>) {
    *ECRITE.lock().unwrap_or_else(|p| p.into_inner()) = note;
}
/// Des fichiers lâchés sur la fenêtre. Pendant que Kayd écrit une note, les images vont dans la note ; le reste suit son chemin habituel.
pub fn deposer(app: &AppHandle, l: Vec<PathBuf>) -> Vec<PathBuf> {
    let Some(note) = ECRITE.lock().unwrap_or_else(|p| p.into_inner()).clone() else { return l };
    let e = app.state::<Etat>();
    let (mut liens, mut refus, mut reste) = (Vec::new(), Vec::new(), Vec::new());
    for p in l {
        let nom = p.file_name().unwrap_or_default().to_string_lossy().into_owned();
        if !["png", "jpg", "jpeg", "webp", "gif"].iter().any(|x| p.extension().is_some_and(|e| e.eq_ignore_ascii_case(x))) { reste.push(p); continue; }
        // La taille d'abord : une image de 2 Go n'est pas lue pour rien.
        let o = std::fs::metadata(&p).ok().filter(|m| m.is_file() && m.len() <= 25_000_000).and_then(|_| std::fs::read(&p).ok());
        match o.map(|o| e.mains.image_coller(&o, Some(&nom), &note)) {
            Some((_, Some(lien))) => liens.push(lien),
            Some((r, None)) => refus.push(format!("{nom} : {}", r.message)),
            None => refus.push(format!("{nom} : image illisible ou trop grosse (25 Mo au plus).")),
        }
    }
    if !liens.is_empty() || !refus.is_empty() { let _ = app.emit("images_deposees", json!({ "note": note, "liens": liens, "refus": refus })); }
    reste
}

/// Personne ne relit les notes si rien ne s'en sert.
fn utile(app: &AppHandle) -> bool {
    let c = &app.state::<Etat>().coeur;
    [coeur::briques::MEMOIRE, coeur::briques::DOCUMENTS].iter().any(|b| c.briques.active(b)) || !c.libres.projets().is_empty()
}
pub fn veiller(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        loop {
            if !utile(&app) { guetter(&app); } else {
                let a = app.clone();
                let _ = tauri::async_runtime::spawn_blocking(move || relire(&a)).await;
                vectoriser(&app).await;
                images(&app);
                if crate::briques::active(&app, "documents") { crate::documents::passage(&app).await; }
            }
            tokio::time::sleep(Duration::from_secs(20)).await;
        }
    });
}

/// Un peu à la fois. STOP suspend aussi ce travail.
async fn vectoriser(app: &AppHandle) {
    let c = app.state::<Etat>().coeur.clone();
    if !petits(app) || !c.memoire.reste_a_vectoriser() { return; }
    let Some(modele) = c.modele_recherche().await else { return };
    let j = droit(app, &c.mains.arret.jeton(), Tant::QuePasDeJeu);
    if let Ok(reste) = c.memoire.vectoriser(&c.ollama, &modele, 512, &j).await {
        if reste == 0 { let _ = app.emit("memoire", ()); }
    }
}

/// Regarde les captures des notes, quelques-unes par passage, à part. Jamais pendant un jeu, un STOP ou un autre long travail.
fn images(app: &AppHandle) {
    let c = app.state::<Etat>().coeur.clone();
    if !petits(app) || !c.briques.active(coeur::briques::MEMOIRE) { return; }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        if !c.memoire.images_a_lire(1).is_ok_and(|l| !l.is_empty()) || c.modele_images().await.is_err() { return; }
        let e = app.state::<Etat>();
        let Some(_garde) = e.chantier.prendre() else { return };
        let j = droit(&app, &c.mains.arret.jeton(), Tant::QuePasDeJeu);
        if c.lire_images_des_notes(3, &j).await.is_ok_and(|n| n > 0) { let _ = app.emit("memoire", ()); }
    });
}
