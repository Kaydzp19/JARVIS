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
/// (absent, a_finir, branche ou panne ; en clair)
pub fn etat(source: Source, m: &Mains) -> (&'static str, String) { let _ = (source, m); ("absent", "Pas encore branché.".into()) }
pub fn quitter(source: Source, m: &Mains) -> Result<(), Panne> { let _ = (source, m); Ok(()) }
pub async fn cle_gemini(m: &Mains, cle: &str) -> Result<(), Panne> { let _ = (m, cle); Err(Panne::de("Cette IA n'est pas encore branchée.")) }
impl Coeur {
    /// Un vrai petit message, envoyé quand Kayd clique sur « Tester ».
    pub async fn en_ligne_essayer(&self, source: Source, jeton: &Jeton) -> Result<String, Panne> {
        let debut = std::time::Instant::now();
        let (consigne, question, dossier) = ("Réponds en un seul mot.", "Réponds par le seul mot : bonjour", self.mains.dossiers().travail());
        let r = self.reglages();
        if source == Source::Claude {
            if !r.claude_actif { return Err(Panne::de("Allume d'abord Claude.")); }
            return match claude::demander("haiku", consigne, question, &dossier, jeton, |_| {}).await {
                Ok(r) => { let _ = self.budget.compter(r.cout, r.forfait.clone()); Ok(format!("Claude a répondu en {:.1} s.", debut.elapsed().as_secs_f64())) }
                Err((p, f)) => { let _ = self.budget.compter(0.0, f); Err(p) }
            };
        }
        let (p, d) = etat(source, &self.mains);
        if p != "branche" { return Err(Panne(d)); }
        let modele = self.modeles.carte().miens.iter().find_map(|m| crate::modeles::lire_cle(&m.cle).filter(|x| x.0 == source).map(|x| x.1.to_string())).unwrap_or("defaut".into());
        demander(source, &modele, Effort::Rapide, consigne, question, &dossier, &self.mains, jeton, |_| {}).await.map(|_| format!("{} a répondu en {:.1} s.", source.nom(), debut.elapsed().as_secs_f64()))
    }
}
pub(crate) fn public(texte: &str) -> Result<(), String> { let _ = texte; Err("Cette IA n'est pas encore branchée.".into()) }

/// Ce que la page Modèles montre de chaque IA en ligne.
pub(crate) async fn vue(c: &Coeur, ajoute: &dyn Fn(&str) -> bool) -> Vec<Value> {
    let r = c.reglages();
    let pourquoi = if !r.claude_actif { "Pas branché. Ouvre « Connexions »." } else if claude::cle_payante() { "Une clé payante existe sur ce PC : retire-la." } else if !claude::installe() { "Claude Code n'est pas installé." } else { "" };
    let modeles: Vec<Value> = ["haiku", "sonnet", "opus", "fable"].iter().map(|n| json!({ "nom": n, "ajoute": ajoute(&format!("claude:{n}")) })).collect();
    vec![json!({ "id": "claude", "nom": "Claude", "pret": pourquoi.is_empty(), "pourquoi": pourquoi, "modeles": modeles })]
}
