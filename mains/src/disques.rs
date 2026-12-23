//! Les noms de fichiers de tous les disques, et les applications du menu Démarrer. Aucun contenu n'est lu.

use crate::Jeton;
use std::path::PathBuf;
use sysinfo::Disks;

#[derive(Debug, Clone, PartialEq)]
pub struct Trouve {
    pub chemin: PathBuf,
    pub dossier: bool,
    pub octets: u64,
    /// Millisecondes depuis 1970.
    pub modifie: i64,
}

/// Ce que Kayd ne cherche jamais : Windows, les programmes, les caches.
const IGNORES: &[&str] = &["windows", "windows.old", "program files", "program files (x86)", "programdata", "appdata", "$recycle.bin", "system volume information",
    "recovery", "perflogs", "$windows.~bt", "$windows.~ws", "$winreagent", "msocache", "node_modules", "__pycache__", "config.msi"];

/// Les disques internes de ce PC.
pub fn racines() -> Vec<PathBuf> {
    let mut l: Vec<PathBuf> = Disks::new_with_refreshed_list().iter().filter(|d| !d.is_removable() && d.total_space() > 0).map(|d| d.mount_point().to_path_buf()).collect();
    l.sort();
    l.dedup();
    l
}

/// Parcourt des dossiers sans suivre les raccourcis ni les jonctions. `sauf` : jamais visités. Faux si STOP.
pub fn parcourir(racines: &[PathBuf], sauf: &[PathBuf], jeton: &Jeton, f: &mut dyn FnMut(Trouve)) -> bool {
    let mut a_voir: Vec<PathBuf> = racines.to_vec();
    while let Some(d) = a_voir.pop() {
        if !jeton.vivant() { return false; }
        for e in std::fs::read_dir(&d).into_iter().flatten().flatten() {
            let nom = e.file_name().to_string_lossy().into_owned();
            // Sous Windows, ces informations viennent du dossier : le fichier n'est pas ouvert.
            let Ok(m) = e.metadata() else { continue };
            let bas = nom.to_lowercase();
            if m.file_type().is_symlink() || jonction(&m) || nom.starts_with(['.', '~', '$']) || IGNORES.contains(&bas.as_str()) || cache(&m) { continue; }
            let chemin = e.path();
            if sauf.iter().any(|s| *s == chemin) { continue; }
            if m.is_dir() { a_voir.push(chemin.clone()); }
            f(Trouve { chemin, dossier: m.is_dir(), octets: if m.is_dir() { 0 } else { m.len() },
                modifie: m.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map_or(0, |t| t.as_millis() as i64) });
        }
    }
    true
}
#[cfg(windows)]
fn attribut(m: &std::fs::Metadata, a: u32) -> bool {
    std::os::windows::fs::MetadataExt::file_attributes(m) & a != 0
}
/// Un raccourci de dossier mène ailleurs (risque de tourner en rond) ; mais les dossiers iCloud, eux, se visitent.
fn jonction(m: &std::fs::Metadata) -> bool {
    #[cfg(windows)]
    return m.is_dir() && attribut(m, 0x400) && !attribut(m, 0x1000 | 0x4_0000 | 0x40_0000 | 0x8_0000 | 0x10_0000);
    #[cfg(not(windows))]
    { let _ = m; false }
}
/// Fichiers système cachés de Windows.
fn cache(m: &std::fs::Metadata) -> bool {
    #[cfg(windows)]
    return attribut(m, 0x4);
    #[cfg(not(windows))]
    { let _ = m; false }
}

#[derive(Debug, Clone, PartialEq, serde::Serialize)]
pub struct Application {
    pub nom: String,
    #[serde(skip)]
    pub raccourci: PathBuf,
    /// Un outil qui peut changer Windows : le verrou demande l'accord.
    pub sensible: bool,
}

/// Les raccourcis du menu Démarrer (les applications du Microsoft Store n'en ont pas).
pub fn applications() -> Vec<Application> {
    let menu = |v: &str| std::env::var_os(v).map(|d| PathBuf::from(d).join("Microsoft").join("Windows").join("Start Menu").join("Programs"));
    lire_menu(&[menu("ProgramData"), menu("APPDATA")].into_iter().flatten().collect::<Vec<_>>())
}
pub(crate) fn lire_menu(dossiers: &[PathBuf]) -> Vec<Application> {
    let mut l: Vec<Application> = Vec::new();
    let mut a_voir: Vec<(PathBuf, bool)> = dossiers.iter().map(|d| (d.clone(), false)).collect();
    while let Some((d, outils)) = a_voir.pop() {
        for e in std::fs::read_dir(&d).into_iter().flatten().flatten() {
            let (p, nom) = (e.path(), e.file_name().to_string_lossy().to_lowercase());
            if e.file_type().is_ok_and(|t| t.is_dir()) { a_voir.push((p, outils || ["administrative tools", "windows tools", "system tools", "windows powershell", "startup"].contains(&nom.as_str()))); continue; }
            if p.extension().is_none_or(|x| !x.eq_ignore_ascii_case("lnk")) { continue; }
            let titre = p.file_stem().unwrap_or_default().to_string_lossy().into_owned();
            let bas = titre.to_lowercase();
            // Un désinstalleur n'est pas une application.
            if ["uninstall", "désinstall", "desinstall"].iter().any(|m| bas.contains(m)) { continue; }
            let sensible = outils || ["powershell", "command prompt", "invite de commandes", "cmd", "terminal", "registry", "registre", "regedit", "developer", "bash", "wsl", "admin"].iter().any(|m| bas.contains(m));
            if !l.iter().any(|a| a.nom.eq_ignore_ascii_case(&titre)) { l.push(Application { nom: titre, raccourci: p, sensible }); }
        }
    }
    l.sort_by_key(|a| a.nom.to_lowercase());
    l
}
/// L'application voulue : le nom exact, sinon le seul nom qui commence ainsi ou contient ces mots.
pub(crate) fn choisir(l: Vec<Application>, voulu: &str) -> Result<Application, String> {
    let v = voulu.trim().to_lowercase();
    if v.is_empty() { return Err("Quelle application ?".into()); }
    if let Some(a) = l.iter().find(|a| a.nom.to_lowercase() == v) { return Ok(a.clone()); }
    for garder in [|n: &str, v: &str| n.starts_with(v), |n: &str, v: &str| v.split_whitespace().all(|m| n.split(|c: char| !c.is_alphanumeric()).any(|x| x == m))] {
        let r: Vec<&Application> = l.iter().filter(|a| garder(&a.nom.to_lowercase(), &v)).collect();
        match r[..] {
            [] => {}
            [a] => return Ok(a.clone()),
            _ => return Err(format!("Plusieurs applications : {}.", r.iter().take(6).map(|a| a.nom.as_str()).collect::<Vec<_>>().join(", "))),
        }
    }
    Err("Je ne trouve pas cette application dans le menu Démarrer.".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn parcourt_sans_se_perdre() {
        let d = tempfile::tempdir().unwrap();
        for f in ["Docs/CV.pdf", "Windows/x.dll", "Docs/.git/config", "Projet/node_modules/a.js", "JARVIS/secret.json", "Photos/été.jpg"] {
            let p = d.path().join(f);
            std::fs::create_dir_all(p.parent().unwrap()).unwrap();
            std::fs::write(p, "x").unwrap();
        }
        #[cfg(unix)]
        std::os::unix::fs::symlink(d.path(), d.path().join("Docs/boucle")).unwrap();
        let a = crate::Arret::default();
        let mut l = Vec::new();
        assert!(parcourir(&[d.path().into()], &[d.path().join("JARVIS")], &a.jeton(), &mut |t| if !t.dossier { l.push(t.chemin.file_name().unwrap().to_string_lossy().into_owned()) }));
        l.sort();
        assert_eq!(l, ["CV.pdf", "été.jpg"]);
        a.stop();
        assert!(!parcourir(&[d.path().into()], &[], &a.jeton(), &mut |_| panic!("après STOP")));
    }
    #[test]
    fn menu_demarrer() {
        let d = tempfile::tempdir().unwrap();
        for f in ["Firefox.lnk", "Steam/Steam.lnk", "Steam/Uninstall Steam.lnk", "Paint.lnk", "Paint 3D.lnk", "Windows PowerShell/ISE.lnk", "Lisez-moi.url"] {
            let p = d.path().join(f);
            std::fs::create_dir_all(p.parent().unwrap()).unwrap();
            std::fs::write(p, "").unwrap();
        }
        let l = lire_menu(&[d.path().into()]);
        assert_eq!(l.iter().map(|a| (a.nom.as_str(), a.sensible)).collect::<Vec<_>>(), [("Firefox", false), ("ISE", true), ("Paint", false), ("Paint 3D", false), ("Steam", false)]);
        assert_eq!(choisir(l.clone(), "paint").unwrap().nom, "Paint");
        assert_eq!(choisir(l.clone(), "fire").unwrap().nom, "Firefox");
        assert!(choisir(l.clone(), "pain").unwrap_err().contains("Paint 3D"));
        assert!(choisir(l, "photoshop").is_err());
    }
}
