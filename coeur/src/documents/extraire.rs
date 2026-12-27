//! Sortir le texte d'un document, sans IA quand c'est possible. L'original n'est jamais modifié.

use super::{bureau, classeur, images, pdf};
use crate::Panne;
use std::path::{Path, PathBuf};
use std::sync::Arc;

/// Un morceau du document, dans l'ordre de lecture.
#[derive(Clone, PartialEq)]
pub enum Page {
    Texte(String),
    /// « Page 3 », « Diapositive 2 », « Feuille Budget » : ce qui suit s'y trouve.
    Titre(String),
    /// Une photo donnée par Kayd, telle quelle : à lire par le modèle de vision.
    Image(Vec<u8>),
    /// Une image posée dans un document.
    Dessin(Vec<u8>),
    /// Une page de PDF à regarder. `scannee` : elle n'a pas de texte ; sinon, seul son dessin manque.
    Pdf { pdf: Arc<Vec<u8>>, numero: usize, scannee: bool },
    /// À écouter par le module Voix.
    Audio(PathBuf),
    /// À écouter et à regarder.
    Video(PathBuf),
    /// Ce qui n'a pas pu être lu : dit à Kayd, jamais caché.
    Doute(String),
}
impl std::fmt::Debug for Page {
    /// Sans les octets des images : un message d'essai reste lisible.
    fn fmt(&self, f: &mut std::fmt::Formatter) -> std::fmt::Result {
        match self { Page::Texte(t) => write!(f, "Texte({t:?})"), Page::Titre(t) => write!(f, "Titre({t:?})"), Page::Doute(t) => write!(f, "Doute({t:?})"), Page::Image(o) => write!(f, "Image({} octets)", o.len()), Page::Dessin(o) => write!(f, "Dessin({} octets)", o.len()), Page::Pdf { numero, scannee, .. } => write!(f, "Pdf({numero}, scannee: {scannee})"), Page::Audio(p) => write!(f, "Audio({p:?})"), Page::Video(p) => write!(f, "Video({p:?})") }
    }
}
impl Page {
    /// L'image à montrer à l'IA, prête (JPEG, à l'endroit, sans données cachées). `None` : ce n'est pas une image.
    pub fn image(&self) -> Option<Result<Vec<u8>, Panne>> {
        match self { Page::Image(o) | Page::Dessin(o) => Some(images::prete(o)), Page::Pdf { pdf, numero, .. } => Some(pdf::rendre(pdf, *numero)), _ => None }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct Document {
    pub genre: &'static str,
    pub pages: Vec<Page>,
}

const MAX: u64 = 200_000_000;
/// Les extensions acceptées, pour la fenêtre de choix.
pub const EXTENSIONS: &[&str] = &["pdf", "docx", "pptx", "xlsx", "xlsm", "xls", "ods", "txt", "md", "csv", "html", "htm", "srt", "vtt", "log", "png", "jpg", "jpeg", "heic", "heif", "webp", "gif", "bmp", "tif", "tiff", "mp3", "m4a", "wav", "flac", "ogg", "mp4", "mov", "mkv", "webm", "m4v", "avi"];

pub fn genre(p: &Path) -> Option<&'static str> {
    Some(match p.extension()?.to_string_lossy().to_lowercase().as_str() {
        "txt" | "md" | "csv" | "log" => "texte",
        "srt" | "vtt" => "sous-titres",
        "html" | "htm" => "page web",
        "docx" => "Word",
        "pptx" => "diaporama",
        "pdf" => "PDF",
        "xlsx" | "xlsm" | "xls" | "ods" => "tableur",
        "png" | "jpg" | "jpeg" | "heic" | "heif" | "webp" | "gif" | "bmp" | "tif" | "tiff" => "image",
        "mp4" | "mov" | "mkv" | "webm" | "m4v" | "avi" => "vidéo",
        "mp3" | "m4a" | "wav" | "flac" | "ogg" => "enregistrement",
        _ => return None,
    })
}

pub fn extraire(p: &Path) -> Result<Document, Panne> {
    let g = genre(p).ok_or(Panne::de("Je ne sais pas encore lire ce type de fichier."))?;
    if g == "enregistrement" { return Ok(Document { genre: g, pages: vec![Page::Audio(p.into())] }); }
    if g == "vidéo" { return Ok(Document { genre: g, pages: vec![Page::Video(p.into())] }); }
    if std::fs::metadata(p).map_err(|_| Panne::de("Fichier illisible."))?.len() > MAX { return Err(Panne::de("Fichier trop gros (200 Mo au plus).")); }
    let octets = std::fs::read(p).map_err(|_| Panne::de("Fichier illisible."))?;
    let une = |t: String| vec![Page::Texte(t)];
    let pages = match g {
        "image" => vec![Page::Image(octets)],
        "texte" => une(decoder(&octets)),
        "sous-titres" => une(sous_titres(&decoder(&octets))),
        "page web" => une(web(&decoder(&octets))),
        "Word" => bureau::word(&octets)?,
        "diaporama" => bureau::diaporama(&octets)?,
        "tableur" => classeur::feuilles(&octets)?,
        _ => pdf::lire(octets)?,
    };
    if pages.iter().all(|p| match p { Page::Texte(t) => t.trim().is_empty(), Page::Titre(_) | Page::Doute(_) => true, _ => false }) { return Err(Panne::de("Ce document ne contient aucun texte lisible.")); }
    Ok(Document { genre: g, pages })
}

/// UTF-8, UTF-16 de Windows, sinon l'ancien codage français.
fn decoder(o: &[u8]) -> String {
    let u16s = |f: fn([u8; 2]) -> u16| String::from_utf16_lossy(&o[2..].chunks_exact(2).map(|c| f([c[0], c[1]])).collect::<Vec<_>>());
    if o.starts_with(&[0xff, 0xfe]) { return u16s(u16::from_le_bytes); }
    if o.starts_with(&[0xfe, 0xff]) { return u16s(u16::from_be_bytes); }
    match std::str::from_utf8(o) {
        Ok(t) => t.trim_start_matches('\u{feff}').replace("\r\n", "\n"),
        Err(_) => o.iter().map(|c| *c as char).collect::<String>().replace("\r\n", "\n"),
    }
}

/// Les paroles, avec leur heure toutes les 30 secondes environ. Enlève les numéros et les répétitions des sous-titres automatiques.
pub fn sous_titres(t: &str) -> String {
    let (mut r, mut derniere, mut debut, mut marque) = (String::new(), String::new(), 0u64, None::<u64>);
    for x in t.lines() {
        if let Some((a, _)) = x.split_once("-->") {
            debut = a.trim().split([',', '.']).next().unwrap_or("").split(':').fold(0, |s, n| s * 60 + n.trim().parse::<u64>().unwrap_or(0));
            continue;
        }
        let x = balises(x).trim().to_string();
        if x.is_empty() || x == "WEBVTT" || x.chars().all(|c| c.is_ascii_digit()) || ["Kind:", "Language:"].iter().any(|p| x.starts_with(p)) || x == derniere { continue; }
        if marque.is_none_or(|m| debut >= m + 30 || debut < m) { if !r.is_empty() { r.push_str("\n\n"); } r += &format!("[{:02}:{:02}] ", debut / 60, debut % 60); marque = Some(debut); } else { r.push(' '); }
        r += &x;
        derniere = x;
    }
    r
}
fn balises(t: &str) -> String {
    let (mut r, mut dedans) = (String::new(), false);
    for c in t.chars() { match c { '<' => dedans = true, '>' if dedans => dedans = false, c if !dedans => r.push(c), _ => {} } }
    r.replace("&nbsp;", " ").replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&#39;", "'").replace("&amp;", "&")
}
pub fn web(t: &str) -> String {
    let mut reste = t.to_string();
    for b in ["script", "style", "head", "noscript"] {
        // Une seule passe : une grosse page ne fige pas la lecture.
        let (bas, debut, fin) = (reste.to_ascii_lowercase(), format!("<{b}"), format!("</{b}>"));
        let (mut r, mut a) = (String::with_capacity(reste.len()), 0);
        while let Some(i) = bas[a..].find(&debut).map(|i| a + i) {
            // « <header> » n'est pas « <head> ».
            if bas[i + debut.len()..].starts_with(|c: char| c.is_ascii_alphanumeric() || c == '-') { r.push_str(&reste[a..i + debut.len()]); a = i + debut.len(); continue; }
            r.push_str(&reste[a..i]);
            r.push('\n');
            a = bas[i..].find(&fin).map_or(reste.len(), |f| i + f + fin.len());
        }
        r.push_str(&reste[a..]);
        reste = r;
    }
    for b in ["<p", "<br", "<li", "<h", "<tr", "<div"] { reste = reste.replace(b, &format!("\n{b}")); }
    balises(&reste).lines().map(str::trim).filter(|l| !l.is_empty()).collect::<Vec<_>>().join("\n")
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn textes() {
        assert_eq!(decoder(&[0xff, 0xfe, b'a', 0, 0xe9, 0]), "aé");
        assert_eq!(decoder(&[b'\xe9', b't', b'\xe9']), "été");
        assert_eq!(sous_titres("WEBVTT\n\n1\n00:00:01.000 --> 00:03\n<c>Bonjour</c>\n\n2\n00:03 --> 00:05\nBonjour\nà tous\n\n3\n01:02:14,500 --> 01:02:20\nLa fin"), "[00:01] Bonjour à tous\n\n[62:14] La fin");
        assert_eq!(web("<html><head><title>x</title></head><script>alert(1)</script><p>Un &amp; deux</p><p>trois</p></html>"), "Un & deux\ntrois");
        assert_eq!(web("<HEAD></HEAD><header>Titre</header><style>a</style><p>Texte é</p><script>jamais fermé"), "Titre\nTexte é");
        assert!(pdf::lire(b"%PDF-1.4 n'importe quoi".to_vec()).is_err());
    }
    fn fichier(n: &str) -> PathBuf { Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fichiers").join(n) }
    #[test]
    fn vrais_pdf() {
        // Des petits fichiers inventés : du texte seul, une page scannée, un schéma tracé au milieu du texte.
        let x = extraire(&fichier("devis.pdf")).unwrap();
        let [Page::Titre(p), Page::Texte(a), Page::Titre(_), Page::Texte(b)] = &x.pages[..] else { panic!("{x:?}") };
        assert!(p == "Page 1" && a.contains("Devis été") && a.contains("500 boîtes à 9,40 €") && b.contains("acompte de 30 %"), "{a}\n{b}");
        let x = extraire(&fichier("scan.pdf")).unwrap().pages;
        let [Page::Titre(_), p @ Page::Pdf { scannee: true, .. }] = &x[..] else { panic!("{x:?}") };
        let i = image::load_from_memory(&p.image().unwrap().unwrap()).unwrap();
        assert!(i.width().max(i.height()) == 2200, "{}", i.width());
        let x = extraire(&fichier("schema.pdf")).unwrap().pages;
        let [Page::Titre(_), Page::Texte(_), Page::Titre(_), Page::Texte(t), p @ Page::Pdf { scannee: false, numero: 1, .. }, Page::Titre(_), Page::Texte(_)] = &x[..] else { panic!("{x:?}") };
        assert!(t.contains("Le circuit de la pompe"), "{t}");
        // Le dessin est vraiment sur l'image : le rond rouge, la flèche bleue, et du blanc autour.
        let i = image::load_from_memory(&p.image().unwrap().unwrap()).unwrap().to_rgb8();
        let n = |f: &dyn Fn([u8; 3]) -> bool| i.pixels().filter(|p| f(p.0)).count() as f32 / (i.width() * i.height()) as f32;
        let (rouge, bleu, blanc) = (n(&|p| p[0] > 180 && p[1] < 90 && p[2] < 90), n(&|p| p[2] > 180 && p[0] < 90 && p[1] < 90), n(&|p| p.iter().all(|c| *c > 240)));
        assert!(rouge > 0.01 && bleu > 0.001 && blanc > 0.6, "{rouge} {bleu} {blanc}");
    }
    #[test]
    fn vrais_documents_word_et_powerpoint() {
        let x = extraire(&fichier("notice.docx")).unwrap().pages;
        let l: Vec<&str> = x.iter().map(|p| match p { Page::Titre(t) | Page::Texte(t) => t.as_str(), Page::Dessin(_) => "IMAGE", _ => "?" }).collect();
        assert_eq!(l, ["Page 1", "## Montage\nVisser le pied avant la plaque.", "IMAGE", "Page 2", "Couple de serrage : 12 Nm"], "{x:?}");
        let x = extraire(&fichier("atelier.pptx")).unwrap().pages;
        let l: Vec<&str> = x.iter().map(|p| match p { Page::Titre(t) | Page::Texte(t) => t.as_str(), Page::Dessin(_) => "IMAGE", _ => "?" }).collect();
        assert_eq!(l, ["Diapositive 1", "Atelier du samedi", "Diapositive 2", "Le four", "IMAGE", "Notes de l'orateur : Montrer la porte du four"], "{x:?}");
        assert!(x.iter().filter_map(Page::image).all(|i| i.is_ok()));
    }
    #[test]
    fn chaque_extension_a_un_genre() { for e in EXTENSIONS { assert!(genre(Path::new(&format!("a.{e}"))).is_some(), "{e}"); } }
}
