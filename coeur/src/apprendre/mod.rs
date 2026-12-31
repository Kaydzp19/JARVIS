//! Ce que JARVIS apprend de Kayd, rangé par espace.
//!
//! - un **espace** est un tiroir fermé : le tiroir commun (""), et un tiroir par projet scellé. Ce qui est appris dans un projet
//!   n'en sort jamais ; un projet peut seulement lire les leçons communes ;
//! - un **cas** garde une demande, la réponse, ce que Kayd en a dit, et surtout **d'où vient** chaque texte : seul ce qui vient de Kayd
//!   ou d'une IA du PC pourra servir à un entraînement (voir `jeu`) ;
//! - un secret n'entre jamais ici.

pub mod cas;
pub mod controle;
pub mod entraineur;
pub mod evaluer;
pub mod examen;
pub mod exercices;
pub mod jeu;
pub mod niveaux;
pub mod progression;
pub mod versions;
pub mod web;

use crate::sensible::{niveau, simplifier, Niveau};
use crate::Panne;
use mains::Mains;
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard};

/// D'où vient un texte. Dans le doute : `Inconnue`, et il ne servira jamais à un entraînement.
#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum Origine { Kayd, Local, EnLigne, Web, #[default] Inconnue }
impl Origine {
    pub fn mot(self) -> &'static str { match self { Origine::Kayd => "kayd", Origine::Local => "local", Origine::EnLigne => "en_ligne", Origine::Web => "web", Origine::Inconnue => "inconnue" } }
    pub fn lire(t: &str) -> Self { match t { "kayd" => Origine::Kayd, "local" => Origine::Local, "en_ligne" => Origine::EnLigne, "web" => Origine::Web, _ => Origine::Inconnue } }
    /// Peut-il entrer dans un entraînement ? Les réponses de Claude, ChatGPT, Gemini et Grok : jamais.
    pub fn entrainable(self) -> bool { matches!(self, Origine::Kayd | Origine::Local) }
}

tokio::task_local! {
    /// L'espace du travail en cours : un projet le pose autour de tout ce qu'il demande aux agents partagés.
    static ESPACE: String;
}
/// L'espace où ranger ce que ce travail apprend. Vide : le tiroir commun.
pub fn espace_courant() -> String { ESPACE.try_with(|e| e.clone()).unwrap_or_default() }
/// Tout ce que `f` fait apprendre reste dans cet espace.
pub async fn dans<F: std::future::Future>(espace: &str, f: F) -> F::Output { ESPACE.scope(espace.to_string(), f).await }

/// Le nom d'un dossier, tiré du nom d'un projet : lettres et chiffres seulement, jamais vide, jamais deux projets confondus.
fn dossier_de(espace: &str) -> String {
    let t: String = simplifier(espace).chars().map(|c| if c.is_ascii_alphanumeric() { c } else { '-' }).take(40).collect();
    let t = t.trim_matches('-').to_string();
    if t == simplifier(espace) { t } else { format!("{}-{}", t, &mains::empreinte_texte(espace)[..8]) }
}
/// Où se range un espace. Les projets sont hors du tiroir commun : effacer l'un ne touche pas l'autre.
pub fn racine(m: &Mains, espace: &str) -> PathBuf {
    let r = &m.dossiers().racine;
    if espace.is_empty() { r.join("apprentissage") } else { r.join("etanches").join(dossier_de(espace)) }
}
pub(crate) fn lire<T: serde::de::DeserializeOwned + Default>(m: &Mains, espace: &str, nom: &str) -> T { mains::lire_json(&racine(m, espace).join(nom)).unwrap_or_default() }
pub(crate) fn ecrire<T: Serialize>(m: &Mains, espace: &str, nom: &str, x: &T) -> Result<(), Panne> { nommer(m, espace); mains::ecrire_json(&racine(m, espace).join(nom), x).map_err(|e| Panne(e.0)) }

/// Le tiroir d'un projet porte son nom : on peut le retrouver même si le projet est éteint.
fn nommer(m: &Mains, espace: &str) { let f = racine(m, espace).join("nom.json"); if !espace.is_empty() && !f.is_file() { let _ = mains::ecrire_json(&f, &espace); } }

/// Un secret ne s'apprend pas : ni mot de passe, ni clé, ni numéro.
pub fn sans_secret(textes: &[&str]) -> Result<(), Panne> {
    if textes.iter().any(|t| niveau(t, &[]) == Niveau::Secret) { Err(Panne::de("Ce texte ressemble à un secret (mot de passe, clé, numéro) : je ne le retiens pas.")) } else { Ok(()) }
}

type Base = Arc<Mutex<Connection>>;
/// Les tiroirs ouverts.
pub struct Apprendre { pub(crate) mains: Arc<Mains>, bases: Mutex<HashMap<String, Base>> }

const TABLES: &str = "
CREATE TABLE IF NOT EXISTS cas(id INTEGER PRIMARY KEY AUTOINCREMENT, t TEXT NOT NULL, agent TEXT NOT NULL, genre TEXT NOT NULL, demande TEXT NOT NULL, contexte TEXT NOT NULL DEFAULT '', reponse TEXT NOT NULL,
  correction TEXT NOT NULL DEFAULT '', bonne TEXT NOT NULL DEFAULT '', origine TEXT NOT NULL, origine_bonne TEXT NOT NULL, sale INTEGER NOT NULL DEFAULT 0, reserve INTEGER NOT NULL DEFAULT 0, lu INTEGER NOT NULL DEFAULT 0, image TEXT NOT NULL DEFAULT '', source TEXT NOT NULL DEFAULT '', vecteur BLOB, modele_v TEXT NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS cas_agent ON cas(agent);
CREATE TABLE IF NOT EXISTS exercices(id INTEGER PRIMARY KEY AUTOINCREMENT, t TEXT NOT NULL, agent TEXT NOT NULL, genre TEXT NOT NULL, demande TEXT NOT NULL, contexte TEXT NOT NULL DEFAULT '', reponse TEXT NOT NULL, preuve TEXT NOT NULL, difficulte INTEGER NOT NULL DEFAULT 1, etat TEXT NOT NULL, raison TEXT NOT NULL DEFAULT '', parents TEXT NOT NULL DEFAULT '', cle TEXT NOT NULL, vecteur BLOB, modele_v TEXT NOT NULL DEFAULT '', UNIQUE(agent, cle));
CREATE INDEX IF NOT EXISTS ex_agent ON exercices(agent, etat);
CREATE TABLE IF NOT EXISTS travaux(id INTEGER PRIMARY KEY AUTOINCREMENT, t TEXT NOT NULL, agent TEXT NOT NULL, genre TEXT NOT NULL, demande TEXT NOT NULL, reponse TEXT NOT NULL, origine TEXT NOT NULL, sale INTEGER NOT NULL DEFAULT 0, source TEXT NOT NULL, a_noter INTEGER NOT NULL, note INTEGER, raison TEXT NOT NULL DEFAULT '', sort TEXT NOT NULL DEFAULT 'attente', UNIQUE(source));
";

impl Apprendre {
    pub fn ouvrir(mains: Arc<Mains>) -> Self { Apprendre { mains, bases: Mutex::default() } }
    fn base(&self, espace: &str) -> Result<Base, Panne> {
        let mut g = self.bases.lock().unwrap_or_else(|p| p.into_inner());
        if let Some(b) = g.get(espace) { return Ok(b.clone()); }
        let d = racine(&self.mains, espace);
        nommer(&self.mains, espace);
        let b = Arc::new(Mutex::new(ouvrir_base(&d)?));
        g.insert(espace.into(), b.clone());
        Ok(b)
    }
    /// Lire sans rien créer : tant que rien n'est appris, il n'y a ni dossier ni attente.
    pub(crate) fn lire_base<T: Default>(&self, espace: &str, f: impl FnOnce(&Connection) -> rusqlite::Result<T>) -> T {
        if !self.existe(espace) { return T::default(); }
        self.base(espace).ok().and_then(|b| f(&verrou(&b)).ok()).unwrap_or_default()
    }
    pub(crate) fn existe(&self, espace: &str) -> bool { racine(&self.mains, espace).join("appris.db").is_file() || racine(&self.mains, espace).join(COPIE).is_file() }
    pub(crate) fn changer<T>(&self, espace: &str, f: impl FnOnce(&mut Connection) -> rusqlite::Result<T>) -> Result<T, Panne> {
        let b = self.base(espace)?;
        let r = f(&mut verrou(&b));
        r.map_err(|e| Panne::de(format!("Ce que j'apprends n'a pas pu être écrit : {e}")))
    }
    /// Après un effacement : le journal de la base garderait encore les anciens octets.
    pub(crate) fn sans_reste(&self, espace: &str) { let _ = self.changer(espace, |c| c.query_row("PRAGMA wal_checkpoint(TRUNCATE)", [], |_| Ok(()))); }
    /// Une copie entière de chaque base, à côté d'elle, le temps d'une sauvegarde.
    pub fn copier_pour_la_sauvegarde(&self) -> Result<(), Panne> {
        self.oublier_les_copies();
        for e in self.espaces().into_iter().filter(|e| self.existe(e)) {
            let f = racine(&self.mains, &e).join(COPIE);
            self.changer(&e, |c| c.execute("VACUUM INTO ?1", [f.to_string_lossy()]))?;
        }
        Ok(())
    }
    pub fn oublier_les_copies(&self) { for e in self.espaces() { let _ = std::fs::remove_file(racine(&self.mains, &e).join(COPIE)); } }
    /// Tous les tiroirs, le commun d'abord.
    pub fn espaces(&self) -> Vec<String> {
        let mut l: Vec<String> = std::fs::read_dir(self.mains.dossiers().racine.join("etanches")).into_iter().flatten().flatten().filter_map(|d| mains::lire_json::<String>(&d.path().join("nom.json"))).filter(|n| !n.is_empty()).collect();
        l.sort();
        l.insert(0, String::new());
        l
    }
}
/// Remise par une sauvegarde, elle prend la place de la base.
const COPIE: &str = "appris.copie";
fn verrou(b: &Base) -> MutexGuard<'_, Connection> { b.lock().unwrap_or_else(|p| p.into_inner()) }
pub(crate) fn ouvrir_base(dossier: &Path) -> Result<Connection, Panne> {
    let dit = |e: String| Panne::de(format!("Ce que j'ai appris est illisible : {e}"));
    std::fs::create_dir_all(dossier).map_err(|e| dit(e.to_string()))?;
    let (f, copie) = (dossier.join("appris.db"), dossier.join(COPIE));
    if !f.exists() && copie.is_file() { std::fs::rename(&copie, &f).map_err(|e| dit(e.to_string()))?; }
    let c = Connection::open(f).map_err(|e| dit(e.to_string()))?;
    let _ = c.busy_timeout(std::time::Duration::from_secs(3));
    let _ = c.pragma_update(None, "journal_mode", "WAL");
    // Un souvenir effacé l'est vraiment : ses octets sont remis à zéro.
    let _ = c.pragma_update(None, "secure_delete", true);
    c.execute_batch(TABLES).map_err(|e| dit(e.to_string()))?;
    Ok(c)
}

/// Le type d'une tâche, reconnu par du code : c'est par type que se compte la confiance.
pub fn genre(quoi: &str, gestes: bool) -> &'static str {
    let t = simplifier(quoi);
    let mots: Vec<&str> = t.split(|c: char| !c.is_alphanumeric()).filter(|m| !m.is_empty()).collect();
    let a = |l: &[&str]| mots.iter().take(12).any(|m| l.contains(m));
    if gestes && a(&["cree", "creer", "deplace", "deplacer", "copie", "copier", "renomme", "renommer", "ouvre", "ouvrir", "range", "ranger", "classe", "classer"]) { "ranger" }
    else if a(&["cherche", "chercher", "trouve", "trouver", "compare", "comparer", "verifie", "verifier", "liste", "lister"]) { "chercher" }
    else if a(&["resume", "resumer", "synthese", "synthetise", "rassemble", "bilan", "point"]) { "resumer" }
    else if a(&["code", "coder", "script", "programme", "widget", "fonction", "bug"]) { "coder" }
    else if a(&["calcule", "calculer", "combien", "calcul", "pourcentage", "convertis"]) { "calculer" }
    else if a(&["ecris", "ecrire", "redige", "rediger", "reformule", "corrige", "traduis", "propose", "prepare", "preparer"]) { "ecrire" }
    else if a(&["organise", "organiser", "planifie", "planifier", "planning", "programme"]) { "organiser" }
    else { "repondre" }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn chaque_projet_a_son_tiroir() {
        let d = tempfile::tempdir().unwrap();
        let m = Mains::ouvrir(mains::Dossiers { racine: d.path().into() });
        assert_eq!(racine(&m, ""), d.path().join("apprentissage"));
        let (a, b, c) = (racine(&m, "Jardin"), racine(&m, "Jardin !"), racine(&m, "../../ailleurs"));
        assert!(a.starts_with(d.path().join("etanches")) && a != b && c.parent() == a.parent(), "{a:?} {b:?} {c:?}");
        assert!(sans_secret(&["bonjour", "mon mot de passe est chocolat"]).is_err() && sans_secret(&["bonjour"]).is_ok());
    }
    #[tokio::test]
    async fn l_espace_suit_le_travail() {
        assert_eq!(espace_courant(), "");
        dans("Jardin", async { assert_eq!(espace_courant(), "Jardin"); tokio::task::yield_now().await; assert_eq!(espace_courant(), "Jardin"); }).await;
        assert_eq!(espace_courant(), "");
    }
    #[test]
    fn le_type_d_une_tache_vient_du_code() {
        for (t, g, r) in [("Cherche trois vélos", false, "chercher"), ("Crée un dossier Vélo", true, "ranger"), ("Résume ce texte", false, "resumer"), ("Rédige un message", false, "ecrire"), ("Combien font 3 fois 4", false, "calculer"), ("Pourquoi la mer est salée ?", false, "repondre")] { assert_eq!(genre(t, g), r, "{t}"); }
    }
}
