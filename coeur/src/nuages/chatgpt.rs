//! ChatGPT par Codex, le programme officiel d'OpenAI, sur le compte ChatGPT de Kayd. Jamais de clé.
//!
//! Vérifié avec Codex 0.180.0 contre un faux serveur, pour chaque famille de modèles du catalogue : la seule fonction
//! annoncée est `message_user/request_user_input` (poser une question à l'écran, refusée ici : il n'y a pas d'écran).
//!
//! Les options ne suffisent PAS : les outils des modèles récents (`exec`, `apply_patch`) viennent du catalogue des
//! modèles, pas des réglages. On redonne donc à Codex son propre catalogue, sans outils ([`desarmer`]), et
//! `--strict-config` le fait échouer s'il ne connaît plus ce réglage. Refaire `vrai_codex` à chaque grande version.

use super::*;
use serde_json::Value;

const NOM: &str = "Codex";
/// Ce qui reste ouvert ici donnerait des mains à l'IA. Ne rien retirer sans refaire l'essai `vrai_codex`.
const FERME: &[&str] = &["shell_tool", "unified_exec", "apps", "plugins", "hooks", "image_generation", "goals", "computer_use", "browser_use", "multi_agent", "view_image"];
const OPTIONS: &[&str] = &["exec", "--strict-config", "--json", "--ephemeral", "--ignore-user-config", "--ignore-rules", "--skip-git-repo-check", "-s", "read-only", "--web-search", "disabled", "--no-subagents", "--no-read-memories",
    "-c", "approval_policy=\"never\"", "-c", "project_doc_max_bytes=0",
    // Ni le nom du dossier (il contient celui du compte Windows), ni les « skills » du PC.
    "-c", "include_environment_context=false", "-c", "skills.include_instructions=false", "-c", "include_permissions_instructions=false", "-c", "include_apps_instructions=false"];

pub(super) fn vrai(a: &[&str]) -> Option<Command> { mains::programmes::commande(Programme::Codex, a) }

fn arguments<'a>(modele: &'a str, effort: Effort, plus: &[&'a str]) -> Vec<&'a str> {
    let mut a = OPTIONS.to_vec();
    for f in FERME { a.extend(["--disable", f]); }
    a.extend(["--effort", match effort { Effort::Rapide => "low", Effort::Normal => "medium", Effort::Approfondi => "high", Effort::Maximum => "xhigh" }]);
    if modele != DEFAUT { a.extend(["-m", modele]); }
    a.extend(plus);
    a.push("-"); // La question arrive par l'entrée.
    a
}

/// Le catalogue de Codex, où aucun modèle n'a plus d'outil. `None` : illisible, donc on ne demande rien.
fn desarmer(mut v: Value) -> Option<Value> {
    let l = v["models"].as_array_mut().filter(|l| !l.is_empty())?;
    for m in l {
        let m = m.as_object_mut()?;
        for (k, x) in m.iter_mut().filter(|(k, _)| k.contains("tool") || k.contains("multi_agent")) {
            // `node_repl…`, `tool_mode`, `apply_patch_tool_type`… : vide, faux ou rien, selon le genre.
            *x = match x { Value::Bool(_) => Value::Bool(false), Value::Array(_) => Value::Array(vec![]), _ if k == "web_search_tool_type" => continue, _ => Value::Null };
        }
        m.insert("shell_type".into(), "disabled".into());
    }
    Some(v)
}
async fn catalogue(f: Fabrique<'_>) -> Option<Value> {
    let (_, t) = courte(Some(f(&["debug", "models"])?), None).await?;
    t.lines().find(|l| l.starts_with('{')).and_then(|l| serde_json::from_str(l).ok())
}

/// `$nom` collerait le texte d'une « skill » du PC dans la question : on change ce signe devant une lettre.
fn sans_appel(t: &str) -> String {
    let mut r = String::with_capacity(t.len());
    let mut c = t.chars().peekable();
    while let Some(x) = c.next() { r.push(if x == '$' && c.peek().is_some_and(|s| s.is_alphabetic() || *s == '_') { '＄' } else { x }); }
    r
}

#[allow(clippy::too_many_arguments)]
pub(super) async fn demander(f: Fabrique<'_>, modele: &str, effort: Effort, consigne: &str, question: &str, dossier: &Path, jeton: &Jeton, morceau: &mut (dyn FnMut(&str) + Send)) -> Result<Reponse, Panne> {
    // Relu à chaque fois : une clé payante a pu remplacer le compte entre-temps.
    match ou_stop(jeton, etat(f)).await? { ("branche", _) => {} (_, t) => return Err(Panne(t)) }
    poser(f, &[], modele, effort, consigne, question, dossier, jeton, morceau).await
}

#[allow(clippy::too_many_arguments)]
async fn poser(f: Fabrique<'_>, plus: &[&str], modele: &str, effort: Effort, consigne: &str, question: &str, dossier: &Path, jeton: &Jeton, morceau: &mut (dyn FnMut(&str) + Send)) -> Result<Reponse, Panne> {
    let catalogue = ou_stop(jeton, catalogue(f)).await?.and_then(desarmer).ok_or_else(|| autre_version(NOM))?;
    if modele != DEFAUT && !catalogue["models"].as_array().is_some_and(|l| l.iter().any(|m| m["slug"] == modele)) { return Err(Panne::de("ChatGPT ne propose pas ce modèle avec ton compte.")); }
    let vide = Vide::dans(dossier)?;
    let (travail, fichier) = (vide.0.join("travail"), vide.0.join("modeles.json"));
    std::fs::create_dir(&travail).and_then(|()| std::fs::write(&fichier, catalogue.to_string())).map_err(|_| Panne::de("Dossier de travail impossible à préparer."))?;
    // Un texte JSON est aussi un texte TOML : les « \\ » de Windows passent.
    let reglage = format!("model_catalog_json={}", Value::from(fichier.to_string_lossy()));
    let plus: Vec<&str> = ["-c", &reglage].into_iter().chain(plus.iter().copied()).collect();
    let c = f(&arguments(modele, effort, &plus)).ok_or_else(|| Panne::de("Codex n'est pas installé sur ce PC."))?;
    let texte = sans_appel(&if consigne.trim().is_empty() { question.to_string() } else { format!("Consignes :\n{consigne}\n\nQuestion :\n{question}") });
    let mut l = Lance::nouveau(NOM, c, &travail, Some(&texte), jeton).await?;
    let (mut r, mut fini, mut souci) = (Reponse::default(), false, String::new());
    while let Some(ligne) = l.ligne(NOM, jeton).await? {
        let Ok(v) = serde_json::from_str::<Value>(&ligne) else { continue };
        match v["type"].as_str().unwrap_or("") {
            t if t.starts_with("item.") => match v["item"]["type"].as_str().unwrap_or("") {
                "agent_message" => if t == "item.completed" {
                    let mut t = v["item"]["text"].as_str().unwrap_or("").to_string();
                    if !r.texte.is_empty() { t.insert_str(0, "\n\n"); }
                    r.texte.push_str(&t);
                    morceau(&t);
                },
                "reasoning" | "error" => {}
                // Tout le reste (commande, fichier, recherche…, ou un genre que je ne connais pas) est un outil.
                _ => return Err(a_agi("ChatGPT")),
            },
            "turn.completed" => {
                (r.jetons_lus, r.jetons_ecrits) = (v["usage"]["input_tokens"].as_u64().unwrap_or(0), v["usage"]["output_tokens"].as_u64().unwrap_or(0));
                fini = true;
            }
            "turn.failed" => souci = v["error"]["message"].as_str().unwrap_or("échec").into(),
            // « error » seul peut n'être qu'un nouvel essai de connexion : c'est la fin qui décide.
            "error" => souci = v["message"].as_str().unwrap_or("échec").into(),
            _ => {}
        }
    }
    let (_, erreurs) = l.fin().await;
    if !jeton.vivant() { return Err(Panne::de(ARRETE)); }
    if fini && !r.texte.trim().is_empty() { return Ok(r); }
    if souci.is_empty() && option_inconnue(&erreurs) { return Err(autre_version(NOM)); }
    Err(traduire("ChatGPT", if souci.is_empty() { &erreurs } else { &souci }))
}

pub(super) async fn etat(f: Fabrique<'_>) -> (&'static str, String) {
    let Some(c) = f(&["login", "status"]) else { return ("absent", "Codex n'est pas installé sur ce PC.".into()) };
    let Some((ok, t)) = courte(Some(c), None).await else { return ("panne", "Codex ne répond pas.".into()) };
    let t = t.to_lowercase();
    if ok && t.contains("logged in using chatgpt") { ("branche", "Connecté à ton compte ChatGPT.".into()) }
    else if t.contains("api key") || t.contains("access token") || t.contains("bedrock") { ("panne", "Codex est réglé avec une clé payante : je ne l'utilise pas. Déconnecte-le, puis reconnecte-toi avec ton compte ChatGPT.".into()) }
    else if t.contains("not logged in") { ("a_finir", "Il reste à te connecter à ton compte ChatGPT.".into()) }
    else { ("panne", "Je ne comprends pas comment Codex est connecté : je ne l'utilise pas.".into()) }
}

/// La liste vient de Codex lui-même. Illisible : seulement « defaut ».
pub(super) async fn modeles(f: Fabrique<'_>) -> Option<Vec<String>> {
    f(&[])?;
    let v = catalogue(f).await.unwrap_or(Value::Null);
    Some(v["models"].as_array().into_iter().flatten().filter(|m| m["visibility"] == "list").filter_map(|m| m["slug"].as_str()).filter(|n| nom_de_modele(n)).take(40).map(str::to_string).collect())
}

pub(super) async fn deconnecter(f: Fabrique<'_>) -> Result<(), Panne> {
    let c = f(&["logout"]).ok_or_else(|| Panne::de("Codex n'est pas installé sur ce PC."))?;
    match courte(Some(c), None).await { Some((_, _)) if etat(f).await.0 == "a_finir" => Ok(()), _ => Err(Panne::de("Codex n'a pas pu se déconnecter.")) }
}

/// Pour l'essai avec le vrai programme et un faux serveur.
#[cfg(test)]
pub(super) async fn poser_essai(f: Fabrique<'_>, plus: &[&str], modele: &str, question: &str, dossier: &Path, jeton: &Jeton) -> Result<Reponse, Panne> {
    poser(f, plus, modele, Effort::Normal, "Tu es JARVIS.", question, dossier, jeton, &mut |_| {}).await
}
