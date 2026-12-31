//! Une image, d'où qu'elle vienne, prête pour l'IA de vision : à l'endroit, pas trop grande, sans ses données cachées
//! (la position GPS d'une photo ne sort jamais d'ici).

use crate::Panne;
use image::{DynamicImage, ImageDecoder, ImageReader, Limits, Rgb, RgbImage};
use std::io::Cursor;

/// Au-delà, l'IA ne voit pas mieux.
const COTE: u32 = 2200;
/// Un petit fichier peut annoncer une image immense : refusée avant d'être ouverte.
const COTE_MAX: u32 = 30_000;
const MEMOIRE: u64 = 1 << 30;

/// « heic », « mif1 »… : la marque d'une photo d'iPhone, lue dans le fichier.
pub fn est_heic(o: &[u8]) -> bool { o.len() > 12 && &o[4..8] == b"ftyp" && [b"heic", b"heix", b"heim", b"heis", b"hevc", b"mif1", b"msf1", b"heif"].iter().any(|m| &o[8..12] == *m) }

/// Ouvre n'importe quelle image connue, à l'endroit. GIF : sa première image.
pub fn ouvrir(o: &[u8]) -> Result<DynamicImage, Panne> {
    let o2 = std::panic::AssertUnwindSafe(o);
    std::panic::catch_unwind(move || if est_heic(&o2) { heic(&o2) } else { autre(&o2) }).unwrap_or_else(|_| Err(Panne::de("Cette image est abîmée.")))
}
fn autre(o: &[u8]) -> Result<DynamicImage, Panne> {
    let mut l = ImageReader::new(Cursor::new(o)).with_guessed_format().map_err(|_| Panne::de("Image illisible."))?;
    if l.format().is_none() { return Err(Panne::de("Ce format d'image n'est pas connu.")); }
    let mut limites = Limits::default();
    (limites.max_image_width, limites.max_image_height, limites.max_alloc) = (Some(COTE_MAX), Some(COTE_MAX), Some(MEMOIRE));
    l.limits(limites);
    let abimee = |_| Panne::de("Cette image est abîmée ou trop grande.");
    let mut d = l.into_decoder().map_err(abimee)?;
    let sens = d.orientation().unwrap_or(image::metadata::Orientation::NoTransforms);
    let mut i = DynamicImage::from_decoder(d).map_err(abimee)?;
    i.apply_orientation(sens);
    Ok(i)
}
fn heic(o: &[u8]) -> Result<DynamicImage, Panne> {
    use zune_heic::{zune_core::{bytestream::ZCursor, options::DecoderOptions}, HeifDecoder};
    let non = || Panne::de("Cette photo HEIC n'a pas pu être ouverte (abîmée, ou d'une sorte rare). Enregistre-la en JPEG.");
    let mut d = HeifDecoder::new_with_options(ZCursor::new(o), DecoderOptions::default().set_max_width(COTE_MAX as usize).set_max_height(COTE_MAX as usize).set_num_threads(2));
    d.decode_headers().map_err(|_| non())?;
    // Le décodeur tourne et retourne lui-même la photo, comme l'iPhone l'a noté.
    if d.width().unwrap_or(0) as u64 * d.height().unwrap_or(0) as u64 * 4 > MEMOIRE { return Err(non()); }
    let p = d.decode().map_err(|_| non())?;
    let (l, h, voies) = (d.width().ok_or_else(non)? as u32, d.height().ok_or_else(non)? as u32, d.colorspace().ok_or_else(non)?.num_components());
    Ok(match voies {
        1 => image::GrayImage::from_raw(l, h, p).map(DynamicImage::from),
        2 => image::GrayAlphaImage::from_raw(l, h, p).map(DynamicImage::from),
        3 => RgbImage::from_raw(l, h, p).map(DynamicImage::from),
        4 => image::RgbaImage::from_raw(l, h, p).map(DynamicImage::from),
        _ => None,
    }.ok_or_else(non)?)
}
/// Un dessin sur fond transparent se lit sur du blanc, pas sur du noir.
fn sur_blanc(i: &DynamicImage) -> RgbImage {
    if !i.color().has_alpha() { return i.to_rgb8(); }
    let i = i.to_rgba8();
    RgbImage::from_fn(i.width(), i.height(), |x, y| { let p = i.get_pixel(x, y).0; let m = |c: u8| ((c as u32 * p[3] as u32 + 255 * (255 - p[3] as u32)) / 255) as u8; Rgb([m(p[0]), m(p[1]), m(p[2])]) })
}
/// Le JPEG à montrer à l'IA : neuf, donc sans rien de ce que la photo cachait.
pub fn prete(o: &[u8]) -> Result<Vec<u8>, Panne> { jpeg(ouvrir(o)?) }
pub(super) fn jpeg(i: DynamicImage) -> Result<Vec<u8>, Panne> {
    let i = if i.width().max(i.height()) > COTE { i.resize(COTE, COTE, image::imageops::FilterType::CatmullRom) } else { i };
    let mut s = Cursor::new(Vec::new());
    image::codecs::jpeg::JpegEncoder::new_with_quality(&mut s, 90).encode_image(&sur_blanc(&i)).map_err(|_| Panne::de("Image illisible."))?;
    Ok(s.into_inner())
}
/// La ligne n° `i` d'une page écrite, découpée. `None` si la page ne se découpe pas en exactement `total` lignes : mieux vaut rien qu'une mauvaise ligne.
pub(super) fn ligne(jpeg_: &[u8], i: usize, total: usize) -> Option<Vec<u8>> {
    let image = autre(jpeg_).ok()?;
    let l = bandes(&image.to_luma8());
    let (haut, bas) = *l.get(i).filter(|_| l.len() == total)?;
    jpeg(image.crop_imm(0, haut, image.width(), bas - haut)).ok()
}
/// Les lignes d'écriture, de haut en bas : là où le gris change souvent d'un point à l'autre. La lumière de la photo n'y change rien.
fn bandes(g: &image::GrayImage) -> Vec<(u32, u32)> {
    let (w, h) = g.dimensions();
    if w < 40 || h < 40 { return vec![]; }
    let encre: Vec<f32> = (0..h).map(|y| (2..w).filter(|x| g.get_pixel(*x, y).0[0].abs_diff(g.get_pixel(*x - 2, y).0[0]) > 28).count() as f32).collect();
    let r = (h / 300).max(1) as usize;
    let lisse: Vec<f32> = (0..encre.len()).map(|y| { let (a, b) = (y.saturating_sub(r), (y + r + 1).min(encre.len())); encre[a..b].iter().sum::<f32>() / (b - a) as f32 }).collect();
    let mut tri = lisse.clone();
    tri.sort_by(f32::total_cmp);
    let fort = tri[tri.len() * 95 / 100];
    if fort < 6.0 { return vec![]; }
    let mut l: Vec<(u32, u32)> = Vec::new();
    let mut debut = None;
    for y in 0..=lisse.len() {
        let plein = lisse.get(y).is_some_and(|e| *e > fort * 0.12);
        match (plein, debut) { (true, None) => debut = Some(y as u32), (false, Some(d)) => { l.push((d, y as u32)); debut = None; } _ => {} }
    }
    if l.is_empty() { return l; }
    let mut t: Vec<u32> = l.iter().map(|b| b.1 - b.0).collect();
    t.sort();
    let taille = t[t.len() * 3 / 4];
    // Un accent ou une jambe de lettre rejoint sa ligne ; une poussière s'en va.
    let mut u: Vec<(u32, u32)> = Vec::new();
    for b in l { match u.last_mut() { Some(p) if b.0 - p.1 < taille / 5 => p.1 = b.1, _ => u.push(b) } }
    u.retain(|b| b.1 - b.0 >= taille * 2 / 5);
    // Un peu d'air autour, sans mordre sur la voisine.
    (0..u.len()).map(|k| {
        let air = (u[k].1 - u[k].0) * 3 / 10;
        let haut = u[k].0.saturating_sub(air).max(if k > 0 { (u[k - 1].1 + u[k].0) / 2 } else { 0 });
        let bas = (u[k].1 + air).min(if k + 1 < u.len() { (u[k].1 + u[k + 1].0) / 2 } else { h });
        (haut, bas)
    }).collect()
}
/// La taille, sans ouvrir l'image. `None` : format inconnu.
pub fn taille(o: &[u8]) -> Option<(u32, u32)> { ImageReader::new(Cursor::new(o)).with_guessed_format().ok()?.into_dimensions().ok() }

/// Une petite empreinte de ce qu'on voit : deux images presque pareilles ont presque la même.
pub fn apercu(o: &[u8]) -> Option<[u8; 256]> { let i = autre(o).ok()?.resize_exact(16, 16, image::imageops::FilterType::Triangle).to_luma8(); i.into_raw().try_into().ok() }
pub fn ecart(a: &[u8; 256], b: &[u8; 256]) -> f32 { a.iter().zip(b).map(|(x, y)| x.abs_diff(*y) as f32).sum::<f32>() / 256.0 }

#[cfg(test)]
mod tests {
    use super::*;
    use image::ImageFormat::*;
    fn fichier(n: &str) -> Vec<u8> { std::fs::read(std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fichiers").join(n)).unwrap() }
    /// Rouge à gauche, bleu à droite, 40 × 20.
    fn deux() -> RgbImage { RgbImage::from_fn(40, 20, |x, _| if x < 20 { Rgb([230, 20, 20]) } else { Rgb([20, 20, 230]) }) }
    fn couleur(i: &DynamicImage, x: u32, y: u32) -> char { let p = i.to_rgb8().get_pixel(x, y).0; if p[0] > 150 && p[2] < 100 { 'r' } else if p[2] > 150 && p[0] < 100 { 'b' } else { '?' } }
    #[test]
    fn chaque_format() {
        for f in [Jpeg, Png, WebP, Gif, Bmp, Tiff] {
            let mut s = Cursor::new(Vec::new());
            DynamicImage::from(deux()).write_to(&mut s, f).unwrap();
            let i = ouvrir(&prete(s.get_ref()).unwrap()).unwrap();
            assert_eq!((i.width(), i.height(), couleur(&i, 4, 10), couleur(&i, 35, 10)), (40, 20, 'r', 'b'), "{f:?}");
            assert_eq!(taille(s.get_ref()), Some((40, 20)));
        }
        assert!(ouvrir(b"pas une image du tout").is_err() && ouvrir(&fichier("photo.heic")[..400]).is_err());
    }
    #[test]
    fn une_photo_d_iphone_a_l_endroit_et_sans_gps() {
        // Prise de travers (l'iPhone note « à tourner ») et avec une position : 120 × 80, rendue debout.
        let o = fichier("photo.heic");
        assert!(est_heic(&o) && o.windows(4).any(|w| w == b"Exif"));
        let i = ouvrir(&o).unwrap();
        assert_eq!((i.width(), i.height()), (80, 120));
        assert_eq!((couleur(&i, 40, 10), couleur(&i, 40, 110)), ('r', 'b'), "tournée d'un quart de tour");
        assert!(!prete(&o).unwrap().windows(4).any(|w| w == b"Exif"));
        // Pareil pour un JPEG qui dit « à tourner » dans ses données cachées.
        let i = ouvrir(&fichier("photo.jpg")).unwrap();
        assert_eq!((i.width(), i.height(), couleur(&i, 40, 10), couleur(&i, 40, 110)), (80, 120, 'r', 'b'));
        assert!(!prete(&fichier("photo.jpg")).unwrap().windows(4).any(|w| w == b"Exif"));
    }
    #[test]
    fn transparent_et_semblables() {
        let i = image::RgbaImage::from_fn(30, 30, |x, _| image::Rgba([0, 0, 0, if x < 15 { 0 } else { 255 }]));
        let mut s = Cursor::new(Vec::new());
        DynamicImage::from(i).write_to(&mut s, Png).unwrap();
        let r = ouvrir(&prete(s.get_ref()).unwrap()).unwrap().to_rgb8();
        assert!(r.get_pixel(3, 15).0[0] > 240 && r.get_pixel(27, 15).0[0] < 15);
        let e = |i: RgbImage| { let mut s = Cursor::new(Vec::new()); DynamicImage::from(i).write_to(&mut s, Png).unwrap(); apercu(s.get_ref()).unwrap() };
        assert!(ecart(&e(deux()), &e(deux())) < 1.0 && ecart(&e(deux()), &e(RgbImage::from_pixel(40, 20, Rgb([255, 255, 255])))) > 40.0);
    }
}
