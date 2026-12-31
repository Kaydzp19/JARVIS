//! Ce qui garde JARVIS debout : sauvegarde de la semaine, mises à jour, chien de garde, diagnostic.

use crate::Etat;
use chrono::{DateTime, Local};
use coeur::majour::{self, Version};
use mains::programmes::{commande, Programme};
use mains::{garde, maj, Evenement};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager};

#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Reglages { /** Regarder chaque jour s'il y a une nouvelle version. Coupé tant que Kayd ne l'a pas permis. */ pub chercher: bool, pub cherche: Option<DateTime<Local>> }

#[derive(Default)]
pub struct Solide {
    /// Le dernier signe de vie de l'interface.
    pub pouls: Mutex<Option<Instant>>,
    /// Ollama a déjà répondu depuis l'ouverture : s'il se tait, il est tombé.
    pub ollama_vu: Mutex<bool>,
    pub ollama_repris: Mutex<Vec<DateTime<Local>>>,
    pub page_reprise: Mutex<Vec<DateTime<Local>>>,
    pub nouvelle: Mutex<Option<Version>>,
    pub versions: Mutex<Vec<Version>>,
    /// Ce qui s'est passé à l'ouverture (restauration), à dire une fois.
    pub message: Mutex<Option<String>>,
}
fn l<T>(m: &Mutex<T>) -> std::sync::MutexGuard<'_, T> { m.lock().unwrap_or_else(|p| p.into_inner()) }
fn fichier(e: &Etat) -> std::path::PathBuf { e.mains.dossiers().racine.join("solide.json") }
fn reglages(e: &Etat) -> Reglages { mains::lire_json(&fichier(e)).unwrap_or_default() }
fn regler(e: &Etat, f: impl FnOnce(&mut Reglages)) { let mut r = reglages(e); f(&mut r); let _ = mains::ecrire_json(&fichier(e), &r); }

pub fn veiller(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        let (mut muet, mut fige) = (0, 0);
        loop {
            tokio::time::sleep(Duration::from_secs(30)).await;
            let e = app.state::<Etat>();
            // La recherche web gratuite : finie, Kayd le sait ; revenue, les tâches qui l'attendaient repartent.
            if let Some(t) = e.coeur.web_avis() { crate::avis::prevenir(&app, t); }
            if e.coeur.entreprise.a_reprendre() { crate::entreprise::avancer(&app); }
            // L'IA locale : tombée après avoir marché, elle est relancée. Trois silences de suite, pour ne pas confondre avec un gros calcul.
            // Sans modèle d'Ollama branché par Kayd, personne ne l'interroge ni ne le relance.
            if !e.coeur.modeles.carte().miens.iter().any(|m| m.cle.starts_with("ollama:")) { muet = 0; }
            else if e.coeur.ollama.version().await.is_some() { *l(&e.solide.ollama_vu) = true; muet = 0; }
            else if *l(&e.solide.ollama_vu) { muet += 1; if muet == 3 { relancer_ollama(&app); } }
            // L'interface visible qui ne donne plus signe de vie est rechargée ; tout est déjà enregistré.
            let vu = app.get_webview_window("principale").is_some_and(|f| f.is_visible().unwrap_or(false) && !f.is_minimized().unwrap_or(false));
            let silence = l(&e.solide.pouls).map(|t| t.elapsed());
            fige = if vu && silence.is_some_and(|s| s > Duration::from_secs(75)) { fige + 1 } else { 0 };
            if fige == 2 {
                fige = 0;
                *l(&e.solide.pouls) = None;
                l(&e.solide.page_reprise).push(Local::now());
                e.mains.journal.ecrire(Evenement::Note { quoi: "interface figée, rechargée".into() });
                crate::rouvrir(&app);
            }
            if e.coeur.briques.active("sauvegarde") && e.mains.sauvegarde_due() && e.debut.elapsed() > Duration::from_secs(300) { let m = e.coeur.clone(); let _ = tauri::async_runtime::spawn_blocking(move || m.sauvegarder()).await; let _ = app.emit("solide", ()); }
            let r = reglages(&e);
            if e.coeur.briques.active("maj") && r.chercher && r.cherche.is_none_or(|t| Local::now() - t > chrono::TimeDelta::hours(24)) { let _ = chercher(&app).await; }
        }
    });
}
fn relancer_ollama(app: &AppHandle) {
    let e = app.state::<Etat>();
    let h = Local::now();
    let mut r = l(&e.solide.ollama_repris);
    if r.iter().filter(|t| h - **t < chrono::TimeDelta::hours(1)).count() >= 3 { return; }
    r.push(h);
    if let Some(mut c) = commande(Programme::Ollama, &["serve"]) { let _ = c.stdout(std::process::Stdio::null()).stderr(std::process::Stdio::null()).spawn(); }
    e.mains.journal.ecrire(Evenement::Note { quoi: "IA locale relancée".into() });
}

pub async fn chercher(app: &AppHandle) -> Result<Option<Version>, String> {
    let e = app.state::<Etat>();
    regler(&e, |r| r.cherche = Some(Local::now()));
    let v = majour::versions(majour::PAGE).await.map_err(|p| p.0)?;
    let n = majour::plus_recente(&v, env!("CARGO_PKG_VERSION"));
    *l(&e.solide.versions) = v;
    if n.is_some() && *l(&e.solide.nouvelle) != n { crate::avis::prevenir(app, "Une nouvelle version de JARVIS est prête. Elle attend ton accord."); }
    *l(&e.solide.nouvelle) = n.clone();
    let _ = app.emit("solide", ());
    Ok(n)
}
/// Télécharge la nouvelle version, et aussi celle d'aujourd'hui : sans elle, pas de retour possible.
pub async fn telecharger(app: &AppHandle) -> Result<String, String> {
    let e = app.state::<Etat>();
    let v = l(&e.solide.nouvelle).clone().ok_or("Aucune nouvelle version.")?;
    e.mains.reprendre();
    let (racine, j) = (e.mains.dossiers().racine.clone(), e.mains.arret.jeton());
    let a = app.clone();
    let suivi = move |n: usize, t: u64| { if n % (1 << 20) < 16384 { let _ = a.emit("maj", json!({ "recu": n, "total": t })); } };
    let actuelle = env!("CARGO_PKG_VERSION");
    if maj::pret(&racine, actuelle).is_err() { let x = l(&e.solide.versions).iter().find(|x| x.numero == actuelle).cloned(); if let Some(x) = x { majour::telecharger(&racine, &x, &j, &suivi).await.map_err(|p| p.0)?; } }
    majour::telecharger(&racine, &v, &j, &suivi).await.map_err(|p| p.0)?;
    Ok(v.numero)
}

pub fn vue(app: &AppHandle) -> Value {
    let e = app.state::<Etat>();
    let racine = &e.mains.dossiers().racine;
    let m = maj::etat(racine);
    let actuelle = env!("CARGO_PKG_VERSION");
    json!({
        "version": actuelle, "nouvelle": *l(&e.solide.nouvelle), "chercher": reglages(&e).chercher, "cherche": reglages(&e).cherche,
        "pretes": m.installateurs.keys().filter(|v| maj::pret(racine, v).is_ok()).collect::<Vec<_>>(), "avant": m.avant,
        "sauvegardes": e.mains.sauvegardes_completes(), "garde": garde::lire(racine), "ollama": *l(&e.solide.ollama_repris), "page": *l(&e.solide.page_reprise),
        "message": l(&e.solide.message).take(),
        "logiciels": mains::logiciels::Connecteur::TOUS.iter().map(|c| json!({ "id": c, "nom": c.nom(), "role": c.role(), "present": c.present() })).collect::<Vec<_>>(),
    })
}
pub fn choisir(app: &AppHandle, oui: bool) { let e = app.state::<Etat>(); regler(&e, |r| r.chercher = oui); e.mains.journal.ecrire(Evenement::Reglage { nom: "recherche des mises à jour".into() }); }

/// Tout ce qu'on peut vérifier sans rien changer. Aucun nom de fichier, aucun contenu : la liste peut être copiée.
pub async fn diagnostic(app: &AppHandle) -> Vec<Value> {
    let e = app.state::<Etat>();
    let c = e.coeur.clone();
    let mut r: Vec<Value> = Vec::new();
    let mut dire = |nom: &str, etat: &str, detail: String| r.push(json!({ "nom": nom, "etat": etat, "detail": detail }));
    let ok = |b: bool| if b { "bon" } else { "panne" };
    dire("Version", "bon", format!("JARVIS {}, ouvert depuis {} min", env!("CARGO_PKG_VERSION"), e.debut.elapsed().as_secs() / 60));
    let racine = e.mains.dossiers().racine.clone();
    let essai = racine.join("travail").join("diagnostic.tmp");
    let ecrit = mains::ecrire_atomique(&essai, b"essai").is_ok() && std::fs::read(&essai).is_ok_and(|t| t == b"essai");
    let _ = std::fs::remove_file(&essai);
    dire("Dossier de données", ok(ecrit), if ecrit { "Lecture et écriture : bon".into() } else { "Impossible d'y écrire".into() });
    match e.mains.notes() {
        Ok(n) => { let loin = n.iter().filter(|x| x.presence != mains::Presence::Ici).count(); dire("Notes", if loin > 0 { "attention" } else { "bon" }, if loin > 0 { format!("{} notes, dont {loin} encore dans iCloud", n.len()) } else { format!("{} notes", n.len()) }) }
        Err(x) => dire("Notes", "panne", x.0),
    }
    // Rien de branché n'est pas une panne : c'est une coque neuve.
    let miens = c.modeles.carte().miens;
    let version = c.ollama.version().await;
    let sert = miens.iter().any(|m| m.cle.starts_with("ollama:"));
    dire("Ollama", if version.is_some() { "bon" } else if sert { "panne" } else { "eteint" }, match &version { Some(v) => format!("Ollama {v}"), None if sert => "Il ne répond pas : ouvre-le depuis le menu Démarrer".into(), None => "Pas utilisé".into() });
    if miens.is_empty() { dire("Modèle", "eteint", "Aucun modèle branché".into()); }
    else { match c.modele_local().await { Ok(m) => dire("Modèle", "bon", m), Err(p) => dire("Modèle", if miens.iter().any(|m| coeur::modeles::est_local(&m.cle)) { "panne" } else { "attention" }, p.0) } }
    if c.briques.active(coeur::briques::MEMOIRE) { let s = c.modele_recherche().await; dire("Recherche par le sens", if s.is_some() { "bon" } else { "eteint" }, s.unwrap_or("Aucun modèle choisi : JARVIS cherche par les mots".into())); }
    dire("Ctrl+Alt+J", ok(e.raccourci), if e.raccourci { "Réservé à JARVIS".into() } else { "Pris par un autre programme : utilise le bouton STOP".into() });
    dire("STOP", if c.mains.arret.est_arrete() { "attention" } else { "bon" }, if c.mains.arret.est_arrete() { "Tout est arrêté".into() } else { "Prêt".into() });
    if let Some(d) = place(&racine) { dire("Place sur le disque", if d < 5.0 { "panne" } else if d < 20.0 { "attention" } else { "bon" }, format!("{d:.0} Go libres")); }
    let s = e.mains.sauvegardes_completes();
    match s.iter().rev().find(|b| b.verifiee) {
        Some(b) => { let j = b.quand.map_or(0, |t| (Local::now() - t).num_days()); dire("Sauvegarde", if j > 8 { "attention" } else { "bon" }, format!("{}, ressortie et comparée", match j { 0 => "Aujourd'hui".into(), 1 => "Hier".to_string(), n => format!("Il y a {n} jours") })) }
        None if !c.briques.active("sauvegarde") && s.is_empty() => dire("Sauvegarde", "eteint", "Brique éteinte".into()),
        None => dire("Sauvegarde", "attention", s.last().map_or("Pas encore faite".into(), |b| b.panne.clone())),
    }
    let g = garde::lire(&racine);
    let recentes = g.reprises.iter().filter(|t| Local::now() - **t < chrono::TimeDelta::days(7)).count();
    dire("Pannes", if recentes > 0 { "attention" } else { "bon" }, match recentes { 0 => "Aucune cette semaine".into(), n => format!("Rouvert {n} fois cette semaine après une panne") });
    if c.reglages().nuit_active { let n = coeur::nuit::Carnet::de(&c).nuits(); dire("Rangement des notes", if n.last().is_some_and(|b| b.etat != coeur::nuit::FINIE && b.etat != coeur::nuit::INTERROMPU) { "attention" } else { "bon" }, n.last().map_or("Pas encore fait".into(), |b| if b.etat == coeur::nuit::FINIE { format!("Fini le {}", b.fin.format("%d/%m à %H h %M")) } else { b.etat.clone() })); }
    // Les accès en ligne : reliés ou non, et s'ils demandent une nouvelle connexion.
    let f = c.bilan_forfait();
    dire("Claude", if !c.reglages().claude_actif { "eteint" } else if f.coupe { "panne" } else { "bon" }, if !c.reglages().claude_actif { "Coupé".into() } else if f.coupe { "Coupé par sécurité".into() } else { format!("{:.0} % de la part de JARVIS utilisés", f.pourcent) });
    for (nom, actif, panne) in services(&e) { dire(nom, if !actif { "eteint" } else if panne.is_empty() { "bon" } else { "panne" }, if !actif { "Coupé".into() } else if panne.is_empty() { "Relié".into() } else { panne }); }
    r
}
fn place(racine: &std::path::Path) -> Option<f64> { mains::telemetrie::libre(racine).map(|o| o as f64 / 1e9) }

/// (nom, allumé, dernière panne) de chaque service en ligne. Les pannes sont des phrases de JARVIS, jamais un contenu.
fn services(e: &Etat) -> Vec<(&'static str, bool, String)> {
    let t = |v: &Value| v.as_str().unwrap_or("").to_string();
    let (r, m, x, p) = (e.revisions.vue(), e.monde.vue(), e.x.vue(), e.trading.vue());
    vec![
        ("Pronote", r["pronote"]["relie"] == true, t(&r["pronote"]["panne"])), ("Agenda", r["agenda"]["relie"] == true, t(&r["agenda"]["panne"])),
        ("Mails", m["mails"]["actifs"] == true, t(&m["mails"]["suivi"]["panne"])),
        ("Veille", m["veille"]["active"] == true, t(&m["veille"]["suivi"]["panne"])), ("Météo", m["meteo"]["active"] == true, t(&m["meteo"]["suivi"]["panne"])),
        ("X", x["actif"] == true, t(&x["panne"])), ("Trading en papier", p["actif"] == true, t(&p["panne"])),
    ]
}
