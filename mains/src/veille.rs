//! La veille du PC : depuis quand rien n'a été touché, et de quoi le garder éveillé le jour, pendant un entraînement.
//! Rien n'est modifié dans Windows, et JARVIS ne réveille jamais le PC.

use crate::presence::{eveil_permis, Presence};
use std::sync::{mpsc, Arc};
use std::time::Duration;

/// Depuis combien de temps personne n'a touché la souris ni le clavier. Inconnu : `None`.
pub fn inactif_depuis() -> Option<Duration> {
    #[cfg(windows)]
    {
        use windows_sys::Win32::System::SystemInformation::GetTickCount;
        use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};
        let mut i = LASTINPUTINFO { cbSize: size_of::<LASTINPUTINFO>() as u32, dwTime: 0 };
        // SAFETY: `i` est valide et sa taille est renseignée ; `GetTickCount` est sans argument ni effet.
        unsafe { if GetLastInputInfo(&mut i) != 0 { return Some(depuis(GetTickCount(), i.dwTime)); } }
    }
    None
}
/// Les deux compteurs repartent de zéro tous les 49 jours. Windows prévient aussi que l'heure de la touche peut être un peu
/// en avance sur l'autre : c'est « à l'instant », pas « il y a 49 jours ».
#[cfg_attr(not(windows), allow(dead_code))]
fn depuis(maintenant: u32, touche: u32) -> Duration {
    let d = maintenant.wrapping_sub(touche);
    Duration::from_millis(if d > u32::MAX / 2 { 0 } else { d as u64 })
}

/// Garde le PC éveillé (pas l'écran) tant que la valeur existe, le jour seulement et si Kayd l'a permis : voir `eveil_permis`.
/// Windows attache cette demande à un fil : le nôtre la reprend, la rend à 23 h pile, et meurt avec la valeur.
pub struct Eveille { fin: Option<mpsc::Sender<()>>, fil: Option<std::thread::JoinHandle<()>> }
impl Eveille {
    pub fn le_jour(p: &Arc<Presence>) -> Self {
        let (fin, attente) = mpsc::channel::<()>();
        let p = p.clone();
        let fil = std::thread::Builder::new().name("eveil".into()).spawn(move || {
            let mut tenu = false;
            loop {
                let t = chrono::Local::now().time();
                let voulu = eveil_permis(t, &p.reglages());
                if voulu != tenu { demander(voulu); tenu = voulu; }
                if !matches!(attente.recv_timeout(prochain_regard(t)), Err(mpsc::RecvTimeoutError::Timeout)) { break; }
            }
            if tenu { demander(false); }
        }).ok();
        Eveille { fin: Some(fin), fil }
    }
}
impl Drop for Eveille {
    fn drop(&mut self) { drop(self.fin.take()); if let Some(f) = self.fil.take() { let _ = f.join(); } }
}
/// Vingt secondes, ou juste ce qu'il reste avant 23 h : à 23 h pile, le PC peut dormir.
fn prochain_regard(t: chrono::NaiveTime) -> Duration {
    let reste = (chrono::NaiveTime::from_hms_opt(23, 0, 0).unwrap_or_default() - t).num_milliseconds();
    Duration::from_millis(if reste > 0 { reste.min(20_000) as u64 } else { 20_000 })
}
fn demander(eveille: bool) {
    #[cfg(windows)]
    // SAFETY: appel sans pointeur ; l'état appartient à ce fil.
    unsafe {
        use windows_sys::Win32::System::Power::*;
        SetThreadExecutionState(if eveille { ES_CONTINUOUS | ES_SYSTEM_REQUIRED } else { ES_CONTINUOUS });
    }
    #[cfg(not(windows))]
    let _ = eveille;
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn le_compteur_de_windows_ne_trompe_pas() {
        assert_eq!(depuis(10_000, 4_000), Duration::from_secs(6));
        assert_eq!(depuis(2_000, u32::MAX - 3_999), Duration::from_secs(6), "après 49 jours");
        assert_eq!(depuis(4_000, 4_016), Duration::ZERO, "touche un peu en avance");
    }
    #[test]
    fn on_lache_a_23_h_pile() {
        let h = |h, m, s| prochain_regard(chrono::NaiveTime::from_hms_opt(h, m, s).unwrap());
        assert_eq!((h(14, 0, 0), h(22, 59, 53), h(23, 0, 0)), (Duration::from_secs(20), Duration::from_secs(7), Duration::from_secs(20)));
        let p = Arc::new(Presence::ouvrir(tempfile::tempdir().unwrap().path(), Default::default()));
        let t = std::time::Instant::now();
        drop(Eveille::le_jour(&p));
        assert!(t.elapsed() < Duration::from_secs(5), "le fil s'arrête aussitôt");
    }
    #[cfg(windows)]
    #[test]
    fn lit_l_etat_du_pc() { assert!(inactif_depuis().is_some()); }
}
