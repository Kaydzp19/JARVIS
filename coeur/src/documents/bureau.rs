//! Word et PowerPoint : le texte dans l'ordre, avec ses images à leur place, ses graphiques et ses notes.

use super::extraire::Page;
use crate::Panne;
use quick_xml::events::{BytesStart, Event};
use std::collections::HashMap;
use std::io::{Cursor, Read};

/// L'archive, et ce qu'on accepte encore d'en sortir : un petit fichier piégé peut en gonfler des gigaoctets.
struct Zip<'a> { z: zip::ZipArchive<Cursor<&'a [u8]>>, reste: u64 }
const EN_TOUT: u64 = 300_000_000;
/// Des images au plus par document : au-delà, c'est dit.
const IMAGES: usize = 60;
/// Plus petit que ça (en points d'image) : une puce ou une icône, pas un schéma.
const ICONE: u32 = 90;

pub(super) fn abime() -> Panne { Panne::de("Ce fichier est abîmé, ou protégé par un mot de passe.") }
fn ouvrir(o: &[u8]) -> Result<Zip<'_>, Panne> { zip::ZipArchive::new(Cursor::new(o)).map(|z| Zip { z, reste: EN_TOUT }).map_err(|_| abime()) }
/// Limite de taille : une archive piégée ne remplit pas la mémoire.
fn octets(z: &mut Zip, nom: &str, max: u64) -> Option<Vec<u8>> {
    let mut o = Vec::new();
    let r = z.z.by_name(nom).ok()?.take(max.min(z.reste)).read_to_end(&mut o);
    z.reste -= o.len() as u64;
    r.ok().filter(|_| z.reste > 0).map(|_| o)
}
fn texte(z: &mut Zip, nom: &str) -> Option<String> { String::from_utf8(octets(z, nom, 50_000_000)?).ok() }
fn attribut(e: &BytesStart, nom: &str) -> Option<String> { e.attributes().flatten().find(|a| a.key.local_name().as_ref() == nom).map(|a| a.value.to_string()) }

/// Les liens d'une partie vers les autres : « rId5 » -> « word/media/image1.png ».
fn relations(z: &mut Zip, partie: &str) -> HashMap<String, String> {
    let (dossier, nom) = partie.rsplit_once('/').unwrap_or(("", partie));
    let Some(t) = texte(z, &format!("{dossier}/_rels/{nom}.rels")) else { return HashMap::new() };
    let mut l = quick_xml::Reader::from_str(&t);
    let mut r = HashMap::new();
    loop {
        match l.read_event() {
            Ok(Event::Start(e) | Event::Empty(e)) if e.local_name().as_ref() == "Relationship" => {
                // Une image restée sur Internet n'est jamais demandée.
                if attribut(&e, "TargetMode").as_deref() == Some("External") { continue; }
                if let (Some(id), Some(but)) = (attribut(&e, "Id"), attribut(&e, "Target")) {
                    let but = but.replace('\\', "/");
                    let brut = if let Some(b) = but.strip_prefix('/') { b.to_string() } else { format!("{dossier}/{but}") };
                    let mut c: Vec<&str> = Vec::new();
                    for m in brut.split('/') { match m { ".." => { c.pop(); } "" | "." => {} m => c.push(m) } }
                    r.insert(id, c.join("/"));
                }
            }
            Ok(Event::Eof) | Err(_) => return r,
            _ => {}
        }
    }
}

/// Un bout de document, dans l'ordre de lecture.
#[derive(Debug, PartialEq)]
enum Bout { Texte(String), SautDePage, Image(String), Lie(String) }

/// Le texte d'un XML de Word ou PowerPoint : une ligne par paragraphe, une tabulation entre les cellules, et les images là où elles sont.
fn bouts(xml: &str) -> Result<Vec<Bout>, Panne> {
    // Word note lui-même où ses pages se coupent ; sinon, on se fie aux sauts demandés à la main.
    let notees = xml.contains("lastRenderedPageBreak");
    let mut l = quick_xml::Reader::from_str(xml);
    let (mut r, mut t, mut dedans, mut double, mut titre) = (Vec::new(), String::new(), false, 0usize, false);
    let poser = |r: &mut Vec<Bout>, t: &mut String| { if !t.trim().is_empty() { r.push(Bout::Texte(std::mem::take(t))); } else { t.clear(); } };
    loop {
        let (e, vide) = match l.read_event().map_err(|_| abime())? {
            Event::Start(e) => (e, false),
            Event::Empty(e) => (e, true),
            Event::Text(e) => { if dedans && double == 0 { t.push_str(&&e); } continue; }
            Event::GeneralRef(e) => {
                if dedans && double == 0 { match e.as_ref() { "amp" => t.push('&'), "lt" => t.push('<'), "gt" => t.push('>'), "quot" => t.push('"'), "apos" => t.push('\''), _ => if let Ok(Some(c)) = e.resolve_char_ref() { t.push(c) } } }
                continue;
            }
            Event::End(e) => {
                match e.local_name().as_ref() { "t" => dedans = false, "p" => { if !t.ends_with('\n') { t.push('\n'); } titre = false; } "Fallback" => double = double.saturating_sub(1), _ => {} }
                continue;
            }
            Event::Eof => break,
            _ => continue,
        };
        let nom = e.local_name();
        // La copie de secours d'un dessin répète son texte.
        if nom.as_ref() == "Fallback" { if !vide { double += 1; } continue; }
        if double > 0 { continue; }
        match nom.as_ref() {
            "t" if !vide => { if titre { t.push_str("## "); titre = false; } dedans = true; }
            "tc" if !vide && !t.ends_with('\n') && !t.is_empty() => t.push('\t'),
            "pStyle" => titre = attribut(&e, "val").is_some_and(|v| ["Heading", "Titre", "Title"].iter().any(|p| v.starts_with(p))),
            "tab" if vide => t.push('\t'),
            "cr" => t.push('\n'),
            "br" if attribut(&e, "type").as_deref() == Some("page") => if !notees { poser(&mut r, &mut t); r.push(Bout::SautDePage); },
            "br" => t.push('\n'),
            "lastRenderedPageBreak" => { poser(&mut r, &mut t); r.push(Bout::SautDePage); }
            "blip" => if let Some(id) = attribut(&e, "embed") { poser(&mut r, &mut t); r.push(Bout::Image(id)); },
            "imagedata" => if let Some(id) = attribut(&e, "id") { poser(&mut r, &mut t); r.push(Bout::Image(id)); },
            "chart" => if let Some(id) = attribut(&e, "id") { poser(&mut r, &mut t); r.push(Bout::Lie(id)); },
            "relIds" => if let Some(id) = attribut(&e, "dm") { poser(&mut r, &mut t); r.push(Bout::Lie(id)); },
            _ => {}
        }
    }
    poser(&mut r, &mut t);
    Ok(r)
}
fn propre(t: &str) -> String { t.lines().map(str::trim_end).filter(|l| !l.trim().is_empty()).collect::<Vec<_>>().join("\n") }
fn que_le_texte(l: &[Bout]) -> String { propre(&l.iter().map(|b| if let Bout::Texte(t) = b { t.as_str() } else { "\n" }).collect::<String>()) }

/// Un graphique, d'après les valeurs que Word ou PowerPoint garde avec lui.
fn graphique(xml: &str) -> String {
    let mut l = quick_xml::Reader::from_str(xml);
    let (mut series, mut ou, mut dedans, mut titre): (Vec<[Vec<String>; 3]>, Option<usize>, bool, String) = (vec![], None, false, String::new());
    loop {
        match l.read_event() {
            Ok(Event::Start(e)) => match e.local_name().as_ref() { "ser" => series.push(Default::default()), "tx" if !series.is_empty() => ou = Some(0), "cat" | "xVal" => ou = Some(1), "val" | "yVal" => ou = Some(2), "v" | "t" => dedans = true, _ => {} },
            Ok(Event::End(e)) => match e.local_name().as_ref() { "tx" | "cat" | "xVal" | "val" | "yVal" => ou = None, "v" | "t" => dedans = false, _ => {} },
            Ok(Event::Text(e)) if dedans => match (ou, series.last_mut()) { (Some(i), Some(s)) if s[i].len() < 200 => s[i].push(e.to_string()), (None, None) => { titre.push_str(&&e); } _ => {} },
            Ok(Event::Eof) | Err(_) => break,
            _ => {}
        }
    }
    let lignes: Vec<String> = series.iter().filter(|s| !s[2].is_empty()).map(|[nom, x, y]| format!("- {} : {}", if nom.is_empty() { "série".into() } else { nom.join(" ") }, y.iter().enumerate().map(|(i, v)| x.get(i).map_or(v.clone(), |x| format!("{x} = {v}"))).collect::<Vec<_>>().join(", "))).collect();
    if lignes.is_empty() { String::new() } else { format!("Graphique{} :\n{}", if titre.is_empty() { String::new() } else { format!(" « {titre} »") }, lignes.join("\n")) }
}

/// Les images déjà prises, pour ne pas lire dix fois le même logo.
#[derive(Default)]
struct Prises { vues: Vec<String>, trop: bool }
/// Transforme les bouts en pages : texte, images à lire, graphiques.
fn suivre(z: &mut Zip, partie: &str, l: Vec<Bout>, prises: &mut Prises, ignorees: &[String], mut saut: impl FnMut(&mut Vec<Page>)) -> Vec<Page> {
    let rel = relations(z, partie);
    let mut r = Vec::new();
    for b in l {
        match b {
            Bout::Texte(t) => { let t = propre(&t); if !t.is_empty() { r.push(Page::Texte(t)); } }
            Bout::SautDePage => saut(&mut r),
            Bout::Lie(id) => if let Some(t) = rel.get(&id).and_then(|n| texte(z, n)) {
                let g = graphique(&t);
                let g = if g.is_empty() { bouts(&t).map(|l| que_le_texte(&l)).unwrap_or_default() } else { g };
                if !g.is_empty() { r.push(Page::Texte(g)); }
            },
            Bout::Image(id) => {
                let Some(n) = rel.get(&id).filter(|n| !prises.vues.contains(n) && !ignorees.contains(n)).cloned() else { continue };
                if prises.vues.len() >= IMAGES { if !std::mem::replace(&mut prises.trop, true) { r.push(Page::Doute(format!("Plus de {IMAGES} images : les suivantes n'ont pas été lues."))); } continue; }
                let Some(o) = octets(z, &n, 60_000_000) else { if z.reste == 0 && !std::mem::replace(&mut prises.trop, true) { r.push(Page::Doute("Trop de contenu dans ce document : la suite n'a pas été lue.".into())); } continue };
                match super::images::taille(&o) {
                    Some((l, h)) if l.min(h) < ICONE / 3 || l.max(h) < ICONE => {}
                    Some(_) => { prises.vues.push(n); r.push(Page::Dessin(o)); }
                    None => { prises.vues.push(n.clone()); r.push(Page::Doute(format!("Une image n'a pas pu être lue (format {}).", n.rsplit('.').next().unwrap_or("inconnu").to_uppercase()))); }
                }
            }
        }
    }
    r
}

pub(super) fn word(o: &[u8]) -> Result<Vec<Page>, Panne> {
    let mut z = ouvrir(o)?;
    let l = bouts(&texte(&mut z, "word/document.xml").ok_or_else(abime)?)?;
    let paginee = l.contains(&Bout::SautDePage);
    let mut n = 1;
    let mut r = if paginee { vec![Page::Titre("Page 1".into())] } else { vec![] };
    r.extend(suivre(&mut z, "word/document.xml", l, &mut Prises::default(), &[], |r| { n += 1; r.push(Page::Titre(format!("Page {n}"))) }));
    for (partie, nom) in [("word/footnotes.xml", "Notes de bas de page"), ("word/endnotes.xml", "Notes de fin"), ("word/comments.xml", "Commentaires")] {
        let t = texte(&mut z, partie).and_then(|t| bouts(&t).ok()).map(|l| que_le_texte(&l)).unwrap_or_default();
        if !t.is_empty() { r.push(Page::Texte(format!("{nom} :\n{t}"))); }
    }
    Ok(r)
}

pub(super) fn diaporama(o: &[u8]) -> Result<Vec<Page>, Panne> {
    let mut z = ouvrir(o)?;
    let numero = |n: &str| n.strip_prefix("ppt/slides/slide")?.strip_suffix(".xml")?.parse::<u32>().ok();
    let mut l: Vec<(u32, String)> = z.z.file_names().filter_map(|n| { let n = n.ok()?; Some((numero(&n)?, n.to_string())) }).collect();
    l.sort();
    let mut l: Vec<String> = l.into_iter().map(|x| x.1).collect();
    // L'ordre de la présentation, pas celui des fichiers : une diapositive déplacée garde son vieux numéro.
    if let Some(p) = texte(&mut z, "ppt/presentation.xml") {
        let rel = relations(&mut z, "ppt/presentation.xml");
        let mut x = quick_xml::Reader::from_str(&p);
        let mut ordre: Vec<String> = Vec::new();
        loop { match x.read_event() { Ok(Event::Start(e) | Event::Empty(e)) if e.local_name().as_ref() == "sldId" => ordre.extend(e.attributes().flatten().find(|a| a.key.as_ref().ends_with(":id")).and_then(|a| rel.get(&*a.value).cloned()).filter(|n| l.contains(n))), Ok(Event::Eof) | Err(_) => break, _ => {} } }
        l.retain(|n| !ordre.contains(n));
        l = ordre.into_iter().chain(l).collect();
    }
    if l.is_empty() { return Err(abime()); }
    // Une image présente sur beaucoup de diapositives est un logo ou un décor.
    let mut fois: HashMap<String, usize> = HashMap::new();
    for n in &l { let mut v: Vec<String> = relations(&mut z, n).into_values().filter(|c| c.contains("/media/")).collect(); v.sort(); v.dedup(); for c in v { *fois.entry(c).or_default() += 1; } }
    let decor: Vec<String> = fois.into_iter().filter(|(_, k)| *k > 2 && *k * 3 > l.len()).map(|x| x.0).collect();
    let (mut r, mut prises) = (Vec::new(), Prises::default());
    for (i, f) in l.iter().enumerate() {
        r.push(Page::Titre(format!("Diapositive {}", i + 1)));
        let b = bouts(&texte(&mut z, f).ok_or_else(abime)?)?;
        r.extend(suivre(&mut z, f, b, &mut prises, &decor, |_| {}));
        let rel = relations(&mut z, f);
        // Sans table des liens seulement, on se fie au numéro.
        let notes = if rel.is_empty() { numero(f).map(|k| format!("ppt/notesSlides/notesSlide{k}.xml")) } else { rel.into_values().find(|n| n.contains("/notesSlides/")) };
        let t = notes.and_then(|n| texte(&mut z, &n)).and_then(|t| bouts(&t).ok()).map(|l| que_le_texte(&l)).unwrap_or_default();
        // La page de notes répète le numéro de la diapositive.
        let t = t.lines().filter(|x| !x.trim().chars().all(|c| c.is_ascii_digit())).collect::<Vec<_>>().join("\n");
        if !t.is_empty() { r.push(Page::Texte(format!("Notes de l'orateur : {t}"))); }
    }
    Ok(r)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    fn zip(l: &[(&str, &[u8])]) -> Vec<u8> {
        let mut z = zip::ZipWriter::new(Cursor::new(Vec::new()));
        for (n, t) in l { z.start_file(*n, zip::write::SimpleFileOptions::default()).unwrap(); z.write_all(t).unwrap(); }
        z.finish().unwrap().into_inner()
    }
    fn png(l: u32, h: u32) -> Vec<u8> { let mut s = Cursor::new(Vec::new()); image::DynamicImage::from(image::RgbImage::from_pixel(l, h, image::Rgb([l as u8, 9, 9]))).write_to(&mut s, image::ImageFormat::Png).unwrap(); s.into_inner() }
    fn rels(l: &[(&str, &str)]) -> String { format!("<Relationships>{}</Relationships>", l.iter().map(|(i, t)| format!(r#"<Relationship Id="{i}" Target="{t}"/>"#)).collect::<String>()) }
    const P: fn(&str) -> String = |t| format!("<w:p><w:r><w:t>{t}</w:t></w:r></w:p>");

    /// 60 fois 10 Mo de vide tiennent dans un petit fichier : la lecture s'arrête, et c'est dit.
    #[test]
    fn une_archive_piegee_est_bornee() {
        let n = 60;
        let doc = format!("<w:document><w:body>{}{}</w:body></w:document>", P("Début"), (0..n).map(|i| format!(r#"<w:p><a:blip r:embed="r{i}"/></w:p>"#)).collect::<String>());
        let liens: Vec<(String, String)> = (0..n).map(|i| (format!("r{i}"), format!("media/{i}.png"))).collect();
        let rel = rels(&liens.iter().map(|(a, b)| (a.as_str(), b.as_str())).collect::<Vec<_>>());
        let mut vide = png(300, 200);
        vide.resize(10 << 20, 0);
        let noms: Vec<String> = (0..n).map(|i| format!("word/media/{i}.png")).collect();
        let mut l: Vec<(&str, &[u8])> = vec![("word/document.xml", doc.as_bytes()), ("word/_rels/document.xml.rels", rel.as_bytes())];
        l.extend(noms.iter().map(|n| (n.as_str(), vide.as_slice())));
        let r = word(&zip(&l)).unwrap();
        assert!(r.iter().filter(|p| matches!(p, Page::Dessin(_))).count() < 30);
        assert!(r.iter().any(|p| matches!(p, Page::Doute(t) if t.contains("Trop de contenu"))));
    }
    #[test]
    fn word_avec_images_a_leur_page() {
        let image = |id: &str| format!(r#"<w:p><w:r><mc:AlternateContent><mc:Choice><w:drawing><a:blip r:embed="{id}"/><w:t>Légende</w:t></w:drawing></mc:Choice><mc:Fallback><v:imagedata r:id="{id}"/><w:t>Légende</w:t></mc:Fallback></mc:AlternateContent></w:r></w:p>"#);
        let doc = format!(r#"<w:document><w:body>{}{}<w:p><w:r><w:lastRenderedPageBreak/><w:t xml:space="preserve">Six </w:t></w:r><w:r><w:t>semaines &#233;t&#233;</w:t></w:r></w:p><w:p><w:r><w:br w:type="page"/></w:r></w:p>{}{}{}</w:body></w:document>"#, P("Prix &amp; délais"), image("rId2"), image("rId3"), image("rId4"), image("rId9"));
        let schema = png(300, 200);
        let z = zip(&[("word/document.xml", doc.as_bytes()), ("word/_rels/document.xml.rels", rels(&[("rId2", "media/image1.png"), ("rId3", "/word/media/puce.png"), ("rId4", "media/dessin.emf"), ("rId9", "https://exemple.fr/a.png")]).as_bytes()),
            ("word/media/image1.png", &schema), ("word/media/puce.png", &png(24, 24)), ("word/media/dessin.emf", b"\x01\0\0\0inconnu"), ("word/footnotes.xml", P("Voir le devis").as_bytes())]);
        let t = |t: &str| Page::Texte(t.into());
        assert_eq!(word(&z).unwrap(), [Page::Titre("Page 1".into()), t("Prix & délais"), Page::Dessin(schema), t("Légende"), Page::Titre("Page 2".into()), t("Six semaines été"), t("Légende"), Page::Doute("Une image n'a pas pu être lue (format EMF).".into()), t("Légende"), t("Légende"), t("Notes de bas de page :\nVoir le devis")]);
        assert!(word(b"pas un zip").is_err());
    }
    #[test]
    fn diapositives_dans_l_ordre_avec_notes() {
        let s = |t: &str, plus: &str| format!(r#"<p:sld><a:p><a:r><a:t>{t}</a:t></a:r></a:p>{plus}</p:sld>"#);
        let z = zip(&[("ppt/slides/slide10.xml", s("dix", "").as_bytes()), ("ppt/slides/slide2.xml", s("deux", "").as_bytes()), ("ppt/slides/slide1.xml", s("un", "").as_bytes())]);
        let titres = |l: Vec<Page>| l.into_iter().filter_map(|p| if let Page::Texte(t) = p { Some(t) } else { None }).collect::<Vec<_>>();
        assert_eq!(titres(diaporama(&z).unwrap()), ["un", "deux", "dix"]);
        let (a, logo) = (png(300, 200), png(120, 120));
        let image = |id: &str| format!(r#"<p:pic><a:blip r:embed="{id}"/></p:pic>"#);
        let graphe = r#"<c:chartSpace><c:title><a:t>Ventes</a:t></c:title><c:ser><c:tx><c:v>2026</c:v></c:tx><c:cat><c:v>Mars</c:v><c:v>Avril</c:v></c:cat><c:val><c:v>12</c:v><c:v>15.5</c:v></c:val></c:ser></c:chartSpace>"#;
        let mut l: Vec<(String, Vec<u8>)> = vec![("ppt/media/a.png".into(), a.clone()), ("ppt/media/logo.png".into(), logo), ("ppt/charts/chart1.xml".into(), graphe.into()),
            ("ppt/presentation.xml".into(), br#"<p:presentation><p:sldIdLst><p:sldId id="256" r:id="rId3"/><p:sldId id="257" r:id="rId1"/><p:sldId id="258" r:id="rId2"/></p:sldIdLst></p:presentation>"#.to_vec()),
            ("ppt/_rels/presentation.xml.rels".into(), rels(&[("rId1", "slides/slide1.xml"), ("rId2", "slides/slide2.xml"), ("rId3", "slides/slide3.xml")]).into_bytes()),
            ("ppt/notesSlides/notesSlide7.xml".into(), s("Dire bonjour", "<a:p><a:t>3</a:t></a:p>").into_bytes())];
        for (n, plus, r) in [(1, image("rId5"), ("rId5", "../media/a.png")), (2, r#"<c:chart r:id="rId5"/>"#.into(), ("rId5", "../charts/chart1.xml")), (3, String::new(), ("rId5", "../notesSlides/notesSlide7.xml"))] {
            l.push((format!("ppt/slides/slide{n}.xml"), s(&format!("diapo {n}"), &(image("rId1") + &plus)).into_bytes()));
            l.push((format!("ppt/slides/_rels/slide{n}.xml.rels"), rels(&[("rId1", "../media/logo.png"), r]).into_bytes()));
        }
        let z = zip(&l.iter().map(|(n, o)| (n.as_str(), o.as_slice())).collect::<Vec<_>>());
        let (t, x) = (|t: &str| Page::Titre(t.into()), |t: &str| Page::Texte(t.into()));
        assert_eq!(diaporama(&z).unwrap(), [t("Diapositive 1"), x("diapo 3"), x("Notes de l'orateur : Dire bonjour"), t("Diapositive 2"), x("diapo 1"), Page::Dessin(a), t("Diapositive 3"), x("diapo 2"), x("Graphique « Ventes » :\n- 2026 : Mars = 12, Avril = 15.5")]);
    }
}
