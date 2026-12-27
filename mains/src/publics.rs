//! Ce qui est public, demandé sans aucun compte : la vidéo d'un post X, et ce que YouTube dit d'une vidéo.
//! yt-dlp part sans cookie ni réglage du PC. Ce qu'il obtient ainsi, n'importe qui peut le voir ; le reste n'est pas public.

use crate::programmes::{commande, trouver, Programme};
use crate::{Jeton, Refus};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{Duration, Instant};

pub const VIDEO_MAX: u64 = 100 << 20;
pub const DUREE_MAX: u64 = 20 * 60;

/// Pourquoi une vidéo n'a pas pu être prise.
#[derive(Debug, Clone, PartialEq)]
pub enum Rate { /** X dit non : tout s'arrête. */ Bloque, /** Compte protégé, post effacé ou réservé : pas public. */ PasPublic, /** Pas de vidéo, trop longue ou trop lourde. */ Rien(String), Refus(String) }
#[derive(Debug, Clone, PartialEq)]
pub struct Prise { pub fichier: PathBuf, pub duree: u64 }
#[derive(Debug, Clone, PartialEq, serde::Deserialize)]
#[serde(default)]
#[derive(Default)]
pub struct YouTube { pub title: String, pub channel: String, pub duration: Option<f64>, pub availability: String, pub live_status: String }

type Faire<'a> = &'a (dyn Fn(&[&str]) -> Option<Command> + Sync);

pub fn video_de_x(compte: &str, id: &str, dossier: &Path, jeton: &Jeton) -> Result<Prise, Rate> { video_avec(&|a| commande(Programme::YtDlp, a), compte, id, dossier, jeton) }
fn video_avec(faire: Faire, compte: &str, id: &str, dossier: &Path, jeton: &Jeton) -> Result<Prise, Rate> {
    // L'adresse est refaite par le code : rien d'autre du lien n'est utilisé.
    if compte.is_empty() || !compte.chars().all(|c| c.is_ascii_alphanumeric() || c == '_') || id.is_empty() || id.len() > 25 || !id.chars().all(|c| c.is_ascii_digit()) { return Err(Rate::Refus("Ce post n'a pas une adresse normale.".into())); }
    let (adresse, taille, filtre) = (format!("https://x.com/{compte}/status/{id}"), format!("{VIDEO_MAX}"), format!("duration<=?{DUREE_MAX}"));
    let non = |e: std::io::Error| Rate::Refus(Refus::from(e).0);
    std::fs::create_dir_all(dossier).map_err(non)?;
    let sortie = dossier.join("video.%(ext)s").display().to_string();
    let a = ["--ignore-config", "--no-cache-dir", "--no-progress", "--playlist-items", "1", "--retries", "0", "--extractor-retries", "0", "--max-filesize", &taille, "--match-filters", &filtre,
        "-f", "b[protocol=https][height<=?720]/b[protocol=https]", "--no-simulate", "--print", "after_move:%(duration)s", "-o", &sortie, "--", &adresse];
    let trop = |d: &Path| std::fs::read_dir(d).into_iter().flatten().flatten().filter_map(|f| f.metadata().ok()).map(|m| m.len()).sum::<u64>() > VIDEO_MAX + (8 << 20);
    let (ok, dit, erreurs) = lancer(faire, &a, 240, jeton, &|| trop(dossier)).map_err(Rate::Refus)?;
    let e = erreurs.to_lowercase();
    let dans = |l: &[&str]| l.iter().any(|m| e.contains(m));
    if dans(&["error 429", "error 403", "rate-limit", "rate limit", "guest token", "too many requests", "captcha"]) { return Err(Rate::Bloque); }
    if dans(&["protected", "not authorized", "requires authentication", "log in", "login", "cookies", "suspended", "unavailable", "error 404"]) { return Err(Rate::PasPublic); }
    let f = std::fs::read_dir(dossier).map_err(non)?.flatten().map(|f| f.path()).find(|p| p.file_name().is_some_and(|n| n == "video.mp4"));
    match f {
        Some(fichier) if ok => {
            if !est_mp4(&fichier) || fichier.metadata().map_or(0, |m| m.len()) > VIDEO_MAX { let _ = std::fs::remove_file(&fichier); return Err(Rate::Rien("Le fichier reçu n'est pas une vidéo.".into())); }
            Ok(Prise { fichier, duree: dit.trim().parse::<f64>().unwrap_or(0.0) as u64 })
        }
        _ if !ok && !dans(&["no video"]) => Err(Rate::Refus("yt-dlp n'a pas pu lire ce post. Mets-le à jour.".into())),
        _ => Err(Rate::Rien("Pas de vidéo à prendre, ou trop longue (20 min et 100 Mo au plus).".into())),
    }
}
/// Les premiers octets disent le vrai type, pas le nom.
fn est_mp4(f: &Path) -> bool { use std::io::Read; let mut o = [0u8; 12]; std::fs::File::open(f).and_then(|mut f| f.read_exact(&mut o)).is_ok() && &o[4..8] == b"ftyp" }

/// Ce que YouTube dit d'une vidéo, vu de l'extérieur. Rien n'est téléchargé.
pub fn youtube(numero: &str, jeton: &Jeton) -> Result<YouTube, Refus> { youtube_avec(&|a| commande(Programme::YtDlp, a), numero, jeton) }
fn youtube_avec(faire: Faire, numero: &str, jeton: &Jeton) -> Result<YouTube, Refus> {
    let adresse = format!("https://www.youtube.com/watch?v={numero}");
    if crate::video::numero(&adresse).as_deref() != Some(numero) { return Err(Refus::de("Ce lien n'est pas une vidéo YouTube.")); }
    let moteur = trouver(Programme::Deno).map(|d| format!("deno:{}", d.display()));
    let mut a = vec!["--ignore-config", "--no-cache-dir", "--no-progress", "--no-playlist", "--skip-download", "--ignore-no-formats-error", "--print", "%(.{title,channel,duration,availability,live_status})j"];
    if let Some(m) = &moteur { a.extend(["--js-runtimes", m]); }
    a.extend(["--", &adresse]);
    let (ok, dit, e) = lancer(faire, &a, 120, jeton, &|| false).map_err(Refus)?;
    let v: Option<serde_json::Value> = serde_json::from_str(dit.trim()).ok();
    // Un champ vide (« null ») ne fait pas échouer la lecture : il veut dire « pas su », donc pas public.
    let t = |k: &str| v.as_ref().and_then(|v| v[k].as_str()).unwrap_or("").chars().filter(|c| !c.is_control()).take(200).collect::<String>();
    if !ok || v.is_none() { return Err(Refus::de(if e.to_lowercase().contains("private") { "Cette vidéo est privée." } else { "YouTube n'a pas voulu montrer cette vidéo." })); }
    Ok(YouTube { title: t("title"), channel: t("channel"), duration: v.as_ref().and_then(|v| v["duration"].as_f64()), availability: t("availability"), live_status: t("live_status") })
}

/// (réussi, ce qu'il a dit, ses erreurs). Bornés ; STOP ou le délai le tuent avec tout ce qu'il a lancé.
fn lancer(faire: Faire, a: &[&str], secondes: u64, jeton: &Jeton, trop: &dyn Fn() -> bool) -> Result<(bool, String, String), String> {
    let mut c = faire(a).ok_or("Il manque « yt-dlp » : page Machine, puis Diagnostic.")?;
    let non = |e: std::io::Error| Refus::from(e).0;
    let (mut s, mut e) = (tempfile::tempfile().map_err(non)?, tempfile::tempfile().map_err(non)?);
    c.stdout(s.try_clone().map_err(non)?).stderr(e.try_clone().map_err(non)?);
    crate::enclos::preparer(&mut c);
    let mut p = c.spawn().map_err(non)?;
    let Some(_enclos) = crate::enclos::Enclos::enfermer(p.id()) else { let _ = p.kill(); let _ = p.wait(); return Err("Windows n'a pas pu surveiller yt-dlp.".into()) };
    let debut = Instant::now();
    let ok = loop {
        if let Some(r) = p.try_wait().map_err(non)? { break r.success(); }
        if !jeton.vivant() || debut.elapsed() > Duration::from_secs(secondes) || trop() { let _ = p.kill(); let _ = p.wait(); return Err(if jeton.vivant() { "La lecture était trop longue : arrêtée." } else { "Arrêté." }.into()); }
        std::thread::sleep(Duration::from_millis(150));
    };
    let lire = |f: &mut std::fs::File| { use std::io::{Read, Seek}; let mut t = Vec::new(); let _ = f.rewind(); let _ = f.take(200_000).read_to_end(&mut t); String::from_utf8_lossy(&t).into_owned() };
    Ok((ok, lire(&mut s), lire(&mut e)))
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;
    /// Un faux yt-dlp : il garde ses arguments, écrit un fichier et répond.
    fn faux(d: &Path, script: &str) -> impl Fn(&[&str]) -> Option<Command> + Sync {
        let (trace, script) = (d.join("args"), script.to_string());
        move |a| { let o = a.iter().position(|x| *x == "-o").map_or("", |i| a[i + 1]).replace("%(ext)s", "mp4"); let mut c = Command::new("sh"); c.arg("-c").arg(format!("printf '%s\\n' \"$@\" > {}; S='{o}'; {script}", trace.display())).arg("yt-dlp").args(a); Some(c) }
    }
    #[test]
    fn video_d_un_post_public() {
        let d = tempfile::tempdir().unwrap();
        let j = crate::Arret::default().jeton();
        let f = faux(d.path(), "printf 'AAAAftypisom....' > \"$S\"; echo 34.5");
        let r = video_avec(&f, "lea_1", "123", &d.path().join("m"), &j).unwrap();
        assert_eq!((r.duree, r.fichier.file_name().unwrap().to_str()), (34, Some("video.mp4")));
        let a = std::fs::read_to_string(d.path().join("args")).unwrap();
        assert!(a.contains("--ignore-config") && a.ends_with("https://x.com/lea_1/status/123\n") && !a.contains("--cookies"), "{a}");
        for (s, r) in [("echo 'ERROR: HTTP Error 429: Too Many Requests' >&2; exit 1", Rate::Bloque), ("echo 'ERROR: You are not authorized to view this protected tweet. Use --cookies' >&2; exit 1", Rate::PasPublic), ("echo 'WARNING: Rate-limit exceeded; falling back' >&2; printf 'AAAAftypisom....' > \"$S\"", Rate::Bloque)] {
            assert_eq!(video_avec(&faux(d.path(), s), "lea", "1", &tempfile::tempdir().unwrap().path().join("m"), &j), Err(r), "{s}");
        }
        for s in ["echo 'ERROR: No video could be found in this tweet' >&2; exit 1", "exit 0", "printf '<html>pas une vidéo' > \"$S\""] { assert!(matches!(video_avec(&faux(d.path(), s), "lea", "1", &tempfile::tempdir().unwrap().path().join("m"), &j), Err(Rate::Rien(_))), "{s}"); }
        for (c, i) in [("a/b", "1"), ("a", "1/../2"), ("", "1"), ("--exec", "1")] { assert!(matches!(video_avec(&f, c, i, d.path(), &j), Err(Rate::Refus(_)))); }
        let a = crate::Arret::default(); let j = a.jeton(); a.stop();
        assert!(matches!(video_avec(&faux(d.path(), "sleep 20"), "lea", "1", &d.path().join("s"), &j), Err(Rate::Refus(_))));
    }
    #[test]
    fn youtube_dit_si_c_est_public() {
        let d = tempfile::tempdir().unwrap();
        let j = crate::Arret::default().jeton();
        let v = youtube_avec(&faux(d.path(), r#"echo '{"title":"Une serre","channel":"Léa","duration":612,"availability":"unlisted","live_status":null}'"#), "abcdefghijk", &j).unwrap();
        assert_eq!((v.availability.as_str(), v.duration, v.live_status.as_str()), ("unlisted", Some(612.0), ""));
        assert!(youtube_avec(&faux(d.path(), "echo 'ERROR: Private video' >&2; exit 1"), "abcdefghijk", &j).unwrap_err().0.contains("privée"));
        assert!(youtube_avec(&faux(d.path(), "exit 0"), "pas un num", &j).is_err());
    }
}
