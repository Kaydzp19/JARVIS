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
    Agenda,
    Corriger { id: u64, copie: String },
}

fn montrer(app: &AppHandle, x: Option<Etape>) {
    *app.state::<Etat>().revision_en_cours.lock().unwrap_or_else(|p| p.into_inner()) = x;
    let _ = app.emit("revisions", ());
}
/// Remet l'écran au repos, même si le travail s'arrête en route.
struct Fin<'a>(&'a AppHandle);
impl Drop for Fin<'_> { fn drop(&mut self) { montrer(self.0, None); let _ = self.0.emit("memoire", ()); } }

pub const OCCUPE: &str = "Un autre long travail est en cours : réessaie quand il sera fini.";

pub async fn travailler(app: &AppHandle, t: Travail, j: Jeton) -> Result<(), String> { Box::pin(ici(app, t, j)).await }
async fn ici(app: &AppHandle, t: Travail, j: Jeton) -> Result<(), String> {
    let e = app.state::<Etat>();
    // Avant une séance : les nouvelles de Pronote d'abord. S'il ne répond pas, la séance se prépare quand même.
    if matches!(t, Travail::Preparer { .. }) && e.revisions.pronote_du(true) { let _ = pronote(app, &j).await; }
    // Lire les documents prend la place des longs travaux, puis la rend.
    if matches!(t, Travail::Traiter) && !crate::documents::traiter(app, j.clone()).await { return Err(OCCUPE.into()); }
    let _garde = e.chantier.prendre().ok_or(OCCUPE)?;
    let _fin = Fin(app);
    let suivi = |nom: &str, fait: usize, total: usize| montrer(app, Some(Etape::de(nom, fait, total)));
    // Un jeu met tout ça en pause ; le travail continue à la fin.
    coeur::ollama::FOND.scope(true, async { match t {
        Travail::Traiter => match e.revisions.traiter(&j, &|| true, &suivi).await { Ok(_) => e.revisions.relier(&j, &|| true, &suivi).await.map(|_| ()), Err(p) => Err(p) },
        Travail::Pronote => { suivi("Lecture de Pronote", 0, 1); pronote(app, &j).await.map_err(coeur::Panne) }
        Travail::Agenda => { suivi("Agenda", 0, 1); e.revisions.agenda_accorder(&j).await }
        Travail::Preparer { id } => e.revisions.preparer_seance(id, &j, &suivi).await,
        Travail::Corriger { id, copie } => e.revisions.corriger_seance(id, &copie, &j, &suivi).await,
    } }).await.map_err(|p| p.0)
}
/// Quand le PC est libre : la place des longs travaux est déjà prise.
pub async fn traiter(app: &AppHandle, j: &Jeton, continuer: &(dyn Fn() -> bool + Send + Sync)) -> Result<usize, String> {
    let e = app.state::<Etat>();
    let _fin = Fin(app);
    e.revisions.replanifier().map_err(|p| p.0)?;
    let suivi = |nom: &str, fait: usize, total: usize| montrer(app, Some(Etape::de(nom, fait, total)));
    let n = e.revisions.traiter(j, continuer, &suivi).await.map_err(|p| p.0)?;
    e.revisions.relier(j, continuer, &suivi).await.map_err(|p| p.0)?;
    // Les séances du jour sont prêtes quand Kayd arrive.
    e.revisions.preparer_le_jour(j, continuer, &suivi).await.map_err(|p| p.0)?;
    Ok(n)
}
pub async fn lire_copie(app: &AppHandle, f: &std::path::Path) -> Result<String, String> {
    let e = app.state::<Etat>();
    let _garde = e.chantier.prendre().ok_or(OCCUPE)?;
    let _fin = Fin(app);
    e.revisions.lire_copie(f, &e.mains.arret.jeton(), &|nom, fait, total| montrer(app, Some(Etape::de(nom, fait, total)))).await.map_err(|p| p.0)
}

/// Lit Pronote, et prévient s'il y a du nouveau : la Secrétaire ne dit jamais quoi, l'écran peut être vu par d'autres.
async fn pronote(app: &AppHandle, j: &Jeton) -> Result<(), String> {
    let e = app.state::<Etat>();
    let (avant, deja) = (e.revisions.sortie(), e.revisions.pronote_deja_lu());
    e.revisions.pronote_lire(j).await.map_err(|p| p.0)?;
    // La toute première lecture n'est pas une nouvelle.
    if deja { if let Some(t) = ::revisions::sortie::alerte(&avant, &e.revisions.sortie()) { crate::avis::prevenir(app, t); } }
    Ok(())
}

/// Pronote toutes les 3 heures, l'agenda tous les quarts d'heure, si Kayd les a reliés. Appelé toutes les 30 secondes par `nuit::veiller`.
pub async fn suivre(app: &AppHandle) {
    let e = app.state::<Etat>();
    let (pronote_du, agenda) = (e.revisions.pronote_du(false), e.revisions.agenda_du());
    if e.mains.arret.est_arrete() || !(pronote_du || agenda) { return; }
    let j = e.mains.arret.jeton();
    // Les pannes sont gardées, et montrées sur la page.
    if pronote_du { let _ = pronote(app, &j).await; }
    if agenda { let _ = e.revisions.agenda_accorder(&j).await; }
    let _ = app.emit("revisions", ());
}
