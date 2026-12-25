//! Le dépôt de documents. L'Analyseur transcrit tout, puis restructure ; l'Archiviste range et prévient.
//!
//! - l'original n'est jamais modifié : une copie est gardée hors du coffre ;
//! - une photo est lue DEUX fois : là où les lectures diffèrent, le passage est marqué ⚠ ;
//! - la version restructurée est comparée à la transcription par du code : ce qui manque est écrit noir sur blanc.

pub mod ecriture;
pub mod extraire;

use crate::memoire::{recherche, Memoire};
use crate::sensible::simplifier;
use crate::{Coeur, Panne, ARRETE};
use base64::Engine;
use extraire::{Document, Page};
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
}

const EN_ATTENTE: &str = "en attente";

fn registre(c: &Coeur) -> PathBuf {
    c.mains.dossiers().racine.join("documents.json")
}
pub fn liste(c: &Coeur) -> Vec<Recu> {
    mains::lire_json(&registre(c)).unwrap_or_default()
}
fn garder(c: &Coeur, r: &Recu) -> Result<(), Panne> {
    let mut l = liste(c);
    match l.iter_mut().find(|x| x.empreinte == r.empreinte) { Some(x) => *x = r.clone(), None => l.push(r.clone()) }
    mains::ecrire_json(&registre(c), &l).map_err(|e| Panne(e.0))
}
/// Le dossier général de dépôt. Chaque projet a aussi le sien, dans le coffre : « <projet>/Dépôt ».
pub fn dossier_general(c: &Coeur) -> PathBuf {
    c.mains.dossiers().racine.join("depot")
}

/// Reçoit un fichier choisi par Kayd : une copie est gardée, l'original n'est pas touché.
pub fn recevoir(c: &Coeur, fichier: &Path, projet: Option<String>) -> Result<Recu, Panne> {
    let genre = extraire::genre(fichier).ok_or(Panne::de("Je ne sais pas encore lire ce type de fichier."))?;
    let octets = std::fs::read(fichier).map_err(|_| Panne::de("Fichier illisible, ou encore dans iCloud."))?;
    let empreinte = mains::empreinte_octets(&octets);
    if let Some(d) = liste(c).into_iter().find(|r| r.empreinte == empreinte) {
        return if d.etat == EN_ATTENTE || d.etat == "fini" { Err(Panne::de(format!("Déjà reçu : « {} ».", d.nom))) } else { let d = Recu { etat: EN_ATTENTE.into(), ..d }; garder(c, &d)?; Ok(d) };
    }
    let ext = fichier.extension().unwrap_or_default().to_string_lossy().to_lowercase();
    let copie = c.mains.dossiers().racine.join("originaux").join(format!("{empreinte}.{ext}"));
    mains::ecrire_atomique(&copie, &octets).map_err(|_| Panne::de("Pas assez de place pour garder l'original."))?;
    let nom = fichier.file_stem().unwrap_or_default().to_string_lossy().into_owned();
    let r = Recu { empreinte, t: chrono::Local::now().timestamp_millis(), nom, genre: genre.into(), etat: EN_ATTENTE.into(), note: None, projet, couverture: None, doutes: 0, ressemble: None, copie, ..Default::default() };
    garder(c, &r)?;
    c.mains.journal.ecrire(Journal::Note { quoi: format!("document reçu : {genre}") });
    Ok(r)
}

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
            let (cle, date) = (p.to_string_lossy().into_owned(), m.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map_or(0, |d| d.as_millis() as i64));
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

impl Coeur {
    /// Traite le prochain document en attente. `None` : plus rien à faire.
    pub async fn traiter_document(&self, jeton: &Jeton, suivi: &(dyn Fn(&str, usize, usize) + Send + Sync)) -> Option<Result<Recu, Panne>> {
        let mut r = liste(self).into_iter().find(|r| r.etat == EN_ATTENTE)?;
        let fait = self.analyser(&mut r, jeton, suivi).await;
        if let Err(p) = &fait {
            if p.0 == ARRETE { return Some(Err(p.clone())); } // il reste en attente
            r.etat = p.0.clone();
        }
        let garde = garder(self, &r);
        Some(fait.and(garde).map(|_| r))
    }

    async fn analyser(&self, r: &mut Recu, jeton: &Jeton, suivi: &(dyn Fn(&str, usize, usize) + Send + Sync)) -> Result<(), Panne> {
        let copie = r.copie.clone();
        let d: Document = tokio::task::spawn_blocking(move || extraire::extraire(&copie)).await.map_err(|_| Panne::de("Ce document n'a pas pu être lu."))??;
        // 1. La transcription complète
        let total = d.pages.len();
        let (mut transcription, mut photos) = (String::new(), 0);
        for (n, p) in d.pages.iter().enumerate() {
            suivi("Lecture", n, total);
            let t = match p { Page::Texte(t) => t.clone(), Page::Image(o) => { photos += 1; let (t, k) = self.lire_photo(o, jeton).await?; r.doutes += k; t }
                Page::Audio(f) => {
                    let o = self.oreille.get().ok_or(Panne::de("Le module Voix manque pour lire cet enregistrement."))?;
                    let t = tokio::task::block_in_place(|| o(f, jeton, &|n, t| suivi("Écoute", n, t)))?;
                    r.doutes += t.matches("⚠[").count();
                    t
                } };
            if total > 1 { transcription += &format!("### Page {}\n", n + 1); }
            transcription += t.trim();
            transcription += "\n\n";
        }
        if mots(&transcription).is_empty() { return Err(Panne::de("Aucun texte lisible dans ce document.")); }
        // 2. La version restructurée, morceau par morceau : rien n'est sauté
        let l = morceaux(&transcription, 4500);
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
        let (part, perdus) = couverture(&transcription, &restructure);
        r.couverture = Some(part);

        // 3. L'Archiviste : quel projet, un doublon ?
        suivi("Rangement", 0, 1);
        let (projet, proche) = match &r.projet { Some(p) => (Some(p.clone()), None), None => self.projet_probable(&transcription, jeton).await };
        r.ressemble = proche;
        r.projet = projet.clone();
        let dossier = match &projet { Some(p) => self.memoire.dossier_du_projet(p).unwrap_or(format!("Projets/{p}")) + "/Documents", None => "JARVIS/À classer".into() };
        let mut controle = format!("- Couverture : {part} %\n- Passages douteux : {}\n", r.doutes);
        if !perdus.is_empty() { controle += &format!("- ⚠ Nombres absents de la version au propre : {}\n", perdus.iter().take(40).cloned().collect::<Vec<_>>().join(", ")); }
        if photos > 0 { controle += "- Photo lue deux fois : ⚠[première lecture | deuxième lecture]\n"; }
        if d.genre == "enregistrement" { controle += "- Écouté sur ton PC : ⚠[mot] n'a pas été bien entendu, l'heure est entre crochets\n"; }
        if let Some(n) = &r.ressemble { controle += &format!("- Ressemble beaucoup à [[{}]]\n", Memoire::nom_de(n)); }
        let note = format!("---\nauteur: JARVIS\nsource: {}\ngenre: {}\noriginal: {}\n---\n{}\n# Contrôle\n{controle}\n# Transcription complète\n{}\n",
            r.nom.replace(['\n', ':'], " "), d.genre, r.copie.file_name().unwrap_or_default().to_string_lossy(), restructure.trim(), transcription.trim());
        let chemin = self.memoire.chemin_libre(&dossier, &r.nom);
        let e = self.mains.note_ecrire(&chemin, &note, None, Origine::Agent("Archiviste".into()), "Document déposé");
        if e.etat != Etat::Fait { return Err(Panne(e.message)); }
        r.note = Some(chemin);
        if photos > 0 { r.passages = ecriture::passages(&transcription); }
        r.etat = "fini".into();
        self.memoire.actualiser()?;
        Ok(())
    }

    /// Une photo lue deux fois : le texte, et le nombre de passages douteux.
    pub async fn lire_photo(&self, octets: &[u8], jeton: &Jeton) -> Result<(String, usize), Panne> {
        let l = self.ollama.modeles().await?;
        let voulu = self.modele_nuit().await?;
        let modele = l.iter().find(|m| m.nom == voulu && m.vision).or_else(|| l.iter().filter(|m| m.vision).max_by_key(|m| m.octets)).map(|m| m.nom.clone())
            .ok_or(Panne::de("Aucun modèle installé ne sait lire une image."))?;
        let image = base64::engine::general_purpose::STANDARD.encode(octets);
        let mut lectures = Vec::new();
        let conseil = ecriture::conseil(self);
        for (consigne, temperature) in [("Transcris tout le texte de cette image, mot à mot, ligne par ligne, sans rien corriger ni ajouter. Mot illisible : [?].", 0.0), ("Recopie exactement ce qui est écrit sur cette page, du haut vers le bas. N'invente rien. Mot illisible : [?].", 0.3)] {
            let consigne = if lectures.is_empty() { format!("{consigne}{conseil}") } else { consigne.to_string() };
            let messages = [json!({ "role": "user", "content": consigne, "images": [image] })];
            let debut = std::time::Instant::now();
            let r = self.ollama.discuter(crate::ollama::Question { modele: &modele, messages: &messages, outils: &[], contexte: 8192, temperature, format: None }, jeton, |_| {}).await?;
            self.mains.journal.ecrire(Journal::Ia { modele: modele.clone(), raison: "Analyseur".into(), reussi: true, ms: debut.elapsed().as_millis() as u64, jetons_lus: r.jetons_lus, jetons_ecrits: r.jetons_ecrits });
            lectures.push(r.texte.trim().to_string());
        }
        let (t, k) = comparer(&lectures[0], &lectures[1]);
        Ok((t, k + lectures[0].matches("[?]").count()))
    }

    /// Le projet dont les notes ressemblent le plus à ce texte, si c'est net. Et la note presque identique, s'il y en a une.
    async fn projet_probable(&self, texte: &str, jeton: &Jeton) -> (Option<String>, Option<String>) {
        let essai = async {
            let installes: Vec<String> = self.ollama.modeles().await?.into_iter().map(|m| m.nom).collect();
            let modele = Memoire::modele_vecteurs(&installes).ok_or(Panne::de(""))?;
            while self.memoire.reste_a_vectoriser() { self.memoire.vectoriser(&self.ollama, modele, 256, jeton).await?; }
            // Le début, le milieu et la fin suffisent pour situer un document.
            let m = morceaux(texte, 1500);
            let choisis: Vec<String> = [0, m.len() / 2, m.len() - 1].iter().map(|i| recherche::preparer(modele, false, "", &m[*i])).collect();
            let v = self.ollama.vecteurs(modele, &choisis, jeton).await?;
            let mut centre = vec![0.0; v[0].len()];
            for x in &v { for (a, b) in centre.iter_mut().zip(x) { *a += b; } }
            let centre = recherche::normaliser(centre);
            let noms: BTreeMap<i64, String> = self.memoire.fiches()?.into_iter().map(|f| (f.id, f.chemin)).collect();
            let mut par: Vec<(f32, &String)> = self.memoire.centres()?.iter().filter_map(|(id, c)| Some((recherche::ressemblance(&centre, c), noms.get(id)?))).collect();
            par.sort_by(|a, b| b.0.total_cmp(&a.0));
            let proche = par.first().filter(|p| p.0 > 0.93).map(|p| p.1.clone());
            // Net : les deux notes les plus proches sont du même projet. Sinon, les 5 plus proches votent.
            let deux: Vec<Option<String>> = par.iter().take(2).map(|p| self.memoire.projet(p.1)).collect();
            if let [Some(a), Some(b)] = &deux[..] { if a == b { return Ok((Some(a.clone()), proche)); } }
            let mut votes: BTreeMap<String, f32> = BTreeMap::new();
            for (s, c) in par.iter().take(5) { if let Some(p) = self.memoire.projet(c) { *votes.entry(p).or_default() += s; } }
            let total: f32 = par.iter().take(5).map(|p| p.0).sum();
            let gagnant = votes.into_iter().max_by(|a, b| a.1.total_cmp(&b.1)).filter(|(_, s)| *s > total * 0.55).map(|x| x.0);
            Ok::<_, Panne>((gagnant, proche))
        };
        essai.await.unwrap_or((None, None))
    }
}

/// Pour l'affichage : un résumé sans contenu.
pub fn vue(c: &Coeur) -> Value {
    let mut l = liste(c);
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
