//! Apple Santé, par des fichiers que Kayd dépose dans un dossier (iCloud ou non) :
//! l'export de l'iPhone (`export.zip` ou `export.xml`), ou un petit fichier `.csv` « jour;mesure;valeur » fait par un Raccourci.
//! Lu en flux (un export pèse parfois plusieurs Go), jamais modifié, jamais envoyé.

use chrono::{DateTime, Duration, FixedOffset, NaiveDate};
use coeur::Panne;
use quick_xml::events::{BytesStart, Event};
use std::collections::BTreeMap;
use std::io::{BufRead, BufReader};
use std::path::Path;

pub type Mesures = BTreeMap<NaiveDate, BTreeMap<String, f64>>;
#[derive(Debug, Clone, PartialEq)]
pub struct Effort { pub debut: DateTime<FixedOffset>, pub nom: String, pub minutes: f64 }

#[derive(Default)]
struct Tas {
    /// (jour, appareil) → pas. L'iPhone et la montre comptent les mêmes pas : on garde le plus grand, jamais la somme.
    pas: BTreeMap<(NaiveDate, String), f64>,
    sommeil: BTreeMap<(NaiveDate, String), Vec<(i64, i64)>>,
    moyennes: BTreeMap<(NaiveDate, &'static str), (f64, usize)>,
    dernier: BTreeMap<NaiveDate, (DateTime<FixedOffset>, f64)>,
    efforts: Vec<Effort>,
}
fn date(t: &str) -> Option<DateTime<FixedOffset>> { DateTime::parse_from_str(t, "%Y-%m-%d %H:%M:%S %z").ok() }

impl Tas {
    fn balise(&mut self, b: &BytesStart, depuis: NaiveDate) {
        let nom = b.local_name();
        let record = nom.as_ref() == "Record";
        if !record && nom.as_ref() != "Workout" { return; }
        let a: BTreeMap<String, String> = b.attributes().flatten().map(|a| (a.key.as_ref().to_string(), a.normalized_value(quick_xml::XmlVersion::Explicit1_0).map(|v| v.into_owned()).unwrap_or_default())).collect();
        let lu = |c: &str| a.get(c).map(String::as_str).unwrap_or("");
        let (Some(debut), Some(fin)) = (date(lu("startDate")), date(lu("endDate"))) else { return };
        let jour = fin.date_naive();
        if jour < depuis || fin < debut { return; }
        if !record {
            let minutes = lu("duration").parse::<f64>().ok().map(|d| if lu("durationUnit") == "sec" { d / 60.0 } else { d }).unwrap_or((fin - debut).num_seconds() as f64 / 60.0);
            self.efforts.push(Effort { debut, nom: lu("workoutActivityType").trim_start_matches("HKWorkoutActivityType").into(), minutes });
            return;
        }
        let source = lu("sourceName").to_string();
        let v = lu("value").parse::<f64>().ok().filter(|v| v.is_finite());
        match (lu("type"), v) {
            ("HKQuantityTypeIdentifierStepCount", Some(v)) => *self.pas.entry((debut.date_naive(), source)).or_default() += v,
            ("HKQuantityTypeIdentifierRestingHeartRate", Some(v)) => ajoute(&mut self.moyennes, jour, "pouls_repos", v),
            ("HKQuantityTypeIdentifierHeartRateVariabilitySDNN", Some(v)) => ajoute(&mut self.moyennes, jour, "vfc", v),
            ("HKQuantityTypeIdentifierBodyMass", Some(v)) => {
                let kg = if lu("unit") == "lb" { v * 0.453_592_37 } else { v };
                if self.dernier.get(&jour).is_none_or(|x| x.0 <= fin) { self.dernier.insert(jour, (fin, kg)); }
            }
            // Le sommeil compte pour le jour du réveil. « Au lit » n'est pas dormir.
            ("HKCategoryTypeIdentifierSleepAnalysis", _) if lu("value").contains("Asleep") => {
                let j = if fin.time() > chrono::NaiveTime::from_hms_opt(18, 0, 0).unwrap_or_default() { jour + Duration::days(1) } else { jour };
                self.sommeil.entry((j, source)).or_default().push((debut.timestamp(), fin.timestamp()));
            }
            _ => {}
        }
    }
    fn finir(self) -> (Mesures, Vec<Effort>) {
        let mut m = Mesures::new();
        let mut max = |j: NaiveDate, c: &str, v: f64| { let x = m.entry(j).or_default().entry(c.into()).or_insert(v); if v > *x { *x = v; } };
        for ((j, _), v) in self.pas { max(j, "pas", v); }
        for ((j, _), l) in self.sommeil { max(j, "sommeil", union(l) as f64 / 3600.0); }
        for ((j, c), (s, n)) in self.moyennes { max(j, c, s / n as f64); }
        for (j, (_, v)) in self.dernier { max(j, "poids", v); }
        (m, self.efforts)
    }
}
fn ajoute(m: &mut BTreeMap<(NaiveDate, &'static str), (f64, usize)>, j: NaiveDate, c: &'static str, v: f64) { let x = m.entry((j, c)).or_default(); x.0 += v; x.1 += 1; }
/// Des morceaux qui se chevauchent ne comptent qu'une fois.
fn union(mut l: Vec<(i64, i64)>) -> i64 {
    l.sort_unstable();
    let (mut total, mut bout) = (0, i64::MIN);
    for (a, b) in l { if b > bout { total += b - a.max(bout); bout = b; } }
    total
}

fn lire_xml(r: impl BufRead, depuis: NaiveDate, continuer: &dyn Fn() -> bool) -> Result<(Mesures, Vec<Effort>), Panne> {
    let mut l = quick_xml::Reader::from_reader(r);
    let (mut b, mut t, mut n) = (Vec::new(), Tas::default(), 0u64);
    loop {
        match l.read_event_into(&mut b) {
            Ok(Event::Start(ref x) | Event::Empty(ref x)) => t.balise(x, depuis),
            Ok(Event::Eof) => break,
            Ok(_) => {}
            Err(e) => return Err(Panne::de(format!("Export d'Apple Santé abîmé ou pas fini de copier ({e})."))),
        }
        b.clear();
        n += 1;
        if n % 4096 == 0 && !continuer() { return Err(Panne::de(coeur::ARRETE)); }
    }
    Ok(t.finir())
}

/// « jour;mesure;valeur », une ligne par mesure. Les noms connus sont ceux du carnet.
fn lire_csv(t: &str, depuis: NaiveDate) -> Mesures {
    let mut m = Mesures::new();
    for l in t.lines() {
        let c: Vec<&str> = l.split(';').map(str::trim).collect();
        let [j, cle, v] = c[..] else { continue };
        let (Ok(j), Ok(v)) = (NaiveDate::parse_from_str(j, "%Y-%m-%d"), v.replace(',', ".").replace([' ', '\u{a0}', '\u{202f}'], "").parse::<f64>()) else { continue };
        let cle = cle.to_lowercase();
        if j >= depuis && v.is_finite() && v >= 0.0 && ["pas", "sommeil", "pouls_repos", "vfc", "poids"].contains(&cle.as_str()) { m.entry(j).or_default().insert(cle, v); }
    }
    m
}

pub fn lire(f: &Path, depuis: NaiveDate, continuer: &dyn Fn() -> bool) -> Result<(Mesures, Vec<Effort>), Panne> {
    let panne = |e: &dyn std::fmt::Display| Panne::de(format!("Fichier d'Apple Santé illisible ({e})."));
    let o = std::fs::File::open(f).map_err(|e| panne(&e))?;
    match mains::extension(f).as_str() {
        "csv" => Ok((lire_csv(&std::fs::read_to_string(f).map_err(|e| panne(&e))?, depuis), vec![])),
        "xml" => lire_xml(BufReader::new(o), depuis, continuer),
        "zip" => {
            let mut z = zip::ZipArchive::new(BufReader::new(o)).map_err(|e| panne(&e))?;
            // Le nom du dossier change avec la langue de l'iPhone, et le fichier aussi : « export.xml », « exportación.xml ».
            let nom = z.file_names().flatten().filter(|n| n.to_lowercase().ends_with(".xml") && !n.contains("_cda") && !n.contains("workout-routes")).min_by_key(|n| n.len()).map(|n| n.into_owned()).ok_or(Panne::de("Ce fichier n'est pas un export d'Apple Santé."))?;
            let x = z.by_name(&nom).map_err(|e| panne(&e))?;
            lire_xml(BufReader::new(x), depuis, continuer)
        }
        _ => Err(Panne::de("Type de fichier inconnu.")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    const EXPORT: &str = r#"<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE HealthData [<!ELEMENT HealthData (Record)>]><HealthData locale="fr_FR">
<Record type="HKQuantityTypeIdentifierStepCount" sourceName="Montre" unit="count" startDate="2026-03-02 08:00:00 +0100" endDate="2026-03-02 08:10:00 +0100" value="4000"/>
<Record type="HKQuantityTypeIdentifierStepCount" sourceName="Montre" unit="count" startDate="2026-03-02 18:00:00 +0100" endDate="2026-03-02 18:10:00 +0100" value="3000"/>
<Record type="HKQuantityTypeIdentifierStepCount" sourceName="iPhone" unit="count" startDate="2026-03-02 08:00:00 +0100" endDate="2026-03-02 08:10:00 +0100" value="3900"/>
<Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="Montre" startDate="2026-03-01 23:00:00 +0100" endDate="2026-03-02 03:00:00 +0100" value="HKCategoryValueSleepAnalysisAsleepCore"/>
<Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="Montre" startDate="2026-03-02 02:00:00 +0100" endDate="2026-03-02 06:30:00 +0100" value="HKCategoryValueSleepAnalysisAsleepDeep"/>
<Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="Montre" startDate="2026-03-01 22:00:00 +0100" endDate="2026-03-02 07:30:00 +0100" value="HKCategoryValueSleepAnalysisInBed"/>
<Record type="HKQuantityTypeIdentifierHeartRateVariabilitySDNN" sourceName="Montre" unit="ms" startDate="2026-03-02 04:00:00 +0100" endDate="2026-03-02 04:01:00 +0100" value="50"><HeartRateVariabilityMetadataList/></Record>
<Record type="HKQuantityTypeIdentifierHeartRateVariabilitySDNN" sourceName="Montre" unit="ms" startDate="2026-03-02 05:00:00 +0100" endDate="2026-03-02 05:01:00 +0100" value="70"/>
<Record type="HKQuantityTypeIdentifierStepCount" sourceName="Montre" unit="count" startDate="2019-03-02 18:00:00 +0100" endDate="2019-03-02 18:10:00 +0100" value="1"/>
<Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="31.5" durationUnit="min" sourceName="Montre" startDate="2026-03-02 18:00:00 +0100" endDate="2026-03-02 18:32:00 +0100"/>
</HealthData>"#;
    #[test]
    fn export_de_l_iphone() {
        let d = tempfile::tempdir().unwrap();
        let f = d.path().join("export.zip");
        let mut z = zip::ZipWriter::new(std::fs::File::create(&f).unwrap());
        z.start_file("apple_health_export/export_cda.xml", zip::write::SimpleFileOptions::default()).unwrap();
        z.start_file("apple_health_export/export.xml", zip::write::SimpleFileOptions::default()).unwrap();
        std::io::Write::write_all(&mut z, EXPORT.as_bytes()).unwrap();
        z.finish().unwrap();
        let depuis = NaiveDate::from_ymd_opt(2025, 1, 1).unwrap();
        let (m, e) = lire(&f, depuis, &|| true).unwrap();
        let j = &m[&NaiveDate::from_ymd_opt(2026, 3, 2).unwrap()];
        assert_eq!((m.len(), j["pas"], j["sommeil"], j["vfc"]), (1, 7000.0, 7.5, 60.0), "les pas ne sont pas comptés deux fois, ni le temps au lit");
        assert_eq!((e[0].nom.as_str(), e[0].minutes), ("Running", 31.5));
        std::fs::write(d.path().join("x.xml"), &EXPORT[..900]).unwrap();
        let _ = lire(&d.path().join("x.xml"), depuis, &|| true);
    }
    #[test]
    fn petit_fichier() {
        let m = lire_csv("jour;mesure;valeur\n2026-03-02;sommeil;7,25\n2026-03-02;pas;8 200\n2026-03-02;secret;1\n2026-03-02;poids;-3\nabc", NaiveDate::from_ymd_opt(2026, 1, 1).unwrap());
        assert_eq!(m.values().next().unwrap().iter().map(|(k, v)| (k.as_str(), *v)).collect::<Vec<_>>(), [("pas", 8200.0), ("sommeil", 7.25)]);
    }
}
