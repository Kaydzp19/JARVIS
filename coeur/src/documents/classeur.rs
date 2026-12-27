//! Un classeur (Excel, LibreOffice) : chaque feuille devient un tableau Markdown. Les valeurs, jamais les macros.

use super::extraire::Page;
use crate::Panne;
use calamine::{Data, DataRef, Reader, SheetVisible, Sheets};
use std::io::Cursor;

const LIGNES: usize = 1000;
const COLONNES: usize = 40;
/// Pour tout le classeur, en caractères.
const TAILLE: usize = 150_000;

/// Un tableau en cours de lecture : seulement ce qui sera gardé, et le compte du reste.
#[derive(Default)]
struct Tableau { lignes: Vec<(u32, Vec<(u32, String)>)>, total: usize, derniere: Option<u32>, colonnes: usize }
impl Tableau {
    fn cellule(&mut self, ligne: u32, colonne: u32, t: String) {
        if t.is_empty() { return; }
        self.colonnes = self.colonnes.max(colonne as usize + 1);
        if self.derniere != Some(ligne) { self.derniere = Some(ligne); self.total += 1; if self.total <= LIGNES { self.lignes.push((ligne, vec![])); } }
        if self.total <= LIGNES { self.lignes.last_mut().expect("juste ajoutée").1.push((colonne, t)); }
    }
    fn markdown(&self, reste: usize) -> String {
        let l: Vec<_> = self.lignes.iter().map(|x| &x.1).collect();
        let premiere = l.iter().flat_map(|l| l.iter().map(|c| c.0)).min().unwrap_or(0);
        let larg = l.iter().flat_map(|l| l.iter().map(|c| (c.0 - premiere) as usize + 1)).max().unwrap_or(0).min(COLONNES);
        let mut r = String::new();
        let mut lues = 0;
        for (n, ligne) in l.iter().enumerate() {
            let mut c = vec![""; larg];
            for (i, t) in ligne.iter() { if let Some(x) = c.get_mut((i - premiere) as usize) { *x = t; } }
            let t = format!("| {} |\n", c.join(" | "));
            if r.len() + t.len() > reste { break; }
            r += &t;
            if n == 0 { r += &format!("|{}\n", " --- |".repeat(larg)); }
            lues += 1;
        }
        let trop = self.colonnes.saturating_sub(premiere as usize);
        let mut coupe = Vec::new();
        if lues < self.total { coupe.push(format!("{lues} lignes lues sur {}", self.total)); }
        if trop > COLONNES { coupe.push(format!("{COLONNES} colonnes lues sur {trop}")); }
        if !coupe.is_empty() { r += &format!("\n(Feuille coupée : {}. L'original est gardé en entier.)\n", coupe.join(", ")); }
        r
    }
}

fn nombre(x: f64) -> String {
    if x == x.trunc() && x.abs() < 1e15 { return format!("{x:.0}"); }
    // 0,1 + 0,2 s'écrit 0,3 : comme à l'écran, sans les poussières du calcul.
    let t = format!("{x:.10}");
    t.trim_end_matches('0').trim_end_matches('.').replace('.', ",")
}
fn date((a, m, j, h, mn, s, _): (u16, u8, u8, u8, u8, u8, u16), avec_jour: bool) -> String {
    let heure = if (h, mn, s) == (0, 0, 0) { String::new() } else if s == 0 { format!("{h:02}:{mn:02}") } else { format!("{h:02}:{mn:02}:{s:02}") };
    if !avec_jour { return if heure.is_empty() { "00:00".into() } else { heure }; }
    format!("{j:02}/{m:02}/{a}{}{heure}", if heure.is_empty() { "" } else { " " })
}
fn iso(t: &str) -> String {
    let (jour, heure) = t.split_once('T').unwrap_or((t, ""));
    let l: Vec<&str> = jour.split('-').collect();
    let heure = heure.trim_end_matches(":00").trim_end_matches(".000");
    match l[..] { [a, m, j] if a.len() == 4 => format!("{j}/{m}/{a}{}{}", if ["", "00:00", "00"].contains(&heure) { "" } else { " " }, if ["00:00", "00"].contains(&heure) { "" } else { heure }), _ => t.into() }
}
fn ecrire(d: &Data) -> String {
    match d {
        Data::Int(n) => n.to_string(),
        Data::Float(x) => nombre(*x),
        Data::String(t) => t.split_whitespace().collect::<Vec<_>>().join(" ").replace('|', "\\|"),
        Data::Bool(b) => if *b { "VRAI" } else { "FAUX" }.into(),
        Data::DateTime(t) if t.is_duration() => { let m = (t.as_f64() * 86_400.0).round() as i64; format!("{}:{:02}:{:02}", m / 3600, m / 60 % 60, m % 60) }
        Data::DateTime(t) => date(t.to_ymd_hms_milli(), t.as_f64() >= 1.0),
        Data::DateTimeIso(t) => iso(t),
        Data::DurationIso(t) => t.clone(),
        Data::Error(e) => e.to_string(),
        Data::Empty => String::new(),
    }
}

pub(super) fn feuilles(o: &[u8]) -> Result<Vec<Page>, Panne> {
    let non = || Panne::de("Ce classeur est abîmé, ou protégé par un mot de passe.");
    // Une archive piégée annonce peu et déplie beaucoup.
    if let Ok(mut z) = zip::ZipArchive::new(Cursor::new(o)) {
        let total: u64 = (0..z.len()).filter_map(|i| z.by_index_raw(i).ok().map(|f| f.size())).sum();
        if total > 700_000_000 { return Err(Panne::de("Ce classeur est trop gros une fois déplié (700 Mo au plus).")); }
    }
    let mut l = calamine::open_workbook_auto_from_rs(Cursor::new(o)).map_err(|_| non())?;
    let noms: Vec<(String, bool)> = l.sheets_metadata().iter().filter(|s| matches!(s.typ, calamine::SheetType::WorkSheet)).map(|s| (s.name.clone(), s.visible != SheetVisible::Visible)).collect();
    let (mut r, mut reste) = (Vec::new(), TAILLE);
    for (nom, cachee) in noms {
        let mut t = Tableau::default();
        let lue = match &mut l {
            // Lu case par case : une case perdue tout en bas ne fait pas réserver un tableau géant.
            Sheets::Xlsx(x) => match x.worksheet_cells_reader(&nom) {
                Ok(mut c) => loop { match c.next_cell() { Ok(Some(c)) => { let (p, v) = (c.get_position(), c.get_value().clone()); t.cellule(p.0, p.1, ecrire(&match v { DataRef::SharedString(s) => Data::String(s.to_string()), v => v.into() })); } Ok(None) => break true, Err(_) => break false } },
                Err(_) => false,
            },
            autre => match autre.worksheet_range(&nom) {
                Ok(f) => { let d = f.start().unwrap_or((0, 0)); for (i, j, v) in f.used_cells() { t.cellule(d.0 + i as u32, d.1 + j as u32, ecrire(v)); } true }
                Err(_) => false,
            },
        };
        if t.total == 0 && lue { continue; }
        r.push(Page::Titre(format!("Feuille {}", nom.replace(['\n', '\r'], " "))));
        if cachee { r.push(Page::Texte("(Cette feuille est masquée dans le classeur.)".into())); }
        if !lue { r.push(Page::Doute("Cette feuille n'a pas pu être lue en entier.".into())); }
        if reste < 200 { r.push(Page::Doute("Classeur très grand : cette feuille n'a pas été lue.".into())); continue; }
        let m = t.markdown(reste);
        reste = reste.saturating_sub(m.len());
        r.push(Page::Texte(m));
    }
    if r.is_empty() { return Err(Panne::de("Ce classeur est vide.")); }
    Ok(r)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn lire(n: &str) -> Vec<Page> { feuilles(&std::fs::read(std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fichiers").join(n)).unwrap()).unwrap() }
    #[test]
    fn chaque_classeur() {
        // Le même classeur inventé, enregistré dans les quatre formats.
        for n in ["budget.xlsx", "budget.xlsm", "budget.xls", "budget.ods"] {
            let l = lire(n);
            let [Page::Titre(a), Page::Texte(t), Page::Titre(b), Page::Texte(masquee), Page::Texte(u)] = &l[..] else { panic!("{n} {l:?}") };
            assert_eq!((a.as_str(), b.as_str(), masquee.contains("masquée")), ("Feuille Budget", "Feuille Notes", true), "{n}");
            assert_eq!(t, "| Poste | Prix | Payé le | Total |\n| --- | --- | --- | --- |\n| Bois \\| clous | 9,4 | 12/03/2026 | 18,8 |\n| Vis | 12 | 01/04/2026 14:30 | 24 |\n", "{n}");
            assert!(u.contains("| Rappeler l'atelier |"), "{n} {u}");
        }
        assert!(feuilles(b"n'importe quoi").is_err());
    }
    #[test]
    fn coupe_et_le_dit() {
        let mut t = Tableau::default();
        for i in 0..1200 { for j in 0..45 { t.cellule(i, j, format!("{i}-{j}")); } }
        let m = t.markdown(TAILLE);
        assert!(m.contains("(Feuille coupée : ") && m.contains(" lignes lues sur 1200, 40 colonnes lues sur 45."), "{}", &m[m.len() - 200..]);
        let mut t = Tableau::default();
        t.cellule(0, 0, "a".into()); t.cellule(1_048_575, 16_383, "loin".into());
        assert!(t.markdown(TAILLE).len() < 2000);
        assert_eq!((nombre(0.1 + 0.2), nombre(1200.0), iso("2026-03-12T00:00:00"), iso("2026-04-01T14:30:00")), ("0,3".into(), "1200".into(), "12/03/2026".into(), "01/04/2026 14:30".into()));
    }
}
