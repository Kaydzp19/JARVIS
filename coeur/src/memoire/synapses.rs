//! Les synapses : la force de chaque lien. Elle monte quand on s'en sert, et baisse chaque nuit.
//! Ce fichier n'est pas reconstructible : il est sauvegardé avec les données de JARVIS.

use chrono::{Local, NaiveDate};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::Mutex;

pub const DEPART: f32 = 0.1;
const USAGE: f32 = 0.10;
const NUIT: f32 = 0.98;
const PLAFOND: f32 = 1.0;
/// En dessous, le lien est archivé : il existe encore dans la note, mais ne guide plus la recherche.
pub const ARCHIVE: f32 = 0.05;

#[derive(Debug, Default, Clone, Serialize, Deserialize)]
struct Etat {
    /// « note a|note b » → force.
    poids: BTreeMap<String, f32>,
    derniere_nuit: Option<NaiveDate>,
}

pub struct Synapses {
    fichier: PathBuf,
    etat: Mutex<Etat>,
}

fn cle(a: &str, b: &str) -> String {
    let (a, b) = (a.to_lowercase(), b.to_lowercase());
    if a < b { format!("{a}|{b}") } else { format!("{b}|{a}") }
}

impl Synapses {
    pub fn ouvrir(fichier: PathBuf) -> Self {
        Synapses { etat: Mutex::new(mains::lire_json(&fichier).unwrap_or_default()), fichier }
    }
    fn changer<T>(&self, f: impl FnOnce(&mut Etat) -> T) -> T {
        let mut e = self.etat.lock().unwrap_or_else(|p| p.into_inner());
        let r = f(&mut e);
        let _ = mains::ecrire_json(&self.fichier, &*e);
        r
    }
    pub fn poids(&self, a: &str, b: &str) -> f32 {
        self.etat.lock().unwrap_or_else(|p| p.into_inner()).poids.get(&cle(a, b)).copied().unwrap_or(DEPART)
    }
    /// Accorde la liste avec les liens qui existent : les nouveaux partent à 0,1, les disparus sont retirés.
    pub fn accorder(&self, liens: &[(String, String)]) {
        let voulus: std::collections::BTreeSet<String> = liens.iter().map(|(a, b)| cle(a, b)).collect();
        let pareil = { let e = self.etat.lock().unwrap_or_else(|p| p.into_inner()); e.poids.len() == voulus.len() && voulus.iter().all(|c| e.poids.contains_key(c)) };
        if pareil { return; }
        self.changer(|e| {
            e.poids.retain(|c, _| voulus.contains(c));
            for c in voulus { e.poids.entry(c).or_insert(DEPART); }
        });
    }
    /// Une note a changé de nom : ses synapses la suivent.
    pub fn renommer(&self, avant: &str, apres: &str) {
        self.changer(|e| {
            let vieux: Vec<(String, f32)> = e.poids.iter().filter(|(c, _)| c.split('|').any(|x| x == avant.to_lowercase())).map(|(c, p)| (c.clone(), *p)).collect();
            for (c, p) in vieux {
                e.poids.remove(&c);
                let (a, b) = c.split_once('|').unwrap_or((&c, ""));
                let autre = if a == avant.to_lowercase() { b } else { a };
                e.poids.insert(cle(apres, autre), p);
            }
        });
    }
    /// Ces notes ont servi ensemble : les liens qui les unissent se renforcent.
    pub fn renforcer(&self, notes: &[String]) -> usize {
        self.changer(|e| {
            let mut n = 0;
            for (i, a) in notes.iter().enumerate() {
                for b in &notes[i + 1..] {
                    if let Some(p) = e.poids.get_mut(&cle(a, b)) { *p = (*p + USAGE).min(PLAFOND); n += 1; }
                }
            }
            n
        })
    }
    /// -2 % par nuit. Les nuits manquées (PC éteint) sont rattrapées. Renvoie le nombre de nuits comptées.
    pub fn nuit(&self, aujourd_hui: NaiveDate) -> u32 {
        self.changer(|e| {
            let n = e.derniere_nuit.map_or(1, |d| (aujourd_hui - d).num_days().clamp(0, 365) as u32);
            e.derniere_nuit = Some(e.derniere_nuit.map_or(aujourd_hui, |d| d.max(aujourd_hui)));
            for p in e.poids.values_mut() { *p *= NUIT.powi(n as i32); }
            n
        })
    }
    pub fn nuit_faite(&self) -> bool {
        self.etat.lock().unwrap_or_else(|p| p.into_inner()).derniere_nuit == Some(Local::now().date_naive())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn s() -> (tempfile::TempDir, Synapses) {
        let d = tempfile::tempdir().unwrap();
        let s = Synapses::ouvrir(d.path().join("s.json"));
        s.accorder(&[("A.md".into(), "B.md".into()), ("B.md".into(), "C.md".into())]);
        (d, s)
    }
    #[test]
    fn usage_nuit_et_plafond() {
        let (d, s) = s();
        assert_eq!(s.poids("b.md", "A.md"), 0.1);
        assert_eq!(s.renforcer(&["A.md".into(), "B.md".into(), "Z.md".into()]), 1);
        assert!((s.poids("A.md", "B.md") - 0.2).abs() < 1e-6);
        for _ in 0..20 { s.renforcer(&["A.md".into(), "B.md".into()]); }
        assert_eq!(s.poids("A.md", "B.md"), 1.0);
        let j = |n| NaiveDate::from_ymd_opt(2026, 1, 1).unwrap() + chrono::Days::new(n);
        assert_eq!((s.nuit(j(0)), s.nuit(j(0)), s.nuit(j(3))), (1, 0, 3));
        assert!((s.poids("A.md", "B.md") - 0.98f32.powi(4)).abs() < 1e-5);
        // Un lien jamais utilisé passe sous 0,05 après 35 nuits.
        assert_eq!(s.nuit(j(33)), 30);
        assert!(s.poids("B.md", "C.md") > ARCHIVE);
        s.nuit(j(34));
        assert!(s.poids("B.md", "C.md") < ARCHIVE);
        // Tout est relu après une fermeture.
        let r = Synapses::ouvrir(d.path().join("s.json"));
        assert_eq!(r.poids("B.md", "C.md"), s.poids("B.md", "C.md"));
    }
    #[test]
    fn suit_les_noms_et_les_liens() {
        let (_d, s) = s();
        s.renforcer(&["A.md".into(), "B.md".into()]);
        s.renommer("B.md", "Projets/B.md");
        assert!((s.poids("A.md", "Projets/B.md") - 0.2).abs() < 1e-6);
        s.accorder(&[("A.md".into(), "Projets/B.md".into())]);
        assert!((s.poids("A.md", "Projets/B.md") - 0.2).abs() < 1e-6);
        assert_eq!(s.renforcer(&["Projets/B.md".into(), "C.md".into()]), 0);
    }
}
