//! La voix, reliée à la fenêtre : ce qui est entendu devient un message, la réponse est lue, la sphère bat avec la parole.

use crate::Etat;
use tauri::{AppHandle, Emitter, Manager};
use voix::Nouvelle;

/// Allume ou éteint l'écoute. En mode Jeu, l'IA est en pause : JARVIS n'écoute pas non plus.
pub fn accorder(app: &AppHandle) {
    let a = app.clone();
    app.state::<Etat>().voix.accorder(move |n| {
        let e = a.state::<Etat>();
        if e.mains.profil() == mains::profils::Profil::Jeu { return; }
        if n == Nouvelle::Stop { crate::stop(&a); return; }
        let _ = a.emit("voix", n);
    });
}

/// Dit un texte. Un seul suiveur à la fois envoie à la sphère la force de la voix.
pub fn dire(app: &AppHandle, texte: &str) {
    static SUIVI: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
    use std::sync::atomic::Ordering::SeqCst;
    let e = app.state::<Etat>();
    e.voix.bouche.dire(texte);
    if !e.voix.bouche.parle() || SUIVI.swap(true, SeqCst) { return; }
    let a = app.clone();
    std::thread::spawn(move || {
        let e = a.state::<Etat>();
        while e.voix.bouche.parle() { let _ = a.emit("voix-niveau", e.voix.bouche.niveau()); std::thread::sleep(std::time::Duration::from_millis(50)); }
        SUIVI.store(false, SeqCst);
        let _ = a.emit("voix-niveau", 0.0);
        if let Some(message) = e.voix.bouche.panne() { let _ = a.emit("voix", Nouvelle::Panne { message }); }
    });
}
