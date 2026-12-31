//! Les comptes et services de Kayd, au même endroit : où en est chacun, l'essayer, le quitter. Rien n'est relié au départ.
//! Un mot de passe entre une fois, va dans le coffre de Windows, et ne revient jamais à la page.

use crate::Etat;
use coeur::modeles::Source;
use coeur::nuages::xai;
use coeur::{claude, majour, Panne, Reglages};
use mains::programmes::{trouver, Programme};
use mains::{Evenement, Logiciel};
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter, Manager};

type Point = (&'static str, String);
fn point(etat: &'static str, detail: impl Into<String>) -> Point { (etat, detail.into()) }
fn mot(v: &Value) -> String { v.as_str().unwrap_or("").into() }
/// Relié, avec ou sans panne.
fn suivi(relie: bool, panne: String, absent: &str, bon: &str) -> Point { if !relie { point("absent", absent) } else if panne.is_empty() { point("branche", bon) } else { point("panne", panne) } }

const LISTE: &[(&str, &str, bool)] = &[("claude", "Claude", false), ("chatgpt", "ChatGPT", false), ("gemini", "Gemini", true), ("grok", "Grok", false), ("xai", "Clé xAI, payante", true), ("ollama", "Ollama", false), ("obsidian", "Obsidian", false), ("pronote", "Pronote", true), ("agenda", "Agenda Apple", true),
    ("mails", "Mails iCloud", true), ("x", "X", false), ("youtube", "YouTube", false), ("meteo", "Météo", false), ("sante", "Apple Santé", false), ("github", "GitHub", false), ("micro", "Micro", false), ("claude_desktop", "Claude Desktop", false)];
fn source(id: &str) -> Option<Source> { match id { "chatgpt" => Some(Source::Chatgpt), "gemini" => Some(Source::Gemini), "grok" => Some(Source::Grok), _ => None } }

/// Peut attendre un programme : jamais depuis le fil de l'interface, ni depuis une tâche asynchrone.
fn etat(e: &Etat, id: &str, ollama: &Option<String>) -> Point {
    let r = e.coeur.reglages();
    match id {
        "claude" => if claude::cle_payante() { point("panne", "Une clé payante existe sur ce PC. Retire-la : JARVIS ne se sert que de ton abonnement.") }
            else if !claude::installe() { point("absent", "Claude Code n'est pas installé.") }
            else { match tauri::async_runtime::block_on(claude::connexion()) {
                claude::Connexion::NonConnecte => return point("a_finir", "Installé. Il reste à te connecter à ton compte Claude."),
                claude::Connexion::Payante => return point("panne", "Claude Code est relié à une clé payante, pas à ton abonnement. Clique sur « Se connecter »."),
                claude::Connexion::Inconnue(m) => return point("panne", m),
                claude::Connexion::Absent => return point("absent", "Claude Code n'est pas installé."),
                claude::Connexion::Connecte => {}
            } if !r.claude_actif { point("a_finir", "Connecté à ton compte. Il reste à l'allumer.") }
            else if e.coeur.bilan_forfait().coupe { point("panne", "Coupé par sécurité après un problème de compte.") }
            else { point("branche", format!("{:.0} % de la part de JARVIS utilisés cette semaine.", e.coeur.bilan_forfait().pourcent)) } },
        "chatgpt" | "gemini" | "grok" => { let s = source(id).expect("connue"); let (p, d) = tauri::async_runtime::block_on(coeur::en_ligne::etat(s, &e.mains)); if p == "branche" && !r.nuages.contains(&s) { point("a_finir", "Prêt. Il reste à l'allumer.") } else { (p, d) } }
        "xai" => { let c = xai::Compte::lire(&e.mains); let d = format!("{} dépensés sur {} ce mois-ci.", xai::prix(c.depense()), xai::prix(c.plafond)); if e.mains.secret_lire(xai::CLE_XAI).is_none() { point("absent", "Éteinte. Elle coûte de l'argent à chaque analyse.") } else if !c.actif { point("a_finir", format!("Éteinte. {d}")) } else if !c.possible() { point("panne", format!("Plafond atteint : je m'arrête. {d}")) } else { point("branche", d) } }
        "ollama" => match ollama { Some(v) => point("branche", format!("Ollama {v} répond.")), None if trouver(Programme::Ollama).is_some() => point("a_finir", "Installé, mais il ne répond pas : ouvre-le depuis le menu Démarrer."), None => point("absent", "Ollama n'est pas installé.") },
        "obsidian" => if e.mains.coffre_choisi() { match e.mains.notes() { Ok(n) => point("branche", format!("{} note{}.", n.len(), if n.len() > 1 { "s" } else { "" })), Err(x) => point("panne", x.0) } } else { point("absent", "Aucun coffre choisi.") },
        "pronote" | "agenda" => { let v = e.revisions.vue(); let p = &v[id]; suivi(p["relie"] == true, if p["a_relier"] == true { "Ton accès n'est plus accepté : relie-le de nouveau.".into() } else { mot(&p["panne"]) }, "Pas relié.", "Relié.") }
        "mails" => { let v = e.monde.vue(); suivi(v["mails"]["relie"] == true, mot(&v["mails"]["suivi"]["panne"]), "Aucune boîte reliée.", "Relié, en lecture seule.") }
        "x" => { let v = e.x.vue(); suivi(v["connecte"] == true, mot(&v["panne"]), "Aucun compte relié.", "Relié, en lecture seule.") }
        "youtube" => { let v = e.monde.youtube.youtube_vue(); if e.monde.youtube.regle() && trouver(Programme::YtDlp).is_none() { point("a_finir", "Il manque le programme yt-dlp : installe-le dans « Machine », onglet « Diagnostic ».") } else { suivi(e.monde.youtube.regle(), mot(&v["panne"]), "Aucune playlist.", "Playlist suivie.") } }
        "meteo" => { let v = e.monde.vue(); suivi(!v["meteo"]["ville"].is_null(), mot(&v["meteo"]["suivi"]["panne"]), "Aucune ville choisie.", &mot(&v["meteo"]["ville"]["nom"])) }
        "sante" => { let d = mot(&e.vie.vue(false)["reglages"]["dossier_sante"]); if d.is_empty() { point("absent", "Aucun dossier choisi.") } else if std::path::Path::new(&d).is_dir() { point("branche", "Dossier choisi.") } else { point("panne", "Le dossier choisi n'existe plus.") } }
        "github" => if e.coeur.briques.active("maj") { point("branche", "Lit les versions publiées de JARVIS. Aucun compte.") } else { point("absent", "Éteint. Sert seulement aux mises à jour.") },
        "micro" => { let v = e.voix.vue(); let pret = v["paquets"].as_array().is_some_and(|l| l.iter().any(|p| p["id"] == "ecoute" && p["installe"] == true)); if v["micro"].is_null() || v["micro"] == false || v["micro"] == "" { point("panne", "Windows ne voit aucun micro.") } else if !pret { point("absent", "L'écoute n'est pas installée.") } else if e.voix.reglages().ecoute { point("branche", "J'écoute.") } else { point("a_finir", "Installé. Le micro est coupé.") } }
        "claude_desktop" => { let l = [Logiciel::ClaudeDesktop, Logiciel::ClaudeCode, Logiciel::Gemini]; if l.iter().any(|x| x.relie()) { point("branche", format!("Relié à {}.", l.iter().filter(|x| x.relie()).map(|x| x.nom()).collect::<Vec<_>>().join(", "))) } else if l.iter().any(|x| x.installe()) { point("a_finir", "Installé, pas encore relié.") } else { point("absent", "Pas installé.") } }
        _ => point("absent", ""),
    }
}
pub async fn vue(app: &AppHandle) -> Result<Value, String> {
    let ollama = app.state::<Etat>().coeur.ollama.version().await;
    let a = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let e = a.state::<Etat>();
        // Ensemble : Codex, Grok et Google répondent chacun à leur rythme.
        let e = &*e;
        let ollama = &ollama;
        let etats: Vec<Point> = std::thread::scope(|s| LISTE.iter().map(|x| s.spawn(move || etat(e, x.0, ollama))).collect::<Vec<_>>().into_iter().map(|t| t.join().unwrap_or(("panne", "État illisible.".into()))).collect());
        json!(LISTE.iter().zip(etats).map(|((id, nom, secret), (etat, detail))| { json!({ "id": id, "nom": nom, "etat": etat, "detail": detail, "secret": secret }) }).collect::<Vec<_>>())
    }).await.map_err(|_| "Interrompu.".into())
}

/// Un vrai essai, qui dit ce qui s'est passé.
pub async fn tester(app: &AppHandle, id: &str) -> Result<Value, String> {
    let e = app.state::<Etat>();
    e.mains.reprendre();
    let j = e.mains.arret.jeton();
    let r: Result<String, Panne> = match id {
        "claude" | "chatgpt" | "gemini" | "grok" => e.coeur.en_ligne_essayer(source(id).unwrap_or(Source::Claude), &j).await,
        "web" => e.coeur.web_essayer(&j).await,
        "xai" => xai::tester(&e.mains).await,
        "ollama" => e.coeur.ollama.version().await.map(|v| format!("Ollama {v} répond.")).ok_or(Panne::de("Ollama ne répond pas : ouvre-le depuis le menu Démarrer.")),
        "obsidian" => if !e.mains.coffre_choisi() { Err(Panne::de("Choisis d'abord ton coffre.")) } else { e.mains.notes().map(|n| format!("Je vois {} notes.", n.len())).map_err(|x| Panne(x.0)) },
        "pronote" => e.revisions.pronote_lire(&j).await.map(|_| "Pronote a répondu.".into()),
        "agenda" => e.revisions.agenda_essayer().await.map(|n| format!("Je vois {n} calendrier{}.", if n > 1 { "s" } else { "" })),
        "mails" => match e.chantier.prendre() { Some(_g) => e.monde.mails_lire(&j, &|| {}).await.map(|_| "Ta boîte a répondu.".into()), None => Err(Panne::de("Un autre long travail est en cours : réessaie après.")) },
        "x" => { let v = e.x.vue(); if v["connecte"] != true { Err(Panne::de("Relie d'abord ton compte.")) } else if !v["pause"].is_null() { Err(Panne::de("X a demandé une pause : JARVIS attend.")) } else { Ok(if v["lu"].is_null() { "Compte relié. La première lecture se fera toute seule.".into() } else { "Compte relié, et déjà lu.".to_string() }) } }
        "youtube" => { let (m, j) = (e.monde.clone(), j.clone()); tauri::async_runtime::spawn_blocking(move || m.youtube.youtube_lire(&j)).await.map_err(|_| "Interrompu.")?.map(|_| "Ta playlist a répondu.".into()) }
        "meteo" => e.monde.meteo_lire().await.map(|_| "La météo a répondu.".into()),
        "sante" => { let (v, j) = (e.vie.clone(), j.clone()); tauri::async_runtime::spawn_blocking(move || v.sante_lire(&|| j.vivant())).await.map_err(|_| "Interrompu.")?.map(|n| format!("Dossier lu : {n} mesures.")) }
        "github" => majour::versions(majour::PAGE).await.map(|l| if l.is_empty() { "GitHub répond. Aucune version publiée pour l'instant.".into() } else { format!("GitHub répond. Dernière version : {}.", l[0].numero) }),
        "micro" => match etat(&e, "micro", &None) { ("panne" | "absent", d) => Err(Panne(d)), (_, d) => Ok(d) },
        "claude_desktop" => match etat(&e, id, &None) { ("branche", d) => Ok(d), (_, d) => Err(Panne(d)) },
        _ => return Err("Service inconnu.".into()),
    };
    nouvelles(app);
    Ok(match r { Ok(m) => json!({ "ok": true, "message": m }), Err(p) => json!({ "ok": false, "message": p.0 }) })
}

/// Coupe, et efface tout ce qui permettait d'entrer. Ce qui a déjà été rangé dans les notes reste.
pub async fn quitter(app: &AppHandle, id: &str) -> Result<(), String> {
    let e = app.state::<Etat>();
    let ia = |f: &dyn Fn(&mut Reglages)| { let mut r = e.coeur.reglages(); f(&mut r); e.coeur.regler(r) };
    let r: Result<(), Panne> = match id {
        "claude" => ia(&|r| r.claude_actif = false),
        "chatgpt" | "gemini" | "grok" => { let s = source(id).expect("connue"); match ia(&|r| r.nuages.retain(|x| *x != s)) { Ok(()) => coeur::en_ligne::quitter(s, &e.mains).await, r => r } }
        "xai" => xai::quitter(&e.mains),
        "obsidian" => { let r = e.mains.coffre_choisir(None).map_err(|x| Panne(x.0)); let a = app.clone(); std::thread::spawn(move || crate::memoire::relire(&a)); r }
        "pronote" => e.revisions.ordre(::revisions::Ordre::PronoteOublier),
        "agenda" => e.revisions.ordre(::revisions::Ordre::AgendaOublier),
        "mails" => e.monde.ordre(::monde::Ordre::MailsOublier),
        "x" => crate::x::oublier(app).await.map_err(Panne),
        "youtube" => e.monde.youtube.youtube_regler(""),
        "meteo" => e.monde.ordre(::monde::Ordre::MeteoOublier),
        "sante" => { let mut r: ::vie::Reglages = serde_json::from_value(e.vie.vue(false)["reglages"].clone()).map_err(|_| "Réglages illisibles.")?; r.dossier_sante.clear(); e.vie.ordre(::vie::Ordre::Regler { reglages: r }) }
        "micro" => { let r = crate::voix::regler(app, ::voix::Reglages { ecoute: false, dictee: false, ..e.voix.reglages() }, false).map_err(Panne); r }
        "github" => { crate::briques::regler(app, "maj", false)?; Ok(()) }
        "ollama" => Err(Panne::de("Ollama est un programme de ton PC : retire ses modèles dans « Modèles », ou désinstalle-le dans Windows.")),
        "claude_desktop" => { let m = e.mains.clone(); tauri::async_runtime::spawn_blocking(move || { for l in [Logiciel::ClaudeDesktop, Logiciel::ClaudeCode, Logiciel::Gemini] { if l.relie() { let r = m.demander(&mains::Action::RelierClaude { logiciel: l, actif: false }, mains::Origine::Kayd); if r.etat != mains::Etat::Fait { return Err(Panne(r.message)); } } } coeur::mcp::regler_partages(&m, &[]) }).await.map_err(|_| "Interrompu.")? }
        _ => Err(Panne::de("Service inconnu.")),
    };
    e.mains.journal.ecrire(Evenement::Reglage { nom: format!("connexion {} coupée", LISTE.iter().find(|x| x.0 == id).map_or("", |x| x.1)) });
    nouvelles(app);
    r.map_err(|p| p.0)
}

pub async fn regler(app: &AppHandle, id: &str, champs: Value) -> Result<(), String> {
    let e = app.state::<Etat>();
    e.mains.reprendre();
    let t = |k: &str| champs[k].as_str().unwrap_or("").trim().to_string();
    let r: Result<(), Panne> = match id {
        "claude" => {
            if champs["connecter"] == true {
                if claude::cle_payante() { return Err("Une clé payante existe sur ce PC : retire-la d'abord.".into()); }
                claude::connecter(&e.mains.arret.jeton()).await.map_err(|p| p.0)?;
            }
            let mut r = e.coeur.reglages();
            if let Some(b) = champs["actif"].as_bool() { if b && !claude::installe() { return Err("Installe d'abord Claude Code.".into()); } if b && claude::cle_payante() { return Err("Une clé payante existe sur ce PC : retire-la d'abord.".into()); } r.claude_actif = b; }
            if let Some(n) = champs["part_forfait"].as_f64() { r.part_forfait = n; }
            if let Some(n) = champs["reserve_kayd"].as_f64() { r.reserve_kayd = n; }
            // Après une coupure pour crédits payants, seul « allumer » rouvre : changer un réglage ne suffit pas.
            if champs["actif"] == true && e.coeur.bilan_forfait().coupe { let _ = e.coeur.budget.rouvrir(); }
            e.coeur.regler(r)
        }
        // Payante : la clé ne l'allume pas, il faut aussi la bascule. Seule cette page change le plafond.
        "xai" => async {
            if !t("cle").is_empty() { xai::cle(&e.mains, &t("cle")).await?; }
            xai::regler(&e.mains, champs["actif"].as_bool(), champs["plafond"].as_f64())
        }.await,
        "chatgpt" | "gemini" | "grok" => {
            let s = source(id).expect("connue");
            // Ce qui cherche sur le web, et quoi faire quand Gemini ne peut pas.
            if id == "gemini" && (champs["sinon"].is_string() || champs["web"] == false) {
                let sinon = serde_json::from_value(champs["sinon"].clone()).ok();
                e.coeur.web_regler(sinon, champs["web"] == false).map_err(|p| p.0)?;
                nouvelles(app);
                return Ok(());
            }
            async {
                if id == "gemini" && !t("cle").is_empty() { coeur::en_ligne::cle_gemini(&e.mains, &t("cle")).await?; }
                let oui = champs["actif"].as_bool().unwrap_or(true);
                if oui { let (p, d) = coeur::en_ligne::etat(s, &e.mains).await; if p != "branche" { return Err(Panne(d)); } }
                let mut r = e.coeur.reglages();
                r.nuages.retain(|x| *x != s);
                if oui { r.nuages.push(s); }
                e.coeur.regler(r)
            }.await
        }
        "mails" => { let r = e.monde.mails_lier(&t("adresse"), &t("mot_de_passe")).await; if r.is_ok() && e.coeur.briques.active("mails") { let _ = e.monde.ordre(::monde::Ordre::Mails { actifs: true }); } r }
        "agenda" => e.revisions.agenda_lier(&t("identifiant"), &t("mot_de_passe")).await,
        "youtube" => e.monde.youtube.youtube_regler(&t("liste")),
        _ => Err(Panne::de("Ce service se règle autrement.")),
    };
    if r.is_ok() { e.mains.journal.ecrire(Evenement::Reglage { nom: format!("connexion {}", LISTE.iter().find(|x| x.0 == id).map_or("", |x| x.1)) }); }
    nouvelles(app);
    r.map_err(|p| p.0)
}
fn nouvelles(app: &AppHandle) { for n in ["public", "connexions", "modeles", "briques", "vie"] { let _ = app.emit(n, ()); } }
