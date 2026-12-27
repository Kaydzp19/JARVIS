//! Les IA en ligne, branchées par le compte de Kayd. Elles reçoivent du texte et rendent du texte : aucun outil, aucun geste sur le PC.

use crate::claude::{self, Reponse};
use crate::modeles::Source;
use crate::ollama::Effort;
use crate::{Coeur, Panne};
use mains::{Jeton, Mains};
use serde_json::{json, Value};
use std::path::Path;

#[allow(clippy::too_many_arguments)]
pub(crate) async fn demander(source: Source, modele: &str, effort: Effort, consigne: &str, question: &str, dossier: &Path, m: &Mains, jeton: &Jeton, morceau: impl FnMut(&str) + Send) -> Result<Reponse, Panne> {
    let _ = (source, modele, effort, consigne, question, dossier, m, jeton, morceau);
    Err(Panne::de("Cette IA n'est pas encore branchée."))
}
pub(crate) fn public(texte: &str) -> Result<(), String> { let _ = texte; Err("Cette IA n'est pas encore branchée.".into()) }

/// Ce que la page Modèles montre de chaque IA en ligne.
pub(crate) async fn vue(c: &Coeur, ajoute: &dyn Fn(&str) -> bool) -> Vec<Value> {
    let r = c.reglages();
    let pourquoi = if !r.claude_actif { "Pas branché. Ouvre « Connexions »." } else if claude::cle_payante() { "Une clé payante existe sur ce PC : retire-la." } else if !claude::installe() { "Claude Code n'est pas installé." } else { "" };
    let modeles: Vec<Value> = ["haiku", "sonnet", "opus", "fable"].iter().map(|n| json!({ "nom": n, "ajoute": ajoute(&format!("claude:{n}")) })).collect();
    vec![json!({ "id": "claude", "nom": "Claude", "pret": pourquoi.is_empty(), "pourquoi": pourquoi, "modeles": modeles })]
}
