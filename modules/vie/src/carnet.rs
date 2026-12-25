//! Le carnet : un point le matin, un le soir, du texte libre, et tout ce qui se remplit seul.
//! Les moyennes, tendances et liens sont calculés ici, par du code. Ce n'est pas un avis médical.

use chrono::{DateTime, Duration, Local, NaiveDate};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Matin { pub energie: u8, pub humeur: u8, #[serde(default)] pub sommeil: Option<f64>, #[serde(default)] pub intention: String }
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Soir { pub energie: u8, pub humeur: u8, #[serde(default)] pub bien: String, #[serde(default)] pub dur: String, #[serde(default)] pub demain: String }
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Libre { pub t: DateTime<Local>, pub texte: String }

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Jour { pub matin: Option<Matin>, pub soir: Option<Soir>, pub libre: Vec<Libre>,
    /// Rempli sans Kayd : pas, sommeil, séances, tâches…
    pub auto: BTreeMap<String, f64> }
pub type Jours = BTreeMap<NaiveDate, Jour>;

/// Ce que le code sait suivre : clé, nom, unité, et si « plus » est plutôt bien.
pub const SUIVIS: [(&str, &str, &str, Option<bool>); 13] = [
    ("energie", "Énergie", "/5", Some(true)), ("humeur", "Humeur", "/5", Some(true)), ("sommeil", "Sommeil", "h", Some(true)), ("pas", "Pas", "", None),
    ("pouls_repos", "Pouls au repos", "bpm", None), ("vfc", "Variabilité cardiaque", "ms", None), ("poids", "Poids", "kg", None), ("seances", "Séances de sport", "", None),
    ("volume", "Volume soulevé", "kg", None), ("taches", "Tâches faites", "", Some(true)), ("revisions", "Séances de révision", "", Some(true)), ("notes", "Notes écrites", "", None), ("pratique", "Pratique", "min", Some(true))];

impl Jour {
    pub fn valeur(&self, cle: &str) -> Option<f64> {
        let moyenne = |a: Option<u8>, b: Option<u8>| { let l: Vec<f64> = [a, b].into_iter().flatten().map(f64::from).collect(); (!l.is_empty()).then(|| l.iter().sum::<f64>() / l.len() as f64) };
        match cle {
            "energie" => moyenne(self.matin.as_ref().map(|m| m.energie), self.soir.as_ref().map(|s| s.energie)),
            "humeur" => moyenne(self.matin.as_ref().map(|m| m.humeur), self.soir.as_ref().map(|s| s.humeur)),
            // La montre d'abord ; sinon ce que Kayd a noté.
            "sommeil" => self.auto.get("sommeil").copied().or(self.matin.as_ref().and_then(|m| m.sommeil)),
            _ => self.auto.get(cle).copied(),
        }
    }
}

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Tendance { pub cle: String, pub nom: String, pub unite: String, pub moyenne: f64, pub avant: Option<f64>, pub n: usize, pub serie: Vec<Option<f64>>, pub bien: Option<bool> }
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Lien { pub a: String, pub b: String, pub force: f64, pub n: usize, pub phrase: String }
#[derive(Debug, Clone, Serialize)]
pub struct Rapport { pub debut: NaiveDate, pub fin: NaiveDate, pub remplis: usize, pub tendances: Vec<Tendance>, pub liens: Vec<Lien>, pub phrases: Vec<String> }

/// Moins de 3 jours remplis : pas de moyenne. Rien n'est deviné.
const MINIMUM: usize = 3;
fn moyenne(l: &[f64]) -> Option<f64> { (l.len() >= MINIMUM).then(|| l.iter().sum::<f64>() / l.len() as f64) }

pub fn tendances(j: &Jours, fin: NaiveDate, jours: i64) -> Vec<Tendance> {
    let serie = |cle: &str, debut: NaiveDate| (0..jours).map(|i| j.get(&(debut + Duration::days(i))).and_then(|x| x.valeur(cle))).collect::<Vec<_>>();
    SUIVIS.iter().filter_map(|(cle, nom, unite, bien)| {
        let s = serie(cle, fin - Duration::days(jours - 1));
        let l: Vec<f64> = s.iter().flatten().copied().collect();
        let avant: Vec<f64> = serie(cle, fin - Duration::days(2 * jours - 1)).into_iter().flatten().collect();
        Some(Tendance { cle: cle.to_string(), nom: nom.to_string(), unite: unite.to_string(), moyenne: moyenne(&l)?, avant: moyenne(&avant), n: l.len(), serie: s, bien: *bien })
    }).collect()
}

/// Deux mesures qui bougent ensemble : 14 jours communs au moins, et un lien net. Jamais présenté comme une cause.
pub fn liens(j: &Jours, fin: NaiveDate) -> Vec<Lien> {
    let mut r = Vec::new();
    for (a, b, decale, phrase) in [("sommeil", "energie", 0, "Les jours où tu dors plus, ton énergie est"), ("sommeil", "humeur", 0, "Les jours où tu dors plus, ton humeur est"), ("pas", "humeur", 0, "Les jours où tu marches plus, ton humeur est"),
        ("volume", "energie", 1, "Le lendemain d'une grosse séance, ton énergie est"), ("vfc", "energie", 0, "Quand ta variabilité cardiaque est haute, ton énergie est"), ("sommeil", "taches", 0, "Les jours où tu dors plus, le nombre de tâches faites est")] {
        let l: Vec<(f64, f64)> = (0..90).filter_map(|i| { let d = fin - Duration::days(i); Some((j.get(&(d - Duration::days(decale)))?.valeur(a)?, j.get(&d)?.valeur(b)?)) }).collect();
        let Some(f) = pearson(&l) else { continue };
        if f.abs() >= 0.5 { r.push(Lien { a: a.into(), b: b.into(), force: f, n: l.len(), phrase: format!("{phrase} plus {} ({} jours). Un lien, pas une preuve.", if f > 0.0 { "haut" } else { "bas" }, l.len()) }); }
    }
    r.sort_by(|x, y| y.force.abs().total_cmp(&x.force.abs()));
    r
}
fn pearson(l: &[(f64, f64)]) -> Option<f64> {
    if l.len() < 14 { return None; }
    let n = l.len() as f64;
    let (ma, mb) = (l.iter().map(|x| x.0).sum::<f64>() / n, l.iter().map(|x| x.1).sum::<f64>() / n);
    let (mut c, mut va, mut vb) = (0.0, 0.0, 0.0);
    for (a, b) in l { c += (a - ma) * (b - mb); va += (a - ma).powi(2); vb += (b - mb).powi(2); }
    (va > 1e-9 && vb > 1e-9).then(|| c / (va * vb).sqrt())
}

fn dit(x: f64) -> String { if x.fract().abs() < 0.05 || x.abs() >= 100.0 { format!("{x:.0}") } else { format!("{x:.1}").replace('.', ",") } }
pub fn rapport(j: &Jours, fin: NaiveDate, jours: i64) -> Rapport {
    let debut = fin - Duration::days(jours - 1);
    let t = tendances(j, fin, jours);
    let remplis = j.range(debut..=fin).filter(|(_, x)| x.matin.is_some() || x.soir.is_some()).count();
    let mut phrases = vec![match remplis { 0 => "Carnet pas rempli sur cette période.".to_string(), 1 => format!("1 jour noté sur {jours}."), n => format!("{n} jours notés sur {jours}.") }];
    for x in &t {
        let u = if x.unite.is_empty() || x.unite.starts_with('/') { x.unite.clone() } else { format!(" {}", x.unite) };
        phrases.push(match x.avant {
            Some(a) if (x.moyenne - a).abs() >= a.abs() * 0.05 => format!("{} : {}{u} en moyenne, {} que la période d'avant ({}{u}).", x.nom, dit(x.moyenne), if x.moyenne > a { "plus" } else { "moins" }, dit(a)),
            Some(_) => format!("{} : {}{u} en moyenne, stable.", x.nom, dit(x.moyenne)),
            None => format!("{} : {}{u} en moyenne sur {} jours.", x.nom, dit(x.moyenne), x.n),
        });
    }
    Rapport { debut, fin, remplis, tendances: t, liens: liens(j, fin), phrases }
}

#[derive(Debug, Clone, Copy, Serialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum Recuperation { Inconnue, Basse, Normale, Haute }
/// La récupération du jour, comparée à SES 30 derniers jours : variabilité, pouls au repos, sommeil. Il faut 7 jours de recul.
pub fn recuperation(j: &Jours, jour: NaiveDate) -> (Recuperation, Vec<String>) {
    let (mut points, mut raisons, mut vus) = (0.0, Vec::new(), 0);
    let Some(x) = j.get(&jour) else { return (Recuperation::Inconnue, vec![]) };
    for (cle, nom, sens) in [("vfc", "variabilité cardiaque", 1.0), ("pouls_repos", "pouls au repos", -1.0), ("sommeil", "sommeil", 1.0)] {
        let Some(v) = x.valeur(cle) else { continue };
        let l: Vec<f64> = (1..=30).filter_map(|i| j.get(&(jour - Duration::days(i)))?.valeur(cle)).collect();
        if l.len() < 7 { continue; }
        let m = l.iter().sum::<f64>() / l.len() as f64;
        let e = (l.iter().map(|a| (a - m).powi(2)).sum::<f64>() / l.len() as f64).sqrt().max(m.abs() * 0.03);
        let z = ((v - m) / e).clamp(-2.0, 2.0) * sens;
        vus += 1;
        points += z;
        if z.abs() >= 1.0 { raisons.push(format!("{nom} {} que d'habitude ({} contre {})", if v > m { "plus haut" } else { "plus bas" }, dit(v), dit(m))); }
    }
    let r = if vus == 0 { Recuperation::Inconnue } else { let p = points / vus as f64; if p <= -0.75 { Recuperation::Basse } else if p >= 0.75 { Recuperation::Haute } else { Recuperation::Normale } };
    (r, raisons)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn d(n: i64) -> NaiveDate { NaiveDate::from_ymd_opt(2026, 3, 31).unwrap() - Duration::days(n) }
    fn jour(sommeil: f64, energie: u8) -> Jour { Jour { matin: Some(Matin { energie, humeur: 3, sommeil: Some(sommeil), intention: String::new() }), ..Jour::default() } }
    #[test]
    fn rien_sans_assez_de_jours() {
        let j: Jours = [(d(0), jour(7.0, 3)), (d(1), jour(7.0, 3))].into();
        assert!(tendances(&j, d(0), 7).is_empty() && liens(&j, d(0)).is_empty());
        assert_eq!(recuperation(&j, d(0)).0, Recuperation::Inconnue);
        assert_eq!(rapport(&j, d(0), 7).phrases, ["2 jours notés sur 7."]);
    }
    #[test]
    fn tendances_et_liens() {
        let j: Jours = (0..28).map(|i| (d(i), jour(if i % 2 == 0 { 8.0 } else { 5.0 }, if i % 2 == 0 { 5 } else { 2 }))).collect();
        let r = rapport(&j, d(0), 7);
        assert_eq!((r.remplis, r.tendances[0].n), (7, 7));
        assert!(r.liens[0].force > 0.99 && r.liens[0].phrase.contains("pas une preuve"));
        assert!(liens(&(0..28).map(|i| (d(i), jour(7.0, 3))).collect(), d(0)).is_empty(), "tout pareil : aucun lien");
    }
    #[test]
    fn la_montre_passe_avant_la_main() {
        let mut j = jour(6.0, 3);
        j.auto.insert("sommeil".into(), 7.2);
        assert_eq!(j.valeur("sommeil"), Some(7.2));
    }
    #[test]
    fn recuperation_contre_soi_meme() {
        let mut j: Jours = (1..20).map(|i| (d(i), Jour { auto: [("vfc".into(), 60.0 + (i % 5) as f64), ("pouls_repos".into(), 52.0 + (i % 3) as f64), ("sommeil".into(), 7.5)].into(), ..Jour::default() })).collect();
        j.insert(d(0), Jour { auto: [("vfc".into(), 35.0), ("pouls_repos".into(), 64.0), ("sommeil".into(), 4.0)].into(), ..Jour::default() });
        let (r, l) = recuperation(&j, d(0));
        assert_eq!((r, l.len()), (Recuperation::Basse, 3));
        j.insert(d(0), Jour { auto: [("vfc".into(), 80.0), ("pouls_repos".into(), 46.0), ("sommeil".into(), 9.0)].into(), ..Jour::default() });
        assert_eq!(recuperation(&j, d(0)).0, Recuperation::Haute);
    }
}
