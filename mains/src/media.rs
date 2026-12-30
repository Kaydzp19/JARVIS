//! Le son et les images d'une vidéo, sortis par FFmpeg. JARVIS le lance lui-même, avec des arguments écrits ici.
//!
//! - le vrai type du fichier est lu dans ses premiers octets, puis imposé : une liste de lecture déguisée en .mp4
//!   ne peut pas faire ouvrir autre chose ;
//! - aucun réseau (`-protocol_whitelist file,pipe`), aucune question (`-nostdin`), STOP et un délai le tuent.

use crate::programmes::{commande, trouver, Programme};
use crate::video::{attendre, lancer};
use crate::{Jeton, Refus};
use std::path::{Path, PathBuf};

/// Une vidéo plus longue n'est lue que jusque-là.
pub const HEURES_MAX: u64 = 4;
/// Le son est coupé en tranches : quatre heures ne remplissent pas la mémoire.
pub const TRANCHE: u64 = 1800;
pub const ABSENT: &str = "Il manque « FFmpeg » pour lire les vidéos.";

#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct Sonde { pub secondes: f64, pub son: bool, pub image: bool }

pub fn present() -> bool { trouver(Programme::Ffmpeg).is_some() }

/// Le vrai type, lu dans le fichier : mp4 et mov, mkv et webm, avi.
fn genre(f: &Path) -> Option<&'static str> {
    use std::io::Read;
    let mut o = [0u8; 12];
    std::fs::File::open(f).ok()?.read_exact(&mut o).ok()?;
    match &o[4..8] { b"ftyp" | b"moov" | b"mdat" | b"wide" | b"free" | b"skip" | b"pnot" => return Some("mov"), _ => {} }
    if o[..4] == [0x1a, 0x45, 0xdf, 0xa3] { return Some("matroska"); }
    (&o[..4] == b"RIFF" && &o[8..] == b"AVI ").then_some("avi")
}
/// Lance FFmpeg sur ce fichier. Rend ce qu'il a écrit, et s'il a réussi.
fn faire(f: &Path, avant: &[&str], apres: &[&str], secondes: u64, jeton: &Jeton) -> Result<(String, bool), Refus> {
    let g = genre(f).ok_or(Refus::de("Ce fichier n'est pas une vidéo lisible (mp4, mov, mkv, webm ou avi)."))?;
    let entree = format!("file:{}", f.to_str().ok_or(Refus::de("Nom de fichier illisible."))?);
    // Jamais plus de la moitié des cœurs : JARVIS et le reste du PC continuent de répondre.
    let fils = (std::thread::available_parallelism().map_or(2, |n| n.get()) / 2).max(1).to_string();
    let mut a = vec!["-nostdin", "-hide_banner", "-nostats", "-protocol_whitelist", "file,pipe", "-threads", &fils];
    a.extend(avant);
    a.extend(["-f", g, "-i", &entree]);
    a.extend(apres);
    let mut c = commande(Programme::Ffmpeg, &a).ok_or(Refus::de(ABSENT))?;
    let mut journal = tempfile::tempfile()?;
    c.env_remove("FFREPORT").stdout(std::process::Stdio::null()).stderr(journal.try_clone()?);
    let mut p = lancer(&mut c)?;
    attendre(&mut p.0, jeton, secondes, "Lecture de la vidéo arrêtée.")?;
    let bon = p.0.wait()?.success();
    use std::io::{Read, Seek};
    journal.rewind()?;
    let mut o = Vec::new();
    journal.take(20 << 20).read_to_end(&mut o)?;
    Ok((String::from_utf8_lossy(&o).into_owned(), bon))
}
fn abimee() -> Refus { Refus::de("Cette vidéo est abîmée ou d'un format inconnu.") }

/// La durée, et s'il y a du son et des images.
pub fn sonder(f: &Path, jeton: &Jeton) -> Result<Sonde, Refus> {
    // Sans sortie demandée, FFmpeg décrit le fichier puis s'arrête : son code d'erreur est normal ici.
    let t = faire(f, &[], &[], 60, jeton)?.0;
    let duree = t.split("Duration: ").nth(1).and_then(|d| {
        let mut l = d.split([':', ',']);
        Some(l.next()?.trim().parse::<f64>().ok()? * 3600.0 + l.next()?.parse::<f64>().ok()? * 60.0 + l.next()?.parse::<f64>().ok()?)
    });
    let piste = |g: &str| t.lines().any(|l| l.trim_start().starts_with("Stream #") && l.contains(g) && !l.contains("(attached pic)"));
    let s = Sonde { secondes: duree.unwrap_or(0.0), son: piste(": Audio:"), image: piste(": Video:") };
    if s.son || s.image { Ok(s) } else { Err(abimee()) }
}

/// Le son en wav, 16 kHz, une voie, par tranches de 30 minutes, dans l'ordre. `dossier` est à nous, vidé par l'appelant.
pub fn son(f: &Path, dossier: &Path, jeton: &Jeton) -> Result<Vec<PathBuf>, Refus> {
    std::fs::create_dir_all(dossier)?;
    let (max, tranche, sortie) = ((HEURES_MAX * 3600).to_string(), TRANCHE.to_string(), dossier.join("son-%03d.wav").to_string_lossy().into_owned());
    let (_, bon) = faire(f, &["-v", "error"], &["-map", "0:a:0", "-vn", "-sn", "-dn", "-t", &max, "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", "-f", "segment", "-segment_time", &tranche, &sortie], 3600, jeton)?;
    let l = triees(dossier, "wav")?;
    if !bon && l.is_empty() { return Err(abimee()); }
    Ok(l)
}
fn triees(d: &Path, ext: &str) -> Result<Vec<PathBuf>, Refus> {
    let mut l: Vec<PathBuf> = std::fs::read_dir(d)?.flatten().map(|f| f.path()).filter(|f| f.extension().is_some_and(|e| e == ext)).collect();
    l.sort();
    Ok(l)
}

/// Des images de la vidéo : à chaque changement de plan, et une au moins toutes les `ecart` secondes. (seconde, fichier)
pub fn images(f: &Path, dossier: &Path, s: Sonde, ecart: u64, jeton: &Jeton) -> Result<Vec<(f64, PathBuf)>, Refus> {
    let duree = s.secondes.min((HEURES_MAX * 3600) as f64);
    // Une vidéo de plus de 20 minutes : seulement ses images complètes, bien plus rapide. S'il en manque, tout est relu.
    if duree > 1200.0 {
        let l = tirer(f, dossier, &["-skip_frame", "nokey"], duree, ecart, jeton)?;
        if l.len() as f64 >= duree / (ecart as f64 * 3.0) { return Ok(l); }
    }
    tirer(f, dossier, &[], duree, ecart, jeton)
}
fn tirer(f: &Path, dossier: &Path, avant: &[&str], duree: f64, ecart: u64, jeton: &Jeton) -> Result<Vec<(f64, PathBuf)>, Refus> {
    let _ = std::fs::remove_dir_all(dossier);
    std::fs::create_dir_all(dossier)?;
    // Au plus 400 changements de plan environ, même dans un clip très haché.
    let calme = (duree / 400.0).max(1.0);
    let filtre = format!("select='isnan(prev_selected_t)+gte(t-prev_selected_t,{ecart})+gt(scene,0.2)*gte(t-prev_selected_t,{calme:.2})',scale=w='min(1280,iw)':h='min(1280,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2,showinfo");
    let (max, sortie) = ((HEURES_MAX * 3600).to_string(), dossier.join("%05d.jpg").to_string_lossy().into_owned());
    let (t, bon) = faire(f, avant, &["-map", "0:v:0", "-an", "-sn", "-dn", "-t", &max, "-vf", &filtre, "-fps_mode", "vfr", "-frames:v", "2000", "-q:v", "3", "-f", "image2", &sortie], 7200, jeton)?;
    let l = triees(dossier, "jpg")?;
    if !bon && l.is_empty() { return Err(abimee()); }
    let quand: Vec<f64> = t.lines().filter(|l| l.contains("showinfo")).filter_map(|l| l.split("pts_time:").nth(1)?.split_whitespace().next()?.parse().ok()).collect();
    Ok(l.into_iter().enumerate().map(|(i, p)| (quand.get(i).copied().unwrap_or(0.0).max(0.0), p)).collect())
}

#[cfg(test)]
mod tests {
    use super::*;
    /// Une vraie petite vidéo fabriquée par FFmpeg : trois couleurs, 9 secondes, un son de cloche.
    fn video(d: &Path, nom: &str, plus: &[&str]) -> PathBuf {
        let f = d.join(nom);
        let mut a = vec!["-v", "error", "-nostdin", "-f", "lavfi", "-i", "color=c=red:s=320x180:d=3:r=10[a];color=c=blue:s=320x180:d=3:r=10[b];color=c=white:s=320x180:d=3:r=10[c];[a][b][c]concat=n=3:v=1"];
        a.extend(plus);
        a.extend(["-pix_fmt", "yuv420p", "-y"]);
        let s = f.to_string_lossy().into_owned();
        a.push(&s);
        assert!(commande(Programme::Ffmpeg, &a).unwrap().status().unwrap().success());
        f
    }
    #[test]
    fn son_et_images_d_une_vraie_video() {
        if !present() { println!("FFmpeg n'est pas là : essai passé."); return; }
        let d = tempfile::tempdir().unwrap();
        let j = crate::Arret::default().jeton();
        for (nom, plus) in [("a.mp4", vec!["-f", "lavfi", "-i", "sine=440:d=9", "-shortest"]), ("b.mkv", vec!["-f", "lavfi", "-i", "sine=440:d=9", "-shortest"]), ("c.avi", vec!["-f", "lavfi", "-i", "sine=440:d=9", "-shortest"]), ("muette.mov", vec![])] {
            let f = video(d.path(), nom, &plus);
            let s = sonder(&f, &j).unwrap();
            assert!((s.secondes - 9.0).abs() < 0.3 && s.image && s.son == !plus.is_empty(), "{nom} {s:?}");
            let l = images(&f, &d.path().join("images"), s, 20, &j).unwrap();
            assert_eq!(l.iter().map(|x| x.0.round() as i32).collect::<Vec<_>>(), [0, 3, 6], "{nom} : une image par plan");
            if s.son { let w = son(&f, &d.path().join(format!("{nom}.son")), &j).unwrap(); assert!(w.len() == 1 && std::fs::metadata(&w[0]).unwrap().len() > 250_000, "{nom}"); }
        }
    }
    #[test]
    fn rien_d_autre_qu_une_video() {
        if !present() { return; }
        let d = tempfile::tempdir().unwrap();
        let j = crate::Arret::default().jeton();
        std::fs::write(d.path().join("secret.txt"), "secret").unwrap();
        for (n, t) in [("liste.mp4", "#EXTM3U\n#EXTINF:1,\nfile:secret.txt\n".to_string()), ("concat.mp4", format!("ffconcat version 1.0\nfile '{}'\n", d.path().join("secret.txt").display())), ("vide.mp4", String::new())] {
            std::fs::write(d.path().join(n), t).unwrap();
            assert!(sonder(&d.path().join(n), &j).unwrap_err().0.contains("pas une vidéo"), "{n}");
        }
        std::fs::write(d.path().join("abime.mp4"), [b"\0\0\0\x18ftypmp42".as_slice(), &[7; 900]].concat()).unwrap();
        assert!(sonder(&d.path().join("abime.mp4"), &j).is_err());
        let a = crate::Arret::default();
        let j = a.jeton();
        a.stop();
        assert!(sonder(&d.path().join("abime.mp4"), &j).is_err(), "STOP");
    }
}
