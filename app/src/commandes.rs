//! Tout ce que l'interface peut demander à l'application. Rien d'autre n'est possible depuis la page.

use crate::{stop, Etat};
use coeur::{apprendre::evaluer::Correction, lecons};
use coeur::{nuit::Carnet, claude, ollama::FOND, Demande, Reglages};
use mains::{Action, EnAttente, Evenement, Logiciel, Origine, Resultat, Verrou};
use serde::Serialize;
use serde_json::{json, Value};
use tauri::{ipc::Channel, AppHandle, Emitter, Manager, State};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_dialog::DialogExt;

type Rep<T> = Result<T, String>;

/// Les commandes qui n'ont de sens qu'avec une brique allumée (une seule suffit). La page cache déjà leurs boutons ; ici, le programme refuse.
const PAR_BRIQUE: &[(&[&str], &[&str])] = &[
    (&["hologramme"], &["hologrammes"]),
    (&["idee_trancher", "nuit_maintenant"], &["nuit", "matin"]),
    (&["contradiction_oublier"], &["nuit", "matin", "memoire", "obsidian"]),
    (&["corriger", "lecon_ecrire"], &["appris"]),
    (&["exercice_trancher", "entrainer_maintenant", "atelier_installer", "atelier_poids", "atelier_essai"], &["entraineur"]),
    (&["chats", "chats_regler", "chats_chercher", "chat_lire", "chats_importer"], &["imports"]),
    (&["document_maintenant", "analyse_faire", "mot_corriger", "ecriture_regler"], &["documents"]),
    (&["labo_mesurer"], &["laboratoire"]),
    (&["trading_ordre", "trading_prix", "trading_essayer", "trading_chercher"], &["trading"]),
    (&["business_ordre"], &["business"]),
    (&["x_idees", "x_connexion", "public_comparer"], &["x"]),
    (&["pensee_eclaircir", "pensee_garder"], &["reflexion"]),
    (&["monde_villes"], &["meteo"]),
    (&["voix_dire", "voix_reference"], &["voix"]),
    (&["raccourcis_bureau"], &["raccourcis"]),
    (&["revisions_question", "revisions_travail", "revisions_ordre", "revisions_notes"], &["revisions"]),
];
fn brique_manquante(commande: &str, active: impl Fn(&str) -> bool) -> Option<&'static str> {
    let (_, l) = PAR_BRIQUE.iter().find(|(c, _)| c.contains(&commande))?;
    if l.iter().any(|b| active(b)) { None } else { l.first().and_then(|b| coeur::briques::trouver(b)).map(|b| b.nom) }
}

pub fn toutes() -> impl Fn(tauri::ipc::Invoke) -> bool + Send + Sync + 'static {
    let faire = liste();
    move |i| {
        let manque = { let e = i.message.webview_ref().state::<Etat>(); brique_manquante(i.message.command(), |b| e.coeur.briques.active(b)) };
        if let Some(n) = manque { i.resolver.reject(format!("Allume d'abord « {n} » dans le Catalogue.")); return true; }
        faire(i)
    }
}
fn liste() -> impl Fn(tauri::ipc::Invoke) -> bool + Send + Sync + 'static {
    tauri::generate_handler![pret, enregistrer, noter, demander, arreter, reprendre, a_valider, valider, refuser, annulables, annuler,
        journal, essai_verrou, ouvrir_site, mesure, ia, ia_regler, claude_rouvrir, modeles, modeles_ordre, modele_telecharger, modele_tester, modele_diagnostic, prechauffer, modeles_examiner, briques, brique_regler, brique_effacer, connexions, connexion_tester, connexion_quitter, connexion_regler, agent_tester, agent_essais, automates, automates_ordre, systeme_exporter, systeme_lire, systeme_importer, ancien, ancien_reprendre, mcp_clients, mcp_clients_ordre, mcp_client_tester, installation, demarrage_auto,
        memoire, memoire_trouver, note_lire, note_enregistrer, note_jeter, note_versions, note_version, note_revenir, coffre_choisir, coffre_quitter,
        note_image, note_piece_ouvrir, note_image_poser, note_ouverte, note_synchroniser, note_telecharger, notes_deplacer, dossier_deplacer,
        propositions, proposition_accepter, proposition_refuser, nuit, nuit_maintenant, idee_trancher, contradiction_oublier,
        documents, documents_choisir, documents_video, documents_traiter, document_reessayer, document_maintenant, document_original, analyse_liste, analyse_fiche, analyse_faire, mot_corriger, ecriture, ecriture_regler, liens_claude, relier_claude, partager_avec_claude, projets_regler, fichiers, fichiers_regler,
        lecons, corriger, lecon_regler, lecon_ecrire, lecon_oublier, souvenir_oublier, progression, progression_regler, exercice_trancher, entrainer_maintenant, entrainement_arreter, atelier_installer, atelier_poids, atelier_essai, atelier_effacer, version_revenir, version_choisir, labo, labo_mesurer, souris_essai, revisions_notes, profil, profil_changer, presence, presence_regler, taches_carte, raccourcis_bureau, routine_trancher, revisions, revisions_ordre, revisions_travail, revisions_question, revisions_copie, revisions_pronote, revisions_fiche, revisions_agenda,
        voix, voix_regler, voix_installer, voix_dire, voix_taire, voix_reference, entreprise, entreprise_ordre, entreprise_geste, developpeur, developpeur_geste, developpeur_feuille, hologramme,
        vie, vie_ordre, vie_travail, vie_dossier, vie_importer, suivis, suivis_ordre, youtube, youtube_lire, youtube_marquer, youtube_video, pensee_eclaircir, pensee_garder, monde, monde_ordre, monde_villes, avis, avis_regler, avis_essai, avis_echeance, mon_dossier, x, x_ordre, x_connexion, x_oublier, x_idees, libres, libres_ordre, libres_entretien, libres_remplir, solidite, sauvegarder, restaurer, maj_chercher, maj_regler, maj_telecharger, maj_installer, connecteur_installer, diagnostic, pouls, page_rouvrir,
        crate::public::public, crate::public::public_ordre, crate::public::public_comparer,
        crate::chats::chats, crate::chats::chats_regler, crate::chats::chats_chercher, crate::chats::chat_lire, crate::chats::chats_importer,
        trading, trading_ordre, trading_prix, trading_essayer, trading_chercher, business, business_ordre]
}

#[tauri::command]
async fn hologramme(sujet: String, avant: String, e: State<'_, Etat>) -> Rep<coeur::hologramme::Hologramme> { if !e.coeur.briques.active("hologrammes") { return Err("Allume d'abord « Hologrammes » dans le Catalogue.".into()); } e.coeur.hologramme(&sujet, &avant, &e.mains.arret.jeton()).await.map_err(|p| p.0) }

#[tauri::command(async)]
fn entreprise(e: State<Etat>) -> Value { e.coeur.entreprise.vue() }
#[tauri::command]
async fn entreprise_ordre(texte: String, app: AppHandle) -> Rep<Vec<coeur::entreprise::Tache>> { crate::entreprise::ordre(&app, &texte).await }
#[tauri::command(async)]
fn entreprise_geste(geste: Value, app: AppHandle) -> Rep<String> { crate::entreprise::geste(&app, crate::entreprise::lire(geste)?) }
/// Un essai : l'agent répond ici, sans créer de tâche.
#[tauri::command]
async fn agent_tester(nom: String, phrase: String, canal: Channel<coeur::Evenement>, e: State<'_, Etat>) -> Rep<()> { e.mains.reprendre(); e.coeur.agent_tester(&nom, &phrase, &move |x| { let _ = canal.send(x); }).await.map_err(|p| p.0) }
/// Rejoue les essais gardés d'un agent. Rend (réussis, total).
#[tauri::command]
async fn agent_essais(nom: String, e: State<'_, Etat>) -> Rep<(usize, usize)> { e.mains.reprendre(); e.coeur.essais_rejouer(&nom, &e.mains.arret.jeton()).await.map_err(|p| p.0) }
#[tauri::command(async)]
fn developpeur(app: AppHandle) -> Value { crate::developpeur::vue(&app) }
#[tauri::command(async)]
fn developpeur_geste(geste: crate::developpeur::Geste, app: AppHandle) -> Rep<Value> { crate::developpeur::geste(&app, geste) }
#[tauri::command(async)]
fn developpeur_feuille(id: u64, n: u32, app: AppHandle) -> Option<String> { crate::developpeur::feuille(&app, id, n) }

/// L'interface est affichée : on note le temps d'ouverture (une seule fois).
#[tauri::command]
fn pret(e: State<Etat>) -> u64 {
    mains::maj::ouverte(&e.mains.dossiers().racine, env!("CARGO_PKG_VERSION"));
    pouls(e.clone());
    // La page aussi doit répondre quand l'IA locale calcule ; ses programmes arrivent un par un.
    std::thread::spawn(|| for s in [1, 9] { std::thread::sleep(std::time::Duration::from_secs(s)); mains::priorite::la_page(); });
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
async fn demander(demande: Demande, canal: Channel<coeur::Evenement>, app: AppHandle, e: State<'_, Etat>) -> Rep<()> {
    let c = e.coeur.clone();
    // Écrire un nouveau message, c'est reprendre la main après un STOP.
    c.mains.reprendre();
    if let Some(m) = demande.messages.last().filter(|m| m.kayd && !demande.voix) { c.mains.kayd_ecrit(&m.texte); }
    // Une phrase choisie par Kayd pour lancer une routine ou un agent : le code la reconnaît, sans IA.
    if !demande.avec_claude { if let Some(t) = demande.messages.last().filter(|m| m.kayd).and_then(|m| crate::automates::phrase(&app, &m.texte)) {
        let _ = canal.send(coeur::Evenement::Debut { moteur: coeur::routeur::Moteur::Local, modele: "code".into(), raison: "ta phrase de déclenchement".into(), cle: String::new(), local: true });
        let _ = canal.send(coeur::Evenement::Morceau { texte: t });
        let _ = canal.send(coeur::Evenement::Fin { modele: "code".into(), ms: 0, premier_mot_ms: 0, jetons: 0, vitesse: 0.0, sensible: true, claude_possible: false, intime: false });
        return Ok(());
    } }
    // « Prends la main » : JARVIS s'efface pour voir la fenêtre de derrière, puis revient.
    let souris = !demande.voix && c.reglages().souris_active && demande.messages.last().is_some_and(|m| coeur::ecran::demande(&m.texte).is_some_and(|b| !b.is_empty()));
    let f = app.get_webview_window("principale").filter(|_| souris);
    if let Some(f) = &f { let _ = f.minimize(); tokio::time::sleep(std::time::Duration::from_millis(500)).await; }
    let a = app.clone();
    c.repondre(&demande, &move |x| {
        // Ce que l'Orchestrateur décide part tout de suite, sans attendre la fin de sa phrase.
        match &x { coeur::Evenement::Routine { id } => { let _ = crate::automates::a_la_main(&a, *id); } coeur::Evenement::Taches { .. } | coeur::Evenement::Proposition { .. } => crate::entreprise::avancer(&a), _ => {} }
        let _ = canal.send(x);
    }).await;
    if f.is_some() {
        crate::montrer(&app);
        // Arrêté par un clic sur le bandeau : l'interface doit le montrer.
        if c.mains.arret.est_arrete() { stop(&app); }
    }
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
    e.mains.journal.lire(max.min(5000)).into_iter()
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
    v["ouverture_etapes"] = json!(*e.etapes.lock().unwrap_or_else(|p| p.into_inner()));
    v["lance_a"] = json!(e.lance_a);
    v["ouverture_ms"] = json!(*e.ouverture_ms.lock().unwrap_or_else(|p| p.into_inner()));
    v
}

#[derive(Serialize)]
struct Ia { version: Option<String>, modele: Option<String>, reglages: Reglages, claude_installe: bool, cle_payante: bool, forfait: coeur::budget::Bilan }
#[tauri::command]
async fn ia(e: State<'_, Etat>) -> Rep<Ia> {
    let c = &e.coeur;
    // Sans modèle d'Ollama, personne ne l'attend.
    let version = if c.modeles.carte().miens.iter().any(|m| m.cle.starts_with("ollama:")) { c.ollama.version().await } else { None };
    Ok(Ia { modele: c.modele_local().await.ok(), version, reglages: c.reglages(), claude_installe: claude::installe(), cle_payante: claude::cle_payante(), forfait: c.bilan_forfait() })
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

// ---------- Les modèles de Kayd ----------

fn nouvelles(app: &AppHandle, quoi: &[&str]) { for n in quoi { let _ = tauri::Emitter::emit(app, n, ()); } }

#[tauri::command]
async fn modeles(e: State<'_, Etat>) -> Rep<Value> { let mut v = e.coeur.modeles_vue().await; v["occupe"] = json!(e.chantier.pris()); Ok(v) }
#[tauri::command]
async fn modeles_ordre(ordre: coeur::modeles::Ordre, app: AppHandle, e: State<'_, Etat>) -> Rep<()> {
    let r = e.coeur.modeles_ordre(ordre).await.map_err(|p| p.0);
    nouvelles(&app, &["modeles", "connexions"]);
    r
}
/// Un modèle d'Ollama, par son nom, quand Kayd clique. Il rejoint ses modèles à la fin.
#[tauri::command]
async fn modele_telecharger(modele: String, canal: Channel<Value>, app: AppHandle, e: State<'_, Etat>) -> Rep<()> {
    let modele = modele.trim().to_string();
    // Seulement la bibliothèque d'Ollama : « nom:taille » ou « auteur/nom ». Jamais une autre adresse.
    let morceaux: Vec<&str> = modele.split('/').collect();
    let simple = modele.len() < 100 && modele.chars().all(|c| c.is_ascii_alphanumeric() || ":._-/".contains(c)) && morceaux.len() <= 2 && morceaux.iter().all(|m| !m.is_empty()) && (morceaux.len() == 1 || !morceaux[0].contains(['.', ':']));
    if !simple { return Err("Ce nom de modèle n'est pas possible. Exemple : nom:taille.".into()); }
    let _garde = e.chantier.prendre().ok_or(OCCUPE)?;
    e.mains.reprendre();
    e.coeur.ollama.telecharger(&modele, &e.mains.arret.jeton(), |recu, total| { let _ = canal.send(json!({ "recu": recu, "total": total })); }).await.map_err(|p| p.0)?;
    let r = e.coeur.modeles_ordre(coeur::modeles::Ordre::Ajouter { cle: format!("ollama:{modele}") }).await.map_err(|p| p.0);
    nouvelles(&app, &["modeles", "connexions"]);
    r
}
#[tauri::command]
async fn modele_tester(cle: String, app: AppHandle, e: State<'_, Etat>) -> Rep<coeur::modeles::Essai> {
    e.mains.reprendre();
    let r = e.coeur.modele_essayer(&cle, &e.mains.arret.jeton()).await.map_err(|p| p.0);
    nouvelles(&app, &["modeles"]);
    r
}
/// Une vraie question, mesurée : ce qui ralentit, et le réglage qui corrige.
#[tauri::command]
async fn modele_diagnostic(cle: String, e: State<'_, Etat>) -> Rep<coeur::vitesse::Bilan> {
    e.mains.reprendre();
    e.coeur.vitesse(&cle, &e.mains.arret.jeton()).await.map_err(|p| p.0)
}
/// Kayd s'apprête à écrire : son modèle se charge d'avance. Sans effet s'il est déjà là, ou pendant un jeu.
#[tauri::command]
async fn prechauffer(e: State<'_, Etat>) -> Rep<()> {
    if let Ok(m) = e.coeur.modele_local().await { let m = e.coeur.version_pour("", coeur::lecons::CONVERSATION, &m, true).unwrap_or(m); let _ = e.coeur.ollama.prechauffer(&m).await; }
    Ok(())
}
/// Les questions de Kayd, posées à chacun de ces modèles.
#[tauri::command]
async fn modeles_examiner(cles: Vec<String>, canal: Channel<Value>, app: AppHandle, e: State<'_, Etat>) -> Rep<()> {
    let _garde = e.chantier.prendre().ok_or(OCCUPE)?;
    e.mains.reprendre();
    let j = e.mains.arret.jeton();
    for cle in cles.iter().take(20) {
        let x = FOND.scope(true, e.coeur.modele_examiner(cle, &j, |fait, total| { let _ = canal.send(json!({ "cle": cle, "fait": fait, "total": total })); })).await.map_err(|p| p.0)?;
        let _ = canal.send(json!({ "resultat": x }));
    }
    nouvelles(&app, &["modeles"]);
    Ok(())
}

// ---------- Catalogue, connexions, routines ----------

#[tauri::command(async)]
fn briques(app: AppHandle) -> Value { crate::briques::vue(&app) }
#[tauri::command(async)]
fn brique_regler(id: String, active: bool, app: AppHandle) -> Rep<()> { crate::briques::regler(&app, &id, active) }
#[tauri::command(async)]
fn brique_effacer(id: String, app: AppHandle) -> Rep<Value> { crate::briques::effacer(&app, &id) }
#[tauri::command]
async fn connexions(app: AppHandle) -> Rep<Value> { crate::connexions::vue(&app).await }
#[tauri::command]
async fn connexion_tester(id: String, app: AppHandle) -> Rep<Value> { crate::connexions::tester(&app, &id).await }
#[tauri::command]
async fn connexion_quitter(id: String, app: AppHandle) -> Rep<()> { crate::connexions::quitter(&app, &id).await }
#[tauri::command]
async fn connexion_regler(id: String, champs: Value, app: AppHandle) -> Rep<()> { crate::connexions::regler(&app, &id, champs).await }
#[tauri::command(async)]
fn automates(app: AppHandle) -> Value { crate::automates::vue(&app) }
#[tauri::command(async)]
fn automates_ordre(ordre: crate::automates::Ordre, app: AppHandle) -> Rep<Value> { crate::automates::ordre(&app, ordre) }

// ---------- Mon système : exporter, importer, reprendre la 0.1 ----------

/// La forme des pages et des widgets, sans ce qu'ils contiennent.
fn interface_seule(d: Option<Value>) -> Value {
    let d = d.unwrap_or_default();
    let compteurs: Vec<Value> = d["compteurs"].as_array().into_iter().flatten().map(|c| { let mut c = c.clone(); c["valeurs"] = json!([]); c }).collect();
    json!({ "fiches": d["v5"]["fiches"], "accueil": d["v5"]["accueil"], "style": d["style"], "compteurs": compteurs })
}
#[tauri::command(async)]
fn systeme_exporter(app: AppHandle, e: State<Etat>) -> Rep<Option<String>> {
    let nom = format!("mon-jarvis-{}.json", chrono::Local::now().format("%Y-%m-%d"));
    let Some(f) = app.dialog().file().set_title("Où ranger ton système ?").set_file_name(nom).add_filter("Système JARVIS", &["json"]).blocking_save_file().and_then(|f| f.into_path().ok()) else { return Ok(None) };
    let (texte, retires) = e.coeur.systeme_exporter(interface_seule(e.donnees.lire())).map_err(|p| p.0)?;
    mains::ecrire_atomique(&f, texte.as_bytes()).map_err(|_| "Ce fichier n'a pas pu être écrit.")?;
    e.mains.journal.ecrire(Evenement::Note { quoi: "système exporté".into() });
    Ok(Some(match retires { 0 => f.display().to_string(), n => format!("{} ({n} texte{} retiré{} : ça ressemblait à un secret)", f.display(), if n > 1 { "s" } else { "" }, if n > 1 { "s" } else { "" }) }))
}
/// Le fichier choisi par Kayd, gardé le temps qu'il dise oui.
static LU: std::sync::Mutex<Option<(u64, coeur::systeme::Systeme)>> = std::sync::Mutex::new(None);
#[tauri::command(async)]
fn systeme_lire(app: AppHandle) -> Rep<Option<Value>> {
    let Some(f) = app.dialog().file().set_title("Choisis un système JARVIS").add_filter("Système JARVIS", &["json"]).blocking_pick_file().and_then(|f| f.into_path().ok()) else { return Ok(None) };
    if f.metadata().map_err(|_| "Ce fichier est illisible.")?.len() > coeur::systeme::TROP_GROS { return Err("Ce fichier est trop gros pour un système JARVIS.".into()); }
    let s = coeur::systeme::Systeme::lire(&std::fs::read_to_string(&f).map_err(|_| "Ce fichier est illisible.")?).map_err(|p| p.0)?;
    let (jeton, resume) = (chrono::Local::now().timestamp_micros() as u64, s.resume());
    *LU.lock().unwrap_or_else(|p| p.into_inner()) = Some((jeton, s));
    // En texte : un nombre aussi long perdrait des chiffres dans la page.
    Ok(Some(json!({ "jeton": jeton.to_string(), "resume": resume })))
}
#[tauri::command(async)]
fn systeme_importer(jeton: String, app: AppHandle, e: State<Etat>) -> Rep<Value> {
    let s = LU.lock().unwrap_or_else(|p| p.into_inner()).take().filter(|x| x.0.to_string() == jeton).ok_or("Choisis d'abord le fichier.")?.1;
    let interface = s.interface.clone();
    let (n, rates) = e.coeur.systeme_importer(s);
    e.mains.journal.ecrire(Evenement::Note { quoi: "système importé".into() });
    nouvelles(&app, &["modeles", "entreprise", "libres", "automates", "briques", "memoire"]);
    let mut message = format!("{n} élément{} ajouté{}. Tout est éteint : allume ce que tu veux.", if n > 1 { "s" } else { "" }, if n > 1 { "s" } else { "" });
    if !rates.is_empty() { message += &format!(" Pas ajouté : {}.", rates.iter().take(6).cloned().collect::<Vec<_>>().join(" ; ")); }
    Ok(json!({ "ajoutes": n, "message": message, "interface": interface }))
}
#[tauri::command(async)]
fn ancien(e: State<Etat>) -> mains::ancien::Ancien { mains::ancien::etat(&e.mains.dossiers().racine) }
/// La copie se fait à la prochaine ouverture, avant que rien ne soit lu.
#[tauri::command(async)]
fn ancien_reprendre(app: AppHandle, e: State<Etat>) -> Rep<()> { mains::ancien::demander(&e.mains.dossiers().racine).map_err(|r| r.0)?; app.request_restart(); Ok(()) }

// ---------- Les outils extérieurs (MCP) : la liste et les accords sont dans `mains` ----------
#[tauri::command(async)]
fn mcp_clients(e: State<Etat>) -> Value { coeur::outils_mcp::vue(&e.mains) }
#[tauri::command(async)]
fn mcp_clients_ordre(ordre: Value, app: AppHandle, e: State<Etat>) -> Rep<String> {
    e.mains.reprendre();
    let j = e.mains.arret.jeton();
    let r = coeur::outils_mcp::ordre(&e.mains, ordre, &j).map_err(|p| p.0);
    nouvelles(&app, &["mcp", "entreprise"]);
    r
}
#[tauri::command(async)]
fn mcp_client_tester(id: String, app: AppHandle, e: State<Etat>) -> Value {
    e.mains.reprendre();
    let r = coeur::outils_mcp::tester(&e.mains, &id, &e.mains.arret.jeton());
    nouvelles(&app, &["mcp"]);
    r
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

// ---------- La mémoire : les notes .md ----------

#[tauri::command(async)]
fn memoire(e: State<Etat>) -> Rep<coeur::memoire::Vue> {
    e.coeur.memoire.vue().map_err(|p| p.0)
}
/// Recherche instantanée de Kayd, sans IA.
#[tauri::command(async)]
fn memoire_trouver(mots: String, e: State<Etat>) -> Rep<Vec<i64>> {
    e.coeur.memoire.trouver(&mots.chars().take(200).collect::<String>()).map_err(|p| p.0)
}
/// Le texte d'une note et son empreinte, à rendre au moment d'enregistrer.
#[tauri::command(async)]
fn note_lire(chemin: String, e: State<Etat>) -> Rep<Value> {
    let t = e.mains.note_lire(&chemin).map_err(|r| r.0)?;
    Ok(json!({ "texte": t, "avant": mains::empreinte_texte(&t), "de_kayd": e.mains.note_de_kayd(&chemin, &t), "ne_pas_toucher": mains::ne_pas_toucher(&t) }))
}
/// Kayd écrit une note. Sans `chemin` : une nouvelle, rangée sous un nom libre.
#[tauri::command(async)]
fn note_enregistrer(chemin: Option<String>, titre: String, branche: String, texte: String, avant: Option<String>, app: AppHandle, e: State<Etat>) -> Value {
    let (chemin, r) = match chemin {
        Some(c) => { let r = e.mains.note_ecrire(&c, &texte, avant.as_deref(), Origine::Kayd, ""); (c, r) }
        None => e.coeur.memoire.nouvelle(&titre, &branche, &texte, Origine::Kayd),
    };
    crate::memoire::relire(&app);
    json!({ "chemin": chemin, "etat": r.etat, "message": r.message, "annulable": r.annulable })
}
#[tauri::command(async)]
fn note_jeter(chemin: String, app: AppHandle, e: State<Etat>) -> Resultat {
    let r = e.mains.note_jeter(&chemin);
    crate::memoire::relire(&app);
    r
}
#[tauri::command(async)]
fn note_versions(chemin: String, e: State<Etat>) -> Vec<mains::Version> {
    e.mains.note_versions(&chemin)
}
#[tauri::command(async)]
fn note_version(chemin: String, numero: i64, e: State<Etat>) -> Rep<String> {
    e.mains.note_version(&chemin, numero).map_err(|r| r.0)
}
/// Remet une ancienne version. La version actuelle est gardée elle aussi.
#[tauri::command(async)]
fn note_revenir(chemin: String, numero: i64, app: AppHandle, e: State<Etat>) -> Rep<Resultat> {
    let ancienne = e.mains.note_version(&chemin, numero).map_err(|r| r.0)?;
    let actuelle = e.mains.note_lire(&chemin).map_err(|r| r.0)?;
    let r = e.mains.note_ecrire(&chemin, &ancienne, Some(&mains::empreinte_texte(&actuelle)), Origine::Kayd, "");
    crate::memoire::relire(&app);
    Ok(r)
}
/// Les octets d'une image citée par une note. Une vraie image du coffre, rien d'autre.
#[tauri::command(async)]
fn note_image(cible: String, depuis: String, e: State<Etat>) -> Rep<tauri::ipc::Response> {
    e.mains.image_du_coffre(&cible, &depuis).map(tauri::ipc::Response::new).map_err(|r| r.0)
}
/// Ouvre un PDF, un son ou une vidéo cités par une note, avec le programme de Windows.
#[tauri::command(async)]
fn note_piece_ouvrir(cible: String, depuis: String, e: State<Etat>) -> Resultat {
    e.mains.piece_ouvrir(&cible, &depuis)
}
/// Kayd colle une image dans une note : ses octets sont le corps du message, le chemin de la note est dans l'en-tête « x-note ».
#[tauri::command(async)]
fn note_image_poser(requete: tauri::ipc::Request<'_>, e: State<Etat>) -> Rep<Value> {
    let tauri::ipc::InvokeBody::Raw(o) = requete.body() else { return Err("Image illisible.".into()) };
    let note = requete.headers().get("x-note").and_then(|v| v.to_str().ok()).map(dechiffrer).unwrap_or_default();
    let (r, lien) = e.mains.image_coller(o, None, &note);
    Ok(json!({ "etat": r.etat, "message": r.message, "annulable": r.annulable, "lien": lien }))
}
/// « No%C3%ABl » → « Noël » : un en-tête ne transporte que des lettres simples.
fn dechiffrer(t: &str) -> String {
    let (o, mut r, mut i) = (t.as_bytes(), Vec::new(), 0);
    while i < o.len() {
        match (o[i], t.get(i + 1..i + 3).and_then(|h| u8::from_str_radix(h, 16).ok())) { (b'%', Some(c)) => { r.push(c); i += 3; } (c, _) => { r.push(c); i += 1; } }
    }
    String::from_utf8_lossy(&r).into_owned()
}
/// La note que Kayd écrit en ce moment ; rien quand il a fini.
#[tauri::command(async)]
fn note_ouverte(chemin: Option<String>) { crate::memoire::ecrite(chemin) }
/// Enregistre ce que Kayd écrit, sans jamais perdre ce qui a changé ailleurs. `base` : la note telle que la page l'a lue.
#[tauri::command(async)]
fn note_synchroniser(chemin: String, texte: String, base: String, app: AppHandle, e: State<Etat>) -> mains::Ecrite {
    let r = e.mains.note_synchroniser(&chemin, &texte, &base);
    crate::memoire::relire(&app);
    r
}
/// Fait venir une note d'iCloud, puis la lit.
#[tauri::command(async)]
fn note_telecharger(chemin: String, app: AppHandle, e: State<Etat>) -> Rep<()> {
    e.mains.telecharger(&chemin).map_err(|r| r.0)?;
    crate::memoire::relire(&app);
    Ok(())
}
/// Renomme ou déplace des notes, [(avant, après)] ; les liens suivent.
#[tauri::command(async)]
fn notes_deplacer(liste: Vec<(String, String)>, app: AppHandle, e: State<Etat>) -> mains::Deplace {
    deplacees(e.mains.notes_deplacer(&liste), &app, &e)
}
#[tauri::command(async)]
fn dossier_deplacer(de: String, vers: String, app: AppHandle, e: State<Etat>) -> mains::Deplace {
    deplacees(e.mains.dossier_deplacer(&de, &vers), &app, &e)
}
fn deplacees(r: mains::Deplace, app: &AppHandle, e: &Etat) -> mains::Deplace {
    // La force des liens suit la note, même quand son texte a changé en route.
    for (a, b) in &r.fichiers { e.coeur.memoire.synapses.renommer(a, b); }
    crate::memoire::relire(app);
    r
}
/// La fenêtre de Windows pour choisir un dossier : c'est ce choix qui donne le droit de lire le coffre.
#[tauri::command(async)]
fn coffre_choisir(app: AppHandle, e: State<Etat>) -> Rep<bool> {
    let Some(d) = app.dialog().file().set_title("Choisis le dossier de ton coffre Obsidian").blocking_pick_folder() else { return Ok(false) };
    let d = d.into_path().map_err(|_| "Ce dossier est illisible.")?;
    e.mains.coffre_choisir(Some(d)).map_err(|r| r.0)?;
    crate::memoire::relire(&app);
    Ok(true)
}
#[tauri::command(async)]
fn coffre_quitter(app: AppHandle, e: State<Etat>) -> Rep<()> {
    e.mains.coffre_choisir(None).map_err(|r| r.0)?;
    crate::memoire::relire(&app);
    Ok(())
}

#[tauri::command(async)]
fn propositions(e: State<Etat>) -> Vec<Value> {
    e.mains.propositions().into_iter().map(|p| {
        let actuel = e.mains.note_lire(&p.chemin).ok();
        json!({ "numero": p.numero, "t": p.t, "agent": p.agent, "chemin": p.chemin, "raison": p.raison, "actuel": actuel, "contenu": p.contenu })
    }).collect()
}
#[tauri::command(async)]
fn proposition_accepter(numero: u64, app: AppHandle, e: State<Etat>) -> Resultat {
    let r = e.mains.proposition_accepter(numero);
    crate::memoire::relire(&app);
    r
}
#[tauri::command(async)]
fn proposition_refuser(numero: u64, e: State<Etat>) {
    e.mains.proposition_refuser(numero);
}

// ---------- Pendant ton absence ----------

#[tauri::command(async)]
fn nuit(e: State<Etat>) -> Value {
    let c = Carnet::de(&e.coeur);
    let (idees, nuits) = (c.idees(), c.nuits());
    json!({ "contradictions": c.contradictions(), "idees": idees.iter().rev().take(60).collect::<Vec<_>>(), "nuits": nuits.iter().rev().take(14).collect::<Vec<_>>(),
        "en_cours": *e.nuit.lock().unwrap_or_else(|p| p.into_inner()), "reglages": e.coeur.reglages() })
}
/// Lance les longs travaux tout de suite, même si le PC sert. STOP les arrête.
#[tauri::command]
async fn nuit_maintenant(app: AppHandle, e: State<'_, Etat>) -> Rep<()> {
    e.mains.reprendre();
    if crate::nuit::lancer(&app, true, app.state::<Etat>().mains.arret.jeton()).await { Ok(()) } else { Err("Un autre long travail est déjà en cours.".into()) }
}
#[tauri::command(async)]
fn idee_trancher(id: u64, garder: bool, raison: String, e: State<Etat>) -> Rep<()> {
    let i = Carnet::de(&e.coeur).trancher(id, garder, &raison).map_err(|p| p.0)?;
    if !garder && raison.trim().chars().count() >= 3 {
        // Le Rêveur apprend des raisons.
        // Une idée ne se vérifie pas : elle sert de leçon, jamais d'exercice.
        let _ = e.coeur.corriger(Correction { agent: lecons::REVEUR.into(), source: format!("idee:{}", i.id), genre: "idee".into(), demande: format!("Notes : {}", i.sources.join(", ")), reponse: format!("{} : {}", i.titre, i.texte), correction: raison, sale: true, ..Default::default() });
    }
    // Une idée utile rapproche les notes qui l'ont fait naître.
    if garder { e.coeur.memoire.renforcer(&i.sources); }
    e.mains.journal.ecrire(Evenement::Note { quoi: if garder { "Idée gardée" } else { "Idée rejetée" }.into() });
    Ok(())
}

#[tauri::command(async)]
fn contradiction_oublier(a: String, b: String, e: State<Etat>) -> Rep<()> {
    Carnet::de(&e.coeur).oublier_contradiction(&a, &b).map_err(|p| p.0)
}

// ---------- Les documents ----------

#[tauri::command(async)]
fn documents(e: State<Etat>) -> Value {
    let mut v = coeur::documents::vue(&e.coeur);
    v["conversations"] = json!(coeur::conversations::en_attente(&e.mains));
    v["en_cours"] = json!(*e.document.lock().unwrap_or_else(|p| p.into_inner()));
    v
}
/// La fenêtre de Windows pour choisir des fichiers.
#[tauri::command(async)]
fn documents_choisir(app: AppHandle) -> Value {
    let l = app.dialog().file().set_title("Choisis les documents à donner à JARVIS")
        .add_filter("Documents", &[coeur::documents::extraire::EXTENSIONS, &["json", "zip"]].concat()).blocking_pick_files().unwrap_or_default();
    crate::documents::recevoir(&app, l.into_iter().filter_map(|f| f.into_path().ok()).collect())
}
/// Un lien YouTube collé par Kayd : la vidéo prend son tour, comme un fichier.
#[tauri::command(async)]
fn documents_video(lien: String, app: AppHandle) -> Rep<Value> { app.state::<Etat>().mains.reprendre(); crate::documents::recevoir_video(&app, &lien, "") }
/// Traite tout de suite ce qui attend.
#[tauri::command]
async fn documents_traiter(app: AppHandle, e: State<'_, Etat>) -> Rep<()> {
    e.mains.reprendre();
    if crate::documents::traiter(&app, app.state::<Etat>().mains.arret.jeton()).await { Ok(()) } else { Err(OCCUPE.into()) }
}
/// Relance un document qui a échoué ; s'il était fini, le relit en entier.
#[tauri::command(async)]
fn document_reessayer(empreinte: String, e: State<Etat>) -> Rep<()> { coeur::documents::reessayer(&e.coeur, &empreinte).map(|_| ()).map_err(|p| p.0) }
/// Une longue vidéo n'attend pas que le PC soit libre. Si un autre travail est en cours, elle passe juste après.
#[tauri::command]
async fn document_maintenant(empreinte: String, app: AppHandle) -> Rep<()> {
    let e = app.state::<Etat>();
    e.mains.reprendre();
    coeur::documents::maintenant(&e.coeur, &empreinte).map_err(|p| p.0)?;
    let _ = app.emit("documents", ());
    crate::documents::traiter(&app, e.mains.arret.jeton()).await;
    Ok(())
}
/// Ouvre la copie de l'original avec le programme habituel de Windows.
#[tauri::command(async)]
fn document_original(empreinte: String, e: State<Etat>) -> Rep<()> {
    let copie = coeur::documents::liste(&e.coeur).into_iter().find(|r| r.empreinte == empreinte).map(|r| r.copie).or_else(|| coeur::analyse::lire(&e.coeur, &empreinte).map(|f| f.original)).unwrap_or_default();
    e.mains.ouvrir_original(&copie).map_err(|r| r.0)
}
/// Toutes les fiches, les plus récentes d'abord, sans leur contenu complet.
#[tauri::command(async)]
fn analyse_liste(e: State<Etat>) -> Vec<coeur::analyse::Fiche> { coeur::analyse::liste(&e.coeur, 400) }
#[tauri::command(async)]
fn analyse_fiche(id: String, e: State<Etat>) -> Option<coeur::analyse::Fiche> { coeur::analyse::lire(&e.coeur, &id) }
/// Fait (ou refait) la fiche d'un document déjà rangé, ou d'une note. Rend son numéro.
/// Un clic sur un mot douteux : la fiche et la note suivent, et l'écriture s'apprend.
#[tauri::command(async)]
fn mot_corriger(id: String, rang: usize, lu: String, bon: String, app: AppHandle, e: State<Etat>) -> Rep<coeur::analyse::Fiche> {
    let f = e.coeur.mot_corriger(&id, rang, &lu, &bon).map_err(|p| p.0)?;
    let _ = app.emit("memoire", ());
    Ok(f)
}
/// Son dictionnaire d'écriture. Un projet étanche a le sien.
#[tauri::command(async)]
fn ecriture(espace: String, e: State<Etat>) -> Vec<coeur::documents::ecriture::Mot> { coeur::documents::ecriture::dictionnaire(&e.coeur, &tiroir(&e, espace)) }
#[tauri::command(async)]
fn ecriture_regler(espace: String, lu: String, bon: String, oublier: bool, e: State<Etat>) -> Rep<()> {
    let x = tiroir(&e, espace);
    if oublier { coeur::documents::ecriture::mot_oublier(&e.coeur, &x, &lu, &bon) } else { coeur::documents::ecriture::mot_ecrire(&e.coeur, &x, &lu, &bon) }.map_err(|p| p.0)
}
fn tiroir(e: &Etat, espace: String) -> String { if e.coeur.memoire.etanche(&espace) { espace } else { String::new() } }
#[tauri::command]
async fn analyse_faire(empreinte: Option<String>, chemin: Option<String>, app: AppHandle) -> Rep<String> { app.state::<Etat>().mains.reprendre(); crate::documents::ficher(&app, empreinte, chemin).await }

// ---------- Claude Desktop et Claude Code ----------

#[tauri::command(async)]
fn liens_claude(e: State<Etat>) -> Value {
    let l: Vec<Value> = [Logiciel::ClaudeDesktop, Logiciel::ClaudeCode, Logiciel::Gemini].into_iter()
        .map(|l| json!({ "id": l, "nom": l.nom(), "installe": l.installe(), "relie": l.relie() })).collect();
    json!({ "logiciels": l, "partages": coeur::mcp::partages(&e.mains) })
}
#[tauri::command(async)]
fn relier_claude(logiciel: Logiciel, actif: bool, e: State<Etat>) -> Resultat {
    e.mains.demander(&Action::RelierClaude { logiciel, actif }, Origine::Kayd)
}
/// Les dossiers de notes que Claude a le droit de lire. Vide : aucun.
#[tauri::command(async)]
fn partager_avec_claude(dossiers: Vec<String>, e: State<Etat>) -> Rep<()> {
    coeur::mcp::regler_partages(&e.mains, &dossiers).map_err(|p| p.0)
}
#[tauri::command(async)]
fn projets_regler(projets: Vec<coeur::memoire::projets::Projet>, app: AppHandle, e: State<Etat>) -> Rep<()> {
    if projets.len() > 200 || projets.iter().any(|p| p.nom.trim().is_empty() || p.dossier.trim_matches('/').is_empty()) { return Err("Projet illisible.".into()); }
    e.coeur.memoire.regler_projets(projets).map_err(|p| p.0)?;
    let _ = tauri::Emitter::emit(&app, "memoire", ());
    Ok(())
}

// ---------- Les fichiers du PC ----------

#[tauri::command(async)]
fn fichiers(e: State<Etat>) -> Value {
    json!({ "actif": e.coeur.reglages().fichiers_actif, "en_cours": e.indexation.load(std::sync::atomic::Ordering::SeqCst), "etat": coeur::fichiers::etat(&e.mains), "disques": mains::disques::racines(), "applications": mains::disques::applications().len() })
}
/// Permet ou coupe l'index. Coupé : tout est effacé.
#[tauri::command(async)]
fn fichiers_regler(actif: bool, app: AppHandle, e: State<Etat>) -> Rep<()> {
    if actif { e.coeur.briques.regler("disques", true).map_err(|p| p.0)?; }
    e.coeur.regler(coeur::Reglages { fichiers_actif: actif, ..e.coeur.reglages() }).map_err(|p| p.0)?;
    if !actif { coeur::fichiers::effacer(&e.mains); return Ok(()); }
    crate::fichiers::refaire(&app)
}

// ---------- Ce que JARVIS a appris ----------

#[tauri::command(async)]
fn lecons(e: State<Etat>, espace: Option<String>) -> Value {
    let x = espace.unwrap_or_default();
    let a = &e.coeur.apprendre;
    let lecons = lecons::lecons(&e.mains, &x);
    let souvenirs: Vec<Value> = a.cas_de(&x, "", 300).into_iter().map(|c| json!({ "id": c.id, "t": c.t, "agent": c.agent, "genre": c.genre, "demande": c.demande, "reponse": c.reponse, "correction": c.correction, "bonne": c.bonne, "reserve": c.reserve, "exercice": c.entrainable(), "origine": c.origine.mot() })).collect();
    json!({ "espace": x, "espaces": e.coeur.espaces_visibles(), "lecons": lecons, "souvenirs": souvenirs, "routines": coeur::routines::toutes(&e.mains).into_iter().filter(|r| r.reussites >= coeur::routines::ASSEZ).map(|r| json!({ "phrase": r.phrase, "sort": r.sort, "gestes": r.gestes.iter().map(|g| format!("{} : {}", g.nom(), g.cible())).collect::<Vec<_>>() })).collect::<Vec<_>>(),
        "attente": a.a_ranger(&x).len(), "paliers": a.paliers(&x), "liberte": e.coeur.reglages().liberte })
}
/// « Corriger », sous n'importe quel travail : conversation, idée, fiche d'analyse, séance.
#[tauri::command(async)]
fn corriger(correction: Correction, e: State<Etat>) -> Rep<()> { e.coeur.corriger(correction).map(|_| ()).map_err(|p| p.0) }
#[tauri::command(async)]
fn lecon_regler(id: u64, active: bool, regle: Option<String>, espace: Option<String>, e: State<Etat>) -> Rep<()> {
    e.coeur.oublier_reponses();
    lecons::regler(&e.mains, &espace.unwrap_or_default(), id, if active { lecons::Sort::Active } else { lecons::Sort::Coupee }, regle.as_deref()).map_err(|p| p.0)
}
/// Une règle écrite par Kayd lui-même, pour un agent.
#[tauri::command(async)]
fn lecon_ecrire(agent: String, regle: String, espace: Option<String>, e: State<Etat>) -> Rep<()> {
    e.coeur.oublier_reponses();
    lecons::ecrire(&e.mains, &espace.unwrap_or_default(), &agent, &regle).map_err(|p| p.0)
}
#[tauri::command(async)]
fn lecon_oublier(id: u64, espace: Option<String>, app: AppHandle, e: State<Etat>) -> Rep<()> {
    e.coeur.oublier_reponses();
    lecons::oublier(&e.mains, &espace.unwrap_or_default(), id).map_err(|p| p.0)?;
    crate::entrainement::souvenir_efface(&app);
    Ok(())
}
/// Efface un souvenir partout : le cas, ses exercices, la leçon qui ne venait que de lui.
#[tauri::command(async)]
fn souvenir_oublier(id: u64, espace: Option<String>, app: AppHandle, e: State<Etat>) -> Rep<()> { e.coeur.souvenir_oublier(&espace.unwrap_or_default(), id).map_err(|p| p.0)?; crate::entrainement::souvenir_efface(&app); Ok(()) }

// ---------- La Progression ----------

#[tauri::command]
async fn progression(espace: Option<String>, e: State<'_, Etat>) -> Rep<Value> { Ok(crate::entrainement::vue(&e, &espace.unwrap_or_default()).await) }
#[tauri::command(async)]
fn progression_regler(reglages: coeur::apprendre::jeu::Reglages, e: State<Etat>) -> Rep<()> { e.coeur.apprendre.regler(reglages).map_err(|p| p.0) }
/// Kayd tranche un exercice douteux : juste, faux, ou sa propre réponse.
#[tauri::command(async)]
fn exercice_trancher(id: u64, bon: bool, bonne: Option<String>, espace: Option<String>, e: State<Etat>) -> Rep<()> { e.coeur.apprendre.trancher_exercice(&espace.unwrap_or_default(), id, bon, &bonne.unwrap_or_default()).map_err(|p| p.0) }
#[tauri::command]
async fn entrainer_maintenant(app: AppHandle, agent: String, espace: Option<String>) -> Rep<()> { crate::entrainement::maintenant(&app, espace.unwrap_or_default(), agent).await }
#[tauri::command]
fn entrainement_arreter() { crate::entrainement::arreter(); }
#[tauri::command(async)]
fn atelier_installer(app: AppHandle) -> Rep<()> { crate::entrainement::installer(&app) }
#[tauri::command(async)]
fn atelier_poids(app: AppHandle, modele: String) -> Rep<()> { crate::entrainement::poids(&app, modele) }
#[tauri::command]
async fn atelier_essai(app: AppHandle) -> Rep<()> { crate::entrainement::essai(&app).await }
#[tauri::command]
async fn atelier_effacer(app: AppHandle) -> Rep<String> { crate::entrainement::desinstaller(&app).await }
#[tauri::command(async)]
fn version_revenir(agent: String, espace: Option<String>, e: State<Etat>) -> Rep<String> { e.coeur.oublier_reponses(); e.coeur.version_revenir(&espace.unwrap_or_default(), &agent).map_err(|p| p.0) }
#[tauri::command(async)]
fn version_choisir(agent: String, n: u32, espace: Option<String>, e: State<Etat>) -> Rep<()> { e.coeur.oublier_reponses(); e.coeur.version_choisir(&espace.unwrap_or_default(), &agent, n).map_err(|p| p.0) }

// ---------- Le Laboratoire ----------

#[tauri::command(async)]
fn labo(e: State<Etat>) -> Value {
    json!({ "mesures": coeur::labo::lire(&e.mains).mesures, "coupes": e.coeur.reglages().coupes })
}
#[tauri::command]
async fn labo_mesurer(canal: Channel<Value>, e: State<'_, Etat>) -> Rep<()> {
    let Some(_garde) = e.chantier.prendre() else { return Err(OCCUPE.into()) };
    e.mains.reprendre();
    FOND.scope(true, e.coeur.mesurer(&e.mains.arret.jeton(), &|nom, fait, total| { let _ = canal.send(json!({ "nom": nom, "fait": fait, "total": total })); })).await.map(|_| ()).map_err(|p| p.0)
}

// ---------- La souris et le clavier ----------

/// L'essai du premier lancement : le bandeau s'affiche trois secondes, rien n'est cliqué.
#[tauri::command(async)]
fn souris_essai(e: State<Etat>) -> Rep<()> {
    e.mains.reprendre();
    let _main = e.mains.prendre_la_main().map_err(|r| r.0)?;
    std::thread::sleep(std::time::Duration::from_secs(3));
    Ok(())
}

// ---------- Les profils du PC ----------

#[tauri::command(async)]
fn profil(e: State<Etat>) -> Value {
    json!({ "profil": e.mains.profil(), "effets": *e.effets.lock().unwrap_or_else(|p| p.into_inner()), "taches": mains::profils::taches_installees(), "part_jeu": e.coeur.reglages().part_jeu })
}
/// Qui est devant le PC, et pourquoi JARVIS le pense.
#[tauri::command(async)]
fn presence(app: AppHandle) -> crate::nuit::Presence { crate::nuit::presence(&app) }
#[tauri::command]
async fn presence_regler(reglages: mains::presence::Reglages, app: AppHandle, e: State<'_, Etat>) -> Rep<()> {
    e.mains.presence.regler(reglages).map_err(|r| r.0)?;
    e.mains.journal.ecrire(Evenement::Reglage { nom: "absent, utilisé, jeu".into() });
    // Un jeu ajouté ou retiré compte tout de suite.
    tauri::async_runtime::spawn(async move { crate::nuit::accorder(&app).await; });
    Ok(())
}
#[tauri::command]
async fn profil_changer(profil: mains::profils::Profil, app: AppHandle) -> Rep<Vec<mains::profils::Effet>> {
    crate::profils::appliquer(&app, profil).await
}
/// Les deux tâches qui brident la carte graphique : ma fenêtre, puis celle de Windows.
#[tauri::command(async)]
fn taches_carte(actif: bool, e: State<Etat>) -> Resultat {
    e.mains.demander(&Action::TachesCarte { actif }, Origine::Kayd)
}
#[tauri::command(async)]
fn raccourcis_bureau(e: State<Etat>) -> Rep<usize> {
    e.mains.raccourcis_bureau().map_err(|r| r.0)
}

/// Oui, non, ou rien pour l'oublier.
#[tauri::command(async)]
fn routine_trancher(phrase: String, oui: Option<bool>, e: State<Etat>) -> Rep<()> {
    coeur::routines::trancher(&e.mains, &phrase, oui).map_err(|p| p.0)
}

// ---------- Le projet Révisions ----------

#[tauri::command(async)]
fn revisions(e: State<Etat>) -> Value {
    let mut v = e.revisions.vue();
    v["en_cours"] = json!(*e.revision_en_cours.lock().unwrap_or_else(|p| p.into_inner()));
    v
}
/// Les notes de cours : elles ne sont dans aucune liste générale, seulement ici.
#[tauri::command(async)]
fn revisions_notes(mots: String, e: State<Etat>) -> Rep<Vec<Value>> { e.revisions.notes(&mots.chars().take(200).collect::<String>()).map_err(|p| p.0) }
#[tauri::command(async)]
fn revisions_ordre(ordre: ::revisions::Ordre, e: State<Etat>) -> Rep<()> {
    e.revisions.ordre(ordre).map_err(|p| p.0)
}
#[tauri::command]
async fn revisions_travail(travail: crate::revisions::Travail, app: AppHandle, e: State<'_, Etat>) -> Rep<()> {
    e.mains.reprendre();
    crate::revisions::travailler(&app, travail, e.mains.arret.jeton()).await
}
#[tauri::command]
async fn revisions_question(question: String, matiere: String, e: State<'_, Etat>) -> Rep<Value> {
    e.revisions.questionner(&question, Some(matiere), &e.mains.arret.jeton()).await.map_err(|p| p.0)
}
/// La photo de la copie, choisie dans la fenêtre de Windows. Rend le texte lu, à relire avant la correction.
#[tauri::command]
async fn revisions_copie(app: AppHandle) -> Rep<Option<String>> {
    let a = app.clone();
    let f = tauri::async_runtime::spawn_blocking(move || a.dialog().file().set_title("Ta copie : une photo ou un PDF").add_filter("Copie", &["png", "jpg", "jpeg", "pdf", "txt", "docx"]).blocking_pick_file()).await.ok().flatten().and_then(|f| f.into_path().ok());
    match f { None => Ok(None), Some(f) => crate::revisions::lire_copie(&app, &f).await.map(Some) }
}
/// Relie Pronote : la capture du QR code, collée par Kayd dans la page, et son code à 4 chiffres.
#[tauri::command]
async fn revisions_pronote(image: Vec<u8>, pin: String, app: AppHandle, e: State<'_, Etat>) -> Rep<()> {
    e.mains.reprendre();
    e.revisions.pronote_lier(&image, &pin, &e.mains.arret.jeton()).await.map_err(|p| p.0)?;
    crate::revisions::travailler(&app, crate::revisions::Travail::Pronote, e.mains.arret.jeton()).await
}
#[tauri::command(async)]
fn revisions_fiche(chemin: String, e: State<Etat>) -> Rep<Value> {
    e.revisions.fiche(&chemin).map_err(|p| p.0)
}
/// Relie l'agenda Apple. Le mot de passe d'application est essayé, puis rangé dans Windows ; il ne revient jamais ici.
#[tauri::command]
async fn revisions_agenda(identifiant: String, mot_de_passe: String, e: State<'_, Etat>) -> Rep<()> {
    e.revisions.agenda_lier(&identifiant, &mot_de_passe).await.map_err(|p| p.0)
}

// ---------- La voix ----------

#[tauri::command(async)]
fn voix(app: AppHandle) -> Value { crate::voix::vue(&app) }
#[tauri::command(async)]
fn voix_regler(reglages: ::voix::Reglages, app: AppHandle) -> Rep<()> {
    // Allumer le micro ou la dictée, c'est aussi allumer la brique.
    if (reglages.ecoute || reglages.dictee) && !crate::briques::active(&app, "voix") { crate::briques::regler(&app, "voix", true)?; }
    crate::voix::regler(&app, reglages, crate::briques::active(&app, "voix"))
}
#[tauri::command]
async fn voix_installer(id: String, canal: Channel<Value>, e: State<'_, Etat>) -> Rep<()> {
    let _garde = e.chantier.prendre().ok_or(OCCUPE)?;
    e.mains.reprendre();
    // Une nouvelle toutes les 200 ms suffit.
    let vu = std::sync::Mutex::new(std::time::Instant::now());
    e.voix.installer(&id, &e.mains.arret.jeton(), &move |recu, total| {
        let mut v = vu.lock().unwrap_or_else(|p| p.into_inner());
        if v.elapsed().as_millis() > 200 || recu == total { *v = std::time::Instant::now(); let _ = canal.send(json!({ "recu": recu, "total": total })); }
    }).await.map_err(|p| p.0)
}
#[tauri::command(async)]
fn voix_dire(texte: String, app: AppHandle) { crate::voix::dire(&app, &texte.chars().take(6000).collect::<String>()); }
#[tauri::command(async)]
fn voix_taire(e: State<Etat>) { e.voix.bouche.taire(); }
/// La voix de référence, choisie dans la fenêtre de Windows. `accord` : la personne enregistrée est d'accord. Sans accord : elle est effacée.
#[tauri::command]
async fn voix_reference(accord: bool, app: AppHandle) -> Rep<bool> {
    let a = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let e = a.state::<Etat>();
        if !accord { return e.voix.oublier_reference().map(|_| false).map_err(|p| p.0); }
        let Some(f) = a.dialog().file().set_title("Un enregistrement de 6 à 30 secondes").add_filter("Audio", &["wav", "mp3", "m4a", "flac", "ogg"]).blocking_pick_file().and_then(|f| f.into_path().ok()) else { return Ok(false) };
        e.voix.poser_reference(&f, true).map(|_| true).map_err(|p| p.0)
    }).await.map_err(|_| "Interrompu.")?
}

// ---------- Les modules Vie et Monde ----------

#[tauri::command(async)]
fn vie(app: AppHandle, e: State<Etat>) -> Value { crate::vie::compter(&app, chrono::Local::now().date_naive()); e.vie.vue(e.revisions.actif()) }
#[tauri::command(async)]
fn vie_ordre(ordre: ::vie::Ordre, e: State<Etat>) -> Rep<()> { e.vie.ordre(ordre).map_err(|p| p.0) }
#[tauri::command]
async fn vie_travail(travail: crate::vie::Travail, app: AppHandle, e: State<'_, Etat>) -> Rep<Value> {
    e.mains.reprendre();
    crate::vie::travailler(&app, travail, e.mains.arret.jeton()).await
}
/// Le dossier d'Apple Santé, choisi dans la fenêtre de Windows.
#[tauri::command]
async fn vie_dossier(app: AppHandle) -> Rep<Option<String>> {
    tauri::async_runtime::spawn_blocking(move || Ok(app.dialog().file().set_title("Le dossier où tu déposes tes fichiers d'Apple Santé").blocking_pick_folder().and_then(|f| f.into_path().ok()).map(|p| p.to_string_lossy().into_owned()))).await.map_err(|_| "Interrompu.")?
}
/// Un fichier de séances (Motra, Hevy, Strong…), choisi dans la fenêtre de Windows. `livres` : l'unité, si le fichier ne la dit pas.
#[tauri::command]
async fn vie_importer(livres: Option<bool>, app: AppHandle) -> Rep<Option<::vie::Import>> { crate::vie::importer(&app, livres.unwrap_or(false)).await }

// ---------- Suivis et YouTube ----------

#[tauri::command(async)]
fn suivis(e: State<Etat>) -> Value { e.suivis.vue() }
#[tauri::command(async)]
fn suivis_ordre(ordre: ::suivis::Ordre, app: AppHandle, e: State<Etat>) -> Rep<()> { e.suivis.ordre(ordre).map_err(|p| p.0)?; crate::suivis::change(&app); Ok(()) }
#[tauri::command(async)]
fn youtube(e: State<Etat>) -> Value { e.monde.youtube.youtube_vue() }
#[tauri::command]
async fn youtube_lire(app: AppHandle, e: State<'_, Etat>) -> Rep<usize> { e.mains.reprendre(); crate::vie::youtube(&app, e.mains.arret.jeton()).await }
#[tauri::command(async)]
fn youtube_marquer(id: String, vue: bool, e: State<Etat>) -> Rep<()> { e.monde.youtube.youtube_marquer(&id, vue).map_err(|p| p.0) }
/// Une vidéo de la playlist prend son tour, comme un lien collé.
#[tauri::command(async)]
fn youtube_video(id: String, app: AppHandle, e: State<Etat>) -> Rep<Value> {
    e.mains.reprendre();
    let (lien, titre) = e.monde.youtube.youtube_prendre(&id).map_err(|p| p.0)?;
    crate::documents::recevoir_video(&app, &lien, &titre)
}
#[tauri::command]
async fn pensee_eclaircir(texte: String, e: State<'_, Etat>) -> Rep<::vie::reflexion::Reflexion> {
    let _g = e.chantier.prendre().ok_or(OCCUPE)?;
    e.mains.reprendre();
    e.vie.eclaircir(&texte, &e.mains.arret.jeton()).await.map_err(|p| p.0)
}
#[tauri::command(async)]
fn pensee_garder(titre: String, depart: String, clair: String, critiques: Vec<String>, liens: Vec<String>, app: AppHandle, e: State<Etat>) -> Rep<String> {
    let r = e.vie.garder_pensee(&titre, &depart, &clair, &critiques, &liens).map_err(|p| p.0);
    let _ = tauri::Emitter::emit(&app, "memoire", ());
    r
}
#[tauri::command(async)]
fn monde(e: State<Etat>) -> Value { e.monde.vue() }
#[tauri::command(async)]
fn monde_ordre(ordre: ::monde::Ordre, e: State<Etat>) -> Rep<()> { e.monde.ordre(ordre).map_err(|p| p.0) }
/// Chercher une ville est un geste de Kayd : son nom part chez Open-Meteo.
#[tauri::command]
async fn monde_villes(nom: String, e: State<'_, Etat>) -> Rep<Vec<::monde::meteo::Ville>> { e.monde.villes(&nom).await.map_err(|p| p.0) }
#[tauri::command(async)]
fn avis(app: AppHandle) -> crate::avis::Boite { crate::avis::boite(&app) }
#[tauri::command(async)]
fn avis_regler(reglages: crate::avis::Reglages, app: AppHandle) -> Rep<()> { if reglages.de > 23 || reglages.a > 23 { return Err("Une heure va de 0 à 23.".into()); } crate::avis::changer(&app, |b| b.reglages = reglages) }
#[tauri::command(async)]
fn avis_echeance(rappel: bool, app: AppHandle) -> bool { crate::avis::prevenir(&app, if rappel { "Un rappel est arrivé." } else { "Minuteur terminé." }) }
#[tauri::command(async)]
fn avis_essai(app: AppHandle) -> bool { crate::avis::prevenir(&app, "Essai : les notifications marchent.") }

/// Ce que JARVIS sait de Kayd, réuni au même endroit. `prive` : la page le masque jusqu'au clic.
#[tauri::command(async)]
fn mon_dossier(e: State<Etat>) -> Value {
    let v = e.vie.vue(false);
    let l = |x: &Value| x.as_array().map_or(0, Vec::len);
    let texte = e.coeur.memoire.contexte();
    let niveau = |t: &str| coeur::sensible::niveau(t, &[]) != coeur::sensible::Niveau::Libre;
    let contexte: Vec<Value> = texte.lines().map(str::trim).filter(|l| !l.is_empty() && *l != "---").take(80).map(|l| json!({ "texte": l, "prive": niveau(l) })).collect();
    let lecons: Vec<Value> = lecons::lecons(&e.mains, "").into_iter().filter(|x| x.sort == lecons::Sort::Active).map(|x| json!({ "prive": niveau(&x.regle), "texte": x.regle })).collect();
    let compte = |n: usize, un: &str, x: &str| json!({ "texte": format!("{n} {}", if n > 1 { x } else { un }), "prive": false });
    let phrases = |r: &Value| r["phrases"].as_array().into_iter().flatten().map(|p| json!({ "texte": p, "prive": true })).collect::<Vec<_>>();
    json!([
        { "titre": "Ce que tu lui as dit de toi", "source": "Contexte global, modifiable dans Mémoire", "lignes": contexte },
        { "titre": "Ce qu'il a appris de tes corrections", "source": "Ce que j'ai appris", "lignes": lecons },
        { "titre": "Ton carnet cette semaine", "source": "Carnet", "lignes": if l(&v["semaine"]["tendances"]) > 0 { phrases(&v["semaine"]) } else { vec![] } },
        { "titre": "Tes objectifs", "source": "Maxxing", "lignes": v["objectifs"].as_array().into_iter().flatten().filter(|o| o["valide"] == true).map(|o| json!({ "texte": o["titre"], "prive": true })).collect::<Vec<_>>() },
        { "titre": "Ce qu'il garde", "source": "Sur ce PC", "lignes": [compte(e.coeur.memoire.fiches().map_or(0, |f| f.len()), "note", "notes"), compte(l(&v["seances"]), "séance de sport récente", "séances de sport récentes")] },
    ])
}

#[tauri::command(async)]
fn x(e: State<Etat>) -> Value { let mut v = e.x.vue(); v["ytdlp"] = json!(mains::programmes::trouver(mains::programmes::Programme::YtDlp).is_some()); v }
#[tauri::command(async)]
fn x_ordre(ordre: reseau_x::Ordre, e: State<Etat>) -> Rep<()> { if matches!(ordre, reseau_x::Ordre::Oublier) { return Err("Passe par x_oublier.".into()); } e.x.ordre(ordre).map_err(|p| p.0) }
#[tauri::command]
async fn x_connexion(app: AppHandle, e: State<'_, Etat>) -> Rep<String> { e.mains.reprendre(); let j = e.mains.arret.jeton(); crate::x::connecter(&app, j).await }
#[tauri::command]
async fn x_oublier(app: AppHandle) -> Rep<()> { crate::x::oublier(&app).await }
#[tauri::command]
async fn x_idees(e: State<'_, Etat>) -> Rep<usize> {
    let _g = e.chantier.prendre().ok_or(OCCUPE)?;
    e.mains.reprendre();
    let j = e.mains.arret.jeton();
    FOND.scope(true, async { e.x.ranger(40, &j).await?; e.x.chercher_idees(&j).await }).await.map_err(|p| p.0)
}

#[tauri::command(async)]
fn trading(e: State<Etat>) -> Value { e.trading.vue() }
#[tauri::command(async)]
fn trading_ordre(ordre: ::trading::Ordre, e: State<Etat>) -> Rep<()> { e.trading.ordre(ordre).map_err(|p| p.0) }
/// Lit les prix publics jusqu'à maintenant. La première fois : trois ans, environ une minute par paire.
#[tauri::command]
async fn trading_prix(app: AppHandle, e: State<'_, Etat>) -> Rep<()> {
    e.mains.reprendre();
    let (t, j, a) = (e.trading.clone(), e.mains.arret.jeton(), app.clone());
    let r = t.completer(&j, &move |p, n| { let _ = tauri::Emitter::emit(&a, "trading-prix", serde_json::json!({ "paire": p, "heures": n })); }).await;
    let _ = tauri::Emitter::emit(&app, "trading", ());
    r.map_err(|p| p.0)
}
/// Une règle écrite par Kayd, avec les mêmes essais et le même vérificateur que celles de l'IA.
#[tauri::command(async)]
fn trading_essayer(regle: ::trading::regle::Regle, e: State<Etat>) -> Rep<u64> { e.trading.essayer(regle, "", "Kayd").map_err(|p| p.0) }
#[tauri::command]
async fn trading_chercher(e: State<'_, Etat>) -> Rep<usize> { let _g = e.chantier.prendre().ok_or(OCCUPE)?; e.mains.reprendre(); let j = e.mains.arret.jeton(); FOND.scope(true, e.trading.chercher(&j)).await.map_err(|p| p.0) }
#[tauri::command(async)]
fn business(e: State<Etat>) -> Value { e.business.vue() }
#[tauri::command(async)]
fn business_ordre(ordre: ::business::Ordre, e: State<Etat>) -> Rep<()> { e.business.ordre(ordre).map_err(|p| p.0) }

// ---------- Solide : sauvegarde, mise à jour, diagnostic ----------

#[tauri::command]
fn pouls(e: State<Etat>) { *e.solide.pouls.lock().unwrap_or_else(|p| p.into_inner()) = Some(std::time::Instant::now()); }
#[tauri::command(async)]
fn solidite(app: AppHandle) -> Value { crate::solide::vue(&app) }
#[tauri::command(async)]
fn sauvegarder(e: State<Etat>) -> Rep<mains::sauvegarde::Bilan> { e.mains.sauvegarder().map_err(|r| r.0) }
/// Prépare la restauration, puis rouvre JARVIS : elle se fait avant que quoi que ce soit ne soit ouvert.
#[tauri::command(async)]
fn restaurer(nom: String, app: AppHandle, e: State<Etat>) -> Rep<()> { e.mains.restaurer(&nom).map_err(|r| r.0)?; app.request_restart(); Ok(()) }
#[tauri::command]
async fn maj_chercher(app: AppHandle) -> Rep<Option<coeur::majour::Version>> { crate::solide::chercher(&app).await }
#[tauri::command(async)]
fn maj_regler(chercher: bool, app: AppHandle) { crate::solide::choisir(&app, chercher) }
#[tauri::command]
async fn maj_telecharger(app: AppHandle) -> Rep<String> { crate::solide::telecharger(&app).await }
/// Une version déjà sur le PC : la nouvelle, ou celle d'avant. La fenêtre de Windows demande l'accord.
#[tauri::command(async)]
fn maj_installer(version: String, app: AppHandle, e: State<Etat>) -> Resultat {
    let r = e.mains.demander(&Action::MettreAJour { version }, Origine::Kayd);
    if r.etat == mains::Etat::Fait { std::thread::spawn(move || { std::thread::sleep(std::time::Duration::from_secs(2)); app.exit(0); }); }
    r
}
#[tauri::command(async)]
fn connecteur_installer(logiciel: mains::logiciels::Connecteur, e: State<Etat>) -> Resultat { e.mains.reprendre(); e.mains.demander(&Action::Installer { logiciel }, Origine::Kayd) }
#[tauri::command]
async fn diagnostic(app: AppHandle) -> Vec<Value> { crate::solide::diagnostic(&app).await }

// ---------- Les projets fabriqués sans code ----------

#[tauri::command(async)]
fn libres(e: State<Etat>) -> Value { e.coeur.libres_vue() }
#[tauri::command(async)]
fn libres_ordre(ordre: coeur::libres::Ordre, app: AppHandle, e: State<Etat>) -> Rep<u64> { let r = e.coeur.libres_ordre(ordre).map_err(|p| p.0); nouvelles(&app, &["libres", "memoire", "entreprise"]); r }
#[tauri::command]
async fn libres_entretien(reponses: Vec<(String, String)>, e: State<'_, Etat>) -> Rep<coeur::libres::Plan> { let _g = e.chantier.prendre().ok_or(OCCUPE)?; e.mains.reprendre(); let j = e.mains.arret.jeton(); e.coeur.entretien(&reponses, &j).await.map_err(|p| p.0) }
/// Remplit un gabarit d'après une note du projet, à la demande.
#[tauri::command]
async fn libres_remplir(projet: u64, gabarit: u64, note: String, app: AppHandle, e: State<'_, Etat>) -> Rep<String> {
    let _g = e.chantier.prendre().ok_or(OCCUPE)?;
    e.mains.reprendre();
    let j = e.mains.arret.jeton();
    let p = e.coeur.libres.projets().into_iter().find(|p| p.id == projet).ok_or("Projet introuvable.")?;
    let g = p.gabarits.iter().find(|g| g.id == gabarit).ok_or("Gabarit introuvable.")?;
    let vers = p.chaines.iter().find(|c| c.gabarit == gabarit).map_or(g.nom.clone(), |c| c.vers.clone());
    let r = FOND.scope(true, e.coeur.remplir(&p, g, &vers, &note, &j)).await.map_err(|p| p.0);
    let _ = tauri::Emitter::emit(&app, "memoire", ());
    r
}
/// Les couleurs et la langue sont lues à l'ouverture de la page.
#[tauri::command(async)]
fn page_rouvrir(app: AppHandle) { crate::rouvrir(&app) }

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn une_brique_eteinte_refuse() {
        for (c, b) in PAR_BRIQUE { assert!(!c.is_empty() && b.iter().all(|b| coeur::briques::trouver(b).is_some()), "{b:?}"); }
        assert!(brique_manquante("trading_prix", |_| false).is_some() && brique_manquante("trading_prix", |b| b == "trading").is_none() && brique_manquante("modeles", |_| false).is_none());
    }
}
