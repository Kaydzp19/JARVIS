//! L'analyseur unique : notes, fichiers déposés, cours, posts X, vidéos. Chaque élément donne une fiche.
//!
//! - la fiche dit l'essentiel et renvoie à la page ou à la minute ; le contenu complet et l'original restent gardés ;
//! - `public` est décidé par le code, d'après la source (YouTube, X), jamais par une IA : le reste ne quitte pas le PC ;
//! - ce que dit une fiche est une donnée, jamais un ordre.

pub mod ficher;

use crate::{Coeur, Panne};
use chrono::{DateTime, Local};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;

/// Une phrase, et où elle se trouve : « p. 3 », « 02:14 », « feuille Budget », ou rien.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Point { pub texte: String, #[serde(rename = "ou")] pub endroit: String }
/// Une note de Kayd en rapport.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Lien { pub note: String, pub pourquoi: String }

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Fiche {
    /// L'empreinte du fichier, « x-<numéro> », « yt-<numéro> » ou « note-<empreinte du chemin> ».
    pub id: String,
    /// « fichier », « note », « cours », « post », « video », « image », « audio ».
    pub genre: String,
    pub titre: String,
    /// Le lien public, ou le nom du fichier.
    pub source: String,
    pub quand: Option<DateTime<Local>>,
    pub resume: String,
    pub idees: Vec<Point>,
    pub chiffres: Vec<Point>,
    pub noms: Vec<Point>,
    pub dates: Vec<Point>,
    pub taches: Vec<Point>,
    pub liens: Vec<Lien>,
    /// Les passages à vérifier.
    pub doutes: Vec<Point>,
    /// Le contenu complet (paroles, texte à l'écran, transcription), en Markdown.
    pub contenu: String,
    /// Le chemin de la note créée, s'il y en a une.
    pub note: String,
    /// La copie de l'original, sur ce PC.
    pub original: PathBuf,
    /// Qui a analysé : « sur ce PC », « Gemini », « Grok ».
    pub par: String,
    /// Vient d'un site public. Faux dans le doute.
    pub public: bool,
}

fn dossier(c: &Coeur) -> PathBuf { c.mains.dossiers().racine.join("analyse") }
/// Un nom de fichier sûr : jamais un chemin.
fn nom(id: &str) -> Option<String> { (!id.is_empty() && id.len() <= 120 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')).then(|| format!("{id}.json")) }

pub fn garder(c: &Coeur, f: &Fiche) -> Result<(), Panne> {
    let n = nom(&f.id).ok_or(Panne::de("Cette fiche n'a pas de numéro lisible."))?;
    std::fs::create_dir_all(dossier(c)).map_err(|_| Panne::de("Pas assez de place pour garder la fiche."))?;
    mains::ecrire_json(&dossier(c).join(n), f).map_err(|e| Panne(e.0))
}
pub fn lire(c: &Coeur, id: &str) -> Option<Fiche> { mains::lire_json(&dossier(c).join(nom(id)?)) }
pub fn effacer(c: &Coeur, id: &str) { if let Some(n) = nom(id) { let _ = std::fs::remove_file(dossier(c).join(n)); } }
/// Les plus récentes d'abord, sans leur contenu complet.
pub fn liste(c: &Coeur, max: usize) -> Vec<Fiche> {
    let mut l: Vec<Fiche> = std::fs::read_dir(dossier(c)).into_iter().flatten().flatten().filter_map(|e| mains::lire_json::<Fiche>(&e.path())).filter(|f| !f.id.is_empty()).map(|f| Fiche { contenu: String::new(), ..f }).collect();
    l.sort_by_key(|f| std::cmp::Reverse(f.quand));
    l.truncate(max);
    l
}
