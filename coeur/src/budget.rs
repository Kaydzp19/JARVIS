//! La part du forfait Claude réservée à JARVIS, estimée par comptage, et les coupures.

use crate::Reglages;
use chrono::{DateTime, Duration, Local};
use mains::Refus;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::Mutex;

/// Ce que dit Claude Code après chaque réponse.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct Forfait {
    /// Part du forfait déjà utilisée au total, de 0 à 100.
    pub cinq_heures: Option<f64>,
    pub semaine: Option<f64>,
    /// Des crédits payants sont-ils en cours d'utilisation ?
    pub credits_payants: bool,
    /// Le forfait est-il épuisé, et jusqu'à quand (secondes Unix) ?
    pub epuise_jusqua: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Usage {
    t: DateTime<Local>,
    cout: f64,
}

#[derive(Debug, Default, Serialize, Deserialize)]
#[serde(default)]
struct Compte {
    usages: Vec<Usage>,
    forfait: Forfait,
    forfait_vu: Option<DateTime<Local>>,
    /// Coupé après une trace de crédits payants : seul Kayd peut rouvrir.
    coupe: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct Bilan {
    /// Part consommée du budget de JARVIS cette semaine, en % (100 = budget fini).
    pub pourcent: f64,
    /// 0, 50, 80 ou 100.
    pub palier: u8,
    pub appels: usize,
    pub forfait: Forfait,
    pub coupe: bool,
}

pub struct Budget {
    fichier: PathBuf,
    compte: Mutex<Compte>,
}

impl Budget {
    pub fn ouvrir(fichier: PathBuf) -> Self {
        let compte = mains::lire_json(&fichier).unwrap_or_default();
        Budget { fichier, compte: Mutex::new(compte) }
    }
    pub fn bilan(&self, r: &Reglages) -> Bilan {
        let c = self.compte.lock().unwrap_or_else(|p| p.into_inner());
        let depuis = Local::now() - Duration::days(7);
        let recents: Vec<_> = c.usages.iter().filter(|u| u.t >= depuis).collect();
        let budget = r.semaine_estimee * r.part_forfait / 100.0;
        let total: f64 = recents.iter().map(|u| u.cout).sum();
        let pourcent = if budget > 0.0 { total / budget * 100.0 } else { 100.0 };
        let palier = if pourcent >= 100.0 { 100 } else if pourcent >= 80.0 { 80 } else if pourcent >= 50.0 { 50 } else { 0 };
        Bilan { pourcent, palier, appels: recents.len(), forfait: c.forfait.clone(), coupe: c.coupe }
    }
    /// Peut-on appeler Claude ? `demande_par_kayd` : il l'a demandé pour ce message.
    /// 50 % : alerte. 80 % : plus d'escalade automatique. 100 % : plus rien.
    pub fn autorise(&self, r: &Reglages, demande_par_kayd: bool) -> Result<(), String> {
        let b = self.bilan(r);
        if b.coupe {
            return Err("Claude est coupé : des crédits payants semblaient utilisés. Vérifie ton compte, puis réactive-le.".into());
        }
        if b.palier >= 100 {
            return Err("La part de forfait de JARVIS est finie pour cette semaine.".into());
        }
        if b.palier >= 80 && !demande_par_kayd {
            return Err("80 % de la part de forfait est utilisée : Claude n'est plus appelé tout seul.".into());
        }
        if b.forfait.epuise_jusqua.is_some_and(|t| t > Local::now().timestamp()) {
            return Err("Ton forfait Claude est épuisé pour le moment.".into());
        }
        // Le dernier relevé du forfait entier ne vaut que tant que sa fenêtre n'a pas tourné.
        let age = self.compte.lock().unwrap_or_else(|p| p.into_inner()).forfait_vu.map(|v| Local::now() - v);
        let depasse = |p: Option<f64>, h: i64| p.is_some_and(|p| p >= r.reserve_kayd) && age.is_some_and(|a| a < Duration::hours(h));
        if depasse(b.forfait.cinq_heures, 1) || depasse(b.forfait.semaine, 12) {
            return Err("Ton forfait est presque plein : JARVIS te laisse le reste.".into());
        }
        Ok(())
    }
    pub fn compter(&self, cout: f64, f: Option<Forfait>) -> Result<(), Refus> {
        let mut c = self.compte.lock().unwrap_or_else(|p| p.into_inner());
        let t = Local::now();
        // Un coût absent ou absurde compte quand même : jamais gratuit par erreur.
        c.usages.push(Usage { t, cout: if cout.is_finite() && cout > 0.0 { cout } else { 0.02 } });
        c.usages.retain(|u| u.t >= t - Duration::days(40));
        if let Some(f) = f {
            c.coupe |= f.credits_payants;
            c.forfait = f;
            c.forfait_vu = Some(t);
        }
        mains::ecrire_json(&self.fichier, &*c)
    }
    pub fn rouvrir(&self) -> Result<(), Refus> {
        let mut c = self.compte.lock().unwrap_or_else(|p| p.into_inner());
        c.coupe = false;
        c.forfait.credits_payants = false;
        mains::ecrire_json(&self.fichier, &*c)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn banc() -> (tempfile::TempDir, Budget, Reglages) {
        let d = tempfile::tempdir().unwrap();
        let b = Budget::ouvrir(d.path().join("b.json"));
        (d, b, Reglages { semaine_estimee: 10.0, part_forfait: 10.0, ..Reglages::default() }) // budget : 1
    }
    #[test]
    fn paliers() {
        let (d, b, r) = banc();
        for (cout, palier, auto, kayd) in [(0.4, 0, true, true), (0.15, 50, true, true), (0.3, 80, false, true), (0.2, 100, false, false)] {
            b.compter(cout, None).unwrap();
            assert_eq!((b.bilan(&r).palier, b.autorise(&r, false).is_ok(), b.autorise(&r, true).is_ok()), (palier, auto, kayd));
        }
        assert_eq!(Budget::ouvrir(d.path().join("b.json")).bilan(&r).palier, 100, "le compte survit à un redémarrage");
    }
    #[test]
    fn jamais_de_credits_payants() {
        let (_d, b, r) = banc();
        b.compter(0.01, Some(Forfait { credits_payants: true, ..Forfait::default() })).unwrap();
        b.compter(0.01, Some(Forfait::default())).unwrap();
        assert!(b.autorise(&r, true).is_err(), "reste coupé tant que Kayd n'a pas rouvert");
        b.rouvrir().unwrap();
        assert!(b.autorise(&r, true).is_ok());
    }
    #[test]
    fn laisse_le_forfait_a_kayd() {
        let (_d, b, r) = banc();
        b.compter(0.01, Some(Forfait { semaine: Some(90.0), ..Forfait::default() })).unwrap();
        assert!(b.autorise(&r, true).is_err());
    }
    #[test]
    fn part_a_zero() {
        let (_d, b, mut r) = banc();
        r.part_forfait = 0.0;
        assert!(b.autorise(&r, true).is_err());
    }
}
