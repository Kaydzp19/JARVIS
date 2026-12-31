//! Allumer, éteindre et vider les briques. Une brique éteinte ne tourne pas : chaque veilleur demande ici avant de travailler.

use crate::Etat;
use coeur::briques::{self, TOUTES};
use coeur::{modeles, Reglages};
use mains::programmes::{trouver, Programme};
use mains::{Action, Evenement, Origine};
use serde_json::{json, Value};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

pub fn active(app: &AppHandle, id: &str) -> bool { app.state::<Etat>().coeur.briques.active(id) }

/// Ce qu'il lui faut, avec ce qui est déjà là. Une phrase, jamais un nom de fichier.
fn besoins(e: &Etat, id: &str) -> Vec<(String, bool)> {
    let c = &e.coeur;
    let carte = c.modeles.carte();
    let brique = |i: &str, n: &str| (format!("La brique « {n} » allumée"), c.briques.active(i));
    let memoire = || brique("memoire", "Mémoire et notes");
    let local = || ("Un modèle local".to_string(), carte.miens.iter().any(|m| modeles::est_local(&m.cle)));
    let claude = || ("Claude connecté".to_string(), c.reglages().claude_actif && coeur::claude::installe());
    let yt = || ("Le programme yt-dlp".to_string(), trouver(Programme::YtDlp).is_some());
    let monde = || e.monde.vue();
    match id {
        "obsidian" => vec![memoire(), ("Ton coffre choisi dans « Connexions »".into(), e.mains.coffre_choisi())],
        "nuit" | "documents" | "imports" | "laboratoire" => vec![memoire(), local()],
        "entraineur" => vec![brique("appris", "Ce qu'il apprend"), ("Un modèle local pour l'Entraîneur, dans « Mon équipe »".into(), modeles::est_local(&carte.roles.entraineur)), ("Un modèle différent pour l'Évaluateur".into(), modeles::est_local(&carte.roles.evaluateur) && carte.roles.evaluateur != carte.roles.conversation)],
        "appris" | "reflexion" | "hologrammes" => vec![local()],
        "matin" => vec![brique("nuit", "Rêve de nuit")],
        "voix" => vec![("L'écoute installée dans « Connexions », Micro".into(), e.voix.vue()["paquets"].as_array().is_some_and(|l| l.iter().any(|p| p["id"] == "ecoute" && p["installe"] == true)))],
        "mails" => vec![("Ta boîte iCloud reliée dans « Connexions »".into(), monde()["mails"]["relie"] == true), local()],
        "meteo" => vec![("Ta ville choisie dans « Connexions »".into(), !monde()["meteo"]["ville"].is_null())],
        "veille" => vec![("Au moins un site à lire".into(), monde()["veille"]["flux"].as_array().is_some_and(|l| l.iter().any(|f| f["actif"] == true)))],
        "x" => vec![("Ton compte X relié dans « Connexions »".into(), e.x.vue()["connecte"] == true)],
        "youtube" => vec![yt(), ("Le lien de ta playlist dans « Connexions »".into(), e.monde.youtube.regle()), brique("documents", "Documents")],
        "sante" => vec![("Tes fichiers Apple Santé ou de séances (facultatif)".into(), true)],
        "revisions" => vec![memoire(), local(), ("Le dossier de tes cours choisi".into(), e.revisions.actif())],
        "developpeur" => vec![claude()],
        "business" => vec![("Grok essayé et vérifié".into(), ::business::GROK_VERIFIE)],
        _ => vec![],
    }
}
/// Où s'ouvre sa page.
fn page(id: &str) -> &'static str {
    match id {
        "memoire" | "obsidian" => "memoire", "documents" => "memoire/documents", "imports" => "memoire/chats", "nuit" | "matin" => "nuit", "appris" => "nuit/appris", "entraineur" => "nuit/progression", "laboratoire" => "machine/laboratoire",
        "pc" | "profils" | "raccourcis" => "machine/etat", "disques" => "machine/fichiers", "sauvegarde" | "maj" => "machine/soins", "voix" => "machine/voix",
        "mails" => "mails", "meteo" => "journee/meteo", "veille" => "veille", "x" => "veille/x", "youtube" => "memoire/documents", "suivis" => "suivis", "carnet" => "carnet", "reflexion" => "carnet/reflexion",
        "sante" => "forme", "maxxing" => "maxxing", "revisions" => "revisions", "developpeur" => "entreprise/atelier", "trading" => "trading", "business" => "entreprise/business", _ => "",
    }
}

pub fn vue(app: &AppHandle) -> Value {
    let e = app.state::<Etat>();
    let racine = &e.mains.dossiers().racine;
    json!(TOUTES.iter().map(|b| json!({
        "id": b.id, "nom": b.nom, "groupe": b.groupe, "quoi": b.quoi, "active": e.coeur.briques.active(b.id), "page": page(b.id),
        "a_des_donnees": briques::a_des_donnees(racine, b.id),
        "besoins": besoins(&e, b.id).into_iter().map(|(texte, ok)| json!({ "texte": texte, "ok": ok })).collect::<Vec<_>>(),
    })).collect::<Vec<_>>())
}

/// Allume ou éteint, avec ce qui va avec. Éteindre ne supprime rien.
pub fn regler(app: &AppHandle, id: &str, oui: bool) -> Result<(), String> {
    let e = app.state::<Etat>();
    if !e.coeur.briques.regler(id, oui).map_err(|p| p.0)? { return Ok(()); }
    let r = e.coeur.reglages();
    let ia = |r: Reglages| e.coeur.regler(r).map_err(|p| p.0);
    // Ce que la brique commande. Un réglage qui demande d'abord un choix de Kayd reste coupé : la page le lui dit.
    match id {
        "memoire" if oui => { let a = app.clone(); std::thread::spawn(move || crate::memoire::relire(&a)); }
        "nuit" => ia(Reglages { nuit_active: oui, nuit_reveil: oui && r.nuit_reveil, ..r })?,
        "pc" => ia(Reglages { souris_active: oui, ..r })?,
        "disques" => { ia(Reglages { fichiers_actif: oui, ..r })?; if oui { let a = app.clone(); std::thread::spawn(move || { let _ = crate::fichiers::refaire(&a); }); } }
        "maj" => crate::solide::choisir(app, oui),
        "voix" if !oui => { let _ = crate::voix::regler(app, ::voix::Reglages { ecoute: false, ..e.voix.reglages() }, false); e.voix.bouche.taire(); }
        "voix" => { let _ = crate::dictee::accorder(app, true); }
        "suivis" => crate::suivis::accorder(app, oui),
        "meteo" => { let _ = e.monde.ordre(::monde::Ordre::Meteo { active: oui, ville: None }); }
        "veille" => { let _ = e.monde.ordre(::monde::Ordre::Veille { active: oui }); }
        "mails" => { let _ = e.monde.ordre(::monde::Ordre::Mails { actifs: oui }); }
        "x" => { let _ = e.x.ordre(reseau_x::Ordre::Actif { actif: oui }); }
        "trading" => { let _ = e.trading.ordre(::trading::Ordre::Actif { actif: oui }); }
        "profils" if !oui && e.mains.profil() != mains::profils::Profil::Normal => { let a = app.clone(); tauri::async_runtime::spawn(async move { let _ = crate::profils::appliquer(&a, mains::profils::Profil::Normal).await; }); }
        _ => {}
    }
    e.mains.journal.ecrire(Evenement::Reglage { nom: format!("brique {}", briques::trouver(id).map_or("", |b| b.nom)) });
    for n in ["briques", "connexions", "entreprise"] { let _ = app.emit(n, ()); }
    Ok(())
}

/// La fenêtre de Windows demande l'accord ; JARVIS redémarre, et efface avant d'ouvrir quoi que ce soit.
pub fn effacer(app: &AppHandle, id: &str) -> Result<Value, String> {
    let e = app.state::<Etat>();
    let b = briques::trouver(id).ok_or("Cette brique n'existe pas.")?;
    let r = e.mains.demander(&Action::EffacerBrique { nom: b.nom.into() }, Origine::Kayd);
    if r.etat != mains::Etat::Fait { return Err(r.message); }
    if id == "x" { let _ = e.x.ordre(reseau_x::Ordre::Oublier); }
    let _ = regler(app, id, false);
    briques::effacer_demander(&e.mains, id).map_err(|p| p.0)?;
    let a = app.clone();
    std::thread::spawn(move || { std::thread::sleep(Duration::from_millis(1500)); a.request_restart(); });
    Ok(json!({ "message": "Effacé. JARVIS se rouvre." }))
}

/// Une fois après avoir repris la 0.1 : ce qui servait se rallume, le modèle et les secrets sont retrouvés.
pub fn apres_reprise(e: &Etat) {
    let racine = &e.mains.dossiers().racine;
    let c = &e.coeur;
    // Les réglages de la 0.1 : le modèle local et le modèle Claude y étaient.
    let vieux: Value = mains::lire_json(&racine.join("ia.json")).unwrap_or_default();
    if let Some(m) = vieux["modele_local"].as_str().filter(|m| !m.is_empty()) {
        let cle = format!("ollama:{m}");
        if c.modeles.ajouter(&cle, 0, false).is_ok() { let _ = c.modeles.changer(|x| { x.roles.conversation = cle.clone(); Ok(()) }); }
    }
    if c.reglages().claude_actif { let _ = c.modeles.ajouter(&format!("claude:{}", vieux["modele_claude"].as_str().unwrap_or("sonnet")), 0, true); }
    for s in ["Mails iCloud", "Pronote", "Agenda Apple"] { e.mains.secret_reprendre(s); }
    let r = c.reglages();
    let (m, x, t) = (e.monde.vue(), e.x.vue(), e.trading.vue());
    let notes = e.mains.notes().is_ok_and(|n| !n.is_empty());
    let allumees = [("memoire", notes), ("obsidian", e.mains.coffre_choisi()), ("nuit", r.nuit_active), ("matin", r.nuit_active), ("pc", r.souris_active), ("disques", r.fichiers_actif), ("sauvegarde", !e.mains.sauvegardes_completes().is_empty()),
        ("voix", e.voix.reglages().ecoute), ("revisions", e.revisions.actif()), ("mails", m["mails"]["actifs"] == true), ("meteo", m["meteo"]["active"] == true), ("veille", m["veille"]["active"] == true), ("x", x["actif"] == true), ("trading", t["actif"] == true)];
    for (id, oui) in allumees { if oui { let _ = c.briques.regler(id, true); } }
    for id in ["documents", "appris", "laboratoire", "carnet", "sante", "maxxing", "developpeur", "imports", "business"] { if briques::a_des_donnees(racine, id) { let _ = c.briques.regler(id, true); } }
    e.mains.journal.ecrire(Evenement::Note { quoi: "données de la 0.1 reprises".into() });
}
