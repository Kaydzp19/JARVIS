//! Les projets : chacun est un coffre scellé. Un lien écrit entre deux projets est ignoré par JARVIS.
//! Les notes hors projet sont libres : tous les projets peuvent les lire.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Projet {
    pub nom: String,
    /// Dossier dans le coffre, sans « / » à la fin.
    pub dossier: String,
}

/// Le projet d'une note : un dossier déclaré par Kayd, ou un sous-dossier de « Projets ».
pub fn projet_de(chemin: &str, declares: &[Projet]) -> Option<String> {
    let c = chemin.to_lowercase();
    if let Some(p) = declares.iter().filter(|p| c.starts_with(&format!("{}/", p.dossier.to_lowercase()))).max_by_key(|p| p.dossier.len()) { return Some(p.nom.clone()); }
    let mut m = chemin.split('/');
    let (tete, nom, reste) = (m.next()?, m.next()?, m.next());
    (["projets", "projects"].contains(&tete.to_lowercase().as_str()) && reste.is_some()).then(|| nom.to_string())
}

/// Ce qu'on a le droit de lire.
#[derive(Debug, Clone, PartialEq)]
pub enum Portee {
    /// Tout : la recherche écrite par Kayd dans ses propres notes, jamais une IA.
    Tout,
    /// Un agent de projet : son projet et les notes libres.
    Projet(String),
    /// Les notes libres seulement.
    Libre,
}
impl Portee {
    pub fn permet(&self, projet: Option<&str>) -> bool {
        match (self, projet) { (Portee::Tout, _) | (_, None) => true, (Portee::Projet(p), Some(q)) => p == q, (Portee::Libre, Some(_)) => false }
    }
}
/// Deux notes peuvent-elles être reliées ?
pub fn reliables(a: Option<&str>, b: Option<&str>) -> bool {
    a.is_none() || b.is_none() || a == b
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn scelles() {
        let d = [Projet { nom: "Jeu".into(), dossier: "Jeu".into() }];
        assert_eq!(projet_de("jeu/Règles.md", &d).as_deref(), Some("Jeu"));
        assert_eq!(projet_de("Projets/Aurore/a.md", &d).as_deref(), Some("Aurore"));
        for c in ["Jeux/a.md", "Projets/a.md", "a.md"] { assert_eq!(projet_de(c, &d), None, "{c}"); }
        assert!(reliables(None, Some("Jeu")) && !reliables(Some("Aurore"), Some("Jeu")));
        let p = Portee::Projet("Jeu".into());
        assert!(p.permet(None) && p.permet(Some("Jeu")) && !p.permet(Some("Aurore")) && !Portee::Libre.permet(Some("Jeu")));
    }
}
