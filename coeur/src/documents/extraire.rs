//! Sortir le texte d'un document, sans IA quand c'est possible. L'original n'est jamais modifié.

use crate::Panne;
use quick_xml::events::Event;
use std::io::{Read, Seek};
use std::path::Path;

/// Un morceau du document : une page, une diapositive, une image.
#[derive(Debug, Clone, PartialEq)]
pub enum Page {
    Texte(String),
    /// À lire par le modèle de vision (JPEG ou PNG).
    Image(Vec<u8>),
    /// À écouter par le module Voix.
    Audio(std::path::PathBuf),
}

#[derive(Debug, Clone, PartialEq)]
pub struct Document {
    pub genre: &'static str,
    pub pages: Vec<Page>,
}

const MAX: u64 = 200_000_000;

pub fn genre(p: &Path) -> Option<&'static str> {
    Some(match p.extension()?.to_string_lossy().to_lowercase().as_str() {
        "txt" | "md" | "csv" | "log" => "texte",
        "srt" | "vtt" => "sous-titres",
        "html" | "htm" => "page web",
        "docx" => "Word",
        "pptx" => "diaporama",
        "pdf" => "PDF",
        "png" | "jpg" | "jpeg" => "image",
        "mp3" | "m4a" | "wav" | "flac" | "ogg" => "enregistrement",
        _ => return None,
    })
}

pub fn extraire(p: &Path) -> Result<Document, Panne> {
    let g = genre(p).ok_or(Panne::de("Je ne sais pas encore lire ce type de fichier."))?;
    if g == "enregistrement" { return Ok(Document { genre: g, pages: vec![Page::Audio(p.into())] }); }
    if std::fs::metadata(p).map_err(|_| Panne::de("Fichier illisible."))?.len() > MAX { return Err(Panne::de("Fichier trop gros (200 Mo au plus).")); }
    let octets = std::fs::read(p).map_err(|_| Panne::de("Fichier illisible."))?;
    let une = |t: String| vec![Page::Texte(t)];
    let pages = match g {
        "image" => vec![Page::Image(octets)],
        "texte" => une(decoder(&octets)),
        "sous-titres" => une(sous_titres(&decoder(&octets))),
        "page web" => une(web(&decoder(&octets))),
        "Word" => une(paragraphes(&dans_zip(&octets, "word/document.xml")?)?),
        "diaporama" => diapositives(&octets)?,
        _ => pdf(&octets)?,
    };
    if pages.iter().all(|p| matches!(p, Page::Texte(t) if t.trim().is_empty())) { return Err(Panne::de("Ce document ne contient aucun texte lisible.")); }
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

/// Garde les paroles, enlève les numéros, les heures et les répétitions des sous-titres automatiques.
pub fn sous_titres(t: &str) -> String {
    let mut l: Vec<String> = Vec::new();
    for x in t.lines() {
        let x = balises(x).trim().to_string();
        if x.is_empty() || x == "WEBVTT" || x.contains("-->") || x.chars().all(|c| c.is_ascii_digit()) || ["Kind:", "Language:"].iter().any(|p| x.starts_with(p)) { continue; }
        if l.last() != Some(&x) { l.push(x); }
    }
    l.join("\n")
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

fn dans_zip(o: &[u8], nom: &str) -> Result<String, Panne> {
    let mut z = zip::ZipArchive::new(std::io::Cursor::new(o)).map_err(|_| Panne::de("Ce fichier est abîmé."))?;
    lire_zip(&mut z, nom)
}
fn lire_zip<R: Read + Seek>(z: &mut zip::ZipArchive<R>, nom: &str) -> Result<String, Panne> {
    let mut t = String::new();
    // Limite de taille : une archive piégée ne remplit pas la mémoire.
    z.by_name(nom).map_err(|_| Panne::de("Ce fichier est abîmé."))?.take(50_000_000).read_to_string(&mut t).map_err(|_| Panne::de("Ce fichier est abîmé."))?;
    Ok(t)
}
/// Le texte d'un XML de Word ou PowerPoint : une ligne par paragraphe, une tabulation entre les cellules.
fn paragraphes(xml: &str) -> Result<String, Panne> {
    let mut l = quick_xml::Reader::from_str(xml);
    let (mut r, mut texte) = (String::new(), false);
    loop {
        match l.read_event().map_err(|_| Panne::de("Ce fichier est abîmé."))? {
            Event::Start(e) => match e.local_name().as_ref() { "t" => texte = true, "tc" if !r.ends_with('\n') && !r.is_empty() => r.push('\t'), _ => {} },
            Event::Empty(e) => match e.local_name().as_ref() { "br" | "cr" => r.push('\n'), "tab" => r.push('\t'), _ => {} },
            Event::Text(e) if texte => r.push_str(&&e),
            Event::GeneralRef(e) if texte => match e.as_ref() { "amp" => r.push('&'), "lt" => r.push('<'), "gt" => r.push('>'), "quot" => r.push('"'), "apos" => r.push('\''),
                _ => if let Ok(Some(c)) = e.resolve_char_ref() { r.push(c) } },
            Event::End(e) => match e.local_name().as_ref() { "t" => texte = false, "p" => r.push('\n'), _ => {} },
            Event::Eof => break,
            _ => {}
        }
    }
    Ok(r.lines().map(str::trim_end).filter(|l| !l.trim().is_empty()).collect::<Vec<_>>().join("\n"))
}
fn diapositives(o: &[u8]) -> Result<Vec<Page>, Panne> {
    let mut z = zip::ZipArchive::new(std::io::Cursor::new(o)).map_err(|_| Panne::de("Ce fichier est abîmé."))?;
    let numero = |n: &str| n.strip_prefix("ppt/slides/slide")?.strip_suffix(".xml")?.parse::<u32>().ok();
    let mut l: Vec<(u32, String)> = z.file_names().filter_map(|n| { let n = n.ok()?; Some((numero(&n)?, n.to_string())) }).collect();
    l.sort();
    l.into_iter().map(|(n, f)| {
        let mut t = paragraphes(&lire_zip(&mut z, &f)?)?;
        if let Ok(x) = lire_zip(&mut z, &format!("ppt/notesSlides/notesSlide{n}.xml")) { let x = paragraphes(&x)?; if x.len() > 5 { t += &format!("\nNotes : {x}"); } }
        Ok(Page::Texte(t))
    }).collect()
}

fn pdf(o: &[u8]) -> Result<Vec<Page>, Panne> {
    // La bibliothèque peut paniquer sur un PDF tordu : JARVIS, lui, continue.
    let textes = std::panic::catch_unwind(|| pdf_extract::extract_text_from_mem_by_pages(o).unwrap_or_default()).unwrap_or_default();
    let d = std::panic::catch_unwind(|| pdf_extract::Document::load_mem(o).ok()).ok().flatten().ok_or(Panne::de("Ce PDF est abîmé ou protégé."))?;
    let mut pages = Vec::new();
    for (i, (_, id)) in d.get_pages().into_iter().enumerate() {
        let t = textes.get(i).cloned().unwrap_or_default();
        if t.chars().filter(|c| c.is_alphanumeric()).count() >= 20 { pages.push(Page::Texte(t.trim().to_string())); continue; }
        // Une page scannée : on sort sa plus grande photo pour le modèle de vision.
        let photo = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| d.get_page_images(id).ok().and_then(|l| l.into_iter()
            .filter(|i| i.filters.as_ref().is_some_and(|f| f.len() == 1 && f[0] == "DCTDecode")).max_by_key(|i| i.width * i.height).map(|i| i.content.to_vec())))).ok().flatten();
        pages.push(match photo { Some(p) => Page::Image(p), None => Page::Texte(t) });
    }
    Ok(pages)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    fn zip(l: &[(&str, &str)]) -> Vec<u8> {
        let mut z = zip::ZipWriter::new(std::io::Cursor::new(Vec::new()));
        for (n, t) in l { z.start_file(*n, zip::write::SimpleFileOptions::default()).unwrap(); z.write_all(t.as_bytes()).unwrap(); }
        z.finish().unwrap().into_inner()
    }
    #[test]
    fn word_et_diaporama() {
        let w = r#"<w:document><w:body><w:p><w:r><w:t>Prix &amp; délais</w:t></w:r></w:p><w:p><w:r><w:t xml:space="preserve">Six </w:t></w:r><w:r><w:t>semaines &#233;t&#233;</w:t></w:r></w:p></w:body></w:document>"#;
        assert_eq!(paragraphes(&dans_zip(&zip(&[("word/document.xml", w)]), "word/document.xml").unwrap()).unwrap(), "Prix & délais\nSix semaines été");
        let s = |t: &str| format!("<p:sld><a:p><a:r><a:t>{t}</a:t></a:r></a:p></p:sld>");
        let z = zip(&[("ppt/slides/slide10.xml", &s("dix")), ("ppt/slides/slide2.xml", &s("deux")), ("ppt/slides/slide1.xml", &s("un"))]);
        assert_eq!(diapositives(&z).unwrap(), ["un", "deux", "dix"].map(|t| Page::Texte(t.into())));
        assert!(dans_zip(b"pas un zip", "x").is_err());
    }
    #[test]
    fn textes() {
        assert_eq!(decoder(&[0xff, 0xfe, b'a', 0, 0xe9, 0]), "aé");
        assert_eq!(decoder(&[b'\xe9', b't', b'\xe9']), "été");
        assert_eq!(sous_titres("WEBVTT\n\n1\n00:01 --> 00:03\n<c>Bonjour</c>\n\n2\n00:03 --> 00:05\nBonjour\nà tous"), "Bonjour\nà tous");
        assert_eq!(web("<html><head><title>x</title></head><script>alert(1)</script><p>Un &amp; deux</p><p>trois</p></html>"), "Un & deux\ntrois");
        assert_eq!(web("<HEAD></HEAD><header>Titre</header><style>a</style><p>Texte é</p><script>jamais fermé"), "Titre\nTexte é");
        assert!(pdf(b"%PDF-1.4 n'importe quoi").is_err());
    }
    #[test]
    fn vrais_pdf() {
        // Deux petits fichiers inventés : l'un avec du texte, l'autre scanné.
        let d = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fichiers");
        let x = extraire(&d.join("devis.pdf")).unwrap();
        let [Page::Texte(a), Page::Texte(b)] = &x.pages[..] else { panic!("{x:?}") };
        assert!(a.contains("Devis été") && a.contains("500 boîtes à 9,40 €") && b.contains("acompte de 30 %"), "{a}\n{b}");
        assert!(matches!(&extraire(&d.join("scan.pdf")).unwrap().pages[..], [Page::Image(o)] if o.starts_with(&[0xff, 0xd8])));
    }
}
