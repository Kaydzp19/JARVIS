//! Les longs travaux du projet Révisions : un à la fois, avec les nouvelles à l'écran, arrêtés par STOP.

use crate::nuit::Etape;
use crate::Etat;
use mains::Jeton;
use serde::Deserialize;
use tauri::{AppHandle, Emitter, Manager};

#[derive(Deserialize)]
#[serde(tag = "quoi", rename_all = "snake_case")]
pub enum Travail {
    /// « Traiter maintenant » : lire les documents en attente, puis en faire des chapitres.
    Traiter,
    Preparer { id: u64 },
    Pronote,
    Corriger { id: u64, copie: String },
}

fn montrer(app: &AppHandle, x: Option<Etape>) {
    *app.state::<Etat>().revision_en_cours.lock().unwrap_or_else(|p| p.into_inner()) = x;
    let _ = app.emit("revisions", ());
}
/// Remet l'écran au repos, même si le travail s'arrête en route.
struct Fin<'a>(&'a AppHandle);
impl Drop for Fin<'_> { fn drop(&mut self) { montrer(self.0, None); let _ = self.0.emit("memoire", ()); } }

const OCCUPE: &str = "Un autre long travail est en cours : réessaie quand il sera fini.";

pub async fn travailler(app: &AppHandle, t: Travail) -> Result<(), String> {
    let e = app.state::<Etat>();
    let j = e.mains.arret.jeton();
    // Avant une séance : les nouvelles de Pronote d'abord. S'il ne répond pas, la séance se prépare quand même.
    if matches!(t, Travail::Preparer { .. }) && e.revisions.pronote_du(true) { let _ = e.revisions.pronote_lire(&j).await; }
    // Lire les documents prend la place des longs travaux, puis la rend.
    if matches!(t, Travail::Traiter) && !crate::documents::traiter(app).await { return Err(OCCUPE.into()); }
    let _garde = e.chantier.prendre().ok_or(OCCUPE)?;
    let _fin = Fin(app);
    let suivi = |nom: &str, fait: usize, total: usize| montrer(app, Some(Etape::de(nom, fait, total)));
    match t {
        Travail::Traiter => e.revisions.traiter(&j, &|| true, &suivi).await.map(|_| ()),
        Travail::Pronote => { suivi("Lecture de Pronote", 0, 1); e.revisions.pronote_lire(&j).await }
        Travail::Preparer { id } => e.revisions.preparer_seance(id, &j, &suivi).await,
        Travail::Corriger { id, copie } => e.revisions.corriger_seance(id, &copie, &j, &suivi).await,
    }.map_err(|p| p.0)
}
/// La nuit : la place des longs travaux est déjà prise par elle.
pub async fn traiter(app: &AppHandle, j: &Jeton, continuer: &(dyn Fn() -> bool + Send + Sync)) -> Result<usize, String> {
    let e = app.state::<Etat>();
    let _fin = Fin(app);
    e.revisions.replanifier().map_err(|p| p.0)?;
    e.revisions.traiter(j, continuer, &|nom, fait, total| montrer(app, Some(Etape::de(nom, fait, total)))).await.map_err(|p| p.0)
}
pub async fn lire_copie(app: &AppHandle, f: &std::path::Path) -> Result<String, String> {
    let e = app.state::<Etat>();
    let _garde = e.chantier.prendre().ok_or(OCCUPE)?;
    let _fin = Fin(app);
    e.revisions.lire_copie(f, &e.mains.arret.jeton(), &|nom, fait, total| montrer(app, Some(Etape::de(nom, fait, total)))).await.map_err(|p| p.0)
}

/// Toutes les 3 heures, si Kayd a relié Pronote. Appelé chaque minute par la veille de la nuit.
pub async fn pronote(app: &AppHandle) {
    let e = app.state::<Etat>();
    if e.mains.arret.est_arrete() || !e.revisions.pronote_du(false) { return; }
    let _ = e.revisions.pronote_lire(&e.mains.arret.jeton()).await; // la panne est gardée, et montrée sur la page
    let _ = app.emit("revisions", ());
}
