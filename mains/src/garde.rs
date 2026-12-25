//! Le chien de garde : un deuxième JARVIS, sans fenêtre, qui attend la fin du premier.
//! Fermé normalement, il s'arrête aussi. Fermé par une panne, il le rouvre : 3 fois par heure au plus.

use crate::rangement;
use chrono::{DateTime, Local};
#[cfg(any(windows, test))]
use chrono::Duration;
use serde::{Deserialize, Serialize};
use std::path::Path;

pub const ARGUMENT: &str = "--garde";
#[cfg(any(windows, test))]
const PAR_HEURE: usize = 3;

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Garde { pub reprises: Vec<DateTime<Local>>, pub abandon: Option<DateTime<Local>> }
pub fn lire(racine: &Path) -> Garde { rangement::lire_json(&racine.join("garde.json")).unwrap_or_default() }

#[cfg(any(windows, test))]
/// Faut-il rouvrir ? Au-delà de 3 pannes en une heure, insister ne sert à rien.
fn rouvrir(racine: &Path, t: DateTime<Local>) -> bool {
    let mut g = lire(racine);
    g.reprises.retain(|x| t - *x < Duration::days(30));
    let recentes = g.reprises.iter().filter(|x| t - **x < Duration::hours(1)).count();
    let oui = recentes < PAR_HEURE;
    if oui { g.reprises.push(t); } else { g.abandon = Some(t); }
    let _ = rangement::ecrire_json(&racine.join("garde.json"), &g);
    oui
}
#[cfg(any(windows, test))]
/// La fin d'une session Windows, ou une fermeture normale, n'est pas une panne.
fn panne(code: u32) -> bool { code != 0 && code != 0x4001_0004 && code != 0xC000_013A }

/// Lancé par JARVIS à son ouverture.
pub fn poster() -> std::io::Result<()> {
    let mut c = std::process::Command::new(std::env::current_exe()?);
    c.args([ARGUMENT, &std::process::id().to_string()]).stdin(std::process::Stdio::null()).stdout(std::process::Stdio::null()).stderr(std::process::Stdio::null());
    #[cfg(windows)]
    { use std::os::windows::process::CommandExt; c.creation_flags(0x0800_0000); }
    *GARDIEN.lock().unwrap_or_else(|p| p.into_inner()) = Some(c.spawn()?);
    Ok(())
}
static GARDIEN: std::sync::Mutex<Option<std::process::Child>> = std::sync::Mutex::new(None);
/// Avant une mise à jour : l'installateur renonce s'il voit un JARVIS s'arrêter tout seul pendant qu'il le ferme.
pub(crate) fn lever() { if let Some(mut c) = GARDIEN.lock().unwrap_or_else(|p| p.into_inner()).take() { let _ = c.kill(); let _ = c.wait(); } }

/// Le travail du gardien : attendre, puis décider.
#[cfg(windows)]
pub fn garder(racine: &Path, pid: u32) {
    use windows_sys::Win32::{Foundation::{CloseHandle, WAIT_OBJECT_0}, System::Threading::*};
    let mut code = 0u32;
    // SAFETY: la poignée vient d'OpenProcess, est vérifiée, et fermée une seule fois.
    let fini = unsafe {
        let p = OpenProcess(PROCESS_SYNCHRONIZE | PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if p.is_null() { return; }
        let ok = WaitForSingleObject(p, INFINITE) == WAIT_OBJECT_0 && GetExitCodeProcess(p, &mut code) != 0;
        CloseHandle(p);
        ok
    };
    if !fini || !panne(code) { return; }
    // Une mise à jour ferme JARVIS exprès, et le rouvre elle-même.
    let maj = crate::maj::etat(racine);
    if !maj.vers.is_empty() && !maj.bonne && maj.ouvertures == 0 { return; }
    if !rouvrir(racine, Local::now()) { return; }
    std::thread::sleep(std::time::Duration::from_secs(2));
    if let Ok(e) = std::env::current_exe() { let _ = std::process::Command::new(e).arg("--discret").spawn(); }
}
#[cfg(not(windows))]
pub fn garder(_: &Path, _: u32) {}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn trois_reprises_par_heure_puis_plus() {
        let d = tempfile::tempdir().unwrap();
        let t = Local::now();
        let l: Vec<bool> = (0..5).map(|i| rouvrir(d.path(), t + Duration::minutes(i))).collect();
        assert_eq!(l, [true, true, true, false, false]);
        assert!(lire(d.path()).abandon.is_some() && rouvrir(d.path(), t + Duration::hours(2)));
    }
    #[test]
    fn une_fermeture_normale_n_est_pas_une_panne() { assert!(!panne(0) && !panne(0x4001_0004) && panne(1) && panne(0xC000_0005) && panne(101)); }
}
