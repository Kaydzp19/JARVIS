//! Brancher la mémoire de JARVIS à Claude Desktop ou Claude Code : une entrée dans LEUR fichier de réglages.
//! Demandé par Kayd, confirmé par le verrou « Modifier le système », avec une sauvegarde du fichier d'avant.

use crate::programmes::{commande, Programme};
use crate::{rangement, Refus};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum Logiciel {
    ClaudeDesktop,
    ClaudeCode,
}
impl Logiciel {
    pub fn nom(self) -> &'static str {
        match self { Logiciel::ClaudeDesktop => "Claude Desktop", Logiciel::ClaudeCode => "Claude Code" }
    }
    /// Le fichier de réglages où JARVIS s'inscrit.
    fn fichier(self) -> Option<PathBuf> {
        match self {
            Logiciel::ClaudeDesktop => dirs::config_dir().map(|d| d.join("Claude").join("claude_desktop_config.json")),
            Logiciel::ClaudeCode => dirs::home_dir().map(|d| d.join(".claude").join("settings.json")),
        }
    }
    pub fn installe(self) -> bool {
        match self {
            Logiciel::ClaudeDesktop => self.fichier().and_then(|f| f.parent().map(Path::is_dir)).unwrap_or(false),
            Logiciel::ClaudeCode => crate::programmes::trouver(Programme::Claude).is_some(),
        }
    }
    pub fn relie(self) -> bool {
        self.fichier().and_then(|f| std::fs::read_to_string(f).ok()).is_some_and(|t| t.contains("--mcp") || t.contains("--fin-de-seance"))
    }
}

/// L'entrée de JARVIS dans la configuration de Claude Desktop ; tout le reste est gardé tel quel.
fn serveur(mut v: Value, exe: &str, actif: bool) -> Option<Value> {
    let o = v.as_object_mut()?;
    if actif {
        o.entry("mcpServers").or_insert(json!({})).as_object_mut()?.insert("jarvis".into(), json!({ "command": exe, "args": ["--mcp"] }));
    } else if let Some(s) = o.get_mut("mcpServers").and_then(Value::as_object_mut) { s.remove("jarvis"); }
    Some(v)
}
/// Le rappel de fin de séance de Claude Code.
fn fin_de_seance(mut v: Value, exe: &str, actif: bool) -> Option<Value> {
    let o = v.as_object_mut()?;
    if !actif && !o.contains_key("hooks") { return Some(v); }
    let l = o.entry("hooks").or_insert(json!({})).as_object_mut()?.entry("SessionEnd").or_insert(json!([])).as_array_mut()?;
    l.retain(|x| !x.to_string().contains("--fin-de-seance"));
    if actif { l.push(json!({ "hooks": [{ "type": "command", "command": format!("\"{exe}\" --fin-de-seance") }] })); }
    Some(v)
}

pub(crate) fn relier(l: Logiciel, actif: bool, sauvegardes: &Path) -> Result<(), Refus> {
    if !l.installe() { return Err(Refus::de(format!("{} n'est pas installé sur ce PC.", l.nom()))); }
    let exe = std::env::current_exe()?.to_string_lossy().trim_start_matches(r"\\?\").to_string();
    let f = l.fichier().ok_or_else(|| Refus::de("Dossier introuvable."))?;
    let avant = match std::fs::read_to_string(&f) {
        Ok(t) => Some(t),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => None,
        Err(e) => return Err(e.into()),
    };
    let v: Value = match avant.as_deref().map(|t| t.trim_start_matches('\u{feff}').trim()) {
        None | Some("") => json!({}),
        Some(t) => serde_json::from_str(t).map_err(|_| Refus::de(format!("Le fichier de réglages de {} est abîmé : je n'y touche pas.", l.nom())))?,
    };
    let v = match l { Logiciel::ClaudeDesktop => serveur(v, &exe, actif), Logiciel::ClaudeCode => fin_de_seance(v, &exe, actif) }
        .ok_or_else(|| Refus::de(format!("Le fichier de réglages de {} a une forme inattendue : je n'y touche pas.", l.nom())))?;
    if let Some(t) = &avant {
        let nom = format!("{}-{}.json", if l == Logiciel::ClaudeDesktop { "claude-desktop" } else { "claude-code" }, chrono::Local::now().format("%Y%m%d%H%M%S"));
        rangement::ecrire_atomique(&sauvegardes.join(nom), t.as_bytes())?;
    }
    // Claude Code range ses serveurs lui-même : on passe par sa propre commande.
    if l == Logiciel::ClaudeCode {
        let lancer = |a: &[&str]| commande(Programme::Claude, a).ok_or_else(|| Refus::de("Claude Code est introuvable.")).and_then(|mut c| Ok(c.output()?.status.success()));
        let _ = lancer(&["mcp", "remove", "--scope", "user", "jarvis"])?;
        if actif && !lancer(&["mcp", "add", "--scope", "user", "jarvis", "--", &exe, "--mcp"])? { return Err(Refus::de("Claude Code a refusé le branchement.")); }
    }
    rangement::ecrire_atomique(&f, serde_json::to_string_pretty(&v).map_err(|e| Refus::de(e.to_string()))?.as_bytes())?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn garde_les_reglages_des_autres() {
        let v = json!({ "theme": "sombre", "mcpServers": { "autre": { "command": "x" } } });
        let a = serveur(v.clone(), r"C:\J\jarvis.exe", true).unwrap();
        assert_eq!((a["theme"].as_str(), a["mcpServers"]["autre"]["command"].as_str(), a["mcpServers"]["jarvis"]["args"][0].as_str()), (Some("sombre"), Some("x"), Some("--mcp")));
        assert_eq!(serveur(a, "", false).unwrap(), v);
        assert!(serveur(json!([1]), "x", true).is_none() && serveur(json!({ "mcpServers": 3 }), "x", true).is_none());
        let v = json!({ "hooks": { "SessionEnd": [{ "hooks": [{ "type": "command", "command": "autre" }] }] } });
        let une = fin_de_seance(v.clone(), "j", true).unwrap();
        let deux = fin_de_seance(une.clone(), "j", true).unwrap();
        assert_eq!((une["hooks"]["SessionEnd"].as_array().unwrap().len(), &une), (2, &deux), "jamais deux fois");
        assert_eq!(fin_de_seance(deux, "j", false).unwrap(), v);
    }
}
