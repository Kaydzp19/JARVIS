//! Grok par Grok Build, le programme officiel de xAI, sur le compte de Kayd. Jamais de clé.
//!
//! Vérifié avec Grok Build 2.0.25 contre un faux serveur : `--tools ""` ne retire RIEN ; c'est `--tools X` avec
//! `--disallowed-tools X,search_tool,use_tool` qui ne laisse aucun outil (liste vide sur le réseau). Une commande
//! réclamée par le faux serveur n'a pas été exécutée.
//!
//! Le programme travaille dans un dossier de réglages neuf : ni crochets, ni règles, ni serveurs MCP de Kayd ou d'un
//! autre logiciel. Seule sa connexion (`auth.json`) est lue là où `grok login` l'a mise.

use super::*;
use serde_json::Value;

const NOM: &str = "Grok";
const OPTIONS: &[&str] = &["--prompt-file", "question.txt", "--system-prompt-file", "consigne.txt", "--output-format", "streaming-json", "--verbatim", "--no-subagents", "--no-plan", "--disable-web-search", "--no-memory",
    "--tools", "todo_write", "--disallowed-tools", "todo_write,search_tool,use_tool", "--permission-mode", "dontAsk"];
const REGLAGES: &str = "[features]\ntelemetry = false\n\n[diagnostics]\nerror_reporting = false\n";

pub(super) fn vrai(a: &[&str]) -> Option<Command> { mains::programmes::commande(Programme::Grok, a) }

fn preparer(f: Fabrique<'_>, a: &[&str], maison: &Path) -> Option<Command> {
    let mut c = f(a)?;
    c.env("GROK_HOME", maison);
    if let Some(d) = mains::programmes::maison() { c.env("GROK_AUTH_PATH", d.join(".grok").join("auth.json")); }
    // Une clé payante (variable ou réglage) ne sert jamais, même si le compte est déconnecté.
    c.env("GROK_DISABLE_API_KEY_AUTH", "1").env("GROK_DISABLE_AUTOUPDATER", "1");
    for v in ["GROK_MEMORY", "GROK_SUBAGENTS", "GROK_WEB_FETCH", "GROK_MANAGED_MCPS_ENABLED", "GROK_SHARED_DAEMON", "GROK_ERROR_REPORTING"] { c.env(v, "0"); }
    for logiciel in ["CLAUDE", "CURSOR"] { for quoi in ["AGENTS", "HOOKS", "MCPS", "RULES", "SKILLS"] { c.env(format!("GROK_{logiciel}_{quoi}_ENABLED"), "0"); } }
    Some(c)
}

/// `@chemin` ferait joindre le fichier du PC à la question, même sans aucun outil (vu à l'essai) : on change ce signe.
/// La première ligne empêche une question qui commence par « / » d'être prise pour un ordre au programme.
fn enveloppe(question: &str) -> String { format!("Question :\n\n{}", sans_arobase(question)) }
fn sans_arobase(t: &str) -> String { t.replace('@', "＠") }

#[allow(clippy::too_many_arguments)]
pub(super) async fn demander(f: Fabrique<'_>, plus: &str, modele: &str, effort: Effort, consigne: &str, question: &str, dossier: &Path, jeton: &Jeton, morceau: &mut (dyn FnMut(&str) + Send)) -> Result<Reponse, Panne> {
    let vide = Vide::dans(dossier)?;
    let (maison, travail) = (vide.0.join("maison"), vide.0.join("travail"));
    let ecrire = || -> std::io::Result<()> {
        std::fs::create_dir(&maison)?;
        std::fs::create_dir(&travail)?;
        std::fs::write(maison.join("config.toml"), format!("{REGLAGES}{plus}"))?;
        std::fs::write(travail.join("consigne.txt"), sans_arobase(if consigne.trim().is_empty() { "Réponds en français, simplement." } else { consigne }))?;
        std::fs::write(travail.join("question.txt"), enveloppe(question))
    };
    ecrire().map_err(|_| Panne::de("Dossier de travail impossible à préparer."))?;
    let mut a = OPTIONS.to_vec();
    match effort { Effort::Rapide => a.extend(["--effort", "low"]), Effort::Normal => {} Effort::Approfondi | Effort::Maximum => a.extend(["--effort", "high"]) }
    if modele != DEFAUT { a.extend(["-m", modele]); }
    let c = preparer(f, &a, &maison).ok_or_else(|| Panne::de("Grok n'est pas installé sur ce PC."))?;
    let mut l = Lance::nouveau(NOM, c, &travail, None, jeton).await?;
    let (mut r, mut nu, mut fini, mut souci) = (Reponse::default(), false, false, String::new());
    while let Some(ligne) = l.ligne(NOM, jeton).await? {
        // Le programme mêle parfois une phrase à ses lignes : elle ne compte pas.
        let Ok(v) = serde_json::from_str::<Value>(&ligne) else { continue };
        match v["type"].as_str().unwrap_or("") {
            // Il annonce ses outils avant de répondre : la liste doit être vide.
            "available_commands" => { if v["tools"].as_array().is_none_or(|t| !t.is_empty()) { return Err(autre_version(NOM)); } nu = true; }
            "text" => {
                if !nu { return Err(autre_version(NOM)); }
                let t = v["data"].as_str().unwrap_or("");
                r.texte.push_str(t);
                morceau(t);
            }
            "thought" | "usage" => {}
            "end" => {
                (r.jetons_lus, r.jetons_ecrits) = (v["usage"]["input_tokens"].as_u64().unwrap_or(0) + v["usage"]["cache_read_input_tokens"].as_u64().unwrap_or(0), v["usage"]["output_tokens"].as_u64().unwrap_or(0));
                fini = v["stopReason"] == "end_turn" || v["stopReason"] == "max_tokens";
                break;
            }
            "error" => souci = v["message"].as_str().unwrap_or("échec").into(),
            // Un appel d'outil, un plan, ou un genre que je ne connais pas.
            _ => return Err(a_agi(NOM)),
        }
    }
    let (_, erreurs) = l.fin().await;
    if !jeton.vivant() { return Err(Panne::de(ARRETE)); }
    if fini && nu && !r.texte.trim().is_empty() { return Ok(r); }
    if souci.is_empty() && option_inconnue(&erreurs) { return Err(autre_version(NOM)); }
    Err(traduire(NOM, if souci.is_empty() { &erreurs } else { &souci }))
}

/// Une petite commande, avec les mêmes précautions.
async fn petite(f: Fabrique<'_>, dossier: &Path, a: &[&str]) -> Result<(bool, String), Panne> {
    let vide = Vide::dans(dossier)?;
    let c = preparer(f, a, &vide.0).ok_or_else(|| Panne::de("Grok n'est pas installé sur ce PC."))?;
    courte(Some(c), Some(&vide.0)).await.ok_or_else(|| Panne::de("Grok ne répond pas."))
}
fn dehors(t: &str) -> bool { let t = t.to_lowercase(); ["not logged in", "not signed in", "not authenticated"].iter().any(|m| t.contains(m)) }

pub(super) async fn etat(f: Fabrique<'_>, dossier: &Path) -> (&'static str, String) {
    if f(&[]).is_none() { return ("absent", "Grok Build n'est pas installé sur ce PC.".into()); }
    match petite(f, dossier, &["whoami"]).await {
        Err(p) => ("panne", p.0),
        Ok((_, t)) if dehors(&t) => ("a_finir", "Il reste à te connecter à ton compte Grok.".into()),
        Ok((_, t)) if t.to_lowercase().contains("api key") => ("panne", "Grok est réglé avec une clé payante : je ne l'utilise pas.".into()),
        Ok((true, t)) if ["logged in", "signed in"].iter().any(|m| t.to_lowercase().contains(m)) => ("branche", "Connecté à ton compte Grok.".into()),
        Ok(_) => ("panne", "Je ne comprends pas comment Grok est connecté : je ne l'utilise pas.".into()),
    }
}

pub(super) async fn modeles(f: Fabrique<'_>, dossier: &Path) -> Option<Vec<String>> {
    let (ok, t) = petite(f, dossier, &["models"]).await.ok()?;
    if !ok || dehors(&t) { return None; }
    Some(t.lines().filter_map(|l| l.trim().strip_prefix(['*', '-'])).filter_map(|l| l.split_whitespace().next()).filter(|n| nom_de_modele(n) && *n != "default").take(40).map(str::to_string).collect())
}

pub(super) async fn deconnecter(f: Fabrique<'_>, dossier: &Path) -> Result<(), Panne> {
    petite(f, dossier, &["logout"]).await?;
    if etat(f, dossier).await.0 == "a_finir" { Ok(()) } else { Err(Panne::de("Grok n'a pas pu se déconnecter.")) }
}
