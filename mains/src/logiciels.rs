//! Les logiciels que JARVIS sait installer à la demande : une liste fermée, dans le code. Rien d'autre ne peut être installé.

use crate::programmes::{commande, Programme};
use crate::{Jeton, Refus};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum Connecteur { Ollama, Obsidian, Icloud, ClaudeCode, Codex, YtDlp, Deno, Ffmpeg }

impl Connecteur {
    pub const TOUS: [Connecteur; 8] = [Connecteur::Ollama, Connecteur::Obsidian, Connecteur::Icloud, Connecteur::ClaudeCode, Connecteur::Codex, Connecteur::YtDlp, Connecteur::Deno, Connecteur::Ffmpeg];
    pub fn nom(self) -> &'static str { match self { Connecteur::Ollama => "Ollama", Connecteur::Obsidian => "Obsidian", Connecteur::Icloud => "iCloud pour Windows", Connecteur::ClaudeCode => "Claude Code", Connecteur::Codex => "Codex (ChatGPT)", Connecteur::YtDlp => "yt-dlp", Connecteur::Deno => "Deno", Connecteur::Ffmpeg => "FFmpeg" } }
    pub fn role(self) -> &'static str { match self { Connecteur::Ollama => "Fait tourner l'IA sur ton PC.", Connecteur::Obsidian => "Pour lire et écrire tes notes ailleurs que dans JARVIS.", Connecteur::Icloud => "Garde ton coffre de notes à jour avec ton iPhone.", Connecteur::ClaudeCode => "Le renfort en ligne, sur ton forfait. Sert aussi au Développeur.", Connecteur::Codex => "Pour poser des questions à ChatGPT, sur ton compte.", Connecteur::YtDlp => "Lit les sous-titres ou le son d'une vidéo YouTube dont tu donnes le lien.", Connecteur::Deno => "Demandé par yt-dlp pour lire YouTube.", Connecteur::Ffmpeg => "Sort le son et les images de tes vidéos, pour les lire sur ton PC." } }
    /// (numéro du logiciel, magasin)
    fn paquet(self) -> (&'static str, &'static str) { match self { Connecteur::Ollama => ("Ollama.Ollama", "winget"), Connecteur::Obsidian => ("Obsidian.Obsidian", "winget"), Connecteur::Icloud => ("9PKTQ5699M62", "msstore"), Connecteur::ClaudeCode => ("Anthropic.ClaudeCode", "winget"), Connecteur::Codex => ("OpenAI.Codex", "winget"), Connecteur::YtDlp => ("yt-dlp.yt-dlp", "winget"), Connecteur::Deno => ("DenoLand.Deno", "winget"), Connecteur::Ffmpeg => ("Gyan.FFmpeg", "winget") } }
    pub fn origine(self) -> &'static str { if self.paquet().1 == "msstore" { "le Microsoft Store" } else { "le catalogue de Microsoft (winget)" } }
    fn arguments(self) -> Vec<&'static str> { let (id, source) = self.paquet(); vec!["install", "--id", id, "--exact", "--source", source, "--silent", "--disable-interactivity", "--accept-package-agreements", "--accept-source-agreements"] }
    pub fn present(self) -> bool {
        if let Some(p) = match self { Connecteur::YtDlp => Some(Programme::YtDlp), Connecteur::Deno => Some(Programme::Deno), Connecteur::Ffmpeg => Some(Programme::Ffmpeg), _ => None } { return crate::programmes::trouver(p).is_some(); }
        if self == Connecteur::Codex { return crate::programmes::trouver(Programme::Codex).is_some(); }
        if self == Connecteur::ClaudeCode { return crate::programmes::trouver(Programme::Claude).is_some(); }
        let n = match self { Connecteur::Ollama => "ollama", Connecteur::Obsidian => "obsidian", _ => "icloud" };
        crate::disques::applications().iter().any(|a| a.nom.to_lowercase().starts_with(n)) || (self == Connecteur::Ollama && std::env::var_os("LOCALAPPDATA").is_some_and(|d| std::path::PathBuf::from(d).join("Programs/Ollama/ollama.exe").is_file()))
    }
}
pub(crate) fn installer(l: Connecteur, jeton: &Jeton) -> Result<(), Refus> {
    if l.present() { return Err(Refus::de(format!("{} est déjà installé.", l.nom()))); }
    let mut c = commande(Programme::Winget, &l.arguments()).ok_or(Refus::de("L'outil « winget » de Windows manque : passe par le site du logiciel."))?;
    c.stdout(std::process::Stdio::null()).stderr(std::process::Stdio::null());
    let mut p = c.spawn()?;
    let debut = std::time::Instant::now();
    loop {
        if let Some(s) = p.try_wait()? { return if s.success() { Ok(()) } else { Err(Refus::de(format!("Windows n'a pas pu installer {}. Passe par son site.", l.nom()))) }; }
        if !jeton.vivant() || debut.elapsed().as_secs() > 1800 { let _ = p.kill(); let _ = p.wait(); return Err(Refus::de("Installation arrêtée.")); }
        std::thread::sleep(std::time::Duration::from_millis(300));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn liste_fermee() {
        for l in Connecteur::TOUS { let a = l.arguments(); assert!(a.contains(&"--exact") && !a.iter().any(|x| x.contains(' ') || x.contains("--override") || x.contains("--manifest"))); }
        assert!(serde_json::from_str::<Connecteur>("\"autre\"").is_err());
        assert!(serde_json::from_str::<crate::Action>(r#"{"action":"installer","logiciel":"Mon.Virus"}"#).is_err());
    }
}
