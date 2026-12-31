//! JARVIS répond toujours, même quand l'IA locale prend tout le processeur.
//! Sous Windows, Ollama fait tourner son moteur « au-dessus de la normale » : sur tous les cœurs, il passait devant
//! la fenêtre de JARVIS, et STOP attendait plusieurs secondes. Seuls des fils qui dorment presque tout le temps montent
//! à son niveau : la fenêtre, les commandes, la page. Les longs travaux (écoute, index, dessins des jeux) ne changent pas.

/// Le fil qui appelle passe au niveau d'Ollama.
pub fn ce_fil() {
    #[cfg(windows)]
    // SAFETY : le fil courant est toujours valide ; un refus de Windows ne change rien.
    unsafe {
        use windows_sys::Win32::System::Threading::*;
        SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_HIGHEST);
    }
}

/// JARVIS lancé par un programme de rang inférieur (tâche planifiée, script) hérite de son rang : tous ses fils passaient alors
/// derrière Ollama, et il mettait jusqu'à 106 s à répondre. Il reprend le rang normal, jamais plus. Rend vrai s'il a dû le faire.
pub fn rang_normal() -> bool {
    #[cfg(windows)]
    // SAFETY : ne touche que ce programme ; un refus de Windows ne change rien.
    unsafe {
        use windows_sys::Win32::System::Threading::*;
        let p = GetCurrentProcess();
        matches!(GetPriorityClass(p), BELOW_NORMAL_PRIORITY_CLASS | IDLE_PRIORITY_CLASS) && SetPriorityClass(p, NORMAL_PRIORITY_CLASS) != 0
    }
    #[cfg(not(windows))]
    false
}

/// La page de JARVIS vit dans les programmes WebView2 qu'il a lancés, et dans leurs enfants. Rend leur nombre.
pub fn la_page() -> usize {
    use sysinfo::{ProcessRefreshKind, ProcessesToUpdate, System};
    let mut s = System::new();
    s.refresh_processes_specifics(ProcessesToUpdate::All, true, ProcessRefreshKind::nothing());
    let mut a_nous = vec![sysinfo::Pid::from_u32(std::process::id())];
    let mut i = 0;
    while i < a_nous.len() {
        let p = a_nous[i];
        a_nous.extend(s.processes().iter().filter(|(q, x)| x.parent() == Some(p) && x.name().eq_ignore_ascii_case("msedgewebview2.exe") && !a_nous.contains(q)).map(|(q, _)| *q).collect::<Vec<_>>());
        i += 1;
    }
    a_nous.iter().skip(1).filter(|p| monter(p.as_u32())).count()
}
#[cfg(windows)]
fn monter(pid: u32) -> bool {
    use windows_sys::Win32::{Foundation::CloseHandle, System::Threading::*};
    // SAFETY : la poignée est vérifiée puis fermée ; elle ne permet que de changer la priorité.
    unsafe {
        let p = OpenProcess(PROCESS_SET_INFORMATION, 0, pid);
        if p.is_null() { return false; }
        let ok = SetPriorityClass(p, ABOVE_NORMAL_PRIORITY_CLASS) != 0;
        CloseHandle(p);
        ok
    }
}
#[cfg(not(windows))]
fn monter(_: u32) -> bool { false }

#[cfg(test)]
mod tests {
    #[test]
    fn rien_a_monter_ici() { super::ce_fil(); let _ = super::rang_normal(); assert!(!super::rang_normal(), "déjà au rang normal : plus rien à faire"); assert_eq!(super::la_page(), 0); }
}
