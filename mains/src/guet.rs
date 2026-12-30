//! Le guet : Windows prévient dès qu'un fichier du coffre change (Obsidian, iCloud, un autre programme).
//! Les changements rapprochés sont regroupés. Le passage régulier de la mémoire reste, au cas où une annonce se perd.

use crate::Refus;
use notify::{event::ModifyKind, EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use std::collections::BTreeSet;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{channel, RecvTimeoutError};
use std::sync::Arc;
use std::time::{Duration, Instant};

const CALME: Duration = Duration::from_millis(200);
const PATIENCE: Duration = Duration::from_millis(1200);

/// Écoute tant que la valeur existe.
pub struct Guet {
    _veilleur: RecommendedWatcher,
    pub dossier: PathBuf,
    perdu: Arc<AtomicBool>,
}
impl Guet {
    /// Faux : Windows a cessé de prévenir (dossier parti puis revenu, disque débranché). Il faut en poster un autre.
    pub fn ecoute(&self) -> bool { !self.perdu.load(Ordering::Relaxed) }
    /// `dire` reçoit les chemins changés, dans le coffre et avec des « / ». Vide : trop de choses ont bougé, tout est à relire.
    pub fn poster(dossier: &Path, dire: impl Fn(Vec<String>) + Send + 'static) -> Result<Guet, Refus> {
        let (envoi, recu) = channel();
        let vrai = std::fs::canonicalize(dossier)?;
        let mut v = notify::recommended_watcher(move |e: notify::Result<notify::Event>| { let _ = envoi.send(e); }).map_err(|_| Refus::de("La surveillance du coffre n'a pas démarré."))?;
        v.watch(dossier, RecursiveMode::Recursive).map_err(|_| Refus::de("Windows ne surveille pas ce dossier."))?;
        let perdu = Arc::new(AtomicBool::new(false));
        let p2 = perdu.clone();
        let racines = [dossier.to_path_buf(), vrai];
        std::thread::spawn(move || {
            while let Ok(e) = recu.recv() {
                let (mut l, mut tout, debut) = (BTreeSet::new(), false, Instant::now());
                let mut noter = |e: notify::Result<notify::Event>| match e {
                    Ok(e) if e.need_rescan() => tout = true,
                    Ok(e) if e.kind.is_access() => {}
                    Ok(e) => for p in &e.paths {
                        // Windows annonce aussi le dossier dès qu'un fichier y change : ce fichier est déjà annoncé, inutile de tout relire.
                        if p.extension().is_none() && matches!(e.kind, EventKind::Modify(k) if !matches!(k, ModifyKind::Name(_))) { continue; }
                        if e.kind.is_remove() && racines.contains(p) { p2.store(true, Ordering::Relaxed); }
                        match racines.iter().find_map(|r| p.strip_prefix(r).ok()).and_then(interessant) { Some(c) if c.is_empty() => tout = true, Some(c) => { l.insert(c); } None => {} } },
                    Err(_) => { tout = true; p2.store(true, Ordering::Relaxed); }
                };
                noter(e);
                let fini = loop {
                    if debut.elapsed() > PATIENCE { break false; }
                    match recu.recv_timeout(CALME) { Ok(e) => noter(e), Err(RecvTimeoutError::Timeout) => break false, Err(RecvTimeoutError::Disconnected) => break true }
                };
                if tout || l.len() > 200 { dire(Vec::new()); } else if !l.is_empty() { dire(l.into_iter().collect()); }
                if fini { return; }
            }
        });
        Ok(Guet { _veilleur: v, dossier: dossier.into(), perdu })
    }
}
/// Le chemin tel que la page le connaît. `None` : réglages d'Obsidian, fichier de passage. Vide : un dossier entier.
fn interessant(p: &Path) -> Option<String> {
    let mut m: Vec<String> = p.components().map(|c| c.as_os_str().to_string_lossy().into_owned()).collect();
    let dernier = m.pop()?;
    if m.iter().any(|x| x.starts_with('.')) { return None; }
    let dernier = match dernier.strip_prefix('.') { Some(x) => x.strip_suffix(".icloud")?.to_string(), None => dernier };
    if p.extension().is_none() { return Some(String::new()); }
    m.push(dernier);
    Some(m.join("/"))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn dit_seulement_ce_qui_compte() {
        let v = |c: &str| interessant(Path::new(c));
        assert_eq!((v("a.md").as_deref(), v("x/y.png").as_deref(), v("x/.z.md.icloud").as_deref(), v("Dossier").as_deref()), (Some("a.md"), Some("x/y.png"), Some("x/z.md"), Some("")));
        for c in [".obsidian/app.json", ".a.md.12-0.tmp", "x/.trash/a.md"] { assert_eq!(v(c), None, "{c}"); }
    }
    #[test]
    fn previent_vite_et_une_seule_fois() {
        let d = tempfile::tempdir().unwrap();
        std::fs::create_dir(d.path().join("x")).unwrap();
        let (e, r) = channel();
        let g = Guet::poster(d.path(), move |l| { let _ = e.send(l); }).unwrap();
        let t = Instant::now();
        crate::ecrire_atomique(&d.path().join("x/a.md"), b"un").unwrap();
        std::fs::write(d.path().join("b.md"), "deux").unwrap();
        assert_eq!(r.recv_timeout(Duration::from_secs(5)).unwrap(), ["b.md", "x/a.md"]);
        assert!(t.elapsed() < Duration::from_secs(2));
        assert!(r.recv_timeout(Duration::from_millis(500)).is_err(), "rien de plus");
        drop(g);
    }
}
