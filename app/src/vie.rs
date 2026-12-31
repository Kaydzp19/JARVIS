//! Les modules Vie et Monde : ce qu'ils lisent tout seuls, et leurs longs travaux.

use crate::{avis, Etat};
use chrono::{Duration, Local, NaiveDate};
use mains::Jeton;
use serde::Deserialize;
use serde_json::Value;
use tauri::{AppHandle, Emitter, Manager};

#[derive(Deserialize)]
#[serde(tag = "quoi", rename_all = "snake_case")]
pub enum Travail {
    Sante,
    Objectif { domaine: String, reponses: Vec<String> },
    Meteo,
    Veille,
    Mails,
    MailsRelier { identifiant: String, mot_de_passe: String },
}

pub async fn travailler(app: &AppHandle, t: Travail, j: Jeton) -> Result<Value, String> {
    let e = app.state::<Etat>();
    let (vie, monde) = (e.vie.clone(), e.monde.clone());
    let r = match t {
        Travail::Sante => { let v = vie.clone(); tauri::async_runtime::spawn_blocking(move || v.sante_lire(&|| j.vivant())).await.map_err(|_| "Interrompu.")?.map(|n| n.into()) }
        Travail::Objectif { domaine, reponses } => { let _g = e.chantier.prendre().ok_or(crate::revisions::OCCUPE)?; vie.objectif_proposer(&domaine, reponses, &j).await.map(|n| n.into()) }
        Travail::Meteo => monde.meteo_lire().await.map(|_| Value::Null),
        Travail::Veille => monde.veille_lire().await.map(|_| Value::Null),
        Travail::Mails => mails(app, &j).await.map(|n| n.into()),
        Travail::MailsRelier { identifiant, mot_de_passe } => match monde.mails_lier(&identifiant, &mot_de_passe).await { Ok(()) => { let a = app.clone(); tauri::async_runtime::spawn(async move { let _ = mails(&a, &j).await; nouvelles(&a); }); Ok(Value::Null) } Err(p) => Err(p) },
    };
    nouvelles(app);
    r.map_err(|p| p.0)
}
fn nouvelles(app: &AppHandle) { let _ = app.emit("vie", ()); }

async fn mails(app: &AppHandle, j: &Jeton) -> Result<usize, coeur::Panne> {
    let n = app.state::<Etat>().monde.mails_lire(j, &|| nouvelles(app)).await?;
    if n > 0 { avis::prevenir(app, &if n > 1 { format!("{n} mails urgents.") } else { "1 mail urgent.".into() }); }
    Ok(n)
}

/// Relit la playlist, et prévient s'il y a du neuf. Rend le nombre de vidéos nouvelles.
pub async fn youtube(app: &AppHandle, j: Jeton) -> Result<usize, String> {
    let m = app.state::<Etat>().monde.clone();
    // La première lecture d'une playlist n'est pas une nouvelle : Kayd vient de la donner.
    let premiere = m.youtube.youtube_vue()["lu"].is_null();
    let r = tauri::async_runtime::spawn_blocking(move || m.youtube.youtube_lire(&j)).await.map_err(|_| "Interrompu.")?;
    let _ = app.emit("youtube", ());
    let n = r.map_err(|p| p.0)?.len();
    if n > 0 && !premiere { avis::prevenir(app, &if n > 1 { format!("{n} vidéos nouvelles dans ta playlist.") } else { "1 vidéo nouvelle dans ta playlist.".into() }); }
    Ok(n)
}

/// Fait choisir un fichier de séances (Motra, Hevy, Strong…) et le lit. `None` : Kayd a fermé la fenêtre.
pub async fn importer(app: &AppHandle, livres: bool) -> Result<Option<::vie::Import>, String> {
    use tauri_plugin_dialog::DialogExt;
    let a = app.clone();
    let r = tauri::async_runtime::spawn_blocking(move || {
        let Some(f) = a.dialog().file().set_title("Choisis ton fichier de séances (CSV ou JSON)").add_filter("Séances", &["csv", "json", "txt", "tsv"]).blocking_pick_file().and_then(|f| f.into_path().ok()) else { return Ok(None) };
        a.state::<Etat>().vie.importer(&f, livres).map(Some)
    }).await.map_err(|_| "Interrompu.")?.map_err(|p| p.0);
    if matches!(r, Ok(Some(_))) { nouvelles(app); }
    r
}

/// Ce que JARVIS compte seul pour le carnet : tâches cochées, notes écrites, séances de révision faites.
pub fn compter(app: &AppHandle, jour: NaiveDate) {
    let e = app.state::<Etat>();
    let d = jour.to_string();
    let taches = e.donnees.lire().and_then(|v| Some(v["taches"].as_array()?.iter().filter(|t| t["faite"] == true && t["jour"] == d.as_str()).count())).unwrap_or(0);
    let notes = e.coeur.memoire.fiches().unwrap_or_default().iter().filter(|f| chrono::DateTime::from_timestamp_millis(f.modifie).is_some_and(|t| t.with_timezone(&Local).date_naive() == jour)).count();
    let _ = e.vie.compter(jour, &[("taches", taches as f64), ("notes", notes as f64), ("revisions", e.revisions.faites_le(jour) as f64)]);
}

/// Appelé toutes les 30 secondes par la veille de la nuit. Chaque source coupée ne fait rien du tout.
pub async fn suivre(app: &AppHandle) {
    let e = app.state::<Etat>();
    if e.mains.arret.est_arrete() { return; }
    let j = crate::nuit::droit(app, &e.mains.arret.jeton(), crate::nuit::Tant::QuePasDeJeu);
    let (vie, monde) = (e.vie.clone(), e.monde.clone());
    let mut change = false;
    let oui = |b: &str| e.coeur.briques.active(b);
    let (meteo, veille, mail) = monde.du();
    let (meteo, veille, mail) = (meteo && oui("meteo"), veille && oui("veille"), mail && oui("mails"));
    if meteo { let _ = monde.meteo_lire().await; change = true; }
    if veille { let _ = monde.veille_lire().await; change = true; }
    if oui("youtube") && monde.youtube.du() { let _ = youtube(app, j.clone()).await; }
    // Lire un gros export ou trier les mails ne doit pas gêner un autre long travail, ni un jeu.
    if crate::nuit::petits(app) {
        if mail { if let Some(_g) = e.chantier.prendre() { let _ = mails(app, &j).await; change = true; } }
        if oui("sante") && vie.sante_du() { let (v, j) = (vie.clone(), j.clone()); let _ = tauri::async_runtime::spawn_blocking(move || v.sante_lire(&|| j.vivant())).await; change = true; }
    }
    // Les prix publics, une fois par heure, seulement si le service Trading est ouvert.
    if oui("trading") && e.trading.du() { let (a, t, j) = (app.clone(), e.trading.clone(), j.clone()); tauri::async_runtime::spawn(async move { let _ = t.completer(&j, &|_, _| {}).await; let _ = a.emit("trading", ()); }); }
    let a = app.clone();
    if oui("carnet") { let _ = tauri::async_runtime::spawn_blocking(move || { let t = Local::now().date_naive(); compter(&a, t); compter(&a, t - Duration::days(1)); }).await; }
    if change { nouvelles(app); }
}
