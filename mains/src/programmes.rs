//! Les seuls programmes que JARVIS lance lui-même : une liste fermée, sans fenêtre et sans ligne de commande libre.

use std::path::PathBuf;
use std::process::{Command, Stdio};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Programme {
    /// Claude Code, connecté au forfait de Kayd.
    Claude,
    /// ChatGPT, par le programme officiel d'OpenAI, connecté au forfait de Kayd.
    Codex,
    /// Grok, par le programme officiel de xAI, connecté au compte de Kayd.
    Grok,
    /// L'IA locale : relancée si elle tombe.
    Ollama,
    /// Lecture de l'état de la carte graphique.
    NvidiaSmi,
    /// Le gestionnaire de logiciels de Windows : seulement pour la liste fermée de `logiciels`.
    Winget,
    /// Les sous-titres d'une vidéo : `video`.
    YtDlp, Deno,
    /// Le son et les images d'une vidéo : `media`.
    Ffmpeg,
    /// Le planificateur de tâches de Windows.
    Taches,
    /// Le Développeur : les branches, et les tests que Kayd autorise un par un.
    Git, Cargo, Node, Python,
    /// Le petit programme de lecture de Pronote, installé avec JARVIS.
    Pronote,
    /// Le petit programme qui parle, installé avec JARVIS.
    Parole,
    /// La voix clonée : un Python à part, installé par Kayd dans les données de JARVIS.
    VoixClonee,
}

/// Le dossier du compte Windows : Grok y range sa connexion.
pub fn maison() -> Option<PathBuf> { dirs::home_dir() }

/// Un dossier livré avec JARVIS, à côté de lui.
pub fn a_cote(nom: &str) -> Option<PathBuf> { std::env::current_exe().ok()?.parent().map(|d| d.join(nom)).filter(|d| d.is_dir()) }

fn de_winget(id: &str) -> Vec<PathBuf> {
    let Some(r) = std::env::var_os("LOCALAPPDATA").map(|r| PathBuf::from(r).join("Microsoft").join("WinGet")) else { return vec![] };
    let mut l = vec![r.join("Links")];
    let sous = |d: PathBuf| std::fs::read_dir(d).into_iter().flatten().flatten().map(|d| d.path());
    for d in std::fs::read_dir(r.join("Packages")).into_iter().flatten().flatten().filter(|d| d.file_name().to_string_lossy().starts_with(id)).map(|d| d.path()) {
        // FFmpeg est rangé plus bas : « ffmpeg-<version>/bin ».
        l.extend(sous(d.clone()).map(|x| x.join("bin")).filter(|x| x.is_dir()));
        l.push(d);
    }
    l
}

/// Le vrai programme de Codex quand il n'est pas à sa place habituelle : winget garde le nom d'origine du fichier,
/// et npm ne met dans le PATH qu'un script `codex.cmd` (jamais lancé) ; le programme est plus loin.
fn codex() -> Option<PathBuf> {
    let direct = de_winget("OpenAI.Codex").into_iter().flat_map(|d| [d.join("codex.exe"), d.join("codex-x86_64-pc-windows-msvc.exe"), d.join("codex-aarch64-pc-windows-msvc.exe")]);
    let npm = std::env::var_os("APPDATA").map(|r| PathBuf::from(r).join("npm").join("node_modules").join("@openai")).into_iter().flat_map(|o| {
        [("codex-win32-x64", "x86_64-pc-windows-msvc"), ("codex-win32-arm64", "aarch64-pc-windows-msvc")].into_iter().flat_map(move |(paquet, cible)| {
            [o.join("codex").join("node_modules").join("@openai").join(paquet), o.join(paquet)].map(|d| d.join("vendor").join(cible).join("bin").join("codex.exe"))
        })
    });
    direct.chain(npm).find(|f| f.is_file())
}

/// Claude Code, quand il n'est pas à sa place habituelle : par winget, ou par npm qui ne met dans le PATH qu'un
/// script `claude.cmd` (jamais lancé) ; le vrai programme est plus loin.
fn claude() -> Option<PathBuf> {
    let habituel = dirs::home_dir().map(|m| m.join(".local").join("bin").join(format!("claude{}", std::env::consts::EXE_SUFFIX)));
    let npm = std::env::var_os("APPDATA").map(|r| PathBuf::from(r).join("npm").join("node_modules").join("@anthropic-ai")).into_iter()
        .flat_map(|o| [o.join("claude-code").join("bin").join("claude.exe"), o.join("claude-code").join("node_modules").join("@anthropic-ai").join("claude-code-win32-x64").join("claude.exe"), o.join("claude-code-win32-x64").join("claude.exe")]);
    habituel.into_iter().chain(de_winget("Anthropic.ClaudeCode").into_iter().map(|d| d.join("claude.exe"))).chain(npm).find(|f| f.is_file())
}

/// Où se trouve le programme, s'il est installé.
pub fn trouver(p: Programme) -> Option<PathBuf> {
    if let Programme::Pronote | Programme::Parole = p {
        // Seulement celui livré avec JARVIS, à côté de lui : jamais un autre trouvé dans le PATH.
        let n = if p == Programme::Pronote { "pronote" } else { "parole" };
        return a_cote(n).map(|d| d.join(format!("{n}{}", std::env::consts::EXE_SUFFIX))).filter(|f| f.is_file());
    }
    if p == Programme::VoixClonee {
        let d = crate::Dossiers::du_pc().ok()?.racine.join("voix").join("clone");
        return Some(if cfg!(windows) { d.join("Scripts").join("python.exe") } else { d.join("bin").join("python") }).filter(|f| f.is_file());
    }
    if p == Programme::Claude { if let Some(f) = claude() { return Some(f); } }
    if p == Programme::Codex { if let Some(f) = codex() { return Some(f); } }
    let (nom, mut dossiers): (&str, Vec<PathBuf>) = match p {
        Programme::Claude => ("claude", dirs::home_dir().map(|m| vec![m.join(".local").join("bin")]).unwrap_or_default()),
        Programme::Codex => ("codex", std::env::var_os("LOCALAPPDATA").map(|r| vec![PathBuf::from(r).join("Programs").join("OpenAI").join("Codex").join("bin")]).unwrap_or_default()),
        Programme::Grok => ("grok", dirs::home_dir().map(|m| vec![m.join(".grok").join("bin")]).unwrap_or_default()),
        // winget pose ses petits programmes ici ; le PATH, lui, ne change qu'à la prochaine ouverture.
        Programme::YtDlp => ("yt-dlp", de_winget("yt-dlp.yt-dlp")),
        Programme::Deno => ("deno", de_winget("DenoLand.Deno")),
        Programme::Ffmpeg => ("ffmpeg", de_winget("Gyan.FFmpeg")),
        Programme::Git => ("git", vec![]),
        Programme::Cargo => ("cargo", dirs::home_dir().map(|m| vec![m.join(".cargo").join("bin")]).unwrap_or_default()),
        Programme::Node => ("node", vec![]),
        Programme::Python => (if cfg!(windows) { "python" } else { "python3" }, vec![]),
        Programme::Ollama => ("ollama", std::env::var_os("LOCALAPPDATA").map(|r| vec![PathBuf::from(r).join("Programs").join("Ollama")]).unwrap_or_default()),
        Programme::Winget => ("winget", std::env::var_os("LOCALAPPDATA").map(|r| vec![PathBuf::from(r).join("Microsoft").join("WindowsApps")]).unwrap_or_default()),
        _ => (if p == Programme::Taches { "schtasks" } else { "nvidia-smi" }, std::env::var_os("SystemRoot").map(|r| vec![PathBuf::from(r).join("System32")]).unwrap_or_default()),
    };
    if let Some(c) = std::env::var_os("PATH") {
        dossiers.extend(std::env::split_paths(&c));
    }
    // Seulement un vrai programme : jamais « claude.cmd » (un script, plus facile à piéger).
    let fichier = format!("{nom}{}", std::env::consts::EXE_SUFFIX);
    dossiers.into_iter().filter(|d| d.is_absolute()).map(|d| d.join(&fichier)).find(|f| f.is_file())
}

/// Une commande prête, sans fenêtre noire. Les arguments sont fixés par le code, jamais par l'IA ;
/// un texte venu de l'IA ou de Kayd passe par l'entrée standard.
pub fn commande(p: Programme, arguments: &[&str]) -> Option<Command> {
    let mut c = Command::new(trouver(p)?);
    c.args(arguments).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
    if p == Programme::Claude {
        // Le forfait, jamais une clé payante.
        for v in ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_BASE_URL", "CLAUDE_CODE_USE_BEDROCK", "CLAUDE_CODE_USE_VERTEX", "CLAUDE_CODE_USE_FOUNDRY"] {
            c.env_remove(v);
        }
    }
    // Pareil pour les autres : aucune clé, aucune adresse détournée, aucun réglage qui viendrait du PC.
    let prefixes: &[&str] = match p { Programme::Codex => &["OPENAI_", "CODEX_"], Programme::Grok => &["XAI_", "GROK_"], _ => &[] };
    for (v, _) in std::env::vars_os() {
        let n = v.to_string_lossy().to_uppercase();
        if prefixes.iter().any(|p| n.starts_with(p)) && n != "CODEX_HOME" { c.env_remove(&v); }
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    Some(c)
}
