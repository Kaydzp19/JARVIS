//! Un programme et tous ceux qu'il lance, dans un même enclos : quand l'enclos tombe (STOP, délai, fermeture de
//! JARVIS), tous s'arrêtent. Tuer seulement le premier laisserait les autres tourner.

use std::process::Command;

/// À appeler avant de lancer le programme.
pub fn preparer(c: &mut Command) {
    #[cfg(unix)]
    std::os::unix::process::CommandExt::process_group(c, 0);
    #[cfg(windows)]
    std::os::windows::process::CommandExt::creation_flags(c, 0x0800_0000); // CREATE_NO_WINDOW
}

#[cfg(windows)]
pub struct Enclos(windows_sys::Win32::Foundation::HANDLE);
// SAFETY : un numéro d'objet Windows, utilisable depuis n'importe quel fil.
#[cfg(windows)]
unsafe impl Send for Enclos {}
#[cfg(windows)]
unsafe impl Sync for Enclos {}

#[cfg(windows)]
impl Enclos {
    /// `numero` : celui du programme qui vient d'être lancé. `None` : Windows a refusé, il faut alors l'arrêter.
    pub fn enfermer(numero: u32) -> Option<Self> {
        use windows_sys::Win32::{Foundation::CloseHandle, System::JobObjects::*, System::Threading::{OpenProcess, PROCESS_SET_QUOTA, PROCESS_TERMINATE}};
        // SAFETY : chaque objet ouvert ici est fermé ici, ou rendu dans `Enclos` qui le ferme ; la structure vit pendant l'appel.
        unsafe {
            let e = CreateJobObjectW(std::ptr::null(), std::ptr::null());
            if e.is_null() { return None; }
            let e = Enclos(e);
            let mut regle: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = std::mem::zeroed();
            regle.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
            if SetInformationJobObject(e.0, JobObjectExtendedLimitInformation, (&raw const regle).cast(), std::mem::size_of_val(&regle) as u32) == 0 { return None; }
            let p = OpenProcess(PROCESS_SET_QUOTA | PROCESS_TERMINATE, 0, numero);
            if p.is_null() { return None; }
            let ok = AssignProcessToJobObject(e.0, p) != 0;
            CloseHandle(p);
            ok.then_some(e)
        }
    }
}
#[cfg(windows)]
impl Drop for Enclos {
    fn drop(&mut self) {
        // SAFETY : l'objet est à nous. Le fermer arrête tout ce qu'il contient, même si JARVIS vient de planter.
        unsafe { windows_sys::Win32::Foundation::CloseHandle(self.0); }
    }
}

/// Ailleurs que sous Windows (essais) : un groupe de programmes.
#[cfg(unix)]
pub struct Enclos(i32);
#[cfg(unix)]
impl Enclos {
    pub fn enfermer(numero: u32) -> Option<Self> { i32::try_from(numero).ok().filter(|n| *n > 1).map(Enclos) }
}
#[cfg(unix)]
impl Drop for Enclos {
    fn drop(&mut self) {
        // SAFETY : un simple signal, envoyé au groupe créé par `preparer`.
        unsafe { libc::kill(-self.0, libc::SIGKILL); }
    }
}
