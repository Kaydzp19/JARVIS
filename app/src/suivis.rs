//! Les échéances des suivis : une minuterie jusqu'à la prochaine, rien d'autre. Aucune échéance, aucun réveil.

use crate::{avis, Etat};
use chrono::Local;
use std::sync::{Condvar, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

/// Un PC en veille arrête les minuteries : jamais plus de dix minutes d'attente d'un coup, pour rattraper l'heure au réveil.
const TOUR: Duration = Duration::from_secs(600);

struct Reveil { /** Allumé ? */ actif: bool, /** La liste a changé. */ change: bool, lance: bool }
static REVEIL: (Mutex<Reveil>, Condvar) = (Mutex::new(Reveil { actif: false, change: false, lance: false }), Condvar::new());
fn verrou() -> std::sync::MutexGuard<'static, Reveil> { REVEIL.0.lock().unwrap_or_else(|p| p.into_inner()) }

/// Allume ou éteint le veilleur. Éteint, il dort sans minuterie.
pub fn accorder(app: &AppHandle, actif: bool) {
    let mut r = verrou();
    (r.actif, r.change) = (actif, true);
    REVEIL.1.notify_all();
    if !actif || std::mem::replace(&mut r.lance, true) { return; }
    let a = app.clone();
    std::thread::spawn(move || veiller(&a));
}
/// À appeler après chaque ordre : la prochaine échéance a pu changer.
pub fn change(app: &AppHandle) {
    verrou().change = true;
    REVEIL.1.notify_all();
    let _ = app.emit("suivis", ());
}

fn veiller(app: &AppHandle) {
    loop {
        let s = app.state::<Etat>().suivis.clone();
        if verrou().actif { prevenir(app, &s); }
        let g = verrou();
        let attente = if g.actif { s.prochaine().map(|p| match (p - Local::now()).to_std() { Ok(d) => d.clamp(Duration::from_secs(1), TOUR), /* disque refusé : on réessaie sans insister */ Err(_) => Duration::from_secs(60) }) } else { None };
        let mut g = match attente {
            Some(d) => REVEIL.1.wait_timeout_while(g, d, |r| !r.change).unwrap_or_else(|p| p.into_inner()).0,
            None => REVEIL.1.wait_while(g, |r| !r.change).unwrap_or_else(|p| p.into_inner()),
        };
        g.change = false;
    }
}
fn prevenir(app: &AppHandle, s: &::suivis::Suivis) {
    let Ok(l) = s.echeances(Local::now()) else { return };
    let phrase = match l.as_slice() { [] => return, [e] => e.discret.to_string(), l => format!("{} suivis arrivent à leur date : ouvre Suivis.", l.len()) };
    // Windows ne montre pas ce que Kayd a écrit ; la page, elle, reçoit le texte entier.
    avis::prevenir(app, &phrase);
    let _ = app.emit("suivis", serde_json::json!({ "echeances": l }));
}
