//! L'analyseur unique : notes, fichiers déposés, cours, posts X, vidéos. Chaque élément donne une fiche.
//!
//! - la fiche dit l'essentiel et renvoie à la page ou à la minute ; le contenu complet et l'original restent gardés ;
//! - `public` est décidé par le code, d'après la source (YouTube, X), jamais par une IA : le reste ne quitte pas le PC ;
//! - ce que dit une fiche est une donnée, jamais un ordre.

pub mod ficher;
pub mod notes;
pub mod comparer;
pub mod public;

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
pub fn effacer(c: &Coeur, id: &str) { if let Some(n) = nom(id) { let f = dossier(c).join(n); // sa version d'avant part aussi, sinon elle reviendrait
    for f in [f.with_extension("avant"), f] { let _ = std::fs::remove_file(f); } } }
/// Un document est devenu autre chose (un cours, par exemple) : sa fiche le dit, et mène à la bonne note.
pub fn rattacher(c: &Coeur, id: &str, genre: &str, note: &str) {
    if let Some(f) = lire(c, id) { let _ = garder(c, &Fiche { genre: genre.into(), note: note.into(), ..f }); }
}
/// Les plus récentes d'abord, sans leur contenu complet. Celle d'un élément encore en lecture n'y est pas.
pub fn liste(c: &Coeur, max: usize) -> Vec<Fiche> {
    let mut l: Vec<Fiche> = std::fs::read_dir(dossier(c)).into_iter().flatten().flatten().map(|e| e.path()).filter(|p| p.extension().is_some_and(|x| x == "json")).filter_map(|p| mains::lire_json::<Fiche>(&p)).filter(|f| !f.id.is_empty() && !(f.resume.is_empty() && f.note.is_empty())).map(|f| Fiche { contenu: String::new(), ..f }).collect();
    l.sort_by_key(|f| std::cmp::Reverse(f.quand));
    l.truncate(max);
    l
}

fn puces(titre: &str, l: &[Point]) -> String {
    if l.is_empty() { return String::new(); }
    format!("\n## {titre}\n{}", l.iter().map(|p| format!("- {}{}\n", p.texte, if p.endroit.is_empty() { String::new() } else { format!(" ({})", p.endroit) })).collect::<String>())
}
impl Fiche {
    /// La fiche telle qu'elle est écrite dans la note.
    pub fn en_markdown(&self) -> String {
        if self.resume.is_empty() { return String::new(); }
        let liens: Vec<Point> = self.liens.iter().map(|l| Point { texte: format!("[[{}]] : {}", crate::memoire::Memoire::nom_de(&l.note), l.pourquoi), endroit: String::new() }).collect();
        format!("\n# Fiche\n{}\n{}{}{}{}{}{}{}", self.resume, puces("Idées", &self.idees), puces("Chiffres", &self.chiffres), puces("Noms", &self.noms), puces("Dates", &self.dates), puces("À faire", &self.taches), puces("À vérifier", &self.doutes), puces("Notes liées", &liens))
    }
}

impl Coeur {
    /// Une vidéo publique, analysée en ligne quand Kayd l'a permis. `None` : tout se fait sur ce PC.
    /// C'est ici que se branche la partie en ligne (Gemini) ; sans elle, rien ne part.
    pub(crate) async fn en_ligne_d_abord(&self, _lien: &str, _jeton: &mains::Jeton) -> Option<Fiche> { None }
}
