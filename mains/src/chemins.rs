//! Les chemins : ce qui est permis, ce qui est verrouillé, ce qui est interdit.
//! La vérification du texte marche pareil partout ; le vrai chemin (raccourcis et jonctions suivis) est
//! ensuite demandé au disque, puis comparé aux dossiers protégés.

use crate::Refus;
use std::path::{Component, Path, PathBuf};

/// Fichiers que Kayd peut ouvrir sans confirmation : des documents, jamais du code.
/// Tout le reste (programmes, scripts, raccourcis, pages web locales, archives…) est verrouillé.
const DOCUMENTS: &[&str] = &[
    "txt", "md", "csv", "pdf", "png", "jpg", "jpeg", "gif", "webp", "bmp", "heic", "heif", "tif", "tiff", "mp3", "wav", "m4a", "flac", "ogg",
    "mp4", "mkv", "mov", "webm", "m4v", "avi", "docx", "xlsx", "pptx", "odt", "ods", "odp", "rtf", "epub", "json",
];
/// Fichiers que JARVIS peut écrire sans confirmation : du texte.
const TEXTES: &[&str] = &["txt", "md", "csv", "json"];
/// Dossiers synchronisés : y copier un fichier, c'est l'envoyer.
const SYNCHRO: &[&str] = &[
    "onedrive", "dropbox", "google drive", "googledrive", "mon drive", "my drive", "iclouddrive", "icloud drive",
    "icloudphotos", "icloud photos", "mega", "megasync", "nextcloud", "pcloud drive", "box", "proton drive", "syncthing",
];

/// Ce qu'on sait d'un chemin une fois vérifié.
#[derive(Debug, Clone)]
pub struct Lieu {
    /// Le vrai chemin (raccourcis suivis), celui qui sera utilisé.
    pub reel: PathBuf,
    pub existe: bool,
    pub zone: Zone,
}

/// Le genre d'endroit. Le verrou dépend de ce qu'on y fait (voir `executer.rs`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Zone {
    Normale,
    /// Dossier synchronisé en ligne : y ajouter un fichier, c'est l'envoyer.
    Synchro,
    /// Partage réseau : tout y passe par l'extérieur, même la lecture.
    Reseau,
    /// Windows, programmes, réglages.
    Systeme,
}

/// Les dossiers à protéger sur ce PC.
#[derive(Debug, Clone, Default)]
pub struct Protections {
    /// Jamais, même avec un accord : les données et le programme de JARVIS.
    pub interdits: Vec<PathBuf>,
    /// Verrou « Modifier le système ».
    pub systeme: Vec<PathBuf>,
}

impl Protections {
    pub fn du_pc(donnees_jarvis: &Path) -> Self {
        let mut p = Protections { interdits: vec![crate::Dossiers::base(donnees_jarvis).to_path_buf()], systeme: vec![] };
        if let Some(d) = std::env::current_exe().ok().and_then(|e| e.parent().map(Path::to_path_buf)) {
            p.interdits.push(d);
        }
        for v in ["SystemRoot", "ProgramFiles", "ProgramFiles(x86)", "ProgramW6432", "ProgramData", "APPDATA", "LOCALAPPDATA"] {
            if let Some(d) = std::env::var_os(v).filter(|d| !d.is_empty()) {
                p.systeme.push(PathBuf::from(d));
            }
        }
        if let Some(m) = dirs::home_dir() {
            p.systeme.push(m.join(".ssh"));
            p.systeme.push(m.join(".claude"));
            p.systeme.push(m.join("AppData"));
        }
        if let Some(d) = dirs::document_dir() {
            // Les profils PowerShell sont des scripts lancés tout seuls.
            p.systeme.push(d.join("PowerShell"));
            p.systeme.push(d.join("WindowsPowerShell"));
        }
        if cfg!(unix) {
            p.systeme.extend(["/etc", "/usr", "/bin", "/boot", "/var", "/proc", "/sys", "/dev"].map(PathBuf::from));
        }
        // Le disque donne les vrais chemins : on compare avec les vrais aussi.
        for l in [&mut p.interdits, &mut p.systeme] {
            let vrais: Vec<_> = l.iter().filter_map(|d| canonique(d).ok()).collect();
            l.extend(vrais);
        }
        p
    }
}

pub fn extension(p: &Path) -> String {
    p.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default()
}
pub fn est_document(p: &Path) -> bool {
    DOCUMENTS.contains(&extension(p).as_str())
}
pub fn est_texte(p: &Path) -> bool {
    TEXTES.contains(&extension(p).as_str())
}

/// Vérifie un nom de fichier ou de dossier (un seul morceau de chemin).
pub fn verifier_nom(nom: &str) -> Result<(), Refus> {
    let piege = |t: &str| Err(Refus::de(format!("Nom refusé : {t}.")));
    if nom.is_empty() || nom == "." || nom == ".." {
        return piege("nom vide ou relatif");
    }
    if nom.chars().count() > 200 {
        return piege("trop long");
    }
    if nom.chars().any(invisible) {
        return piege("caractère invisible");
    }
    if nom.contains(['/', '\\', ':', '*', '?', '"', '<', '>', '|']) {
        return piege("caractère interdit");
    }
    if nom.ends_with(['.', ' ']) || nom.starts_with(' ') {
        return piege("espace ou point au bord"); // Windows les enlève en silence : « a.exe. » devient « a.exe »
    }
    let base = nom.split('.').next().unwrap_or("").trim_end().to_uppercase();
    let base = base.replace('¹', "1").replace('²', "2").replace('³', "3");
    let port = |p: &str| base.strip_prefix(p).is_some_and(|r| r.len() == 1 && r.chars().all(|c| c.is_ascii_digit()));
    if ["CON", "PRN", "AUX", "NUL", "CONIN$", "CONOUT$"].contains(&base.as_str()) || port("COM") || port("LPT") {
        return piege("nom réservé par Windows");
    }
    Ok(())
}

fn invisible(c: char) -> bool {
    // Commandes, sens d'écriture inversé (« gnp.exe » affiché « exe.png »), espaces de largeur nulle
    c.is_control() || matches!(c, '\u{200b}'..='\u{200f}' | '\u{202a}'..='\u{202e}' | '\u{2060}'..='\u{2069}' | '\u{feff}' | '\u{00ad}')
}

/// Le texte d'un chemin, coupé en morceaux sûrs. Marche avec les règles de Windows sur tout système.
/// Renvoie (racine, morceaux) ; la racine vaut « C:\ », « \\serveur\partage\ » ou « / ».
fn lire_texte(chemin: &str) -> Result<(String, Vec<String>, bool), Refus> {
    let c = chemin.trim();
    if c.is_empty() {
        return Err(Refus::de("Chemin vide."));
    }
    let b = c.replace('/', "\\");
    if b.starts_with("\\\\?\\") || b.starts_with("\\\\.\\") || b.starts_with("\\??\\") {
        return Err(Refus::de("Chemin spécial de Windows refusé."));
    }
    let mut reseau = false;
    let (racine, reste) = if let Some(r) = b.strip_prefix("\\\\") {
        reseau = true;
        let mut m = r.splitn(3, '\\');
        let (s, p) = (m.next().unwrap_or(""), m.next().unwrap_or(""));
        verifier_nom(s)?;
        verifier_nom(p)?;
        (format!("\\\\{s}\\{p}\\"), m.next().unwrap_or("").to_string())
    } else if b.len() >= 3 && b.as_bytes()[0].is_ascii_alphabetic() && &b.as_bytes()[1..3] == b":\\" {
        (b[..3].to_uppercase(), b[3..].to_string())
    } else if cfg!(unix) && c.starts_with('/') {
        ("/".to_string(), b[1..].to_string())
    } else {
        return Err(Refus::de("Donne un chemin complet, par exemple Bureau\\note.txt."));
    };
    let morceaux: Vec<String> = reste.split('\\').filter(|m| !m.is_empty()).map(str::to_string).collect();
    for m in &morceaux {
        verifier_nom(m)?;
    }
    Ok((racine, morceaux, reseau))
}

/// « Bureau\note.txt » devient le vrai chemin du Bureau de Kayd.
fn dossier_connu(chemin: &str) -> String {
    let b = chemin.trim().replace('/', "\\");
    let (tete, reste) = b.split_once('\\').unwrap_or((b.as_str(), ""));
    let d = match tete.to_lowercase().as_str() {
        "bureau" | "desktop" => dirs::desktop_dir(),
        "documents" | "mes documents" => dirs::document_dir(),
        "téléchargements" | "telechargements" | "downloads" => dirs::download_dir(),
        "images" | "pictures" => dirs::picture_dir(),
        "musique" | "music" => dirs::audio_dir(),
        "vidéos" | "videos" => dirs::video_dir(),
        _ => None,
    };
    match d {
        Some(d) if reste.is_empty() => d.to_string_lossy().into_owned(),
        Some(d) => format!("{}\\{}", d.to_string_lossy(), reste),
        None => chemin.to_string(),
    }
}

/// Le vrai chemin, sans le préfixe `\\?\` que Windows ajoute.
fn canonique(p: &Path) -> std::io::Result<PathBuf> {
    let c = std::fs::canonicalize(p)?;
    let t = c.to_string_lossy();
    if let Some(r) = t.strip_prefix("\\\\?\\UNC\\") {
        return Ok(PathBuf::from(format!("\\\\{r}")));
    }
    if let Some(r) = t.strip_prefix("\\\\?\\") {
        return Ok(PathBuf::from(r));
    }
    Ok(c)
}

fn cle(p: &Path) -> String {
    // Windows ne distingue pas les majuscules ; être aussi strict ailleurs ne coûte rien.
    p.to_string_lossy().replace('/', "\\").trim_end_matches('\\').to_lowercase()
}
/// `p` est-il `dossier`, ou dedans ?
pub fn dans(p: &Path, dossier: &Path) -> bool {
    let (a, b) = (cle(p), cle(dossier));
    a == b || (a.starts_with(&b) && a.as_bytes().get(b.len()) == Some(&b'\\'))
}

/// Vérifie un chemin et dit où il mène vraiment.
pub fn situer(chemin: &str, prot: &Protections) -> Result<Lieu, Refus> {
    let (racine, morceaux, reseau) = lire_texte(&dossier_connu(chemin))?;
    if morceaux.is_empty() {
        return Err(Refus::de("Un disque entier n'est pas une cible possible."));
    }
    let mut voulu = PathBuf::from(&racine);
    voulu.extend(&morceaux);
    // Remonte jusqu'au premier dossier qui existe, prend son vrai chemin, puis remet la fin.
    let (mut base, mut fin) = (voulu.clone(), Vec::new());
    let existe = std::fs::symlink_metadata(&voulu).is_ok();
    let vrai = loop {
        match canonique(&base) {
            Ok(v) => break v,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound && std::fs::symlink_metadata(&base).is_err() => {
                let Some(nom) = base.file_name().map(|n| n.to_owned()) else {
                    return Err(Refus::de("Ce disque ou ce dossier est introuvable."));
                };
                fin.push(nom);
                base.pop();
            }
            // Un raccourci cassé, ou un dossier illisible : on ne devine pas.
            Err(e) => return Err(e.into()),
        }
    };
    let mut reel = vrai;
    reel.extend(fin.into_iter().rev());

    if prot.interdits.iter().any(|d| dans(&reel, d) || dans(&voulu, d)) {
        return Err(Refus::de("Ce dossier est celui de JARVIS : personne n'y touche, même l'IA."));
    }
    if prot.interdits.iter().any(|d| dans(d, &reel)) {
        return Err(Refus::de("Ce dossier contient JARVIS : il ne peut pas être une cible."));
    }
    Ok(Lieu { zone: zone(&reel, &voulu, prot, reseau), reel, existe })
}

fn zone(reel: &Path, voulu: &Path, prot: &Protections, reseau: bool) -> Zone {
    if reseau || reel.to_string_lossy().starts_with("\\\\") || disque(reel) == Disque::Reseau {
        return Zone::Reseau;
    }
    let noms: Vec<String> = reel.components().chain(voulu.components())
        .filter_map(|c| if let Component::Normal(n) = c { Some(n.to_string_lossy().to_lowercase()) } else { None })
        .collect();
    let systeme = prot.systeme.iter().any(|d| dans(reel, d) || dans(voulu, d) || dans(d, reel));
    let nom_systeme = noms.iter().any(|n| ["$recycle.bin", "system volume information", "windowsapps", "startup", "démarrage"].contains(&n.as_str()));
    // Directement à la racine du disque système (C:\boot.ini, C:\nouveau.txt)
    let racine_c = cfg!(windows) && reel.components().filter(|c| matches!(c, Component::Normal(_))).count() == 1
        && cle(reel).starts_with(&std::env::var("SystemDrive").unwrap_or("c:".into()).to_lowercase());
    if systeme || nom_systeme || racine_c {
        return Zone::Systeme;
    }
    if noms.iter().any(|n| SYNCHRO.contains(&n.as_str()) || n.starts_with("onedrive -")) {
        return Zone::Synchro;
    }
    Zone::Normale
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Disque {
    Fixe,
    Reseau,
    #[cfg_attr(not(windows), allow(dead_code))]
    Autre,
}

/// Le genre de disque : la corbeille n'existe que sur un disque fixe.
pub fn disque(p: &Path) -> Disque {
    #[cfg(windows)]
    {
        use windows_sys::Win32::Storage::FileSystem::GetDriveTypeW;
        let t = p.to_string_lossy();
        if t.starts_with("\\\\") {
            return Disque::Reseau;
        }
        let racine: Vec<u16> = t.chars().take(2).chain(['\\', '\0']).collect::<String>().encode_utf16().collect();
        // SAFETY: `racine` est un texte UTF-16 terminé par zéro, vivant pendant l'appel.
        match unsafe { GetDriveTypeW(racine.as_ptr()) } {
            3 => Disque::Fixe,
            4 => Disque::Reseau,
            _ => Disque::Autre,
        }
    }
    #[cfg(not(windows))]
    {
        let _ = p;
        Disque::Fixe
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn noms_pieges() {
        for n in ["", "..", "a/b", "a\\b", "a.txt:cache", "CON", "nul.txt", "Com1.md", "LPT¹", "a.exe.", "a.exe ", "a\u{202e}gnp.exe", "a\u{200b}.txt", "a\n.txt", "a?.txt"] {
            assert!(verifier_nom(n).is_err(), "« {n:?} » devait être refusé");
        }
        for n in ["a.txt", "Été 2026", "console.txt", "com10.txt", "a.b.c.md", ".gitignore", "note (2).md"] {
            assert!(verifier_nom(n).is_ok(), "« {n} » devait passer");
        }
    }

    #[test]
    fn textes_pieges() {
        for c in [r"\\?\C:\Windows\a", r"\\.\PhysicalDrive0", "//?/C:/a", r"C:fichier.txt", "fichier.txt", r"..\a.txt", r"C:\a\..\Windows\x", r"C:\a.txt:flux", "", r"\a.txt", "file:///C:/a"] {
            assert!(lire_texte(c).is_err(), "« {c} » devait être refusé");
        }
        let (r, m, reseau) = lire_texte(r"c:/Users/x\a.txt").unwrap();
        assert_eq!((r.as_str(), m.len(), reseau), ("C:\\", 3, false));
        assert!(lire_texte(r"\\serveur\partage\a.txt").unwrap().2, "un partage réseau est reconnu");
    }

    #[test]
    fn dans_compare_des_dossiers_entiers() {
        assert!(dans(Path::new("C:\\WINDOWS\\System32"), Path::new("C:\\Windows")));
        assert!(!dans(Path::new("C:\\WindowsAmoi"), Path::new("C:\\Windows")));
    }
}
