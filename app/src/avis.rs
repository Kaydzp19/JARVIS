//! Les notifications Windows. Silencieuses pendant le sommeil de Kayd, un jeu ou un film : gardées, et montrées dans JARVIS ensuite.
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
pub struct Boite { pub reglages: Reglages, pub avis: Vec<Avis>, /** Dernier jour où la séance du jour a été annoncée. */ pub matin: Option<chrono::NaiveDate>, /** La dernière idée annoncée. */ pub idee: Option<u64> }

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
    let retenu = !r.actif || silence(&r, Local::now().hour()) || !app.state::<Etat>().mains.presence.petits_permis();
    let montre = !retenu && app.notification().builder().title("JARVIS").body(texte).silent().show().is_ok();
    let _ = changer(app, |b| { b.avis.push(Avis { t: Local::now(), texte: texte.into(), retenu: !montre }); let n = b.avis.len().saturating_sub(60); b.avis.drain(..n); });
    let _ = app.emit("avis", ());
    montre
}

/// Kayd est devant son écran, et le silence est fini : l'idée trouvée en son absence (une seule fois par idée), et une fois par jour la séance prévue.
pub fn matin(app: &AppHandle) {
    let (b, t) = (boite(app), Local::now());
    if !b.reglages.actif || silence(&b.reglages, t.hour()) { return; }
    let (e, premiere) = (app.state::<Etat>(), b.matin != Some(t.date_naive()));
    let idee = nouvelle_idee(&coeur::nuit::Carnet::de(&e.coeur).idees(), b.idee, t.date_naive());
    if !premiere && idee.is_none() { return; }
    let texte = phrase(idee.is_some(), premiere && e.revisions.actif() && e.revisions.seance_du_jour());
    if changer(app, |b| { b.matin = Some(t.date_naive()); b.idee = idee.or(b.idee); }).is_ok() { if let Some(x) = texte { prevenir(app, x); } }
}
/// La plus récente idée jamais annoncée. Au premier passage, celles d'avant hier ne sont plus des nouvelles.
fn nouvelle_idee(l: &[coeur::nuit::Idee], vue: Option<u64>, aujourd_hui: chrono::NaiveDate) -> Option<u64> {
    l.iter().filter(|i| i.sort == coeur::nuit::Sort::Nouvelle && match vue { Some(v) => i.id > v, None => (aujourd_hui - i.jour).num_days() <= 1 }).map(|i| i.id).max()
}
fn phrase(idee: bool, seance: bool) -> Option<&'static str> {
    match (idee, seance) {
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
    fn une_idee_n_est_annoncee_qu_une_fois() {
        let j = |n| chrono::NaiveDate::from_ymd_opt(2026, 3, n).unwrap();
        let i = |id, jour, sort| coeur::nuit::Idee { id, jour: j(jour), projet: None, titre: "t".into(), texte: "x".into(), premier_pas: String::new(), sources: vec![], sort, raison: String::new() };
        use coeur::nuit::Sort::*;
        let l = [i(1, 2, Nouvelle), i(2, 9, Nouvelle), i(3, 10, Rejetee)];
        assert_eq!((nouvelle_idee(&l[..1], None, j(10)), nouvelle_idee(&l, None, j(10))), (None, Some(2)));
        assert_eq!((nouvelle_idee(&l, Some(2), j(10)), nouvelle_idee(&l, Some(1), j(20))), (None, Some(2)), "même trouvée il y a dix jours, PC éteint entre-temps");
    }
    #[test]
    fn la_nuit_passe_minuit() {
        let r = Reglages::default();
        assert!([23, 0, 3, 6].iter().all(|h| silence(&r, *h)) && [7, 12, 22].iter().all(|h| !silence(&r, *h)));
        assert!(phrase(false, false).is_none() && phrase(true, false) == Some("Une idée t'attend."));
        assert!(!silence(&Reglages { de: 8, a: 8, ..r.clone() }, 8) && silence(&Reglages { de: 13, a: 15, ..r }, 14));
    }
}
