//! Le dépôt de documents. L'Analyseur transcrit tout, puis restructure ; l'Archiviste range et prévient.
//!
//! - l'original n'est jamais modifié : une copie est gardée hors du coffre ;
//! - une photo est lue DEUX fois : là où les lectures diffèrent, le passage est marqué ⚠ ;
//! - la version restructurée est comparée à la transcription par du code : ce qui manque est écrit noir sur blanc.

mod bureau;
mod classeur;
pub mod corriger;
pub mod ecriture;
pub mod extraire;
pub mod images;
pub mod lecture;
mod pdf;

use crate::analyse::{self, Fiche, Point};
use crate::memoire::{recherche, Memoire};
use crate::sensible::simplifier;
use crate::{Coeur, Panne, ARRETE};
use extraire::{Document, Page};
use lecture::Suivi;
use mains::{Etat, Evenement as Journal, Jeton, Origine};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{BTreeMap, HashSet};
use std::path::{Path, PathBuf};

/// Un document reçu, du plus récent au plus ancien dans la page « Documents ».
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct Recu {
    pub empreinte: String,
    pub t: i64,
    pub nom: String,
    pub genre: String,
    /// « en attente », « fini », ou ce qui a bloqué.
    pub etat: String,
    /// La note créée.
    pub note: Option<String>,
    pub projet: Option<String>,
    /// Part du texte d'origine retrouvée dans la version restructurée, en %.
    pub couverture: Option<u8>,
    pub doutes: usize,
    /// Une note très proche existe déjà.
    pub ressemble: Option<String>,
    /// Où est la copie de l'original.
    pub copie: PathBuf,
    /// Photo : les passages douteux que Kayd n'a pas encore corrigés.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub passages: Vec<ecriture::Passage>,
    /// La copie a plus de 30 jours et a été allégée (ou l'était déjà).
    #[serde(default)]
    pub compresse: bool,
    /// En attente : pourquoi (« Il manque « FFmpeg »… »). Vide : son tour vient.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub raison: String,
    /// Ce qu'il faut ajouter pour qu'il soit lu : « ffmpeg », « ytdlp », « images » ou « voix ».
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub manque: String,
    /// Longue vidéo : lue la nuit, sauf si Kayd a dit « Maintenant ».
    #[serde(default)]
    pub nuit: bool,
    #[serde(default)]
    pub maintenant: bool,
    /// Après une panne : combien d'essais, et pas avant quand (en millisecondes).
    #[serde(default)]
    pub essais: u32,
    #[serde(default)]
    pub apres: i64,
    /// Sa fiche est faite (les documents de la 0.2 n'en ont pas encore).
    #[serde(default)]
    pub fiche: bool,
    /// Durée d'une vidéo, en secondes.
    #[serde(default)]
    pub secondes: u64,
    /// Une vidéo YouTube : son adresse, refaite par le code.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub lien: String,
    /// Visible par tout le monde sur YouTube. Faux dans le doute.
    #[serde(default)]
    pub public: bool,
    /// Le projet étanche à qui il appartient. Vide : le tiroir commun.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub espace: String,
}

pub const EN_ATTENTE: &str = "en attente";
/// Une longue vidéo attend la nuit : ce n'est pas une panne.
/// Gemini a donné sa part gratuite : la vidéo attend, et « Maintenant » la lit sur ce PC.
const PART_FINIE: &str = "La part gratuite de Gemini est finie. Je reprends ";
const POUR_LA_NUIT: &str = "Longue vidéo : lue quand le PC sera libre.";
const SANS_REPRISE: i64 = i64::MAX;

fn registre(c: &Coeur, espace: &str) -> PathBuf {
    if espace.is_empty() { c.mains.dossiers().racine.join("documents.json") } else { crate::apprendre::racine(&c.mains, espace).join("documents.json") }
}
/// Les documents d'un tiroir : le commun, ou celui d'un projet étanche.
pub fn liste_de(c: &Coeur, espace: &str) -> Vec<Recu> { mains::lire_json(&registre(c, espace)).unwrap_or_default() }
/// Tous, pour le programme. Une page montre `liste_de`.
pub fn liste(c: &Coeur) -> Vec<Recu> {
    let mut l = liste_de(c, "");
    for p in c.memoire.etanches() { l.extend(liste_de(c, &p.nom)); }
    l
}
/// Un document qui arrive pendant qu'un autre est traité ne se perd pas : une écriture à la fois.
static REGISTRE: std::sync::Mutex<()> = std::sync::Mutex::new(());
fn garder(c: &Coeur, r: &Recu) -> Result<(), Panne> {
    let _g = REGISTRE.lock().unwrap_or_else(|p| p.into_inner());
    // Ce qui est à un projet étanche n'est écrit que chez lui.
    let espace = [r.note.as_deref().and_then(|n| c.memoire.etanche_de(n)), r.projet.clone().filter(|p| c.memoire.etanche(p)), Some(r.espace.clone())].into_iter().flatten().next().unwrap_or_default();
    let r = Recu { espace: espace.clone(), ..r.clone() };
    let mut l = liste_de(c, &espace);
    let id = r.empreinte.clone();
    match l.iter_mut().find(|x| x.empreinte == r.empreinte) { Some(x) => *x = r, None => l.push(r) }
    if !espace.is_empty() { let _ = std::fs::create_dir_all(crate::apprendre::racine(&c.mains, &espace)); }
    mains::ecrire_json(&registre(c, &espace), &l).map_err(|e| Panne(e.0))?;
    for autre in std::iter::once(String::new()).chain(c.memoire.etanches().into_iter().map(|p| p.nom)).filter(|x| *x != espace) {
        let mut l = liste_de(c, &autre);
        if l.iter().any(|x| x.empreinte == id) { l.retain(|x| x.empreinte != id); ecrire_sans_trace(&registre(c, &autre), &l)?; }
    }
    Ok(())
}
/// La version d'avant du fichier garderait ce qu'on vient d'en retirer.
fn ecrire_sans_trace(f: &Path, l: &[Recu]) -> Result<(), Panne> { mains::ecrire_json(f, &l).map_err(|e| Panne(e.0))?; let _ = std::fs::remove_file(f.with_extension("avant")); Ok(()) }
/// Un projet vient d'être scellé, ou Kayd a déplacé une note : ses documents rejoignent leur tiroir.
pub(crate) fn ranger_les_etanches(c: &Coeur) {
    for r in liste_de(c, "") { if r.note.as_deref().and_then(|n| c.memoire.etanche_de(n)).is_some() || r.projet.as_deref().is_some_and(|p| c.memoire.etanche(p)) { let _ = garder(c, &r); } }
}
/// Le dossier général de dépôt. Chaque projet a aussi le sien, dans le coffre : « <projet>/Dépôt ».
pub fn dossier_general(c: &Coeur) -> PathBuf {
    c.mains.dossiers().racine.join("depot")
}

/// Déjà là ? Un échec est relancé, le reste est refusé avec la raison.
fn deja(c: &Coeur, empreinte: &str) -> Option<Result<Recu, Panne>> {
    let d = liste(c).into_iter().find(|r| r.empreinte == empreinte)?;
    Some(if d.etat == "fini" || (d.etat == EN_ATTENTE && d.raison.is_empty()) { Err(Panne::de(format!("Déjà reçu : « {} ».", d.nom))) } else { reessayer(c, empreinte) })
}
fn neuf(c: &Coeur, r: Recu) -> Result<Recu, Panne> {
    let r = Recu { t: chrono::Local::now().timestamp_millis(), etat: EN_ATTENTE.into(), ..r };
    garder(c, &r)?;
    c.mains.journal.ecrire(Journal::Note { quoi: format!("document reçu : {}", r.genre) });
    Ok(r)
}
/// Reçoit un fichier choisi par Kayd : une copie est gardée, l'original n'est pas touché.
pub fn recevoir(c: &Coeur, fichier: &Path, projet: Option<String>) -> Result<Recu, Panne> {
    let genre = extraire::genre(fichier).ok_or(Panne::de("Je ne sais pas encore lire ce type de fichier."))?;
    let illisible = |_| Panne::de("Fichier illisible, ou encore dans iCloud.");
    let plein = |_| Panne::de("Pas assez de place pour garder l'original.");
    let empreinte = mains::empreinte_flux(std::fs::File::open(fichier).map_err(illisible)?).map_err(illisible)?;
    if let Some(r) = deja(c, &empreinte) { return r; }
    let ext = fichier.extension().unwrap_or_default().to_string_lossy().to_lowercase();
    let dossier = c.mains.dossiers().racine.join("originaux");
    let copie = dossier.join(format!("{empreinte}.{ext}"));
    if genre == "vidéo" {
        // Une vidéo pèse des gigaoctets : le même fichier garde deux noms, sans prendre la place deux fois. Impossible (autre disque) : une copie.
        std::fs::create_dir_all(&dossier).map_err(plein)?;
        if !copie.exists() && std::fs::hard_link(fichier, &copie).is_err() {
            let part = dossier.join(format!("{empreinte}.part"));
            if let Err(e) = std::fs::copy(fichier, &part).and_then(|_| std::fs::rename(&part, &copie)) { let _ = std::fs::remove_file(&part); return Err(plein(e)); }
        }
    } else { mains::ecrire_atomique(&copie, &std::fs::read(fichier).map_err(illisible)?).map_err(plein)?; }
    let nom = fichier.file_stem().unwrap_or_default().to_string_lossy().into_owned();
    neuf(c, Recu { empreinte, nom, genre: genre.into(), projet, copie, ..Default::default() })
}
/// Une vidéo YouTube : elle prend son tour comme un fichier. Rien n'est demandé à Internet ici.
pub fn recevoir_video(c: &Coeur, lien: &str, titre: &str) -> Result<Recu, Panne> {
    let n = mains::video::numero(lien).ok_or(Panne::de("Ce lien n'est pas une vidéo YouTube."))?;
    let empreinte = format!("yt-{n}");
    if let Some(r) = deja(c, &empreinte) { return r; }
    neuf(c, Recu { empreinte, nom: if titre.trim().is_empty() { "Vidéo YouTube".into() } else { nom_sur(titre) }, genre: "vidéo".into(), lien: format!("https://www.youtube.com/watch?v={n}"), ..Default::default() })
}
/// Un titre venu d'un site, sans rien qui gêne un nom de fichier.
fn nom_sur(t: &str) -> String {
    let t: String = t.chars().map(|c| if c.is_control() || "\\/:*?\"<>|#^[]".contains(c) { ' ' } else { c }).collect();
    let t = t.split_whitespace().collect::<Vec<_>>().join(" ").chars().take(100).collect::<String>();
    let t = t.trim().trim_matches('.').trim().to_string();
    if t.is_empty() { "Vidéo YouTube".into() } else { t }
}
fn modifier(c: &Coeur, empreinte: &str, f: impl FnOnce(&mut Recu)) -> Result<Recu, Panne> {
    let mut r = liste(c).into_iter().find(|r| r.empreinte == empreinte).ok_or(Panne::de("Ce document n'existe plus."))?;
    f(&mut r);
    garder(c, &r)?;
    Ok(r)
}
/// Un échec repart tout de suite, sans attendre l'heure prévue. Un document fini est relu, et donne une nouvelle note.
pub fn reessayer(c: &Coeur, empreinte: &str) -> Result<Recu, Panne> {
    let avant = liste(c).into_iter().find(|r| r.empreinte == empreinte).ok_or(Panne::de("Ce document n'existe plus."))?;
    if avant.etat == "fini" { analyse::effacer(c, empreinte); }
    modifier(c, empreinte, |r| { if r.etat == "fini" { (r.note, r.ressemble, r.doutes, r.fiche) = (None, None, 0, false); r.passages.clear(); } r.etat = EN_ATTENTE.into(); r.raison.clear(); r.manque.clear(); (r.essais, r.apres) = (0, 0); })
}
/// « Maintenant » : une longue vidéo n'attend pas la nuit.
pub fn maintenant(c: &Coeur, empreinte: &str) -> Result<Recu, Panne> { reessayer_si(c, empreinte)?; modifier(c, empreinte, |r| r.maintenant = true) }
fn reessayer_si(c: &Coeur, empreinte: &str) -> Result<(), Panne> { if liste(c).iter().any(|r| r.empreinte == empreinte && r.etat == "fini") { return Err(Panne::de("Ce document est déjà lu.")); } reessayer(c, empreinte).map(|_| ()) }

/// Relève les dossiers de dépôt. Un fichier déjà reçu y reste, sans être relu.
pub fn relever(c: &Coeur) -> usize {
    let general = dossier_general(c);
    let _ = std::fs::create_dir_all(&general);
    let mut dossiers = vec![(general, None)];
    let mut projets: HashSet<(String, String)> = c.memoire.projets().into_iter().map(|p| (p.nom, p.dossier)).collect();
    let coffre = c.mains.coffre();
    for racine in ["Projets", "Projects"] {
        for d in std::fs::read_dir(coffre.join(racine)).into_iter().flatten().flatten().filter(|d| d.path().is_dir()) {
            let n = d.file_name().to_string_lossy().into_owned();
            projets.insert((n.clone(), format!("{racine}/{n}")));
        }
    }
    for (nom, d) in projets { dossiers.push((coffre.join(d).join("Dépôt"), Some(nom))); }
    let deja_vus: PathBuf = c.mains.dossiers().racine.join("depot_vu.json");
    let mut vus: BTreeMap<String, i64> = mains::lire_json(&deja_vus).unwrap_or_default();
    let (mut n, avant) = (0, vus.len());
    for (d, projet) in dossiers {
        for f in std::fs::read_dir(&d).into_iter().flatten().flatten() {
            let p = f.path();
            let Ok(m) = f.metadata() else { continue };
            let age = m.modified().ok().and_then(|t| t.elapsed().ok()).unwrap_or_default();
            // Encore en train d'arriver : au prochain passage. Un .md du coffre est une note, pas un document.
            if !m.is_file() || age.as_secs() < 5 || extraire::genre(&p).is_none() || (projet.is_some() && p.extension().is_some_and(|e| e == "md")) || mains::pas_telecharge(&m) { continue; }
            // Le nom d'un fichier d'un projet étanche ne s'écrit pas dans une liste commune.
            let nom = p.to_string_lossy().into_owned();
            let nom = if projet.as_deref().is_some_and(|n| c.memoire.etanche(n)) { mains::empreinte_texte(&nom) } else { nom };
            let (cle, date) = (nom, m.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map_or(0, |d| d.as_millis() as i64));
            if vus.get(&cle) == Some(&date) { continue; }
            if recevoir(c, &p, projet.clone()).is_ok() { n += 1; }
            vus.insert(cle, date);
        }
    }
    if vus.len() != avant || n > 0 { let _ = mains::ecrire_json(&deja_vus, &vus); }
    n
}

/// Les mots qui comptent : 4 lettres et plus, et tous les nombres.
fn mots(t: &str) -> Vec<String> {
    simplifier(t).split(|c: char| !c.is_alphanumeric()).filter(|m| m.chars().count() >= 4 || m.chars().any(|c| c.is_ascii_digit())).map(Into::into).collect()
}
/// Part des mots de l'original présents dans la version restructurée, et les nombres perdus.
pub fn couverture(original: &str, restructure: &str) -> (u8, Vec<String>) {
    let presents: HashSet<String> = mots(restructure).into_iter().collect();
    let voulus: HashSet<String> = mots(original).into_iter().collect();
    if voulus.is_empty() { return (100, vec![]); }
    // « tomates » compte si « tomate » est là : on compare les débuts de mots.
    let racines: HashSet<String> = presents.iter().map(|m| m.chars().take(5).collect()).collect();
    let nombre = |m: &str| m.chars().any(|c| c.is_ascii_digit());
    let ok = |m: &String| presents.contains(m) || (!nombre(m) && racines.contains(&m.chars().take(5).collect::<String>()));
    let mut perdus: Vec<String> = voulus.iter().filter(|m| nombre(m) && !ok(m)).cloned().collect();
    perdus.sort();
    ((voulus.iter().filter(|m| ok(m)).count() * 100 / voulus.len()) as u8, perdus)
}

/// Un résumé dit-il ce que dit le texte ? Tous ses nombres et presque tous ses mots doivent en venir.
pub fn fidele(resume: &str, original: &str) -> bool {
    let (part, nombres) = couverture(resume, original);
    part >= 75 && nombres.is_empty()
}

/// Compare deux lectures d'une même photo, mot à mot : ce qui diffère est marqué ⚠.
pub fn comparer(a: &str, b: &str) -> (String, usize) {
    let decouper = |t: &str| -> Vec<String> { t.split('\n').flat_map(|l| l.split_whitespace().map(String::from).chain(["\n".to_string()])).collect() };
    let (x, y) = (decouper(a), decouper(b));
    let egal = |p: &str, q: &str| p == q || (p != "\n" && q != "\n" && { let n = |t: &str| simplifier(t).chars().filter(|c| c.is_alphanumeric()).collect::<String>(); n(p) == n(q) });
    // Au-delà, comparer coûterait trop cher : on garde la première lecture, signalée en entier.
    if x.len() * y.len() > 16_000_000 { return (format!("⚠ Lecture non vérifiée (page très longue).\n{a}"), 1); }
    let mut t = vec![vec![0u32; y.len() + 1]; x.len() + 1];
    for i in (0..x.len()).rev() { for j in (0..y.len()).rev() { t[i][j] = if egal(&x[i], &y[j]) { t[i + 1][j + 1] + 1 } else { t[i + 1][j].max(t[i][j + 1]) }; } }
    let (mut r, mut doutes, mut i, mut j) = (String::new(), 0, 0, 0);
    let ajouter = |r: &mut String, m: &str| if m == "\n" { while r.ends_with(' ') { r.pop(); } r.push('\n') } else { if !r.is_empty() && !r.ends_with(['\n', ' ']) { r.push(' ') } r.push_str(m) };
    while i < x.len() || j < y.len() {
        if i < x.len() && j < y.len() && egal(&x[i], &y[j]) { ajouter(&mut r, &x[i]); i += 1; j += 1; continue; }
        let (mut p, mut q): (Vec<&str>, Vec<&str>) = (vec![], vec![]);
        while (i < x.len() || j < y.len()) && !(i < x.len() && j < y.len() && egal(&x[i], &y[j])) {
            if j >= y.len() || (i < x.len() && t[i + 1][j] >= t[i][j + 1]) { p.push(&x[i]); i += 1; } else { q.push(&y[j]); j += 1; }
        }
        let net = |l: &[&str]| l.iter().filter(|m| **m != "\n").copied().collect::<Vec<_>>().join(" ");
        let (p1, q1) = (net(&p), net(&q));
        if p1.is_empty() && q1.is_empty() { if p.contains(&"\n") { ajouter(&mut r, "\n"); } continue; }
        doutes += 1;
        ajouter(&mut r, &match (p1.is_empty(), q1.is_empty()) { (false, false) => format!("⚠[{p1} | {q1}]"), (false, true) => format!("⚠[{p1}]"), _ => format!("⚠[{q1}]") });
        if p.contains(&"\n") { ajouter(&mut r, "\n"); }
    }
    (r.trim().to_string(), doutes)
}

/// Coupe en morceaux sur les fins de paragraphe ou de phrase.
pub fn morceaux(t: &str, max: usize) -> Vec<String> {
    let mut l: Vec<String> = Vec::new();
    let mut c = String::new();
    for ligne in t.split_inclusive('\n').flat_map(|l| if l.len() > max { l.split_inclusive(". ").collect::<Vec<_>>() } else { vec![l] }) {
        if !c.is_empty() && c.len() + ligne.len() > max { l.push(std::mem::take(&mut c)); }
        c.push_str(ligne);
        // Une phrase sans fin : coupée net, sans rien perdre.
        while c.len() > max { let i = (1..=max).rev().find(|i| c.is_char_boundary(*i)).unwrap_or(c.len()); let reste = c.split_off(i); l.push(std::mem::replace(&mut c, reste)); }
    }
    if !c.trim().is_empty() { l.push(c); }
    l
}

/// Ce qu'il manque, d'après la panne. Vide : autre chose.
pub(crate) fn ce_qui_manque(p: &str) -> &'static str {
    if p.contains("FFmpeg") { "ffmpeg" } else if p.contains("yt-dlp") { "ytdlp" } else if p.contains("ne lit les images") { "images" } else if p.contains("module Voix") || p.contains("page Voix") { "voix" } else { "" }
}
/// Le nombre de passages à vérifier : les lectures qui diffèrent, les mots illisibles, et ce qui n'a pas été lu.
fn compter_doutes(t: &str) -> usize { t.matches("⚠[").count() + t.matches("[?]").count() + t.lines().filter(|l| analyse::ficher::avertissement(l).is_some()).count() }

impl Coeur {
    /// Le prochain document prêt. `nuit` : les longues vidéos ont le droit de passer. Rien n'est demandé à une IA.
    pub async fn prochain(&self, nuit: bool) -> Option<Recu> {
        let l: Vec<Recu> = liste(self).into_iter().filter(|r| r.etat == EN_ATTENTE).collect();
        let voit = l.iter().any(|r| r.manque == "images") && self.modele_images().await.is_ok();
        let t = chrono::Local::now().timestamp_millis();
        l.into_iter().find(|r| (nuit || !r.nuit || r.maintenant) && r.apres <= t && match r.manque.as_str() { "ffmpeg" => mains::media::present(), "ytdlp" => mains::programmes::trouver(mains::programmes::Programme::YtDlp).is_some(), "images" => voit, _ => true })
    }
    /// Traite le prochain document prêt. `None` : plus rien à faire maintenant.
    pub async fn traiter_document(&self, jeton: &Jeton, suivi: Suivi<'_>) -> Option<Result<Recu, Panne>> { self.traiter_suivant(false, jeton, suivi).await }
    pub async fn traiter_suivant(&self, nuit: bool, jeton: &Jeton, suivi: Suivi<'_>) -> Option<Result<Recu, Panne>> {
        let mut r = self.prochain(nuit).await?;
        // Déposé chez un projet étanche : tout, dès la lecture, se fait dans son tiroir.
        let chez = r.projet.clone().filter(|p| self.memoire.etanche(p)).unwrap_or(r.espace.clone());
        let fait = crate::apprendre::dans(&chez, self.analyser(&mut r, nuit, jeton, suivi)).await;
        let fait = match fait {
            // STOP, ou l'IA locale fermée : il garde son tour, sans que ce soit compté comme un échec.
            Err(_) if !jeton.vivant() => { let _ = garder(self, &r); return Some(Err(Panne::de(ARRETE))); }
            Err(p) if p.0.starts_with(PART_FINIE) => { r.raison = p.0; Ok(()) }
            Err(p) if p.0 == ARRETE || self.ollama.version().await.is_none() => { let _ = garder(self, &r); return Some(Err(p)); }
            Err(p) if p.0 == POUR_LA_NUIT => { r.nuit = true; Ok(()) }
            Err(p) => {
                (r.raison, r.manque, r.essais) = (p.0.clone(), ce_qui_manque(&p.0).into(), r.essais + 1);
                // Dès que le programme est là, il repart. Sinon : 10 minutes, 40, 2 h 40, puis Kayd décide.
                r.apres = match (r.manque.as_str(), r.essais) { ("ffmpeg" | "ytdlp" | "images", _) => 0, ("voix", _) | (_, 1) => 10, (_, 2) => 40, (_, 3) => 160, _ => -1 };
                r.apres = match r.apres { 0 => 0, -1 => SANS_REPRISE, m => chrono::Local::now().timestamp_millis() + m * 60_000 };
                Err(p)
            }
            Ok(()) => { r.raison.clear(); r.manque.clear(); (r.essais, r.apres, r.maintenant) = (0, 0, false); Ok(()) }
        };
        // Kayd a pu dire « Maintenant » pendant ce temps.
        if let Some(x) = liste(self).into_iter().find(|x| x.empreinte == r.empreinte) { if x.maintenant && r.etat == EN_ATTENTE { r.maintenant = true; } }
        let garde = garder(self, &r);
        Some(fait.and(garde).map(|_| r))
    }

    /// Le contenu complet. Une vidéo YouTube est d'abord prise sur Internet (sous-titres, sinon son seul).
    async fn tout_lire(&self, r: &mut Recu, nuit: bool, jeton: &Jeton, suivi: Suivi<'_>) -> Result<String, Panne> {
        let tout_de_suite = nuit || r.maintenant;
        if !r.lien.is_empty() && !r.copie.is_file() {
            suivi("Vidéo YouTube", 0, 1);
            let ici = tempfile::tempdir_in({ let t = self.mains.dossiers().travail(); let _ = std::fs::create_dir_all(&t); t }).map_err(|_| Panne::de("Pas assez de place sur le disque."))?;
            let (lien, d, j) = (r.lien.clone(), ici.path().to_path_buf(), jeton.clone());
            let l = tokio::task::spawn_blocking(move || mains::video::lire(&lien, &d, &j)).await.map_err(|_| Panne::de("Cette vidéo n'a pas pu être prise."))?.map_err(|e| Panne(e.0))?;
            if !l.infos.titre.is_empty() { r.nom = nom_sur(&l.infos.titre); }
            (r.public, r.secondes) = (l.infos.public, l.infos.secondes);
            let copie = self.mains.dossiers().racine.join("originaux").join(format!("{}.{}", r.empreinte, l.fichier.extension().unwrap_or_default().to_string_lossy()));
            std::fs::create_dir_all(copie.parent().expect("un dossier")).and_then(|_| std::fs::rename(&l.fichier, &copie).or_else(|_| std::fs::copy(&l.fichier, &copie).map(|_| ()))).map_err(|_| Panne::de("Pas assez de place pour garder l'original."))?;
            r.copie = copie;
            if !l.sous_titres && l.infos.secondes > lecture::LONGUE && !tout_de_suite { return Err(Panne::de(POUR_LA_NUIT)); }
        } else if r.genre == "vidéo" && r.lien.is_empty() {
            let (f, j) = (r.copie.clone(), jeton.clone());
            let s = tokio::task::spawn_blocking(move || mains::media::sonder(&f, &j)).await.map_err(|_| Panne::de("Vidéo illisible."))?.map_err(|e| Panne(e.0))?;
            r.secondes = s.secondes as u64;
            if r.secondes > lecture::LONGUE && !tout_de_suite { return Err(Panne::de(POUR_LA_NUIT)); }
        }
        let copie = r.copie.clone();
        let d: Document = tokio::task::spawn_blocking(move || extraire::extraire(&copie)).await.map_err(|_| Panne::de("Ce document n'a pas pu être lu."))??;
        self.transcrire(&d, jeton, suivi).await
    }

    async fn analyser(&self, r: &mut Recu, nuit: bool, jeton: &Jeton, suivi: Suivi<'_>) -> Result<(), Panne> {
        // 1. Le contenu complet. En ligne d'abord si c'est public et que Kayd l'a permis ; sinon, sur ce PC.
        let gardee = analyse::lire(self, &r.empreinte).filter(|f| f.note.is_empty() && !f.contenu.trim().is_empty());
        let deja_faite = match &gardee { Some(f) if f.public && !f.resume.is_empty() => Some(f.clone()), None if !r.lien.is_empty() && r.copie.as_os_str().is_empty() && !r.maintenant => match self.en_ligne_d_abord(&r.lien, jeton).await {
            Ok(f) => f,
            Err(t) => { r.apres = t.timestamp_millis(); return Err(Panne(format!("{PART_FINIE}{}. « Maintenant » la lit sur ton PC.", analyse::public::quand(t)))); }
        }, _ => None };
        if !jeton.vivant() { return Err(Panne::de(ARRETE)); }
        let transcription = match (&deja_faite, &gardee) { (Some(f), _) => { if !f.titre.is_empty() { r.nom = nom_sur(&f.titre); } r.public = true; f.contenu.clone() } (_, Some(f)) => f.contenu.clone(), _ => self.tout_lire(r, nuit, jeton, suivi).await? };
        if mots(&transcription).is_empty() { return Err(Panne::de("Aucun texte lisible dans ce document.")); }
        let genre = match r.genre.as_str() { "vidéo" => "video", "enregistrement" => "audio", "image" => "image", _ => "fichier" };
        let base = Fiche { id: r.empreinte.clone(), genre: genre.into(), titre: r.nom.clone(), source: if r.lien.is_empty() { r.nom.clone() } else { r.lien.clone() }, quand: chrono::DateTime::from_timestamp_millis(r.t).map(|t| t.with_timezone(&chrono::Local)), original: r.copie.clone(), public: r.public, ..Default::default() };
        // Gardé tout de suite : si la suite s'arrête, une heure d'écoute n'est pas à refaire.
        if gardee.is_none() { let _ = analyse::garder(self, &match &deja_faite { Some(f) => Fiche { id: base.id.clone(), quand: base.quand, ..f.clone() }, None => Fiche { contenu: transcription.clone(), ..base.clone() } }); }
        r.doutes = compter_doutes(&transcription);
        // 2. L'Archiviste : quel projet, un doublon ? Avant tout le reste : ce qui revient à un projet étanche se travaille dans son tiroir.
        suivi("Rangement", 0, 1);
        let (projet, proche) = match &r.projet { Some(p) => (Some(p.clone()), None), None => self.projet_probable(&transcription, jeton).await };
        (r.ressemble, r.projet) = (proche, projet.clone());
        if let Some(p) = projet.as_ref().filter(|p| self.memoire.etanche(p)) {
            r.espace = p.clone();
            garder(self, r)?;
            if let Some(f) = analyse::lire(self, &r.empreinte) { analyse::garder(self, &Fiche { espace: p.clone(), ..f })?; }
        }
        let base = Fiche { espace: r.espace.clone(), ..base };
        crate::apprendre::dans(&base.espace.clone(), self.ranger(r, base, deja_faite, transcription, jeton, suivi)).await
    }
    async fn ranger(&self, r: &mut Recu, base: Fiche, deja_faite: Option<Fiche>, transcription: String, jeton: &Jeton, suivi: Suivi<'_>) -> Result<(), Panne> {
        let projet = r.projet.clone();
        // 3. La version restructurée, morceau par morceau : rien n'est sauté. Un tableau est déjà propre.
        let restructure = if r.genre == "tableur" { transcription.clone() } else { self.mettre_au_propre(&transcription, jeton, suivi).await? };
        let (part, perdus) = couverture(&transcription, &restructure);
        r.couverture = Some(part);

        let dossier = match &projet { Some(p) => self.memoire.dossier_du_projet(p).unwrap_or(format!("Projets/{p}")) + "/Documents", None => "JARVIS/À classer".into() };
        let mut controle = format!("- Couverture : {part} %\n- Passages douteux : {}\n", r.doutes);
        if !perdus.is_empty() { controle += &format!("- ⚠ Nombres absents de la version au propre : {}\n", perdus.iter().take(40).cloned().collect::<Vec<_>>().join(", ")); }
        let ecoute = ["enregistrement", "vidéo"].contains(&r.genre.as_str());
        if !ecoute && transcription.contains("⚠[") { controle += "- Photo lue deux fois : ⚠[première lecture | deuxième lecture]\n"; }
        if ecoute { controle += "- Écouté sur ton PC : ⚠[mot] n'a pas été bien entendu, l'heure est entre crochets. Un nombre faux peut passer sans ⚠ : réécoute ceux qui comptent\n"; }
        if let Some(n) = &r.ressemble { controle += &format!("- Ressemble beaucoup à [[{}]]\n", Memoire::nom_de(n)); }
        let chemin = self.memoire.chemin_libre(&dossier, &r.nom);
        // 4. La fiche. Si elle rate, le document est rangé quand même : elle se refait d'un bouton.
        let base = Fiche { note: chemin.clone(), titre: r.nom.clone(), ..base };
        let fiche = match deja_faite {
            Some(f) => { let mut f = Fiche { id: base.id, note: base.note, quand: base.quand, espace: base.espace, ..f }; f.liens = self.liens_avec_les_notes(&f, jeton).await.unwrap_or_default(); f }
            None => match self.ficher_suivi(base.clone(), &transcription, jeton, suivi).await {
                Ok(f) => f,
                Err(p) if p.0 == ARRETE || self.ollama.version().await.is_none() => return Err(p),
                Err(p) => Fiche { contenu: transcription.clone(), doutes: vec![Point { texte: format!("La fiche n'a pas pu être faite : {}", p.0), endroit: String::new() }], ..base },
            },
        };
        let note = format!("---\nauteur: JARVIS\nsource: {}\ngenre: {}\noriginal: {}\n---\n{}\n# Contrôle\n{controle}{}\n# Transcription complète\n{}\n",
            if r.lien.is_empty() { r.nom.replace(['\n', ':'], " ") } else { r.lien.clone() }, r.genre, r.copie.file_name().unwrap_or_default().to_string_lossy(), restructure.trim(), fiche.en_markdown(), if r.genre == "tableur" { "(Les tableaux ci-dessus sont déjà complets.)" } else { transcription.trim() });
        let e = self.mains.note_ecrire(&chemin, &note, None, Origine::Agent("Archiviste".into()), "Document déposé");
        if e.etat != Etat::Fait { return Err(Panne(e.message)); }
        analyse::garder(self, &fiche)?;
        r.fiche = !fiche.resume.is_empty();
        r.note = Some(chemin);
        r.passages = if ecoute { vec![] } else { ecriture::passages(&transcription) };
        r.etat = "fini".into();
        self.memoire.actualiser()?;
        Ok(())
    }
    async fn mettre_au_propre(&self, transcription: &str, jeton: &Jeton, suivi: Suivi<'_>) -> Result<String, Panne> {
        let l = morceaux(transcription, 4500);
        let mut restructure = String::new();
        for (n, m) in l.iter().enumerate() {
            suivi("Mise au propre", n, l.len());
            let consigne = "Tu mets au propre un document en français, en Markdown : titres « ## », listes, définitions en gras, phrases corrigées. Garde TOUTES les informations, tous les chiffres et tous les noms. N'ajoute rien. Recopie les marques ⚠[…] telles quelles.";
            let v = self.interroger("Analyseur", consigne, m, &json!({ "type": "object", "properties": { "texte": { "type": "string" } }, "required": ["texte"] }), 0.0, jeton).await;
            match v {
                Ok(v) if couverture(m, v["texte"].as_str().unwrap_or("")).0 >= 60 => restructure += v["texte"].as_str().unwrap_or("").trim(),
                Err(p) if p.0 == ARRETE => return Err(p),
                // L'IA en a trop perdu : le texte d'origine vaut mieux.
                _ => { restructure += "⚠ Passage gardé tel quel : la mise au propre perdait des informations.\n\n"; restructure += m.trim(); }
            }
            restructure += "\n\n";
        }
        Ok(restructure)
    }
    /// Refait la fiche d'un document déjà rangé (ceux de la 0.2 n'en ont pas encore).
    pub async fn ficher_document(&self, empreinte: &str, jeton: &Jeton, suivi: Suivi<'_>) -> Result<(), Panne> {
        let r = liste(self).into_iter().find(|r| r.empreinte == empreinte && r.etat == "fini").ok_or(Panne::de("Ce document n'est pas encore lu."))?;
        let note = r.note.clone().unwrap_or_default();
        let contenu = match analyse::lire(self, empreinte).map(|f| f.contenu).filter(|t| !t.trim().is_empty()) {
            Some(t) => t,
            None => { let t = self.mains.note_lire(&note).map_err(|e| Panne(e.0))?; t.split_once("# Transcription complète\n").map_or(crate::memoire::note::sans_entete(&t).1.to_string(), |x| x.1.to_string()) }
        };
        let genre = match r.genre.as_str() { "vidéo" => "video", "enregistrement" => "audio", "image" => "image", _ => "fichier" };
        let base = Fiche { id: r.empreinte.clone(), genre: genre.into(), titre: r.nom.clone(), source: if r.lien.is_empty() { r.nom } else { r.lien }, quand: chrono::DateTime::from_timestamp_millis(r.t).map(|t| t.with_timezone(&chrono::Local)), original: r.copie, public: r.public, note, espace: r.espace.clone(), ..Default::default() };
        let f = crate::apprendre::dans(&r.espace, self.ficher_suivi(base, &contenu, jeton, suivi)).await?;
        analyse::garder(self, &f)?;
        modifier(self, empreinte, |r| r.fiche = true).map(|_| ())
    }

    /// Le projet dont les notes ressemblent le plus à ce texte, si c'est net. Et la note presque identique, s'il y en a une.
    async fn projet_probable(&self, texte: &str, jeton: &Jeton) -> (Option<String>, Option<String>) {
        let essai = async {
            let modele = self.modele_recherche().await.ok_or(Panne::de(""))?;
            let modele = modele.as_str();
            while self.memoire.reste_a_vectoriser() { self.memoire.vectoriser(&self.ollama, modele, 256, jeton).await?; }
            // Le début, le milieu et la fin suffisent pour situer un document.
            let m = morceaux(texte, 1500);
            let choisis: Vec<String> = [0, m.len() / 2, m.len() - 1].iter().map(|i| recherche::preparer(modele, false, "", &m[*i])).collect();
            let v = self.ollama.vecteurs(modele, &choisis, jeton).await?;
            let mut centre = vec![0.0; v[0].len()];
            for x in &v { for (a, b) in centre.iter_mut().zip(x) { *a += b; } }
            let centre = recherche::normaliser(centre);
            // Un document commun peut entrer dans un projet étanche ; l'inverse n'existe pas.
            let mut toutes: Vec<(f32, String)> = Vec::new();
            for m in std::iter::once(self.memoire.clone()).chain(self.memoire.toutes_scellees().into_iter().map(|x| x.1)) {
                let noms: BTreeMap<i64, String> = m.fiches()?.into_iter().map(|f| (f.id, f.chemin)).collect();
                toutes.extend(m.centres()?.iter().filter_map(|(id, c)| Some((recherche::ressemblance(&centre, c), noms.get(id)?.clone()))));
            }
            let mut par: Vec<(f32, &String)> = toutes.iter().map(|(s, c)| (*s, c)).collect();
            par.sort_by(|a, b| b.0.total_cmp(&a.0));
            let proche = par.first().filter(|p| p.0 > 0.93).map(|p| p.1.clone());
            // Net : les deux notes les plus proches sont du même projet. Sinon, les 5 plus proches votent.
            let deux: Vec<Option<String>> = par.iter().take(2).map(|p| self.memoire.projet(p.1)).collect();
            if let [Some(a), Some(b)] = &deux[..] { if a == b { return Ok((Some(a.clone()), proche)); } }
            let mut votes: BTreeMap<String, f32> = BTreeMap::new();
            for (s, c) in par.iter().take(5) { if let Some(p) = self.memoire.projet(c) { *votes.entry(p).or_default() += s; } }
            let total: f32 = par.iter().take(5).map(|p| p.0).sum();
            // Pas net, mais un projet étanche en est proche : dans le doute, il va chez lui.
            let scelle = votes.keys().find(|p| self.memoire.etanche(p) && par.iter().take(5).filter(|x| x.0 > 0.4 && self.memoire.projet(x.1).as_ref() == Some(p)).count() >= 2).cloned();
            let gagnant = votes.into_iter().max_by(|a, b| a.1.total_cmp(&b.1)).filter(|(_, s)| *s > total * 0.55).map(|x| x.0).or(scelle);
            let proche = proche.filter(|n| self.memoire.etanche_de(n).is_none_or(|e| gagnant.as_ref() == Some(&e)));
            Ok::<_, Panne>((gagnant, proche))
        };
        essai.await.unwrap_or((None, None))
    }
}

/// Pour l'affichage : un résumé sans contenu, et sans ceux d'un projet étanche.
pub fn vue(c: &Coeur) -> Value {
    let mut l = liste_de(c, "");
    l.reverse();
    json!({ "documents": l.iter().take(200).collect::<Vec<_>>(), "attente": l.iter().filter(|r| r.etat == EN_ATTENTE).count(), "depot": dossier_general(c) })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn compare_deux_lectures() {
        assert_eq!(comparer("Le prix est de 12 euros\nMerci", "Le prix est de 12 euros\nMerci"), ("Le prix est de 12 euros\nMerci".into(), 0));
        assert_eq!(comparer("Le prix est de 12 euros\nMerci", "Le prix est de 72 euros.\nMerci"), ("Le prix est de ⚠[12 | 72] euros\nMerci".into(), 1));
        assert_eq!(comparer("un deux trois", "un trois").0, "un ⚠[deux] trois");
        assert_eq!(comparer("un trois", "un deux trois").0, "un ⚠[deux] trois");
    }
    #[test]
    fn mesure_la_couverture() {
        let o = "Espacer les tomates de 50 cm. Arroser 20 minutes le matin.";
        assert_eq!(couverture(o, "## Tomates\n- Espacement : espacer de 50 cm\n- Arrosage : arroser 20 minutes, le matin"), (100, vec![]));
        let (p, perdus) = couverture(o, "Les tomates se plantent espacées.");
        assert!(p < 60 && perdus == ["20", "50"], "{p} {perdus:?}");
    }
    #[test]
    fn coupe_sans_rien_perdre() {
        let t = format!("{}\nfin é{}", "Une phrase. ".repeat(900), "x".repeat(9000));
        let m = morceaux(&t, 4500);
        assert!(m.iter().all(|x| x.len() <= 4500) && m.concat() == t, "{:?}", m.iter().map(String::len).collect::<Vec<_>>());
    }
}
