//! Les sous-titres d'une vidéo YouTube, à partir d'un lien donné par Kayd. Jamais la vidéo, jamais un autre site.

use crate::programmes::{commande, trouver, Programme};
use crate::{Jeton, Refus};
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

/// Le numéro de la vidéo. L'adresse est ensuite refaite par le code : rien d'autre du lien n'est utilisé.
pub fn numero(lien: &str) -> Option<String> {
    let l = lien.trim();
    let l = l.strip_prefix("https://").or(l.strip_prefix("http://")).unwrap_or(l);
    let (hote, reste) = l.split_once('/')?;
    let n = match hote.to_ascii_lowercase().as_str() {
        "youtu.be" => reste,
        "youtube.com" | "www.youtube.com" | "m.youtube.com" | "music.youtube.com" => match reste.split_once('?') {
            Some(("watch", q)) => q.split(['&', '#']).find_map(|x| x.strip_prefix("v="))?,
            _ => ["shorts/", "live/", "embed/"].iter().find_map(|p| reste.strip_prefix(p))?,
        },
        _ => return None,
    };
    let n = n.split(['?', '&', '#', '/']).next()?;
    (n.len() == 11 && n.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')).then(|| n.to_string())
}

/// Le meilleur fichier : la langue de la vidéo d'abord (celle marquée « orig »), puis le français, puis l'anglais.
fn meilleur(fichiers: &[PathBuf]) -> Option<(PathBuf, String)> {
    let l: Vec<(PathBuf, String, String)> = fichiers.iter().filter(|f| f.extension().is_some_and(|x| x == "vtt")).filter_map(|f| {
        let (titre, langue) = f.file_stem()?.to_str()?.rsplit_once('.').map(|(a, b)| (a.to_string(), b.to_string()))?;
        Some((f.clone(), titre, langue))
    }).collect();
    let par = |x: &str| l.iter().find(|y| y.2 == x);
    let r = match l.iter().find_map(|x| x.2.strip_suffix("-orig").map(|n| (n, x))) {
        // Sans « orig » : le même texte, ou mieux, des sous-titres écrits par quelqu'un.
        Some((n, x)) => par(n).unwrap_or(x),
        None => par("fr").or(par("en")).or(l.first())?,
    };
    Some((r.0.clone(), r.1.clone()))
}

/// Pose les sous-titres dans `dossier` (vidé d'abord) et rend le fichier.
pub fn sous_titres(lien: &str, dossier: &Path, jeton: &Jeton) -> Result<PathBuf, Refus> {
    let n = numero(lien).ok_or(Refus::de("Ce lien n'est pas une vidéo YouTube."))?;
    if trouver(Programme::YtDlp).is_none() { return Err(Refus::de("Il manque « yt-dlp » : page Connecteurs.")); }
    let _ = std::fs::remove_dir_all(dossier);
    std::fs::create_dir_all(dossier)?;
    let sortie = dossier.join("%(title).90B.%(ext)s").to_string_lossy().into_owned();
    let adresse = format!("https://www.youtube.com/watch?v={n}");
    let moteur = trouver(Programme::Deno).map(|d| format!("deno:{}", d.display()));
    // --ignore-config : aucun réglage venu d'ailleurs, donc aucun cookie de navigateur.
    let mut a = vec!["--ignore-config", "--no-playlist", "--skip-download", "--write-subs", "--write-auto-subs", "--sub-langs", ".*-orig,fr,en", "--sub-format", "vtt", "--windows-filenames", "--no-progress", "--no-cache-dir", "-o", &sortie];
    if let Some(m) = &moteur { a.extend(["--js-runtimes", m]); }
    a.extend(["--", &adresse]);
    let mut c = commande(Programme::YtDlp, &a).ok_or(Refus::de("Il manque « yt-dlp » : page Connecteurs."))?;
    let journal = dossier.join("erreurs.txt");
    c.stdout(std::process::Stdio::null()).stderr(std::fs::File::create(&journal)?);
    let mut p = c.spawn()?;
    let debut = Instant::now();
    while p.try_wait()?.is_none() {
        if !jeton.vivant() || debut.elapsed() > Duration::from_secs(120) { let _ = p.kill(); let _ = p.wait(); return Err(Refus::de("Lecture de la vidéo arrêtée.")); }
        std::thread::sleep(Duration::from_millis(200));
    }
    let fichiers: Vec<PathBuf> = std::fs::read_dir(dossier)?.flatten().map(|f| f.path()).collect();
    let Some((f, titre)) = meilleur(&fichiers) else {
        let e = std::fs::read_to_string(&journal).unwrap_or_default();
        return Err(Refus::de(if e.contains("not a bot") || e.contains("429") { "YouTube refuse pour l'instant. Réessaie plus tard." }
            else if e.contains("ERROR") { "YouTube n'a pas donné cette vidéo. Mets « yt-dlp » à jour, ou essaie une autre vidéo." }
            else { "Cette vidéo n'a pas de sous-titres." }));
    };
    let but = dossier.join(format!("{titre}.vtt"));
    std::fs::rename(&f, &but)?;
    Ok(but)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn liens() {
        for l in ["https://www.youtube.com/watch?v=abcDEF12_-3&t=5", "https://youtu.be/abcDEF12_-3?si=x", "youtube.com/shorts/abcDEF12_-3", "https://m.youtube.com/watch?app=x&v=abcDEF12_-3#a"] { assert_eq!(numero(l).as_deref(), Some("abcDEF12_-3"), "{l}"); }
        for l in ["https://youtube.com.pirate.fr/watch?v=abcDEF12_-3", "https://exemple.fr/?u=youtu.be/abcDEF12_-3", "https://youtu.be/--exec=xxxxx", "https://youtu.be/abc", "file:///C:/a", ""] { assert_eq!(numero(l), None, "{l}"); }
    }
    #[test]
    fn langue_de_la_video() {
        let f = |l: &[&str]| meilleur(&l.iter().map(PathBuf::from).collect::<Vec<_>>()).map(|x| x.0.to_string_lossy().into_owned());
        assert_eq!(f(&["T.fr.vtt", "T.en.vtt", "T.en-orig.vtt"]).as_deref(), Some("T.en.vtt"));
        assert_eq!(f(&["T.fr.vtt", "T.de-orig.vtt"]).as_deref(), Some("T.de-orig.vtt"));
        assert_eq!(f(&["T.en.vtt", "T.fr.vtt", "erreurs.txt"]).as_deref(), Some("T.fr.vtt"));
        assert_eq!(f(&["erreurs.txt"]), None);
    }
}
