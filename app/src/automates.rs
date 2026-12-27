//! Les routines au travail : une horloge, les dossiers surveillés, les phrases. Une à la fois, arrêtée par STOP.

use crate::Etat;
use chrono::Local;
use coeur::automates::{geste, remplir, Automate, Depart, Faire, Genre, Quand};
use mains::{Etat as Issue, Jeton, Origine};
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering::SeqCst};
use std::sync::{Arc, LazyLock, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum Ordre { Enregistrer { automate: Automate }, Supprimer { id: u64 }, Activer { id: u64, active: bool }, Lancer { id: u64 }, Arreter { id: u64 } }

/// Celles qui tournent, et leur frein.
static EN_COURS: LazyLock<Mutex<HashMap<u64, Arc<AtomicBool>>>> = LazyLock::new(Default::default);
fn cours() -> std::sync::MutexGuard<'static, HashMap<u64, Arc<AtomicBool>>> { EN_COURS.lock().unwrap_or_else(|p| p.into_inner()) }
fn nouvelles(app: &AppHandle) { let _ = app.emit("automates", ()); }

pub fn vue(app: &AppHandle) -> Value {
    let g = cours();
    json!({ "liste": app.state::<Etat>().coeur.automates.liste().into_iter().map(|a| { let mut v = json!(a); v["en_cours"] = json!(g.contains_key(&a.id)); v }).collect::<Vec<_>>() })
}
pub fn ordre(app: &AppHandle, o: Ordre) -> Result<Value, String> {
    let a = &app.state::<Etat>().coeur.automates;
    let r = match o {
        Ordre::Enregistrer { automate } => a.enregistrer(automate).map(|n| json!(n)),
        Ordre::Supprimer { id } => { arreter(id); a.supprimer(id).map(|_| Value::Null) }
        Ordre::Activer { id, active } => { if !active { arreter(id); } a.activer(id, active).map(|_| Value::Null) }
        Ordre::Lancer { id } => { app.state::<Etat>().mains.reprendre(); lancer(app, id, None, "à ta demande"); Ok(Value::Null) }
        Ordre::Arreter { id } => { arreter(id); Ok(Value::Null) }
    };
    nouvelles(app);
    r.map_err(|p| p.0)
}
/// Lancée par l'Orchestrateur, sur les mots de Kayd.
pub fn a_la_main(app: &AppHandle, id: u64) { lancer(app, id, None, "par l'Orchestrateur"); }
fn arreter(id: u64) { if let Some(f) = cours().get(&id) { f.store(true, SeqCst); } }

/// Les agents de Kayd qui démarrent tout seuls.
fn agents(app: &AppHandle) -> Vec<(String, Quand)> {
    app.state::<Etat>().coeur.entreprise.agents().into_iter().filter(|a| !a.pause && a.declencheur.genre != Genre::Aucun).map(|a| (a.nom, a.declencheur)).collect()
}

/// Toutes les 20 secondes, et seulement s'il y a une heure ou un dossier à surveiller.
pub fn veiller(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        loop {
            tokio::time::sleep(Duration::from_secs(20)).await;
            let a = app.clone();
            let _ = tauri::async_runtime::spawn_blocking(move || {
                let e = a.state::<Etat>();
                let l = agents(&a);
                if e.mains.arret.est_arrete() || !e.coeur.automates.a_surveiller(&l) { return; }
                for d in e.coeur.automates.dus(Local::now(), &l) { partir(&a, d, "toute seule"); }
            }).await;
        }
    });
}
/// Une phrase de Kayd lance-t-elle quelque chose ? Rend ce qu'il faut lui dire.
pub fn phrase(app: &AppHandle, texte: &str) -> Option<String> {
    let e = app.state::<Etat>();
    let d = e.coeur.automates.pour_phrase(texte, &agents(app))?;
    let nom = match d.cle.strip_prefix("a:") { Some(n) => n.to_string(), None => e.coeur.automates.trouver(d.cle[1..].parse().ok()?)?.nom };
    let agent = d.cle.starts_with("a:");
    partir(app, d, "par ta phrase");
    Some(if agent { format!("« {nom} » se met au travail.") } else { format!("Je lance « {nom} ».") })
}
fn partir(app: &AppHandle, d: Depart, pourquoi: &str) {
    if let Some(nom) = d.cle.strip_prefix("a:") {
        let e = app.state::<Etat>();
        let Some(a) = e.coeur.entreprise.agent(nom) else { return };
        let mut texte = if a.consignes.trim().is_empty() { a.role } else { a.consignes };
        if let Some(f) = &d.fichier { texte = format!("{texte}\nLe fichier qui vient d'arriver : {f}"); }
        if let Err(p) = e.coeur.entreprise.confier(nom, &texte, "son déclencheur") { e.mains.journal.ecrire(mains::Evenement::Note { quoi: format!("agent non lancé : {}", p.0) }); }
        crate::entreprise::avancer(app);
        return;
    }
    if let Ok(id) = d.cle[1..].parse() { lancer(app, id, d.fichier, pourquoi); }
}

fn lancer(app: &AppHandle, id: u64, fichier: Option<String>, pourquoi: &str) {
    let e = app.state::<Etat>();
    let Some(r) = e.coeur.automates.trouver(id) else { return };
    if e.coeur.automates.trop(id) { crate::avis::prevenir(app, "Une routine s'emballait : je l'ai coupée."); nouvelles(app); return; }
    // Déjà en route : la même ne tourne pas deux fois en même temps.
    let (j, frein) = e.mains.arret.jeton().a_part();
    { let mut g = cours(); if g.contains_key(&id) { drop(g); e.coeur.automates.noter(id, false, "Elle tournait déjà : ce départ est ignoré."); return; } g.insert(id, frein); }
    let (app, pourquoi) = (app.clone(), pourquoi.to_string());
    nouvelles(&app);
    tauri::async_runtime::spawn(async move {
        let e = app.state::<Etat>();
        let mut faits = Vec::new();
        let mut rate = None;
        for f in &r.faire {
            if !j.vivant() { rate = Some("Arrêtée.".to_string()); break; }
            match faire(&app, f, fichier.as_deref(), &r.nom, &j).await { Ok(m) => faits.push(m), Err(m) => { rate = Some(m); break; } }
        }
        let ok = rate.is_none();
        e.coeur.automates.noter(id, ok, &format!("Lancée {pourquoi}. {}", faits.into_iter().chain(rate).collect::<Vec<_>>().join(" ")));
        cours().remove(&id);
        nouvelles(&app);
    });
}
async fn faire(app: &AppHandle, f: &Faire, fichier: Option<&str>, nom: &str, j: &Jeton) -> Result<String, String> {
    let e = app.state::<Etat>();
    let t = Local::now();
    match f {
        Faire::Action { action } => {
            let a = geste(action, fichier, t).ok_or("Ce geste n'est pas possible.")?;
            let (m, j, qui) = (e.mains.clone(), j.clone(), format!("Routine « {nom} »"));
            let r = tauri::async_runtime::spawn_blocking(move || m.demander_avec(&a, Origine::Agent(qui), &j)).await.map_err(|_| "Interrompue.")?;
            if r.etat == Issue::EnAttente { let _ = app.emit("avalider", ()); return Ok("Un geste attend ton accord dans « À valider ».".into()); }
            if r.etat == Issue::Fait { Ok(r.message) } else { Err(r.message) }
        }
        Faire::Agent { agent, texte } => { e.coeur.entreprise.confier(agent, &remplir(texte, fichier, t), &format!("la routine « {nom} »")).map_err(|p| p.0)?; crate::entreprise::avancer(app); Ok(format!("« {agent} » a reçu sa tâche.")) }
        Faire::Dire { texte } => {
            let texte = remplir(texte, fichier, t);
            let _ = app.emit("dire", &texte);
            if e.coeur.briques.active("voix") && e.mains.profil() != mains::profils::Profil::Jeu { crate::voix::dire(app, &texte); }
            // Windows ne montre pas ce que Kayd a écrit.
            if !app.get_webview_window("principale").is_some_and(|w| w.is_visible().unwrap_or(false) && !w.is_minimized().unwrap_or(false)) { crate::avis::prevenir(app, "Une routine a quelque chose à te dire."); }
            Ok("C'est dit.".into())
        }
        Faire::Note { titre, texte } => {
            let (titre, texte) = (remplir(titre, fichier, t), remplir(texte, fichier, t));
            let (_, r) = e.coeur.memoire.nouvelle(&titre, "Routines", &texte, Origine::Kayd);
            let a = app.clone();
            let _ = tauri::async_runtime::spawn_blocking(move || crate::memoire::relire(&a)).await;
            if r.etat == Issue::Fait { Ok("Note écrite.".into()) } else { Err(r.message) }
        }
        Faire::Sauvegarder => { let m = e.mains.clone(); let r = tauri::async_runtime::spawn_blocking(move || m.sauvegarder()).await.map_err(|_| "Interrompue.")?; let _ = app.emit("solide", ()); r.map_err(|r| r.0).and_then(|b| if b.verifiee { Ok("Sauvegarde faite et vérifiée.".into()) } else { Err(b.panne) }) }
    }
}
