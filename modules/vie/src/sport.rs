//! Le sport : séances, charge, régularité, records. Tout est compté par du code, à partir de vraies séances.

use crate::carnet::{Jours, Recuperation};
use chrono::{DateTime, Datelike, Duration, Local, NaiveDate};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Serie { pub reps: f64, pub kg: f64 }
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Exercice { pub nom: String, pub series: Vec<Serie> }
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Seance { pub id: String, pub debut: DateTime<Local>, pub nom: String, pub minutes: f64, #[serde(default)] pub exercices: Vec<Exercice>, /** « fichier », « sante », « main », ou « motra » pour les séances de la 0.1 */ pub source: String,
    /// Le total donné par la source, quand elle ne détaille pas les séries.
    #[serde(default)] pub volume_dit: Option<f64> }

impl Seance {
    pub fn jour(&self) -> NaiveDate { self.debut.date_naive() }
    pub fn volume(&self) -> f64 {
        let v: f64 = self.exercices.iter().flat_map(|e| &e.series).map(|s| s.reps * s.kg).sum();
        if v > 0.0 { v } else { self.volume_dit.unwrap_or(0.0) }
    }
}

/// Force maximale estimée (formule d'Epley), seulement jusqu'à 12 répétitions : au-delà elle ne veut plus rien dire.
fn force(s: &Serie) -> Option<f64> { (s.kg > 0.0 && (1.0..=12.0).contains(&s.reps)).then(|| if s.reps <= 1.0 { s.kg } else { s.kg * (1.0 + s.reps / 30.0) }) }

/// Ajoute les séances nouvelles. La même séance vue par la montre et par l'application de musculation ne compte qu'une fois : la plus détaillée reste.
pub fn joindre(l: &mut Vec<Seance>, nouvelles: Vec<Seance>) -> Vec<String> {
    let mut ajoutees = Vec::new();
    for n in nouvelles {
        if let Some(x) = l.iter_mut().find(|x| x.id == n.id) { *x = n; continue; }
        let meme = |x: &Seance| x.source != n.source && x.source != "main" && n.source != "main" && (x.debut - n.debut).num_minutes().abs() <= 30;
        if let Some(i) = l.iter().position(meme) {
            if n.exercices.len() > l[i].exercices.len() { ajoutees.push(n.id.clone()); l[i] = n; }
            continue;
        }
        ajoutees.push(n.id.clone());
        l.push(n);
    }
    l.sort_by_key(|s| s.debut);
    ajoutees
}

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Semaine { pub lundi: NaiveDate, pub seances: usize, pub minutes: f64, pub volume: f64 }
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Record { pub exercice: String, pub force: f64, pub kg: f64, pub reps: f64, pub jour: NaiveDate, pub courbe: Vec<(NaiveDate, f64)> }
#[derive(Debug, Clone, Serialize)]
pub struct Bilan { pub semaines: Vec<Semaine>,
    /// Minutes des 7 derniers jours comparées à la moyenne des 4 semaines d'avant. Il faut 4 semaines de recul.
    pub charge: Option<f64>, pub regularite: usize, pub records: Vec<Record> }

fn lundi(j: NaiveDate) -> NaiveDate { j - Duration::days(j.weekday().num_days_from_monday() as i64) }

pub fn bilan(l: &[Seance], jour: NaiveDate) -> Bilan {
    let semaines: Vec<Semaine> = (0..8).rev().map(|i| {
        let d = lundi(jour) - Duration::weeks(i);
        let s: Vec<&Seance> = l.iter().filter(|s| lundi(s.jour()) == d).collect();
        Semaine { lundi: d, seances: s.len(), minutes: s.iter().map(|s| s.minutes).sum(), volume: s.iter().map(|s| s.volume()).sum() }
    }).collect();
    let entre = |a: i64, b: i64| l.iter().filter(|s| { let n = (jour - s.jour()).num_days(); n >= a && n < b }).map(|s| s.minutes).sum::<f64>();
    let avant = entre(7, 35) / 4.0;
    let recul = l.iter().any(|s| (jour - s.jour()).num_days() >= 28);
    let mut par: BTreeMap<&str, BTreeMap<NaiveDate, (f64, &Serie)>> = BTreeMap::new();
    for s in l { for e in &s.exercices { for x in &e.series {
        let Some(f) = force(x) else { continue };
        let c = par.entry(&e.nom).or_default().entry(s.jour()).or_insert((f, x));
        if f > c.0 { *c = (f, x); }
    } } }
    let mut records: Vec<Record> = par.into_iter().filter_map(|(nom, j)| {
        let (d, (f, x)) = j.iter().max_by(|a, b| a.1.0.total_cmp(&b.1.0).then(b.0.cmp(a.0)))?;
        Some(Record { exercice: nom.into(), force: *f, kg: x.kg, reps: x.reps, jour: *d, courbe: j.iter().map(|(d, (f, _))| (*d, *f)).collect() })
    }).collect();
    records.sort_by(|a, b| b.courbe.len().cmp(&a.courbe.len()).then(a.exercice.cmp(&b.exercice)));
    Bilan { regularite: semaines.iter().filter(|s| s.seances > 0).count(), semaines, charge: (recul && avant > 0.0).then(|| entre(0, 7) / avant), records }
}

/// Le retour court après une séance : des faits, comparés à la dernière séance semblable.
pub fn retour(l: &[Seance], s: &Seance) -> String {
    let mut p = vec![format!("{} : {:.0} min", s.nom, s.minutes)];
    let v = s.volume();
    if v > 0.0 {
        p[0] += &format!(", {v:.0} kg soulevés");
        let cle = |s: &Seance| s.exercices.iter().map(|e| e.nom.to_lowercase()).collect::<std::collections::BTreeSet<_>>();
        let moi = cle(s);
        // Semblable : la moitié des exercices en commun au moins.
        if let Some(a) = l.iter().rev().find(|a| a.debut < s.debut && a.volume() > 0.0 && !moi.is_empty() && cle(a).intersection(&moi).count() * 2 >= moi.len()) {
            let e = (v / a.volume() - 1.0) * 100.0;
            p.push(if e.abs() < 3.0 { "Autant que la dernière séance semblable".into() } else { format!("{:+.0} % par rapport à la dernière séance semblable", e) });
        }
    }
    let avant: Vec<Seance> = l.iter().filter(|a| a.debut < s.debut).cloned().collect();
    let (b, moi) = (bilan(&avant, s.jour()), bilan(std::slice::from_ref(s), s.jour()));
    for r in moi.records { if b.records.iter().any(|x| x.exercice == r.exercice && r.force > x.force * 1.001) { p.push(format!("Record : {}, {} kg × {}", r.exercice, r.kg, r.reps)); } }
    p.join(". ") + "."
}

/// Un conseil du jour, par des règles. Récupération basse : moins de musculation, plus de travail assis. Jamais l'inverse.
pub fn conseil(r: Recuperation, charge: Option<f64>, revisions: bool) -> Option<String> {
    let assis = if revisions { "C'est un bon jour pour réviser." } else { "C'est un bon jour pour tes projets calmes." };
    match (r, charge) {
        (Recuperation::Basse, _) => Some(format!("Récupération basse : séance légère ou repos. {assis}")),
        (_, Some(c)) if c >= 1.5 => Some(format!("Tu as fait {:.1} fois ta charge habituelle cette semaine : séance légère ou repos. {assis}", c).replacen('.', ",", 1)),
        (Recuperation::Haute, _) => Some("Récupération haute : bon jour pour une séance exigeante.".into()),
        _ => None,
    }
}

/// Ce que le carnet retient tout seul de chaque jour.
pub fn dans_le_carnet(l: &[Seance], j: &mut Jours) {
    let mut par: BTreeMap<NaiveDate, (f64, f64)> = BTreeMap::new();
    for s in l { let x = par.entry(s.jour()).or_default(); x.0 += 1.0; x.1 += s.volume(); }
    for (d, (n, v)) in par { let a = &mut j.entry(d).or_default().auto; a.insert("seances".into(), n); if v > 0.0 { a.insert("volume".into(), v); } }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeZone;
    fn s(id: &str, jours: i64, kg: f64, source: &str) -> Seance {
        Seance { id: id.into(), debut: Local.with_ymd_and_hms(2026, 3, 30, 18, 0, 0).unwrap() - Duration::days(jours), nom: "Haut".into(), minutes: 60.0, source: source.into(), volume_dit: None,
            exercices: if source == "sante" { vec![] } else { vec![Exercice { nom: "Développé couché".into(), series: vec![Serie { reps: 8.0, kg }, Serie { reps: 30.0, kg: 100.0 }] }] } }
    }
    #[test]
    fn deux_sources_une_seance() {
        let mut l = vec![];
        assert_eq!(joindre(&mut l, vec![s("a", 0, 60.0, "sante")]).len(), 1);
        assert_eq!(joindre(&mut l, vec![s("b", 0, 60.0, "motra")]), ["b"]);
        assert!(joindre(&mut l, vec![s("a", 0, 60.0, "sante"), s("b", 0, 60.0, "motra")]).is_empty());
        assert_eq!((l.len(), l[0].source.as_str()), (1, "motra"));
    }
    #[test]
    fn charge_records_retour() {
        let l: Vec<Seance> = [(35, 50.0), (28, 52.0), (21, 54.0), (14, 56.0), (7, 58.0), (1, 60.0), (0, 62.0)].iter().enumerate().map(|(i, (j, kg))| s(&i.to_string(), *j, *kg, "motra")).collect();
        let b = bilan(&l, l[6].jour());
        assert_eq!((b.charge, b.records.len(), b.records[0].kg, b.regularite), (Some(2.0), 1, 62.0, 6), "les 30 répétitions ne font pas un record");
        assert!(bilan(&l[5..], l[6].jour()).charge.is_none(), "pas de charge sans recul");
        let r = retour(&l, &l[6]);
        assert!(r.contains("Record : Développé couché, 62 kg × 8") && r.contains("Autant"), "{r}");
    }
    #[test]
    fn jamais_l_inverse() {
        for c in [None, Some(0.5), Some(2.0)] { let t = conseil(Recuperation::Basse, c, true).unwrap(); assert!(t.contains("légère") && t.contains("réviser") && !t.contains("exigeante")); }
        assert!(conseil(Recuperation::Haute, Some(2.0), false).unwrap().contains("légère"));
        assert_eq!(conseil(Recuperation::Normale, Some(1.0), true), None);
    }
}
