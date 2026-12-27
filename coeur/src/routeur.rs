//! Ce que le routeur retient : le genre d'une demande, les échecs passés, les réponses déjà données.

use mains::Refus;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, VecDeque};
use std::hash::{Hash, Hasher};
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Hash, PartialOrd, Ord)]
#[serde(rename_all = "snake_case")]
pub enum Moteur {
    Local,
    Claude,
    /// Une autre IA en ligne.
    EnLigne,
}

/// Le genre de demande, reconnu par du code.
pub fn categorie(message: &str) -> &'static str {
    let t = crate::sensible::simplifier(message);
    let a = |l: &[&str]| l.iter().any(|m| t.split(|c: char| !c.is_alphanumeric()).any(|x| x == *m));
    if a(&["cree", "creer", "deplace", "copie", "renomme", "supprime", "ouvre", "corbeille", "range"]) { "action" }
    else if a(&["code", "programme", "script", "bug", "fonction", "python", "rust", "javascript", "html"]) { "code" }
    else if a(&["ecris", "redige", "reformule", "corrige", "traduis", "resume", "ameliore"]) { "redaction" }
    else if a(&["calcule", "combien", "calcul", "pourcentage"]) { "calcul" }
    else if t.len() > 600 { "long" }
    else { "question" }
}

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize)]
struct Bilan {
    reussites: u32,
    echecs: u32,
}

/// Ce que le routeur a appris, sans aucun texte : des compteurs par genre et par moteur.
pub struct Apprentissage {
    fichier: PathBuf,
    bilans: Mutex<BTreeMap<String, Bilan>>,
}

impl Apprentissage {
    pub fn ouvrir(fichier: PathBuf) -> Self {
        Apprentissage { bilans: Mutex::new(mains::lire_json(&fichier).unwrap_or_default()), fichier }
    }
    pub fn noter(&self, categorie: &str, m: Moteur, reussi: bool) -> Result<(), Refus> {
        let mut l = self.bilans.lock().unwrap_or_else(|p| p.into_inner());
        let b = l.entry(format!("{categorie}/{m:?}").to_lowercase()).or_default();
        if reussi { b.reussites += 1 } else { b.echecs += 1 }
        // On oublie doucement : l'avis récent compte plus.
        if b.reussites + b.echecs > 40 { b.reussites /= 2; b.echecs /= 2; }
        mains::ecrire_json(&self.fichier, &*l)
    }
    /// L'IA locale échoue-t-elle le plus souvent sur ce genre de demande ?
    pub fn local_insuffisant(&self, categorie: &str) -> bool {
        self.bilans.lock().unwrap_or_else(|p| p.into_inner()).get(&format!("{categorie}/local"))
            .is_some_and(|b| b.reussites + b.echecs >= 5 && b.echecs > b.reussites)
    }
}

/// Les réponses récentes, en mémoire seulement (rien sur le disque), pendant une heure.
#[derive(Default)]
pub struct Cache(Mutex<VecDeque<(u64, Instant, String, String)>>);

impl Cache {
    pub fn cle(v: &impl Hash) -> u64 {
        let mut h = std::collections::hash_map::DefaultHasher::new();
        v.hash(&mut h);
        h.finish()
    }
    pub fn lire(&self, cle: u64) -> Option<(String, String)> {
        let mut l = self.0.lock().unwrap_or_else(|p| p.into_inner());
        l.retain(|x| x.1.elapsed() < Duration::from_secs(3600));
        l.iter().find(|x| x.0 == cle).map(|x| (x.2.clone(), x.3.clone()))
    }
    pub fn garder(&self, cle: u64, modele: &str, texte: &str) {
        let mut l = self.0.lock().unwrap_or_else(|p| p.into_inner());
        l.retain(|x| x.0 != cle);
        l.push_back((cle, Instant::now(), modele.into(), texte.into()));
        if l.len() > 50 { l.pop_front(); }
    }
    pub fn vider(&self) {
        self.0.lock().unwrap_or_else(|p| p.into_inner()).clear();
    }
    pub fn oublier(&self, cle: u64) {
        self.0.lock().unwrap_or_else(|p| p.into_inner()).retain(|x| x.0 != cle);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn apprend_des_echecs() {
        let d = tempfile::tempdir().unwrap();
        let a = Apprentissage::ouvrir(d.path().join("a.json"));
        for _ in 0..4 { a.noter("code", Moteur::Local, false).unwrap(); }
        assert!(!a.local_insuffisant("code"), "trop tôt pour conclure");
        a.noter("code", Moteur::Local, false).unwrap();
        assert!(a.local_insuffisant("code") && !a.local_insuffisant("question"));
        assert!(Apprentissage::ouvrir(d.path().join("a.json")).local_insuffisant("code"));
        for _ in 0..6 { a.noter("code", Moteur::Local, true).unwrap(); }
        assert!(!a.local_insuffisant("code"));
    }
    #[test]
    fn categories() {
        for (m, c) in [("Crée un dossier Photos", "action"), ("traduis ça", "redaction"), ("Combien font 3 fois 4 ?", "calcul"), ("Qui était Ada Lovelace ?", "question"), ("un bug en python", "code")] {
            assert_eq!(categorie(m), c, "{m}");
        }
    }
}
