//! La corbeille : est-elle possible pour cet élément ? Windows supprime parfois pour de bon sans le dire
//! (clé USB, corbeille coupée, élément trop gros) : dans ces cas, c'est le verrou « Suppression ».

use crate::chemins::{disque, Disque};
use std::path::Path;

/// Pourquoi la corbeille est impossible, ou `None` si elle marche.
pub fn impossible(p: &Path) -> Option<&'static str> {
    if disque(p) != Disque::Fixe {
        return Some("ce disque n'a pas de corbeille : la suppression serait définitive");
    }
    let taille = taille(p);
    match reglage(p) {
        Reglage::Coupee => Some("la corbeille est coupée sur ce disque : la suppression serait définitive"),
        Reglage::Max(o) if taille >= o => Some("c'est trop gros pour la corbeille : la suppression serait définitive"),
        // Réglage inconnu (disque neuf) : prudent au-delà de 1 Go.
        Reglage::Inconnu if taille > 1 << 30 => Some("c'est peut-être trop gros pour la corbeille"),
        _ => None,
    }
}

fn taille(p: &Path) -> u64 {
    let (mut octets, mut a_voir) = (0, vec![p.to_path_buf()]);
    while let Some(c) = a_voir.pop() {
        let Ok(m) = std::fs::symlink_metadata(&c) else { continue };
        if m.is_dir() {
            a_voir.extend(std::fs::read_dir(&c).into_iter().flatten().flatten().map(|e| e.path()));
        } else {
            octets += m.len();
        }
    }
    octets
}

#[allow(dead_code)]
enum Reglage {
    Coupee,
    Max(u64),
    Inconnu,
}

#[cfg(not(windows))]
fn reglage(_: &Path) -> Reglage {
    Reglage::Inconnu
}

/// Lit (sans jamais écrire) le réglage de la corbeille de ce disque.
#[cfg(windows)]
fn reglage(p: &Path) -> Reglage {
    use windows_sys::Win32::Storage::FileSystem::GetVolumeNameForVolumeMountPointW;
    use windows_sys::Win32::System::Registry::*;
    let utf16 = |t: &str| t.encode_utf16().chain([0]).collect::<Vec<u16>>();
    let lire = |ruche: HKEY, cle: &str, valeur: &str| -> Option<u32> {
        let (c, v) = (utf16(cle), utf16(valeur));
        let (mut res, mut taille) = (0u32, 4u32);
        // SAFETY: textes terminés par zéro ; `res` fait bien 4 octets, comme annoncé par `taille`.
        let ok = unsafe { RegGetValueW(ruche, c.as_ptr(), v.as_ptr(), RRF_RT_REG_DWORD, std::ptr::null_mut(), (&mut res as *mut u32).cast(), &mut taille) };
        (ok == 0).then_some(res)
    };
    let politique = r"Software\Microsoft\Windows\CurrentVersion\Policies\Explorer";
    if [HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE].into_iter().any(|r| lire(r, politique, "NoRecycleFiles").is_some_and(|v| v != 0)) {
        return Reglage::Coupee;
    }
    let racine: String = p.to_string_lossy().chars().take(2).chain(['\\']).collect();
    let mut nom = [0u16; 64];
    // SAFETY: `nom` a 64 cases (50 suffisent pour un nom de volume) et sa taille est donnée.
    if unsafe { GetVolumeNameForVolumeMountPointW(utf16(&racine).as_ptr(), nom.as_mut_ptr(), 64) } == 0 {
        return Reglage::Inconnu;
    }
    let nom = String::from_utf16_lossy(&nom);
    let Some(guid) = nom.find('{').and_then(|a| nom.find('}').map(|b| nom[a..=b].to_string())) else { return Reglage::Inconnu };
    let cle = format!(r"Software\Microsoft\Windows\CurrentVersion\Explorer\BitBucket\Volume\{guid}");
    if lire(HKEY_CURRENT_USER, &cle, "NukeOnDelete").is_some_and(|v| v != 0) {
        return Reglage::Coupee;
    }
    lire(HKEY_CURRENT_USER, &cle, "MaxCapacity").map_or(Reglage::Inconnu, |mo| Reglage::Max(u64::from(mo) << 20))
}
