//! Les notifications Windows. Silencieuses pendant le sommeil de Kayd : gardées, et montrées dans JARVIS au réveil.
//! Une notification ne montre jamais un contenu privé : l'écran verrouillé peut être vu par d'autres.

use crate::Etat;
use chrono::{DateTime, Local, Timelike};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_notification::NotificationExt;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Reglages { pub actif: bool, /** Heures de silence : de … à …, à la minute près inutile. */ pub de: u32, pub a: u32 }
impl Default for Reglages { fn default() -> Self { Reglages { actif: true, de: 23, a: 7 } } }
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Avis { pub t: DateTime<Local>, pub texte: String, /** Retenu pendant le silence. */ pub retenu: bool }
#[derive(Default, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct Boite { pub reglages: Reglages, pub avis: Vec<Avis>, /** Dernier jour où le matin a été annoncé. */ pub matin: Option<chrono::NaiveDate> }

pub fn silence(r: &Reglages, h: u32) -> bool { if r.de == r.a { false } else if r.de < r.a { (r.de..r.a).contains(&h) } else { h >= r.de || h < r.a } }

fn fichier(app: &AppHandle) -> std::path::PathBuf { app.state::<Etat>().mains.dossiers().racine.join("avis.json") }
pub fn boite(app: &AppHandle) -> Boite { mains::lire_json(&fichier(app)).unwrap_or_default() }
static UN: std::sync::Mutex<()> = std::sync::Mutex::new(());
pub fn changer(app: &AppHandle, f: impl FnOnce(&mut Boite)) -> Result<(), String> {
    let _un = UN.lock().unwrap_or_else(|p| p.into_inner());
    let mut b = boite(app);
    f(&mut b);
    mains::ecrire_json(&fichier(app), &b).map_err(|e| e.0)
}

/// Prévient Kayd. Rend vrai si Windows a vraiment montré la notification.
pub fn prevenir(app: &AppHandle, texte: &str) -> bool {
    let r = boite(app).reglages;
    let retenu = !r.actif || silence(&r, Local::now().hour()) || mains::veille::plein_ecran();
    let montre = !retenu && app.notification().builder().title("JARVIS").body(texte).silent().show().is_ok();
    let _ = changer(app, |b| { b.avis.push(Avis { t: Local::now(), texte: texte.into(), retenu: !montre }); let n = b.avis.len().saturating_sub(60); b.avis.drain(..n); });
    let _ = app.emit("avis", ());
    montre
}

/// Une seule fois par jour, quand Kayd est là et que le silence est fini : une idée, une séance.
pub fn matin(app: &AppHandle, present: bool) {
    let (b, t) = (boite(app), Local::now());
    if !present || !b.reglages.actif || b.matin == Some(t.date_naive()) || silence(&b.reglages, t.hour()) || mains::veille::plein_ecran() { return; }
    let e = app.state::<Etat>();
    let idees = coeur::nuit::Carnet::de(&e.coeur).idees().iter().filter(|i| i.jour == t.date_naive() && i.sort == coeur::nuit::Sort::Nouvelle).count();
    let texte = phrase(idees, e.revisions.actif() && e.revisions.seance_du_jour());
    if changer(app, |b| b.matin = Some(t.date_naive())).is_ok() { if let Some(x) = texte { prevenir(app, x); } }
}
fn phrase(idees: usize, seance: bool) -> Option<&'static str> {
    match (idees > 0, seance) {
        (true, true) => Some("Une idée t'attend, et une séance est prévue aujourd'hui."),
        (true, false) => Some("Une idée t'attend."),
        (false, true) => Some("Une séance est prévue aujourd'hui."),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn la_nuit_passe_minuit() {
        let r = Reglages::default();
        assert!([23, 0, 3, 6].iter().all(|h| silence(&r, *h)) && [7, 12, 22].iter().all(|h| !silence(&r, *h)));
        assert!(phrase(0, false).is_none() && phrase(2, false) == Some("Une idée t'attend."));
        assert!(!silence(&Reglages { de: 8, a: 8, ..r.clone() }, 8) && silence(&Reglages { de: 13, a: 15, ..r }, 14));
    }
}
