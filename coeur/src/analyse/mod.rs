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
    /// Le projet étanche à qui elle appartient. Vide : la fiche est à tout JARVIS.
    #[serde(skip_serializing_if = "String::is_empty")]
    pub espace: String,
}

fn dossier(c: &Coeur, espace: &str) -> PathBuf { if espace.is_empty() { c.mains.dossiers().racine.join("analyse") } else { crate::apprendre::racine(&c.mains, espace).join("analyse") } }
/// Le tiroir commun, puis ceux des projets étanches.
fn tiroirs(c: &Coeur) -> Vec<String> { std::iter::once(String::new()).chain(c.memoire.etanches().into_iter().map(|p| p.nom)).collect() }
/// Un nom de fichier sûr : jamais un chemin.
fn nom(id: &str) -> Option<String> { (!id.is_empty() && id.len() <= 120 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')).then(|| format!("{id}.json")) }

pub fn garder(c: &Coeur, f: &Fiche) -> Result<(), Panne> {
    let n = nom(&f.id).ok_or(Panne::de("Cette fiche n'a pas de numéro lisible."))?;
    // La fiche d'une note étanche reste avec elle, même si celui qui l'écrit l'a oublié.
    let espace = if f.espace.is_empty() { c.memoire.etanche_de(&f.note).unwrap_or_default() } else { f.espace.clone() };
    let d = dossier(c, &espace);
    std::fs::create_dir_all(&d).map_err(|_| Panne::de("Pas assez de place pour garder la fiche."))?;
    mains::ecrire_json(&d.join(&n), &Fiche { espace: espace.clone(), ..f.clone() }).map_err(|e| Panne(e.0))?;
    for autre in tiroirs(c).into_iter().filter(|t| *t != espace) { oter(&dossier(c, &autre).join(&n)); }
    Ok(())
}
pub fn lire(c: &Coeur, id: &str) -> Option<Fiche> { let n = nom(id)?; tiroirs(c).iter().find_map(|t| mains::lire_json(&dossier(c, t).join(&n))) }
/// La fiche et sa version d'avant : sinon elle reviendrait.
fn oter(f: &std::path::Path) { for f in [f.with_extension("avant"), f.to_path_buf()] { let _ = std::fs::remove_file(f); } }
pub fn effacer(c: &Coeur, id: &str) { if let Some(n) = nom(id) { for t in tiroirs(c) { oter(&dossier(c, &t).join(&n)); } } }
/// Un projet vient d'être scellé : ses fiches le rejoignent.
pub(crate) fn ranger_les_etanches(c: &Coeur) { for f in tout(c, "") { if let Some(e) = c.memoire.etanche_de(&f.note) { let _ = garder(c, &Fiche { espace: e, ..f }); } } }
/// Un document est devenu autre chose (un cours, par exemple) : sa fiche le dit, et mène à la bonne note.
pub fn rattacher(c: &Coeur, id: &str, genre: &str, note: &str) {
    if let Some(f) = lire(c, id) { let _ = garder(c, &Fiche { genre: genre.into(), note: note.into(), ..f }); }
}
fn tout(c: &Coeur, espace: &str) -> Vec<Fiche> { std::fs::read_dir(dossier(c, espace)).into_iter().flatten().flatten().map(|e| e.path()).filter(|p| p.extension().is_some_and(|x| x == "json")).filter_map(|p| mains::lire_json::<Fiche>(&p)).filter(|f| !f.id.is_empty()).collect() }
/// Les plus récentes d'abord, sans leur contenu complet. Celle d'un élément encore en lecture n'y est pas, ni celles d'un projet étanche.
pub fn liste(c: &Coeur, max: usize) -> Vec<Fiche> {
    let mut l: Vec<Fiche> = tout(c, "").into_iter().filter(|f| !(f.resume.is_empty() && f.note.is_empty())).map(|f| Fiche { contenu: String::new(), ..f }).collect();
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

