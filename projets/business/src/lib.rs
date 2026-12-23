//! La structure des business, ÉTEINTE. Kayd n'a pas encore choisi les siens, et il faut vérifier que son abonnement Grok
//! permet l'usage automatique. Tant que `GROK_VERIFIE` est faux, aucun agent ne travaille : c'est écrit dans le code.

use chrono::{DateTime, Local};
use coeur::Panne;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

pub const GROK_VERIFIE: bool = false;
pub const ETEINT: &str = "Éteint : il faut d'abord vérifier que ton abonnement Grok permet l'usage automatique.";
const MANIFESTE: &str = include_str!("../manifeste.json");

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Poste { Veille, Publication, Analyse, Support }
pub const EQUIPE: [(Poste, &str, &str); 4] = [
    (Poste::Veille, "Veille", "Suit le sujet du business et signale ce qui change."),
    (Poste::Publication, "Publication", "Prépare des messages à publier. Ne publie jamais seul."),
    (Poste::Analyse, "Analyse", "Compte ce qui marche et ce qui ne marche pas."),
    (Poste::Support, "Support", "Prépare des réponses aux clients. N'envoie jamais seul."),
];

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Sort { Attend, Accepte, Refuse }
/// Quelque chose qui voudrait sortir : rien ne part sans l'accord de Kayd, donné pour un lot qu'il a sous les yeux.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Envoi { pub id: u64, pub poste: Poste, pub vers: String, pub texte: String, pub quand: DateTime<Local>, pub sort: Sort }
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Business { pub id: u64, pub nom: String, pub but: String, pub cree: DateTime<Local> }
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
struct Donnees { prochain: u64, liste: Vec<Business> }

#[derive(Debug, Deserialize)]
#[serde(tag = "quoi", rename_all = "snake_case")]
pub enum Ordre {
    Creer { nom: String, but: String },
    Contexte { id: u64, texte: String },
    /// Les envois d'un lot, nommés un par un : un envoi arrivé entre-temps n'est pas accepté avec les autres.
    Lot { id: u64, envois: Vec<u64>, oui: bool },
}

pub struct Affaires { dossier: PathBuf, donnees: Mutex<Donnees> }

impl Affaires {
    pub fn ouvrir(racine: &Path) -> Self { let dossier = racine.join("business"); Affaires { donnees: Mutex::new(mains::lire_json(&dossier.join("business.json")).unwrap_or_default()), dossier } }
    pub fn manifeste() -> Value { serde_json::from_str(MANIFESTE).unwrap_or_default() }
    /// Un dossier par business, nommé par son numéro : aucun nom ne peut mener ailleurs.
    fn chez(&self, id: u64) -> Result<PathBuf, Panne> {
        self.donnees.lock().unwrap_or_else(|p| p.into_inner()).liste.iter().any(|b| b.id == id).then(|| self.dossier.join(id.to_string())).ok_or(Panne::de("Business introuvable."))
    }
    fn garder<T: Serialize>(&self, f: &Path, x: &T) -> Result<(), Panne> { if let Some(d) = f.parent() { std::fs::create_dir_all(d).map_err(|e| Panne::de(e.to_string()))?; } mains::ecrire_json(f, x).map_err(|e| Panne(e.0)) }
    /// Tout ce qu'un agent de ce business pourrait savoir. Il n'existe aucune fonction qui en réunisse deux.
    pub fn contexte(&self, id: u64) -> Result<String, Panne> { Ok(std::fs::read_to_string(self.chez(id)?.join("contexte.md")).unwrap_or_default()) }
    pub fn envois(&self, id: u64) -> Result<Vec<Envoi>, Panne> { Ok(mains::lire_json(&self.chez(id)?.join("envois.json")).unwrap_or_default()) }
    /// Un brouillon entre dans la file. Refusé tant que la structure est éteinte.
    pub fn proposer(&self, id: u64, poste: Poste, vers: &str, texte: &str) -> Result<u64, Panne> { if !GROK_VERIFIE { return Err(Panne::de(ETEINT)); } self.ranger(id, poste, vers, texte) }
    fn ranger(&self, id: u64, poste: Poste, vers: &str, texte: &str) -> Result<u64, Panne> {
        let mut l = self.envois(id)?;
        let n = l.last().map_or(1, |e| e.id + 1);
        l.push(Envoi { id: n, poste, vers: vers.chars().take(200).collect(), texte: texte.chars().take(5000).collect(), quand: Local::now(), sort: Sort::Attend });
        self.garder(&self.chez(id)?.join("envois.json"), &l)?;
        Ok(n)
    }

    pub fn ordre(&self, o: Ordre) -> Result<(), Panne> {
        match o {
            Ordre::Creer { nom, but } => {
                let (nom, but) = (nom.trim().chars().take(60).collect::<String>(), but.trim().chars().take(400).collect::<String>());
                if nom.is_empty() { return Err(Panne::de("Donne-lui un nom.")); }
                let mut g = self.donnees.lock().unwrap_or_else(|p| p.into_inner());
                let mut d = g.clone();
                if d.liste.iter().any(|b| b.nom.eq_ignore_ascii_case(&nom)) { return Err(Panne::de("Ce nom existe déjà.")); }
                d.prochain += 1;
                d.liste.push(Business { id: d.prochain, nom, but, cree: Local::now() });
                self.garder(&self.dossier.join("business.json"), &d)?;
                *g = d;
                Ok(())
            }
            Ordre::Contexte { id, texte } => {
                if texte.chars().count() > 20_000 { return Err(Panne::de("20 000 caractères au plus.")); }
                let d = self.chez(id)?;
                std::fs::create_dir_all(&d).and_then(|_| std::fs::write(d.join("contexte.md.part"), texte)).and_then(|_| std::fs::rename(d.join("contexte.md.part"), d.join("contexte.md"))).map_err(|e| Panne::de(e.to_string()))
            }
            Ordre::Lot { id, envois, oui } => {
                let mut l = self.envois(id)?;
                if envois.is_empty() || !envois.iter().all(|n| l.iter().any(|e| e.id == *n && e.sort == Sort::Attend)) { return Err(Panne::de("Ce lot a changé : relis-le.")); }
                for e in l.iter_mut().filter(|e| envois.contains(&e.id)) { e.sort = if oui { Sort::Accepte } else { Sort::Refuse }; }
                self.garder(&self.chez(id)?.join("envois.json"), &l)
            }
        }
    }
    pub fn vue(&self) -> Value {
        let l = self.donnees.lock().unwrap_or_else(|p| p.into_inner()).liste.clone();
        json!({ "allume": GROK_VERIFIE, "pourquoi": ETEINT, "equipe": EQUIPE.iter().map(|(p, n, r)| json!({ "poste": p, "nom": n, "role": r })).collect::<Vec<_>>(),
            "liste": l.iter().map(|b| json!({ "id": b.id, "nom": b.nom, "but": b.but, "contexte": self.contexte(b.id).unwrap_or_default(), "envois": self.envois(b.id).unwrap_or_default().into_iter().filter(|e| e.sort == Sort::Attend).collect::<Vec<_>>() })).collect::<Vec<_>>() })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn deux() -> (tempfile::TempDir, Affaires) {
        let d = tempfile::tempdir().unwrap();
        let a = Affaires::ouvrir(d.path());
        for n in ["Un", "Deux"] { a.ordre(Ordre::Creer { nom: n.into(), but: "Essai".into() }).unwrap(); }
        (d, a)
    }
    #[test]
    fn eteint_et_vide() {
        let d = tempfile::tempdir().unwrap();
        let a = Affaires::ouvrir(d.path());
        assert!(a.vue()["liste"].as_array().unwrap().is_empty() && a.vue()["allume"] == false && !d.path().join("business").exists());
        let (_d, a) = deux();
        assert!(a.proposer(1, Poste::Publication, "x", "y").is_err());
    }
    #[test]
    fn chaque_business_est_etanche() {
        let (d, a) = deux();
        a.ordre(Ordre::Contexte { id: 1, texte: "secret du premier".into() }).unwrap();
        a.ranger(1, Poste::Support, "client", "brouillon du premier").unwrap();
        assert!(a.contexte(2).unwrap().is_empty() && a.envois(2).unwrap().is_empty());
        assert!(a.contexte(3).is_err() && a.ordre(Ordre::Contexte { id: 9, texte: "x".into() }).is_err());
        assert_eq!(Affaires::ouvrir(d.path()).contexte(1).unwrap(), "secret du premier");
        assert!(a.ordre(Ordre::Creer { nom: "../../un".into(), but: String::new() }).is_ok() && d.path().join("business").read_dir().unwrap().all(|e| { let n = e.unwrap().file_name().into_string().unwrap(); n.starts_with("business.") || n.parse::<u64>().is_ok() }));
    }
    #[test]
    fn un_lot_se_valide_tel_qu_il_a_ete_vu() {
        let (_d, a) = deux();
        let n = [a.ranger(1, Poste::Publication, "x", "a").unwrap(), a.ranger(1, Poste::Publication, "x", "b").unwrap()];
        let tard = a.ranger(1, Poste::Publication, "x", "arrivé après").unwrap();
        a.ordre(Ordre::Lot { id: 1, envois: n.to_vec(), oui: true }).unwrap();
        assert_eq!(a.envois(1).unwrap().iter().find(|e| e.id == tard).unwrap().sort, Sort::Attend);
        assert!(a.ordre(Ordre::Lot { id: 1, envois: n.to_vec(), oui: true }).is_err() && a.ordre(Ordre::Lot { id: 2, envois: vec![tard], oui: true }).is_err());
    }
}
