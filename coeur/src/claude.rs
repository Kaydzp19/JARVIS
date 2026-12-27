//! Le forfait Claude de Kayd, par `claude -p`. Jamais de clé payante.
//! `demander` : aucun outil, aucun fichier. `coder` : lire et écrire dans UN dossier de travail, sans aucune commande.

use crate::budget::Forfait;
use crate::{ou_stop, Panne};
use mains::programmes::{commande, trouver, Programme};
use mains::Jeton;
use serde_json::Value;
use std::path::Path;
use std::process::Stdio;
use tokio::io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader};

#[derive(Debug, Clone, Default)]
pub struct Reponse {
    pub texte: String,
    pub jetons_lus: u64,
    pub jetons_ecrits: u64,
    pub cout: f64,
    pub forfait: Option<Forfait>,
}

pub fn installe() -> bool {
    trouver(Programme::Claude).is_some()
}
/// Une clé payante traîne-t-elle sur le PC ? Si oui, on refuse d'appeler Claude.
pub fn cle_payante() -> bool {
    ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN"].iter().any(|v| std::env::var_os(v).is_some_and(|x| !x.is_empty()))
}

pub(crate) fn sans_arobase(t: &str) -> String { t.replace('@', "＠") }

/// Pose une question. `compter` est appelé dès que Claude a commencé, même si la suite échoue.
pub async fn demander(modele: &str, consigne: &str, question: &str, dossier: &Path, jeton: &Jeton, mut morceau: impl FnMut(&str) + Send) -> Result<Reponse, (Panne, Option<Forfait>)> {
    // « @chemin » ferait joindre le fichier du PC à l'envoi, même sans aucun outil (vu à l'essai) : ce signe est changé.
    lancer(&["--tools", "", "--safe-mode"], modele, &sans_arobase(consigne), &sans_arobase(question), dossier, jeton, &mut morceau, &mut |_| {}).await
}

/// Le Développeur : Claude Code lit et écrit des fichiers dans `dossier`, et nulle part ailleurs (`--restricted`).
/// Ni commande, ni page web, ni question : ce qui sort du dossier est refusé. `pas` reçoit chaque fichier touché.
pub async fn coder(modele: &str, consigne: &str, demande: &str, dossier: &Path, jeton: &Jeton, mut pas: impl FnMut(&str) + Send) -> Result<Reponse, (Panne, Option<Forfait>)> {
    lancer(&["--tools", "Read,Edit,Write,Glob,Grep", "--restricted", "--safe-mode", "--permission-mode", "acceptEdits", "--permission-prompts", "none"], modele, consigne, demande, dossier, jeton, &mut |_| {}, &mut pas).await
}

#[allow(clippy::too_many_arguments)]
async fn lancer(droits: &[&str], modele: &str, consigne: &str, question: &str, dossier: &Path, jeton: &Jeton, morceau: &mut (dyn FnMut(&str) + Send), pas: &mut (dyn FnMut(&str) + Send)) -> Result<Reponse, (Panne, Option<Forfait>)> {
    let p = |t: &str| (Panne::de(t), None);
    if cle_payante() {
        return Err(p("Une clé Anthropic payante existe sur ce PC (ANTHROPIC_API_KEY). Retire-la : JARVIS n'utilise que ton forfait."));
    }
    std::fs::create_dir_all(dossier).map_err(|_| p("Dossier de travail impossible à créer."))?;
    let mut arguments = vec!["-p", "--output-format", "stream-json", "--verbose", "--include-partial-messages", "--strict-mcp-config", "--setting-sources", "", "--no-session-persistence", "--model", modele, "--system-prompt", consigne];
    arguments.extend(droits);
    let c = commande(Programme::Claude, &arguments).ok_or_else(|| p("Claude Code n'est pas installé sur ce PC."))?;
    let mut c = tokio::process::Command::from(c);
    c.current_dir(dossier).stdin(Stdio::piped()).stderr(Stdio::null()).kill_on_drop(true);
    let mut enfant = c.spawn().map_err(|_| p("Claude Code n'a pas démarré."))?;
    let mut entree = enfant.stdin.take().expect("entrée demandée");
    entree.write_all(question.as_bytes()).await.map_err(|_| p("Claude Code n'a pas reçu la question."))?;
    drop(entree);
    // 32 Mo au plus : une sortie sans fin ne remplit pas la mémoire.
    let mut lignes = BufReader::new(enfant.stdout.take().expect("sortie demandée").take(32 << 20)).lines();
    let (mut r, mut fini) = (Reponse::default(), None);
    loop {
        let l = match ou_stop(jeton, tokio::time::timeout(std::time::Duration::from_secs(180), lignes.next_line())).await {
            Err(e) => return Err((e, r.forfait)),
            Ok(Err(_)) => return Err((Panne::de("Claude ne répond plus."), r.forfait)),
            Ok(Ok(Ok(Some(l)))) => l,
            _ => break,
        };
        let Ok(v) = serde_json::from_str::<Value>(&l) else { continue };
        match v["type"].as_str().unwrap_or("") {
            "stream_event" if v["event"]["delta"]["type"] == "text_delta" => {
                let t = v["event"]["delta"]["text"].as_str().unwrap_or("");
                r.texte.push_str(t);
                morceau(t);
            }
            "assistant" => for f in v["message"]["content"].as_array().into_iter().flatten().filter(|c| c["name"] == "Edit" || c["name"] == "Write") {
                // Chaque message avant le dernier ne compte pas comme réponse : la fin seule est le résumé.
                r.texte.clear();
                pas(f["input"]["file_path"].as_str().unwrap_or("").rsplit(['/', '\\']).next().unwrap_or(""));
            },
            "rate_limit_event" => r.forfait = Some(lire_forfait(&v["rate_limit_info"])),
            "result" => {
                r.cout = v["total_cost_usd"].as_f64().unwrap_or(0.0);
                let n = |c: &str| v["usage"][c].as_u64().unwrap_or(0);
                r.jetons_lus = n("input_tokens") + n("cache_creation_input_tokens") + n("cache_read_input_tokens");
                r.jetons_ecrits = n("output_tokens");
                fini = Some(v["is_error"] != true && v["subtype"] == "success");
                if let (true, Some(t)) = (r.texte.is_empty(), v["result"].as_str()) { r.texte = t.into(); }
                break;
            }
            _ => {}
        }
    }
    match fini {
        Some(true) if !r.texte.trim().is_empty() => Ok(r),
        Some(_) => Err((Panne::de("Claude n'a pas pu répondre (connexion au compte, ou forfait épuisé)."), r.forfait)),
        None => Err((Panne::de("Claude s'est arrêté avant la fin."), r.forfait)),
    }
}

pub fn lire_forfait(v: &Value) -> Forfait {
    // Reçu entre 0 et 1 (0,1 = 10 %).
    let part = |f: &str| v["unifiedWindows"][f]["utilization"].as_f64().map(|u| u * 100.0);
    Forfait {
        cinq_heures: part("five_hour"),
        semaine: part("seven_day"),
        credits_payants: v["isUsingOverage"] == true,
        epuise_jusqua: (v["status"] == "rejected").then(|| v["resetsAt"].as_i64()).flatten(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn aucun_fichier_joint() { assert!(!sans_arobase("Résume @C:\\Bureau\\a.txt et @../conversations.json").contains('@')); }
    #[test]
    fn forfait() {
        let v = serde_json::json!({"status":"allowed","resetsAt":1798054200,"isUsingOverage":false,"unifiedWindows":{"five_hour":{"utilization":0.1},"seven_day":{"utilization":0.07}}});
        let f = lire_forfait(&v);
        assert_eq!((f.cinq_heures, f.credits_payants, f.epuise_jusqua), (Some(10.0), false, None));
        assert!((f.semaine.unwrap() - 7.0).abs() < 1e-9);
        let v = serde_json::json!({"status":"rejected","resetsAt":9,"isUsingOverage":true});
        assert_eq!(lire_forfait(&v), Forfait { credits_payants: true, epuise_jusqua: Some(9), ..Forfait::default() });
    }
}
