//! Tout ce que l'interface peut demander à l'application. Rien d'autre n'est possible depuis la page.

use crate::{stop, Etat};
use coeur::{banc, claude, Demande, Reglages};
use mains::{Action, EnAttente, Evenement, Origine, Resultat, Verrou};
use serde::Serialize;
use serde_json::{json, Value};
use tauri::{ipc::Channel, AppHandle, State};
use tauri_plugin_autostart::ManagerExt;

type Rep<T> = Result<T, String>;

pub fn toutes() -> impl Fn(tauri::ipc::Invoke) -> bool + Send + Sync + 'static {
    tauri::generate_handler![pret, enregistrer, noter, demander, arreter, reprendre, a_valider, valider, refuser, annulables, annuler,
        journal, essai_verrou, ouvrir_site, mesure, ia, ia_regler, claude_rouvrir, telecharger, examiner, installation, demarrage_auto]
}

/// L'interface est affichée : on note le temps d'ouverture (une seule fois).
#[tauri::command]
fn pret(e: State<Etat>) -> u64 {
    let ms = e.debut.elapsed().as_millis() as u64;
    *e.ouverture_ms.lock().unwrap_or_else(|p| p.into_inner()).get_or_insert(ms)
}
#[tauri::command(async)]
fn enregistrer(donnees: Value, e: State<Etat>) -> Rep<()> {
    e.donnees.ecrire(&donnees).map_err(|r| r.0)
}
/// Une ligne du journal pour ce qui se passe dans l'interface : l'action seulement, jamais son contenu.
#[tauri::command(async)]
fn noter(quoi: String, e: State<Etat>) {
    e.mains.journal.ecrire(Evenement::Note { quoi });
}

/// Un message de Kayd. La réponse arrive en morceaux par `canal`.
#[tauri::command]
async fn demander(demande: Demande, canal: Channel<coeur::Evenement>, e: State<'_, Etat>) -> Rep<()> {
    let c = e.coeur.clone();
    // Écrire un nouveau message, c'est reprendre la main après un STOP.
    c.mains.reprendre();
    if let Some(m) = demande.messages.last().filter(|m| m.kayd) { c.mains.kayd_ecrit(&m.texte); }
    c.repondre(&demande, &move |x| { let _ = canal.send(x); }).await;
    Ok(())
}
#[tauri::command]
fn arreter(app: AppHandle) {
    stop(&app);
}
#[tauri::command]
fn reprendre(e: State<Etat>) {
    e.mains.reprendre();
}

#[tauri::command]
fn a_valider(e: State<Etat>) -> Vec<Value> {
    e.mains.a_valider().into_iter().map(|EnAttente { numero, t, origine, verrou, raison, action }| json!({
        "numero": numero, "t": t.timestamp_millis(), "agent": match origine { Origine::Agent(n) => n, _ => "JARVIS".into() },
        "verrou": verrou.titre(), "raison": raison, "action": action.nom(), "cible": action.cible()
    })).collect()
}
/// Attend la fenêtre Windows de confirmation, loin du fil de l'interface.
#[tauri::command(async)]
fn valider(numero: u64, e: State<Etat>) -> Resultat {
    e.mains.valider(numero)
}
#[tauri::command(async)]
fn refuser(numero: u64, e: State<Etat>) {
    e.mains.refuser(numero);
}
#[tauri::command]
fn annulables(e: State<Etat>) -> Vec<Value> {
    e.mains.annulables().into_iter().take(50).map(|a| json!({ "numero": a.numero, "t": a.t.timestamp_millis(), "titre": a.titre })).collect()
}
#[tauri::command(async)]
fn annuler(numero: u64, e: State<Etat>) -> Resultat {
    e.mains.annuler(numero)
}
#[tauri::command(async)]
fn journal(max: usize, e: State<Etat>) -> Vec<Value> {
    e.mains.journal.lire(max.min(3000)).into_iter()
        .map(|l| { let mut v = json!(l.evenement); v["t"] = json!(l.t.timestamp_millis()); v }).collect()
}
#[tauri::command(async)]
fn essai_verrou(verrou: Verrou, e: State<Etat>) -> Resultat {
    e.mains.reprendre();
    e.mains.demander(&Action::EssaiVerrou { verrou }, Origine::Kayd)
}
/// Un site utile à l'installation (Ollama, Claude Code). L'adresse n'est pas tapée : le verrou demande l'accord.
#[tauri::command(async)]
fn ouvrir_site(adresse: String, e: State<Etat>) -> Resultat {
    e.mains.demander(&Action::OuvrirSite { adresse }, Origine::Kayd)
}

#[tauri::command(async)]
fn mesure(e: State<Etat>) -> Value {
    let mut v = json!(e.telemetrie.lock().unwrap_or_else(|p| p.into_inner()).lire());
    v["ouverture_ms"] = json!(*e.ouverture_ms.lock().unwrap_or_else(|p| p.into_inner()));
    v
}

#[derive(Serialize)]
struct Ia {
    version: Option<String>,
    modeles: Vec<coeur::ollama::Modele>,
    modele: Option<String>,
    examens: Vec<banc::Examen>,
    candidats: Vec<&'static str>,
    epreuves: usize,
    reglages: Reglages,
    claude_installe: bool,
    cle_payante: bool,
    forfait: coeur::budget::Bilan,
}
#[tauri::command]
async fn ia(e: State<'_, Etat>) -> Rep<Ia> {
    let c = &e.coeur;
    Ok(Ia {
        version: c.ollama.version().await,
        modeles: c.ollama.modeles().await.unwrap_or_default(),
        modele: c.modele_local().await.ok(),
        examens: c.examens(),
        candidats: banc::CANDIDATS.into(),
        epreuves: banc::total(),
        reglages: c.reglages(),
        claude_installe: claude::installe(),
        cle_payante: claude::cle_payante(),
        forfait: c.bilan_forfait(),
    })
}
#[tauri::command(async)]
fn ia_regler(reglages: Reglages, e: State<Etat>) -> Rep<()> {
    e.coeur.regler(reglages).map_err(|p| p.0)
}
#[tauri::command(async)]
fn claude_rouvrir(e: State<Etat>) -> Rep<()> {
    e.coeur.budget.rouvrir().map_err(|p| p.0)
}

const OCCUPE: &str = "Un téléchargement ou un examen est déjà en cours.";

#[tauri::command]
async fn telecharger(modele: String, canal: Channel<Value>, e: State<'_, Etat>) -> Rep<()> {
    let simple = !modele.is_empty() && modele.len() < 80 && modele.chars().all(|c| c.is_ascii_alphanumeric() || ":._-/".contains(c));
    // Seulement la bibliothèque officielle d'Ollama : pas d'autre serveur (« exemple.com/modele »).
    if !simple || modele.contains('/') { return Err("Nom de modèle inconnu.".into()); }
    let _garde = e.chantier.prendre().ok_or(OCCUPE)?;
    e.mains.reprendre();
    e.coeur.ollama.telecharger(&modele, &e.mains.arret.jeton(), |recu, total| { let _ = canal.send(json!({ "recu": recu, "total": total })); }).await.map_err(|p| p.0)
}
/// Fait passer l'examen en français aux modèles donnés, un par un.
#[tauri::command]
async fn examiner(modeles: Vec<String>, canal: Channel<Value>, e: State<'_, Etat>) -> Rep<()> {
    let _garde = e.chantier.prendre().ok_or(OCCUPE)?;
    e.mains.reprendre();
    let j = e.mains.arret.jeton();
    for m in modeles.iter().take(10) {
        let x = banc::examiner(&e.coeur.ollama, m, &j, |n| { let _ = canal.send(json!({ "modele": m, "fait": n, "total": banc::total() })); }).await.map_err(|p| p.0)?;
        let _ = canal.send(json!({ "examen": x }));
        e.coeur.garder_examen(x).map_err(|p| p.0)?;
    }
    Ok(())
}

/// Ce que le premier lancement doit savoir.
#[tauri::command(async)]
fn installation(app: AppHandle, e: State<Etat>) -> Value {
    json!({ "raccourci": e.raccourci, "demarrage_auto": app.autolaunch().is_enabled().unwrap_or(false), "version": app.package_info().version.to_string() })
}
#[tauri::command(async)]
fn demarrage_auto(actif: bool, app: AppHandle, e: State<Etat>) -> Rep<bool> {
    let a = app.autolaunch();
    let _ = if actif { a.enable() } else { a.disable() };
    let vrai = a.is_enabled().map_err(|_| "Windows n'a pas répondu.")?;
    e.mains.journal.ecrire(Evenement::Reglage { nom: "démarrage avec Windows".into() });
    if vrai == actif { Ok(vrai) } else { Err("Windows a refusé ce réglage.".into()) }
}
