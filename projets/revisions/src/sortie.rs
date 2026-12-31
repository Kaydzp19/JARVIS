//! La porte à sens unique : ce qui a le droit de sortir des Révisions, et rien d'autre.
//!
//! Un contrôle, un devoir à rendre, un cours changé : une matière et une date. Du nouveau sur Pronote : un nombre.
//! Le type le garantit : il n'a pas de place pour un cours, une fiche, un énoncé, une note ou une moyenne.

use crate::pronote;
use chrono::{NaiveDate, NaiveDateTime, Timelike};
use coeur::agenda::Rendez;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, PartialOrd, Ord)]
#[serde(rename_all = "snake_case")]
pub enum Genre { Controle, Devoir, Annule, Change }

/// Une ligne d'agenda : quoi, quelle matière, quel jour.
#[derive(Debug, Clone, Serialize, PartialEq, Eq, PartialOrd, Ord)]
pub struct Info { pub jour: NaiveDate, pub genre: Genre, pub matiere: String,
    /// L'heure du cours changé : « 10 h », « 14 h 30 ».
    pub heure: String }

#[derive(Debug, Clone, Default, Serialize, PartialEq)]
pub struct Sortie { pub infos: Vec<Info>,
    /// Non lus sur Pronote : combien, jamais quoi.
    pub informations: u32, pub messages: u32,
    pub seances_du_jour: u32 }

/// Le début de l'identifiant de ces événements dans l'agenda, après « jarvis- ».
pub const CLE: &str = "infos-";
const JOURS: u64 = 21;

/// Un nom de matière, et seulement lui : court, sur une ligne.
fn nom(t: &str) -> String { t.chars().map(|c| if c.is_control() { ' ' } else { c }).collect::<String>().split_whitespace().collect::<Vec<_>>().join(" ").chars().take(40).collect() }

impl Info {
    pub fn titre(&self) -> String {
        match self.genre {
            Genre::Controle => format!("Contrôle : {}", self.matiere),
            Genre::Devoir => format!("À rendre : {}", self.matiere),
            Genre::Annule => format!("Cours annulé : {}, {}", self.matiere, self.heure),
            Genre::Change => format!("Cours changé : {}, {}", self.matiere, self.heure),
        }
    }
    pub fn cle(&self) -> String { format!("{CLE}{}-{}", self.jour.format("%Y%m%d"), &mains::empreinte_texte(&self.titre())[..10]) }
}

/// `controles` : ceux du planning, matière et jour.
pub fn preparer(auj: NaiveDate, controles: impl Iterator<Item = (String, NaiveDate)>, lu: &pronote::Lu, seances_du_jour: usize) -> Sortie {
    let fin = auj + chrono::Days::new(JOURS);
    let mut l: BTreeSet<Info> = controles.map(|(m, jour)| Info { jour, genre: Genre::Controle, matiere: nom(&m), heure: String::new() }).collect();
    for d in lu.devoirs.iter().filter(|d| !d.fait) { if let Ok(jour) = d.pour.get(..10).unwrap_or("").parse() { l.insert(Info { jour, genre: Genre::Devoir, matiere: nom(&d.matiere), heure: String::new() }); } }
    for c in lu.cours.iter().filter(|c| c.annule || c.change) {
        let Ok(t) = c.debut.get(..19).unwrap_or("").parse::<NaiveDateTime>() else { continue };
        let heure = if t.minute() == 0 { format!("{} h", t.hour()) } else { format!("{} h {:02}", t.hour(), t.minute()) };
        l.insert(Info { jour: t.date(), genre: if c.annule { Genre::Annule } else { Genre::Change }, matiere: nom(&c.matiere), heure });
    }
    Sortie { infos: l.into_iter().filter(|i| i.jour >= auj && i.jour <= fin && !i.matiere.is_empty()).collect(), informations: lu.informations.unwrap_or(0), messages: lu.messages.unwrap_or(0), seances_du_jour: seances_du_jour as u32 }
}

/// Ce qu'une notification Windows a le droit de dire : l'écran peut être vu par d'autres. Jamais une matière, jamais une date.
pub fn alerte(avant: &Sortie, apres: &Sortie) -> Option<&'static str> {
    let neuf = |g: &[Genre]| apres.infos.iter().any(|i| g.contains(&i.genre) && !avant.infos.contains(i));
    match (neuf(&[Genre::Annule, Genre::Change]), neuf(&[Genre::Controle]), neuf(&[Genre::Devoir]) || apres.informations > avant.informations || apres.messages > avant.messages) {
        (true, ..) => Some("Ton emploi du temps a changé : ouvre Révisions."),
        (_, true, _) => Some("Un contrôle vient d'être annoncé : ouvre Révisions."),
        (_, _, true) => Some("Du nouveau sur Pronote : ouvre Révisions."),
        _ => None,
    }
}

#[derive(Debug, Default, PartialEq)]
pub struct Accord { pub poser: Vec<Info>, pub retirer: Vec<Rendez>, pub refusees: Vec<String> }
/// Compare avec ce que montre l'agenda. `poses` : clé -> jour, ce que JARVIS y a déjà mis. Retiré par Kayd : n'y revient pas.
pub fn accorder(auj: NaiveDate, voulues: &[Info], poses: &BTreeMap<String, NaiveDate>, refusees: &BTreeSet<String>, calendrier: &[Rendez]) -> Accord {
    let cle = |r: &Rendez| r.uid.strip_prefix("jarvis-").filter(|u| u.starts_with(CLE)).and_then(|u| u.rsplit_once('-')).map(|x| x.0.to_string());
    let la: BTreeMap<String, &Rendez> = calendrier.iter().filter_map(|r| Some((cle(r)?, r))).collect();
    let veut: BTreeSet<String> = voulues.iter().map(Info::cle).collect();
    let partis: Vec<String> = poses.iter().filter(|(k, j)| **j >= auj && !la.contains_key(*k)).map(|x| x.0.clone()).collect();
    Accord {
        poser: voulues.iter().filter(|i| { let k = i.cle(); !la.contains_key(&k) && !refusees.contains(&k) && !partis.contains(&k) }).cloned().collect(),
        // Passé : on le laisse, c'est de l'histoire. À venir et plus d'actualité : il s'en va.
        retirer: la.iter().filter(|(k, r)| !veut.contains(*k) && r.debut.date_naive() >= auj).map(|x| (*x.1).clone()).collect(),
        refusees: partis,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::{Local, TimeZone};
    use pronote::{Contenu, Cours, Devoir, Lu, Note};
    fn j(d: u32) -> NaiveDate { NaiveDate::from_ymd_opt(2027, 1, d).unwrap() }
    fn lu() -> Lu {
        let c = |m: &str, d: &str, annule, change| Cours { matiere: m.into(), debut: d.into(), annule, change, ..Default::default() };
        Lu { cours: vec![c("Poterie", "2027-01-05T10:00:00", true, false), c("Musique", "2027-01-06T14:30:00", false, true), c("Dessin", "2027-01-06T15:30:00", false, false)],
            devoirs: vec![Devoir { matiere: "Dessin".into(), pour: "2027-01-07".into(), texte: "TEMOIN-ENONCE".into(), fait: false }, Devoir { matiere: "Dessin".into(), pour: "2027-01-08".into(), texte: "x".into(), fait: true }],
            notes: vec![Note { matiere: "Dessin".into(), sujet: "TEMOIN-SUJET".into(), note: "7".into(), ..Default::default() }], contenus: vec![Contenu { titre: "TEMOIN-COURS".into(), ..Default::default() }], informations: Some(2), messages: None, ..Default::default() }
    }
    #[test]
    fn seulement_une_matiere_et_une_date() {
        let s = preparer(j(4), [("Musique".to_string(), j(9)), ("Vieux".to_string(), j(2))].into_iter(), &lu(), 1);
        assert_eq!(s.infos.iter().map(Info::titre).collect::<Vec<_>>(), ["Cours annulé : Poterie, 10 h", "Cours changé : Musique, 14 h 30", "À rendre : Dessin", "Contrôle : Musique"]);
        let t = serde_json::to_string(&s).unwrap();
        assert!(!t.contains("TEMOIN"), "{t}");
        assert_eq!((s.informations, s.messages, s.seances_du_jour), (2, 0, 1));
    }
    #[test]
    fn une_alerte_ne_dit_jamais_quoi() {
        let vide = Sortie::default();
        let s = preparer(j(4), std::iter::empty(), &lu(), 0);
        assert_eq!((alerte(&vide, &s), alerte(&s, &s)), (Some("Ton emploi du temps a changé : ouvre Révisions."), None));
        let c = Sortie { infos: vec![Info { jour: j(9), genre: Genre::Controle, matiere: "Musique".into(), heure: String::new() }], ..Default::default() };
        for t in [alerte(&vide, &c), alerte(&vide, &Sortie { messages: 1, ..Default::default() })] { assert!(t.is_some_and(|t| !t.contains("Musique") && !t.contains(|c: char| c.is_ascii_digit()))); }
    }
    #[test]
    fn l_agenda_suit_et_mes_retraits_priment() {
        let l = preparer(j(4), [("Musique".to_string(), j(9))].into_iter(), &lu(), 0).infos;
        let a = |i: &Info| Rendez { uid: format!("jarvis-{}-77", i.cle()), titre: i.titre(), debut: Local.with_ymd_and_hms(2027, 1, 9, 0, 0, 0).unwrap(), fin: Local.with_ymd_and_hms(2027, 1, 10, 0, 0, 0).unwrap(), journee: true, adresse: "https://x/a.ics".into(), etag: "\"1\"".into() };
        assert_eq!(accorder(j(4), &l, &BTreeMap::new(), &BTreeSet::new(), &[]).poser.len(), 4);
        // Le premier est là ; le deuxième a été retiré par Kayd ; un vieux contrôle n'existe plus.
        let vieux = Info { jour: j(9), genre: Genre::Controle, matiere: "Danse".into(), heure: String::new() };
        let poses: BTreeMap<String, NaiveDate> = [(l[0].cle(), l[0].jour), (l[1].cle(), l[1].jour)].into();
        let r = accorder(j(4), &l, &poses, &BTreeSet::new(), &[a(&l[0]), a(&vieux), Rendez { uid: "jarvis-revisions-3-9".into(), ..a(&vieux) }, Rendez { uid: "dentiste".into(), ..a(&vieux) }]);
        assert_eq!((r.poser, r.retirer.iter().map(|x| x.titre.as_str()).collect::<Vec<_>>(), r.refusees), (vec![l[2].clone(), l[3].clone()], vec!["Contrôle : Danse"], vec![l[1].cle()]));
    }
}
