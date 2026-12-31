// Pas de fenêtre noire derrière l'application installée.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod automates;
mod briques;
mod chats;
mod commandes;
mod connexions;
mod developpeur;
mod dictee;
mod documents;
#[cfg(test)]
mod langue;
mod entrainement;
mod entreprise;
mod fichiers;
mod donnees;
mod memoire;
mod nuit;
mod public;
mod profils;
mod avis;
mod revisions;
mod solide;
mod suivis;
mod vie;
mod x;
mod voix;

use coeur::{ollama::Ollama, Coeur};
use mains::{Dossiers, Evenement, Mains};
use std::sync::{Arc, Mutex};
use std::time::Instant;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

/// Ce que partagent toutes les commandes.
pub struct Etat {
    pub coeur: Arc<Coeur>,
    pub mains: Arc<Mains>,
    pub donnees: donnees::Donnees,
    pub telemetrie: Mutex<mains::telemetrie::Telemetrie>,
    pub debut: Instant,
    /// Temps d'ouverture mesuré, en millisecondes.
    pub ouverture_ms: Mutex<Option<u64>>,
    /// Où passe le temps à l'ouverture : (étape, ms depuis le lancement).
    pub etapes: Mutex<Vec<(&'static str, u64)>>,
    /// Heure du lancement, en ms depuis 1970 : la page s'y compare.
    pub lance_a: i64,
    /// Le raccourci Ctrl+Alt+J est-il bien réservé ?
    pub raccourci: bool,
    /// Un téléchargement ou un examen à la fois.
    pub chantier: chantier::Occupe,
    /// Le long travail en cours.
    pub nuit: Mutex<Option<nuit::Etape>>,
    /// Le document en cours d'analyse.
    pub document: Mutex<Option<nuit::Etape>>,
    pub voix: Arc<::voix::Voix>,
    pub revisions: Arc<::revisions::Revisions>,
    pub vie: Arc<::vie::Vie>,
    pub monde: Arc<::monde::Monde>,
    pub suivis: Arc<::suivis::Suivis>,
    pub x: Arc<reseau_x::X>,
    pub trading: Arc<::trading::Trading>,
    pub business: ::business::Affaires,
    pub solide: solide::Solide,
    /// Ce que le projet Révisions fait en ce moment.
    pub revision_en_cours: Mutex<Option<nuit::Etape>>,
    /// Ce que le dernier changement de profil a vraiment fait.
    pub effets: Mutex<Vec<mains::profils::Effet>>,
    /// L'index des disques est en train de se refaire.
    pub indexation: std::sync::atomic::AtomicBool,
}

mod chantier {
    use std::sync::atomic::{AtomicBool, Ordering};
    #[derive(Default)]
    pub struct Occupe(AtomicBool);
    pub struct Garde<'a>(&'a AtomicBool);
    impl Occupe {
        pub fn pris(&self) -> bool { self.0.load(Ordering::SeqCst) }
        /// `then` et jamais `then_some` : celui-ci fabrique la garde même quand la place est prise, et la libère aussitôt.
        /// Chaque refus rendait donc la place : le même document était lu par cinq travaux à la fois.
        pub fn prendre(&self) -> Option<Garde<'_>> {
            (!self.0.swap(true, Ordering::SeqCst)).then(|| Garde(&self.0))
        }
    }
    impl Drop for Garde<'_> {
        fn drop(&mut self) {
            self.0.store(false, Ordering::SeqCst);
        }
    }
    #[test]
    fn un_refus_ne_rend_pas_la_place() {
        let o = Occupe::default();
        let g = o.prendre();
        for _ in 0..3 { assert!(o.prendre().is_none() && o.pris()); }
        drop(g);
        assert!(!o.pris() && o.prendre().is_some());
    }
}

pub fn stop(app: &AppHandle) {
    let e = app.state::<Etat>();
    e.mains.stop();
    let _ = app.emit("stop", true);
    e.voix.bouche.taire();
    entreprise::stop(app);
}

pub fn montrer(app: &AppHandle) {
    if let Some(f) = app.get_webview_window("principale") {
        let _ = f.unminimize();
        let _ = f.show();
        let _ = f.set_focus();
        visible(&f, true);
    }
}
/// Fenêtre cachée ou réduite : l'interface arrête toutes ses animations.
fn visible(f: &WebviewWindow, oui: bool) {
    let _ = f.emit("visible", oui);
}

/// La fenêtre principale, avec les données enregistrées à l'instant.
fn fenetre(app: &AppHandle, visible: bool) -> tauri::Result<WebviewWindow> {
    // JSON dans un script : « < » et les séparateurs de ligne sont neutralisés.
    let donnees = app.state::<Etat>().donnees.lire();
    let page = if serde_json::to_value(&donnees).unwrap_or_default().pointer("/style/langue").and_then(|x| x.as_str()) == Some("en") { "index.en.html" } else { "index.html" };
    let initial = serde_json::to_string(&donnees).unwrap_or("null".into())
        .replace('<', "\\u003c").replace('\u{2028}', "\\u2028").replace('\u{2029}', "\\u2029");
    let cache = !visible;
    WebviewWindowBuilder::new(app, "principale", WebviewUrl::App(page.into()))
        .title("JARVIS").inner_size(1440.0, 900.0).min_inner_size(900.0, 600.0).center()
        .background_color(tauri::window::Color(1, 4, 9, 255))
        .visible(visible)
        .initialization_script(format!("if (window === window.top) Object.defineProperty(window, '__JARVIS__', {{ value: {{ donnees: {initial}, cache: {cache} }} }});"))
        // La page ne va nulle part ailleurs : ni site web, ni fichier.
        .on_navigation(|u| u.scheme() == "tauri" || u.host_str() == Some("tauri.localhost"))
        .build()
}
/// Refait la fenêtre : nouvelle langue, nouvelles couleurs, ou page figée. Recharger la page seule rendrait les données du départ.
pub fn rouvrir(app: &AppHandle) {
    if let Some(f) = app.get_webview_window("principale") { let _ = f.destroy(); }
    let a = app.clone();
    std::thread::spawn(move || {
        for _ in 0..50 { if a.get_webview_window("principale").is_none() { break; } std::thread::sleep(std::time::Duration::from_millis(100)); }
        if fenetre(&a, true).is_err() { a.request_restart(); }
    });
}

fn main() {
    let debut = Instant::now();
    let lance_a = chrono::Local::now().timestamp_millis();
    // Appelé par Claude Desktop ou Claude Code : pas de fenêtre, seulement la conversation entre programmes.
    if std::env::args().nth(1).as_deref() == Some("--mcp") {
        if let Ok(d) = Dossiers::du_pc() {
            let m = Arc::new(Mains::ouvrir(d));
            // Brique éteinte : Claude ne lit plus rien, même si la connexion est restée branchée.
            let b = coeur::briques::Briques::ouvrir(&m);
            if b.active("memoire") || b.active("obsidian") { coeur::mcp::servir(m); }
        }
        return;
    }
    if std::env::args().nth(1).as_deref() == Some("--fin-de-seance") {
        if let Ok(d) = Dossiers::du_pc() { let m = Mains::ouvrir(d); if coeur::briques::Briques::ouvrir(&m).active("imports") { coeur::conversations::fin_de_seance(&m); } }
        return;
    }
    if let (Some(mains::garde::ARGUMENT), Some(Ok(pid))) = (std::env::args().nth(1).as_deref(), std::env::args().nth(2).map(|p| p.parse())) {
        if let Ok(d) = Dossiers::du_pc() { mains::garde::garder(&d.racine, pid); }
        return;
    }
    mains::priorite::rang_normal();
    let raccourci_stop = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyJ);

    const FILS: usize = 32;
    // Une commande qui attend Kayd (fenêtre d'accord, choix d'un fichier) garde un fil pour elle.
    // D'origine il n'y en a qu'un par cœur : quatre fenêtres ouvertes figeaient tout le reste.
    let fils = tokio::runtime::Builder::new_multi_thread().worker_threads(FILS).thread_stack_size(4 << 20).enable_all()
        // Les premiers fils sont ceux des commandes ; les suivants font les longs travaux et restent à leur rang.
        .on_thread_start(|| { static N: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0); if N.fetch_add(1, std::sync::atomic::Ordering::SeqCst) < FILS { mains::priorite::ce_fil(); } })
        // Quand une commande attend, sa place passe à un des suivants, et avec elle le réseau et les minuteries de tout JARVIS : il monte aussi.
        .on_thread_park(|| { thread_local!(static MONTE: std::cell::Cell<bool> = const { std::cell::Cell::new(false) }); if !MONTE.replace(true) { mains::priorite::ce_fil(); } }).build();
    mains::priorite::ce_fil();
    if let Ok(f) = &fils { tauri::async_runtime::set(f.handle().clone()); }

    let app = tauri::Builder::default()
        // Toujours en premier : une deuxième ouverture montre la fenêtre déjà là.
        .plugin(tauri_plugin_single_instance::init(|app, arguments, _| match profils::dans(&arguments) {
            // Un raccourci « JARVIS Jeu » ne doit pas ouvrir la fenêtre par-dessus le jeu.
            Some(p) => { let a = app.clone(); tauri::async_runtime::spawn(async move { let _ = profils::appliquer(&a, p).await; }); }
            None => montrer(app),
        }))
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, Some(vec!["--discret"])))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().with_handler(move |app, s, e| {
            if *s != raccourci_stop { dictee::raccourci(app, s, e.state()); } else if e.state() == ShortcutState::Pressed { stop(app); }
        }).build())
        .register_uri_scheme_protocol("bac", |c, q| developpeur::servir(c.app_handle(), &q))
        .setup(move |app| {
            let mut etapes = vec![("Tauri prêt", debut.elapsed().as_millis() as u64)];
            let dossiers = Dossiers::du_pc().map_err(|e| e.0)?;
            // Une restauration demandée par Kayd se fait ici, avant que quoi que ce soit ne soit ouvert.
            let remise = mains::sauvegarde::restaurer_si_demande(&dossiers.racine).map(|r| r.unwrap_or_else(|e| format!("La sauvegarde n'a pas été remise : {}", e.0)));
            // Les données de la 0.1, si Kayd a demandé à les reprendre ; puis les briques dont il a voulu effacer les données.
            let reprise = mains::ancien::reprendre_si_demande(&dossiers.racine).map(|r| r.unwrap_or_else(|e| format!("Les données de la 0.1 n'ont pas été reprises : {}", e.0)));
            let efface = coeur::briques::effacer_si_demande(&dossiers.racine).map(|(noms, rates)| if rates.is_empty() { format!("Données effacées : {}.", noms.join(", ")) } else { format!("Tout n'a pas pu être effacé : {}. Réessaie.", rates.join(", ")) });
            let remise = [remise, reprise, efface].into_iter().flatten().reduce(|a, b| format!("{a} {b}"));
            // Une nouvelle version : sauvegarde vérifiée, puis conversion. Sans sauvegarde, rien ne change.
            let passage = mains::passage::passer(&dossiers.racine, env!("CARGO_PKG_VERSION"), coeur::passage::vers_0_4).map(|r| r.unwrap_or_else(|e| format!("Tes données sont intactes, mais {} JARVIS réessaiera à la prochaine ouverture.", e.0)));
            let remise = [remise, passage].into_iter().flatten().reduce(|a, b| format!("{a} {b}"));
            let a_ranger = mains::ancien::a_ranger(&dossiers.racine);
            let revenir = mains::maj::ouverture(&dossiers.racine, env!("CARGO_PKG_VERSION"));
            let mains = Arc::new(Mains::ouvrir(dossiers));
            let _ = mains::garde::poster();
            let donnees = donnees::Donnees::ouvrir(mains.dossiers());
            let raccourci = app.global_shortcut().register(raccourci_stop).is_ok();
            mains.journal.ecrire(Evenement::Demarrage);
            let coeur = Arc::new(Coeur::ouvrir(mains.clone(), Ollama::default()));
            coeur.mots_prives([::revisions::Revisions::mots_prives(), ::vie::Vie::mots_prives(), ::monde::Monde::mots_prives(), ::suivis::Suivis::mots_prives()].concat());
            let revisions = Arc::new(::revisions::Revisions::ouvrir(coeur.clone()));
            let x = Arc::new(reseau_x::X::ouvrir(coeur.clone()));
            let trading = Arc::new(::trading::Trading::ouvrir(coeur.clone()));
            let business = ::business::Affaires::ouvrir(&coeur.mains.dossiers().racine);
            let (vie, monde) = (Arc::new(::vie::Vie::ouvrir(coeur.clone())), Arc::new(::monde::Monde::ouvrir(coeur.clone())));
            etapes.push(("données ouvertes", debut.elapsed().as_millis() as u64));
            let voix = Arc::new(::voix::Voix::ouvrir(mains.clone()));
            let v = voix.clone();
            coeur.brancher_oreille(std::sync::Arc::new(move |f, j, s| v.transcrire(f, j, s)));
            app.manage(Etat {
                suivis: Arc::new(::suivis::Suivis::ouvrir(&mains)), voix, vie, monde, x, trading, business, solide: solide::Solide { message: Mutex::new(remise), ..Default::default() }, revisions, revision_en_cours: Mutex::default(),
                coeur, mains, etapes: Mutex::new(etapes), lance_a, donnees,
                telemetrie: Mutex::default(), debut, ouverture_ms: Mutex::default(), raccourci, chantier: Default::default(), nuit: Mutex::default(), document: Mutex::default(), effets: Mutex::default(), indexation: Default::default(),
            });

            if a_ranger { briques::apres_reprise(&app.state::<Etat>()); }
            let demande = profils::dans(&std::env::args().collect::<Vec<_>>());
            let discret = demande.is_some() || std::env::args().any(|a| a == "--discret");
            fenetre(app.handle(), !discret)?;
            app.state::<Etat>().etapes.lock().unwrap_or_else(|p| p.into_inner()).push(("fenêtre créée", debut.elapsed().as_millis() as u64));

            // Le profil d'avant la fermeture est toujours actif dans Windows ; l'IA s'y plie au premier regard de `nuit::veiller`.
            if let Some(p) = demande { let a = app.handle().clone(); tauri::async_runtime::spawn(async move { let _ = profils::appliquer(&a, p).await; }); }
            memoire::veiller(app.handle().clone());
            nuit::veiller(app.handle().clone());
            fichiers::veiller(app.handle().clone());
            solide::veiller(app.handle().clone());
            automates::veiller(app.handle().clone());
            chats::veiller(app.handle().clone());
            public::veiller(app.handle().clone());
            // La nouvelle version n'arrive pas à s'afficher : une fenêtre de Windows propose l'ancienne.
            if let Some(v) = revenir { let m = app.state::<Etat>().mains.clone(); let a = app.handle().clone(); std::thread::spawn(move || { if m.demander(&mains::Action::MettreAJour { version: v }, mains::Origine::Kayd).etat == mains::Etat::Fait { a.exit(0); } }); }
            voix::accorder(app.handle());
            let _ = dictee::accorder(app.handle(), briques::active(app.handle(), "voix"));
            suivis::accorder(app.handle(), briques::active(app.handle(), "suivis"));

            let (ouvrir, arret, quitter) = (MenuItem::with_id(app, "ouvrir", "Ouvrir JARVIS", true, None::<&str>)?,
                MenuItem::with_id(app, "stop", "STOP (Ctrl+Alt+J)", true, None::<&str>)?, MenuItem::with_id(app, "quitter", "Quitter", true, None::<&str>)?);
            TrayIconBuilder::with_id("jarvis").tooltip("JARVIS").icon(app.default_window_icon().cloned().ok_or("icône absente")?)
                .menu(&Menu::with_items(app, &[&ouvrir, &arret, &quitter])?).show_menu_on_left_click(false)
                .on_menu_event(|app, e| match e.id().as_ref() { "ouvrir" => montrer(app), "stop" => stop(app), "quitter" => app.exit(0), _ => {} })
                .on_tray_icon_event(|t, e| if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = e { montrer(t.app_handle()) })
                .build(app)?;
            Ok(())
        })
        .on_window_event(|f, e| {
            // Seulement la fenêtre de JARVIS : la croix de la fenêtre X la ferme vraiment.
            if f.label() != "principale" { return }
            let Some(w) = f.app_handle().get_webview_window(f.label()) else { return };
            match e {
                // La croix range JARVIS à côté de l'horloge ; « Quitter » est dans le menu de l'icône.
                WindowEvent::CloseRequested { api, .. } => { api.prevent_close(); let _ = w.hide(); visible(&w, false); }
                // Fichiers glissés dans la fenêtre : un geste de Kayd.
                WindowEvent::DragDrop(tauri::DragDropEvent::Drop { paths, .. }) => {
                    let (app, l) = (f.app_handle().clone(), paths.clone());
                    std::thread::spawn(move || { let l = memoire::deposer(&app, l); if !l.is_empty() { documents::recevoir(&app, l); } });
                }
                WindowEvent::Resized(_) => visible(&w, !w.is_minimized().unwrap_or(false) && w.is_visible().unwrap_or(true)),
                _ => {}
            }
        })
        .invoke_handler(commandes::toutes())
        .build(tauri::generate_context!());
    match app {
        // La fenêtre se refait : son absence d'un instant ne ferme pas JARVIS. « Quitter » donne un code, et passe.
        Ok(a) => a.run(|_, e| match e {
            tauri::RunEvent::ExitRequested { api, code: None, .. } => api.prevent_exit(),
            tauri::RunEvent::Exit => mains::maj::partir(),
            _ => {}
        }),
        Err(e) => { eprintln!("JARVIS n'a pas pu s'ouvrir : {e}"); std::process::exit(1); }
    }
}
