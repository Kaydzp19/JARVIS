//! Les IA en ligne, branchées par le compte de Kayd. Elles reçoivent du texte et rendent du texte : aucun outil, aucun geste sur le PC.
//! ChatGPT, Gemini et Grok : `nuages`. Claude : `claude`.

use crate::claude::{self, Reponse};
use crate::modeles::Source;
use crate::nuages::{self, Nuage, DEFAUT};
use crate::ollama::Effort;
use crate::{Coeur, Panne};
use mains::{Jeton, Mains};
use serde_json::{json, Value};
use std::path::Path;
use std::sync::Mutex;
use std::time::{Duration, Instant};

pub(crate) use nuages::public;

fn nuage(s: Source) -> Option<Nuage> { match s { Source::Chatgpt => Some(Nuage::Chatgpt), Source::Gemini => Some(Nuage::Gemini), Source::Grok => Some(Nuage::Grok), _ => None } }
fn inconnue() -> Panne { Panne::de("Cette IA est inconnue.") }

#[allow(clippy::too_many_arguments)]
pub(crate) async fn demander(source: Source, modele: &str, effort: Effort, consigne: &str, question: &str, dossier: &Path, m: &Mains, jeton: &Jeton, morceau: impl FnMut(&str) + Send) -> Result<Reponse, Panne> {
    nuages::demander(nuage(source).ok_or_else(inconnue)?, modele, effort, consigne, question, dossier, m, jeton, morceau).await
}
/// (absent, a_finir, branche ou panne ; en clair)
pub async fn etat(source: Source, m: &Mains) -> (&'static str, String) { match nuage(source) { Some(n) => nuages::etat(n, m).await, None => ("absent", String::new()) } }
pub async fn quitter(source: Source, m: &Mains) -> Result<(), Panne> {
    let n = nuage(source).ok_or_else(inconnue)?;
    oublier_liste(n);
    // Un programme absent n'a rien à oublier.
    if !nuages::installe(n) { return Ok(()); }
    nuages::deconnecter(n, m).await
}
/// La clé va dans le coffre de Windows. Refusée par Google : elle n'y reste pas, et l'ancienne revient.
pub async fn cle_gemini(m: &Mains, cle: &str) -> Result<(), Panne> {
    let cle = cle.trim();
    if !(20..=200).contains(&cle.len()) || !cle.chars().all(|c| c.is_ascii_alphanumeric() || "-_.".contains(c)) { return Err(Panne::de("Cette clé n'a pas la bonne forme. Copie-la en entier depuis Google AI Studio.")); }
    let avant = m.secret_lire(nuages::CLE_GEMINI);
    m.secret_garder(nuages::CLE_GEMINI, cle).map_err(|r| Panne(r.0))?;
    oublier_liste(Nuage::Gemini);
    let (etat, detail) = nuages::etat(Nuage::Gemini, m).await;
    if etat == "branche" { return Ok(()); }
    let _ = match avant { Some(a) => m.secret_garder(nuages::CLE_GEMINI, &a), None => m.secret_oublier(nuages::CLE_GEMINI) };
    Err(Panne(detail))
}

impl Coeur {
    /// Un vrai petit message, envoyé quand Kayd clique sur « Tester ».
    pub async fn en_ligne_essayer(&self, source: Source, jeton: &Jeton) -> Result<String, Panne> {
        let debut = Instant::now();
        let (consigne, question, dossier) = ("Réponds en un seul mot.", "Réponds par le seul mot : bonjour", self.mains.dossiers().travail());
        let _ = std::fs::create_dir_all(&dossier);
        if source == Source::Claude {
            if !self.reglages().claude_actif { return Err(Panne::de("Allume d'abord Claude.")); }
            self.budget.autorise(&self.reglages(), true).map_err(Panne)?;
            return match claude::demander("haiku", consigne, question, &dossier, jeton, |_| {}).await {
                Ok(r) => { let _ = self.budget.compter(r.cout, r.forfait.clone()); Ok(format!("Claude a répondu en {:.1} s.", debut.elapsed().as_secs_f64())) }
                Err((p, f)) => { let _ = self.budget.compter(0.0, f); Err(p) }
            };
        }
        let (p, d) = etat(source, &self.mains).await;
        if p != "branche" { return Err(Panne(d)); }
        let modele = self.modeles.carte().miens.iter().find_map(|m| crate::modeles::lire_cle(&m.cle).filter(|x| x.0 == source).map(|x| x.1.to_string())).unwrap_or(DEFAUT.into());
        demander(source, &modele, Effort::Rapide, consigne, question, &dossier, &self.mains, jeton, |_| {}).await.map(|_| format!("{} a répondu en {:.1} s.", source.nom(), debut.elapsed().as_secs_f64()))
    }
}

/// La liste des modèles demande de lancer un programme ou d'appeler Google : gardée dix minutes.
type Listes = Vec<(Nuage, Instant, Vec<String>)>;
static LISTES: Mutex<Listes> = Mutex::new(Vec::new());
fn listes() -> std::sync::MutexGuard<'static, Listes> { LISTES.lock().unwrap_or_else(|p| p.into_inner()) }
fn oublier_liste(n: Nuage) { listes().retain(|x| x.0 != n); }
async fn liste(n: Nuage, m: &Mains) -> Vec<String> {
    if let Some(x) = listes().iter().find(|x| x.0 == n && x.1.elapsed() < Duration::from_secs(600)) { return x.2.clone(); }
    let l = nuages::modeles(n, m).await;
    oublier_liste(n);
    if !l.is_empty() { listes().push((n, Instant::now(), l.clone())); }
    l
}

/// Ce que la page Modèles montre de chaque IA en ligne. Une IA que Kayd n'a pas allumée n'est jamais interrogée.
pub(crate) async fn vue(c: &Coeur, ajoute: &(dyn Fn(&str) -> bool + Sync)) -> Vec<Value> {
    let r = c.reglages();
    const A_BRANCHER: &str = "Pas branché. Ouvre « Connexions ».";
    let pourquoi = if !r.claude_actif { A_BRANCHER } else if claude::cle_payante() { "Une clé payante existe sur ce PC : retire-la." } else if !claude::installe() { "Claude Code n'est pas installé." } else { "" };
    let modeles: Vec<Value> = ["haiku", "sonnet", "opus", "fable"].iter().map(|n| json!({ "nom": n, "ajoute": ajoute(&format!("claude:{n}")) })).collect();
    let mut v = vec![json!({ "id": "claude", "nom": "Claude", "pret": pourquoi.is_empty(), "pourquoi": pourquoi, "modeles": modeles })];
    let actives: Vec<Nuage> = [Source::Chatgpt, Source::Gemini, Source::Grok].into_iter().filter(|s| r.nuages.contains(s)).filter_map(nuage).collect();
    let mut lues = futures_util::future::join_all(actives.iter().map(|n| liste(*n, &c.mains))).await.into_iter();
    for n in Nuage::TOUS {
        let l = if actives.contains(&n) { lues.next().unwrap_or_default() } else { vec![] };
        let pourquoi = if !actives.contains(&n) { A_BRANCHER } else if l.is_empty() { "Ne répond pas. Ouvre « Connexions » et clique sur « Tester »." } else { "" };
        v.push(json!({ "id": n.id(), "nom": n.nom(), "pret": pourquoi.is_empty(), "pourquoi": pourquoi, "modeles": l.iter().map(|m| json!({ "nom": m, "ajoute": ajoute(&format!("{}:{m}", n.id())) })).collect::<Vec<_>>() }));
    }
    v
}
