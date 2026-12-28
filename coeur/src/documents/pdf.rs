//! Un PDF : le texte de chaque page, et en image les pages scannées ou qui portent un dessin, pour l'IA de vision.

use super::extraire::Page;
use crate::Panne;
use pdf_extract::content::Content;
use pdf_extract::{Dictionary, Document, Object, ObjectId};
use std::collections::HashMap;
use std::sync::Arc;
use std::time::Duration;

/// Chaque page montrée à l'IA prend du temps : au-delà, celles qui ont le moins de dessin sont laissées, et c'est dit.
const DESSINS: usize = 40;
const SCANS: usize = 300;
/// À partir de là, une page porte un vrai dessin (pas seulement un trait sous un titre).
const DESSIN: f32 = 4.0;

fn nombre(o: Option<&Object>) -> f32 { o.and_then(|o| o.as_float().ok()).unwrap_or(0.0) }
/// Combien il y a de dessin : traits droits, courbes, obliques et images. `communs` : le logo répété partout.
fn dessin(d: &Document, contenu: &[u8], ressources: &[&Dictionary], communs: &[ObjectId], profondeur: u8) -> f32 {
    if contenu.len() > 20_000_000 { return DESSIN; }
    let Ok(c) = Content::decode(contenu) else { return 0.0 };
    let objet = |nom: &[u8]| ressources.iter().find_map(|r| d.get_dict_in_dict(r, b"XObject").ok()?.get(nom).ok()?.as_reference().ok());
    let (mut note, mut ici) = (0.0, (0.0, 0.0));
    for o in &c.operations {
        let n = |i: usize| nombre(o.operands.get(i));
        match o.operator.as_str() {
            "m" => ici = (n(0), n(1)),
            "l" => { let (dx, dy) = ((n(0) - ici.0).abs(), (n(1) - ici.1).abs()); note += if dx > 2.0 && dy > 2.0 { 1.0 } else { 0.4 }; ici = (n(0), n(1)); }
            "c" | "v" | "y" => note += 0.6,
            "re" => note += if n(2).abs() > 8.0 && n(3).abs() > 8.0 { 1.0 } else { 0.3 },
            "sh" => note += 2.0,
            "Do" => {
                let Some(id) = o.operands.first().and_then(|o| o.as_name().ok()).and_then(objet).filter(|id| !communs.contains(id)) else { continue };
                let Ok(s) = d.get_object(id).and_then(Object::as_stream) else { continue };
                if s.dict.get(b"Subtype").and_then(Object::as_name).is_ok_and(|n| n == b"Image") {
                    let t = |k: &[u8]| s.dict.get(k).and_then(|x| d.dereference(x)).ok().and_then(|x| x.1.as_i64().ok()).unwrap_or(0);
                    if t(b"Width").min(t(b"Height")) >= 60 && t(b"Width").max(t(b"Height")) >= 100 { note += 10.0; }
                } else if profondeur < 3 {
                    let siennes: Vec<&Dictionary> = d.get_dict_in_dict(&s.dict, b"Resources").ok().into_iter().chain(ressources.iter().copied()).collect();
                    note += dessin(d, &s.decompressed_content().unwrap_or_default(), &siennes, communs, profondeur + 1);
                }
            }
            _ => {}
        }
        if note > 1000.0 { break; }
    }
    note
}
/// Des lettres sans sens (police sans table) : mieux vaut lire l'image de la page.
fn lisible(t: &str) -> bool {
    let (mut bons, mut mauvais) = (0, 0);
    for c in t.chars().filter(|c| !c.is_whitespace()) { if c == '\u{fffd}' || c.is_control() || ('\u{e000}'..='\u{f8ff}').contains(&c) { mauvais += 1 } else if c.is_alphanumeric() { bons += 1 } }
    bons >= 20 && mauvais * 5 < bons
}

/// La bibliothèque peut paniquer ou tourner sans fin sur un PDF tordu : JARVIS, lui, continue. `None` : pas fini à temps.
fn borne<T: Send + 'static>(patience: Duration, f: impl FnOnce() -> T + Send + 'static) -> Option<T> {
    let (envoi, recu) = std::sync::mpsc::channel();
    std::thread::Builder::new().name("pdf".into()).stack_size(16 << 20).spawn(move || { if let Ok(r) = std::panic::catch_unwind(std::panic::AssertUnwindSafe(f)) { let _ = envoi.send(r); } }).ok()?;
    recu.recv_timeout(patience).ok()
}
pub(super) fn lire(o: Vec<u8>) -> Result<Vec<Page>, Panne> { lire_avant(o, Duration::from_secs(120)) }
fn lire_avant(o: Vec<u8>, patience: Duration) -> Result<Vec<Page>, Panne> {
    let o = Arc::new(o);
    let ici = o.clone();
    let textes = borne(patience, move || pdf_extract::extract_text_from_mem_by_pages(&ici).unwrap_or_default());
    let trop_long = textes.is_none();
    borne(patience, move || pages(o, textes.unwrap_or_default())).unwrap_or_else(|| Err(Panne::de(if trop_long { "Ce PDF est abîmé, ou trop compliqué à lire." } else { "Ce PDF est abîmé ou protégé." })))
}
fn pages(o: Arc<Vec<u8>>, textes: Vec<String>) -> Result<Vec<Page>, Panne> {
    let d = std::panic::catch_unwind(|| Document::load_mem(&o).ok()).ok().flatten().ok_or(Panne::de("Ce PDF est abîmé ou protégé."))?;
    let ids: Vec<ObjectId> = d.get_pages().into_values().collect();
    if ids.is_empty() { return Err(Panne::de("Ce PDF est abîmé ou protégé.")); }
    let images: Vec<Vec<ObjectId>> = ids.iter().map(|id| std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| d.get_page_images(*id).map(|l| l.iter().map(|i| i.id).collect()).unwrap_or_default())).unwrap_or_default()).collect();
    let mut fois: HashMap<ObjectId, usize> = HashMap::new();
    for i in images.iter().flatten() { *fois.entry(*i).or_default() += 1; }
    let communs: Vec<ObjectId> = fois.into_iter().filter(|(_, k)| *k > 2 && *k * 3 > ids.len()).map(|x| x.0).collect();
    let notes: Vec<f32> = ids.iter().map(|id| std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        let r: Vec<&Dictionary> = d.get_page_resources(*id).map(|(a, l)| a.into_iter().chain(l.iter().filter_map(|i| d.get_dictionary(*i).ok())).collect()).unwrap_or_default();
        dessin(&d, &d.get_page_content(*id).unwrap_or_default(), &r, &communs, 0)
    })).unwrap_or(0.0)).collect();
    let bon: Vec<bool> = (0..ids.len()).map(|i| textes.get(i).is_some_and(|t| lisible(t))).collect();
    let mut choisies: Vec<usize> = (0..ids.len()).filter(|i| bon[*i] && notes[*i] >= DESSIN).collect();
    let voulues = choisies.len();
    choisies.sort_by(|a, b| notes[*b].total_cmp(&notes[*a]));
    choisies.truncate(DESSINS);
    let pdf = o;
    let (mut r, mut scans) = (Vec::new(), 0);
    if voulues > DESSINS { r.push(Page::Doute(format!("{voulues} pages ont un dessin : je n'ai regardé que les {DESSINS} plus fournies. Leur texte, lui, est complet."))); }
    for i in 0..ids.len() {
        let t = textes.get(i).map(|t| t.trim()).unwrap_or("");
        // Une page blanche ne compte pas, mais elle garde son numéro.
        if !bon[i] && notes[i] == 0.0 && t.chars().filter(|c| c.is_alphanumeric()).count() == 0 { continue; }
        r.push(Page::Titre(format!("Page {}", i + 1)));
        if bon[i] || (notes[i] < DESSIN && images[i].is_empty()) { r.push(Page::Texte(t.lines().map(str::trim_end).collect::<Vec<_>>().join("\n"))); if choisies.contains(&i) { r.push(Page::Pdf { pdf: pdf.clone(), numero: i, scannee: false }); } continue; }
        scans += 1;
        r.push(if scans <= SCANS { Page::Pdf { pdf: pdf.clone(), numero: i, scannee: true } } else { Page::Doute(format!("Page scannée pas lue : {SCANS} au plus par document.")) });
    }
    Ok(r)
}

/// La page en image (JPEG). Un PDF tordu ne bloque jamais plus de 30 secondes.
pub fn rendre(pdf: &Arc<Vec<u8>>, numero: usize) -> Result<Vec<u8>, Panne> {
    let (envoi, recu) = std::sync::mpsc::channel();
    let pdf = pdf.clone();
    std::thread::Builder::new().name("page-pdf".into()).stack_size(16 << 20).spawn(move || {
        let r = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| dessiner(pdf, numero))).ok().flatten();
        let _ = envoi.send(r);
    }).map_err(|_| Panne::de("Page illisible."))?;
    recu.recv_timeout(Duration::from_secs(30)).ok().flatten().ok_or(Panne::de("Cette page n'a pas pu être dessinée."))
}
fn dessiner(pdf: Arc<Vec<u8>>, numero: usize) -> Option<Vec<u8>> {
    use hayro::{hayro_interpret::InterpreterSettings, hayro_syntax::Pdf, vello_cpu::color::palette::css::WHITE, PixmapSettings, RenderCache, RenderSettings};
    let p = Pdf::new(pdf.as_ref().clone()).ok()?;
    let page = p.pages().get(numero)?;
    let (l, h) = page.render_dimensions();
    if !(l > 0.0 && h > 0.0 && l.is_finite() && h.is_finite()) { return None; }
    // Environ 190 points par pouce sur une feuille A4 : assez pour les petites lettres.
    let e = (2200.0 / l.max(h)).min(6.0);
    let i = hayro::render(page, &RenderCache::new(), &InterpreterSettings::default(), &RenderSettings::default(), &PixmapSettings { x_scale: e, y_scale: e, bg_color: WHITE });
    let (l, h) = (i.width() as u32, i.height() as u32);
    // Le fond est blanc et opaque : les couleurs se prennent telles quelles.
    let rgb = image::RgbImage::from_raw(l, h, i.data().iter().flat_map(|p| [p.r, p.g, p.b]).collect())?;
    super::images::jpeg(rgb.into()).ok()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn un_pdf_sans_fin_ne_bloque_pas() {
        assert_eq!(borne(Duration::from_millis(50), || { std::thread::sleep(Duration::from_secs(2)); 1 }), None);
        assert_eq!(borne(Duration::from_millis(500), || { if true { panic!("tordu") } 1 }), None);
        assert_eq!(borne(Duration::from_secs(5), || 1), Some(1));
        assert!(lire(b"%PDF-1.4 rien".to_vec()).is_err());
    }
}
