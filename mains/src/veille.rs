//! Le PC la nuit : sait-on s'il sert, le réveiller, le garder éveillé, le remettre en veille.
//! Rien n'est modifié dans Windows : le réveil vit dans JARVIS et disparaît avec lui.

use chrono::{DateTime, Local};
use std::time::Duration;

/// Depuis combien de temps personne n'a touché la souris ni le clavier. Inconnu : `None`.
pub fn inactif_depuis() -> Option<Duration> {
    #[cfg(windows)]
    {
        use windows_sys::Win32::System::SystemInformation::GetTickCount;
        use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};
        let mut i = LASTINPUTINFO { cbSize: size_of::<LASTINPUTINFO>() as u32, dwTime: 0 };
        // SAFETY: `i` est valide et sa taille est renseignée.
        if unsafe { GetLastInputInfo(&mut i) } != 0 {
            // SAFETY: sans argument ni effet.
            return Some(Duration::from_millis(unsafe { GetTickCount() }.wrapping_sub(i.dwTime) as u64));
        }
    }
    None
}

/// Un jeu, un film ou une présentation occupe tout l'écran.
pub fn plein_ecran() -> bool {
    #[cfg(windows)]
    {
        use windows_sys::Win32::UI::Shell::*;
        let mut e = 0;
        // SAFETY: `e` est valide.
        if unsafe { SHQueryUserNotificationState(&mut e) } == 0 {
            return [QUNS_BUSY, QUNS_RUNNING_D3D_FULL_SCREEN, QUNS_PRESENTATION_MODE].contains(&e);
        }
    }
    false
}

/// Garde le PC éveillé tant que la valeur existe. À garder et à lâcher dans le même fil.
pub struct Eveille(std::marker::PhantomData<*const ()>);
impl Eveille {
    pub fn garder() -> Self {
        #[cfg(windows)]
        // SAFETY: appel sans pointeur ; l'état appartient à ce fil.
        unsafe {
            use windows_sys::Win32::System::Power::*;
            SetThreadExecutionState(ES_CONTINUOUS | ES_SYSTEM_REQUIRED);
        }
        Eveille(std::marker::PhantomData)
    }
}
impl Drop for Eveille {
    fn drop(&mut self) {
        #[cfg(windows)]
        // SAFETY: remet l'état normal de ce fil.
        unsafe {
            use windows_sys::Win32::System::Power::*;
            SetThreadExecutionState(ES_CONTINUOUS);
        }
    }
}

/// Un réveil qui sort le PC de la veille. Il s'éteint quand la valeur disparaît.
pub struct Reveil {
    #[cfg(windows)]
    minuterie: usize,
}
impl Reveil {
    #[cfg_attr(not(windows), allow(unused_variables))]
    pub fn a(quand: DateTime<Local>) -> Option<Reveil> {
        #[cfg(windows)]
        {
            use windows_sys::Win32::Foundation::{GetLastError, SetLastError, ERROR_NOT_SUPPORTED};
            use windows_sys::Win32::System::Threading::{CreateWaitableTimerW, SetWaitableTimer};
            // Une date absolue pour Windows : des centaines de nanosecondes depuis 1601.
            let t = (quand.timestamp() + 11_644_473_600).checked_mul(10_000_000)?;
            // SAFETY: minuterie sans nom ; `t` vit pendant l'appel ; la poignée est fermée par Drop.
            unsafe {
                let m = CreateWaitableTimerW(std::ptr::null(), 1, std::ptr::null());
                if m.is_null() { return None; }
                let r = Reveil { minuterie: m as usize };
                SetLastError(0);
                let ok = SetWaitableTimer(m, &t, 0, None, std::ptr::null(), 1) != 0;
                // Accepté, mais ce PC ne sait pas se réveiller seul.
                if !ok || GetLastError() == ERROR_NOT_SUPPORTED { return None; }
                return Some(r);
            }
        }
        #[cfg(not(windows))]
        None
    }
}
#[cfg(windows)]
impl Drop for Reveil {
    fn drop(&mut self) {
        // SAFETY: la poignée est à nous et n'est fermée qu'ici.
        unsafe { windows_sys::Win32::Foundation::CloseHandle(self.minuterie as _) };
    }
}

/// Remet le PC en veille (pas de veille prolongée, rien n'est fermé de force).
pub fn mettre_en_veille() -> bool {
    #[cfg(windows)]
    // SAFETY: sans pointeur.
    return unsafe { windows_sys::Win32::System::Power::SetSuspendState(false, false, false) };
    #[cfg(not(windows))]
    false
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;
    #[test]
    fn lit_l_etat_du_pc() {
        assert!(inactif_depuis().is_some());
        let _ = plein_ecran();
        drop(Eveille::garder());
        // Un réveil dans une heure, aussitôt annulé.
        drop(Reveil::a(Local::now() + chrono::TimeDelta::hours(1)));
    }
}
