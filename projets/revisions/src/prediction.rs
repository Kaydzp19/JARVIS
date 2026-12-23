//! Quand tombera le prochain contrôle ? Du code seul : le rythme des notes passées, la fin d'un chapitre et ce que dit le prof.
//! Ce sont des estimations : la page montre aussi combien de fois elles ont été justes sur les notes déjà tombées.

use crate::pronote::{Contenu, Cours, Note};
use chrono::{Datelike, Days, NaiveDate};
use coeur::sensible::simplifier;
use serde::Serialize;
use std::collections::{BTreeMap, BTreeSet};

/// En dessous, pas de rythme : rien n'est annoncé.
const MINIMUM: usize = 4;
const SEMAINES: i64 = 3;

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Prevision {
    pub matiere: String,
    /// (jour, chance de 0 à 1), seulement les jours où il y a cours.
    pub jours: Vec<(NaiveDate, f32)>,
    /// Chance qu'un contrôle tombe dans les 3 semaines.
    pub total: f32,
    pub raisons: Vec<String>,
    /// Sur les notes passées : (bonne semaine trouvée, essais).
    pub justesse: (usize, usize),
}

fn jour(t: &str) -> Option<NaiveDate> { t.get(..10)?.parse().ok() }
fn mots(t: &str) -> Vec<String> { simplifier(t).split(|c: char| !c.is_alphanumeric()).map(Into::into).collect() }
/// Le prof parle d'un contrôle à venir (pas d'une correction).
pub fn annonce(t: &str) -> bool {
    let m = mots(t);
    let a = |l: &[&str]| m.iter().any(|x| l.contains(&x.as_str()));
    a(&["controle", "evaluation", "interro", "interrogation", "ds", "dst"]) && !a(&["correction", "corrige", "rendu", "remise", "compte"])
}
pub fn fin_de_chapitre(t: &str) -> bool {
    let s = format!(" {} ", mots(t).join(" "));
    [" fin du chapitre ", " fin de chapitre ", " fin du cours ", " bilan ", " synthese ", " conclusion ", " exercices de revision "].iter().any(|x| s.contains(x))
}

/// Chance que le prochain contrôle tombe la semaine `k`, sachant qu'il n'y en a pas eu depuis `depuis` jours.
fn chances(ecarts: &[i64], depuis: i64) -> [f32; SEMAINES as usize] {
    let mut r = [0.0; SEMAINES as usize];
    let mut reste = 1.0;
    for (k, x) in r.iter_mut().enumerate() {
        let (a, b) = (depuis + 7 * k as i64, depuis + 7 * (k as i64 + 1));
        let encore = ecarts.iter().filter(|e| **e > a).count() as f32;
        let dedans = ecarts.iter().filter(|e| **e > a && **e <= b).count() as f32;
        // Un peu de prudence : jamais 0 ni 1 avec si peu d'exemples.
        let ici = (dedans + 0.3) / (encore + 1.0);
        *x = reste * ici;
        reste *= 1.0 - ici;
    }
    r
}
fn dates(notes: &[&Note]) -> Vec<NaiveDate> { notes.iter().filter_map(|n| jour(&n.jour)).collect::<BTreeSet<_>>().into_iter().collect() }
fn ecarts(d: &[NaiveDate]) -> Vec<i64> { d.windows(2).map(|x| (x[1] - x[0]).num_days()).collect() }

/// `sues` : les matières qui ont déjà un contrôle annoncé (rien à deviner avant).
pub fn prevoir(auj: NaiveDate, notes: &[Note], cours: &[Cours], contenus: &[Contenu], sues: &[String]) -> Vec<Prevision> {
    let mut par: BTreeMap<&str, Vec<&Note>> = BTreeMap::new();
    for n in notes { par.entry(&n.matiere).or_default().push(n); }
    let mut l: Vec<Prevision> = par.into_iter().filter(|(m, _)| !sues.iter().any(|s| s == m)).filter_map(|(m, n)| {
        let d = dates(&n);
        if d.len() < MINIMUM { return None; }
        let e = ecarts(&d);
        let depuis = (auj - *d.last()?).num_days().max(0);
        let mut c = chances(&e, depuis);
        let mut tries = e.clone(); tries.sort();
        let mut raisons = vec![format!("une note tous les {} jours, la dernière il y a {depuis} jours", tries[tries.len() / 2])];
        let recents: Vec<&Contenu> = contenus.iter().filter(|k| k.matiere == m && jour(&k.jour).is_some_and(|j| j <= auj && (auj - j).num_days() <= 7)).collect();
        let plus = |c: &mut [f32; 3], k: f32| { // multiplie la cote des deux premières semaines
            let (avant, reste) = (c[0] + c[1], 1.0 - c[0] - c[1]);
            let cote = avant / reste.max(0.01) * k; let apres = cote / (1.0 + cote);
            c[0] *= apres / avant; c[1] *= apres / avant; c[2] *= (1.0 - apres) / reste.max(0.01);
        };
        if recents.iter().any(|k| fin_de_chapitre(&k.titre) || fin_de_chapitre(&k.texte)) { plus(&mut c, 2.0); raisons.push("un chapitre vient de finir".into()); }
        if recents.iter().any(|k| annonce(&k.titre) || annonce(&k.texte)) { plus(&mut c, 5.0); raisons.push("le cours parle d'un contrôle".into()); }
        // Répartie sur les jours où il y a cours.
        let quand: BTreeSet<u32> = cours.iter().filter(|k| k.matiere == m).filter_map(|k| Some(jour(&k.debut)?.weekday().num_days_from_monday())).collect();
        let mut jours = vec![];
        for (k, p) in c.iter().enumerate() {
            let s: Vec<NaiveDate> = (1..=7).map(|x| auj + Days::new(7 * k as u64 + x)).filter(|j| { let w = j.weekday().num_days_from_monday(); if quand.is_empty() { w < 5 } else { quand.contains(&w) } }).collect();
            for j in &s { jours.push((*j, p / s.len() as f32)); }
        }
        // Rejouer le passé : à chaque note, la semaine annoncée une semaine avant était-elle la bonne ?
        let mut justesse = (0, 0);
        for i in MINIMUM..d.len() {
            let c = chances(&ecarts(&d[..i]), 0);
            let vrai = ((d[i] - d[i - 1]).num_days() - 1) / 7;
            let mieux = (0..c.len()).max_by(|a, b| c[*a].total_cmp(&c[*b])).unwrap_or(0) as i64;
            justesse.1 += 1;
            if vrai == mieux || (vrai >= SEMAINES && c.iter().sum::<f32>() < 0.5) { justesse.0 += 1; }
        }
        Some(Prevision { matiere: m.into(), total: jours.iter().map(|x| x.1).sum(), jours, raisons, justesse })
    }).collect();
    l.sort_by(|a, b| b.total.total_cmp(&a.total));
    l
}

#[cfg(test)]
mod tests {
    use super::*;
    fn j(n: u64) -> NaiveDate { NaiveDate::from_ymd_opt(2027, 1, 4).unwrap() + Days::new(n) }
    fn n(d: u64) -> Note { Note { matiere: "Poterie".into(), jour: j(d).to_string(), note: "12".into(), sur: "20".into(), ..Default::default() } }

    #[test]
    fn le_rythme_puis_les_indices() {
        let notes: Vec<Note> = [0, 14, 28, 42, 56, 70].map(n).into();
        let cours = [Cours { matiere: "Poterie".into(), debut: format!("{}T10:00:00", j(1)), ..Default::default() }]; // le mardi
        let p = prevoir(j(71), &notes, &cours, &[], &[]).remove(0);
        assert!(p.jours.iter().all(|x| x.0.weekday() == chrono::Weekday::Tue) && p.jours.len() == 3);
        assert!(p.jours[1].1 > 2.0 * p.jours[0].1 && p.total < 1.0, "{p:?}");
        assert_eq!(p.justesse, (2, 2));
        let k = |t: &str| [Contenu { matiere: "Poterie".into(), jour: j(70).to_string(), texte: t.into(), ..Default::default() }];
        let deux = |p: &Prevision| p.jours[0].1 + p.jours[1].1;
        let (fin, dit) = (prevoir(j(71), &notes, &cours, &k("Fin du chapitre sur l'émail."), &[]).remove(0), prevoir(j(71), &notes, &cours, &k("Contrôle à préparer."), &[]).remove(0));
        assert!(deux(&dit) > deux(&fin) && deux(&fin) > deux(&p) && dit.total <= 1.0);
        assert!(!annonce("Correction du contrôle"));
    }
    #[test]
    fn rien_sans_assez_de_notes_ni_si_c_est_deja_su() {
        assert!(prevoir(j(40), &[0, 10, 20].map(n), &[], &[], &[]).is_empty());
        assert!(prevoir(j(40), &[0, 10, 20, 30].map(n), &[], &[], &["Poterie".into()]).is_empty());
    }
}
