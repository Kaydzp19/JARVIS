//! Les routines : une demande réussie 3 fois, toujours avec les mêmes gestes, devient proposable.
//! Acceptée par Kayd, la même phrase refait ces gestes par du code, sans IA. Les 4 verrous s'appliquent comme d'habitude.

use crate::sensible::simplifier;
use crate::Panne;
use mains::{Action, Mains};
use serde::{Deserialize, Serialize};
use std::sync::Mutex;

pub const ASSEZ: u32 = 3;
const GARDEES: usize = 200;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum Sort { Observee, Proposee, Active, Refusee }

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Routine {
    /// La phrase telle que Kayd l'a écrite la première fois.
    pub phrase: String,
    pub gestes: Vec<Action>,
    pub reussites: u32,
    pub sort: Sort,
}

static VERROU: Mutex<()> = Mutex::new(());
fn fichier(m: &Mains) -> std::path::PathBuf { m.dossiers().racine.join("routines.json") }
pub fn toutes(m: &Mains) -> Vec<Routine> { mains::lire_json(&fichier(m)).unwrap_or_default() }

/// Deux demandes sont la même si seuls la casse, les accents, les espaces et la ponctuation finale changent.
fn cle(t: &str) -> String {
    simplifier(t).split_whitespace().collect::<Vec<_>>().join(" ").trim_end_matches(['.', '!', '?', ' ']).trim_end_matches(" s'il te plait").to_string()
}
/// Ces gestes peuvent-ils se refaire à l'identique ? Jamais une suppression, un déplacement ni un renommage : le fichier n'y est plus.
fn rejouable(l: &[Action]) -> bool {
    !l.is_empty() && l.iter().all(|a| matches!(a, Action::OuvrirFichier { .. } | Action::OuvrirSite { .. } | Action::OuvrirApplication { .. } | Action::CreerDossier { .. } | Action::Copier { .. }))
}

/// Une demande a réussi avec ces gestes.
pub fn noter(m: &Mains, phrase: &str, gestes: &[Action]) -> Result<(), Panne> {
    if !rejouable(gestes) || phrase.chars().count() > 200 { return Ok(()); }
    changer(m, |l| {
        match l.iter_mut().find(|r| cle(&r.phrase) == cle(phrase)) {
            Some(r) if r.sort == Sort::Refusee || r.sort == Sort::Active => {}
            Some(r) if r.gestes == gestes => { r.reussites += 1; if r.reussites >= ASSEZ { r.sort = Sort::Proposee; } }
            // Mêmes mots, autres gestes : ce n'est pas une habitude, on recompte.
            Some(r) => { r.gestes = gestes.to_vec(); r.reussites = 1; r.sort = Sort::Observee; }
            None => l.push(Routine { phrase: phrase.trim().into(), gestes: gestes.to_vec(), reussites: 1, sort: Sort::Observee }),
        }
        while l.len() > GARDEES { let i = l.iter().position(|r| r.sort == Sort::Observee).unwrap_or(0); l.remove(i); }
        Ok(())
    })
}
/// Kayd accepte, refuse, ou oublie une routine (`None`).
pub fn trancher(m: &Mains, phrase: &str, oui: Option<bool>) -> Result<(), Panne> {
    changer(m, |l| {
        let i = l.iter().position(|r| r.phrase == phrase).ok_or(Panne::de("Cette routine n'existe plus."))?;
        match oui {
            // Seulement ce qui a déjà réussi trois fois.
            Some(true) if l[i].reussites >= ASSEZ => l[i].sort = Sort::Active,
            Some(true) => return Err(Panne::de("Cette routine n'a pas encore réussi 3 fois.")),
            Some(false) => l[i].sort = Sort::Refusee,
            None => { l.remove(i); }
        }
        Ok(())
    })
}
/// La routine active pour cette phrase.
pub fn pour(m: &Mains, phrase: &str) -> Option<Routine> {
    toutes(m).into_iter().find(|r| r.sort == Sort::Active && rejouable(&r.gestes) && cle(&r.phrase) == cle(phrase))
}
fn changer(m: &Mains, f: impl FnOnce(&mut Vec<Routine>) -> Result<(), Panne>) -> Result<(), Panne> {
    let _g = VERROU.lock().unwrap_or_else(|p| p.into_inner());
    let mut l = toutes(m);
    f(&mut l)?;
    mains::ecrire_json(&fichier(m), &l).map_err(|e| Panne(e.0))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn trois_fois_pareil_puis_l_accord() {
        let d = tempfile::tempdir().unwrap();
        let m = Mains::ouvrir(mains::Dossiers { racine: d.path().into() });
        let a = |n: &str| vec![Action::OuvrirApplication { nom: n.into() }];
        for _ in 0..2 { noter(&m, "Ouvre ma musique", &a("Lecteur")).unwrap(); }
        noter(&m, "ouvre  ma musique !", &a("Autre")).unwrap();
        assert_eq!(toutes(&m)[0].reussites, 1, "d'autres gestes : on recompte");
        noter(&m, "ouvre ma musique", &a("Autre")).unwrap();
        assert!(trancher(&m, "Ouvre ma musique", Some(true)).is_err());
        noter(&m, "Ouvre ma musique.", &a("Autre")).unwrap();
        assert_eq!(toutes(&m)[0].sort, Sort::Proposee);
        assert!(pour(&m, "ouvre ma musique").is_none(), "rien sans l'accord de Kayd");
        trancher(&m, "Ouvre ma musique", Some(true)).unwrap();
        assert_eq!(pour(&m, "OUVRE ma musique").unwrap().gestes, a("Autre"));
        assert!(pour(&m, "ouvre ma musique et supprime tout").is_none());
        trancher(&m, "Ouvre ma musique", Some(false)).unwrap();
        noter(&m, "ouvre ma musique", &a("Autre")).unwrap();
        assert!(pour(&m, "ouvre ma musique").is_none() && toutes(&m)[0].sort == Sort::Refusee, "un refus est retenu");
        noter(&m, "range ça", &[Action::Corbeille { chemin: "x".into() }]).unwrap();
        assert_eq!(toutes(&m).len(), 1, "une suppression n'est jamais une routine");
    }
}
