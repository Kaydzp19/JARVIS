//! La fenêtre X : un navigateur à part, avec son propre dossier, où Kayd se connecte lui-même une seule fois.
//! JARVIS n'y fait que regarder et défiler (`modules/x/src/lire.js`). Une page étrangère n'a aucun accès à JARVIS :
//! Tauri refuse tout appel venu d'une adresse extérieure, et cette fenêtre n'est dans aucune capacité.

use crate::Etat;
use mains::Jeton;
use reseau_x::{permise, Lu, Page, LECTURE};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;
use tauri::{webview::NewWindowResponse, AppHandle, Emitter, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

const NOM: &str = "x";
const DEFILEMENTS: usize = 4;
static OCCUPE: AtomicBool = AtomicBool::new(false);
struct Garde;
impl Drop for Garde { fn drop(&mut self) { OCCUPE.store(false, Ordering::SeqCst); } }
// `then`, jamais `then_some` : voir `chantier` dans `main.rs`.
fn prendre() -> Option<Garde> { (!OCCUPE.swap(true, Ordering::SeqCst)).then(|| Garde) }

fn nouvelles(app: &AppHandle) { let _ = app.emit("x", ()); }
fn dossier(app: &AppHandle) -> std::path::PathBuf { app.state::<Etat>().mains.dossiers().racine.join("x-navigateur") }

fn ouvrir(app: &AppHandle, adresse: &str, visible: bool) -> Result<WebviewWindow, String> {
    if !permise(adresse) { return Err("Adresse refusée.".into()); }
    if let Some(f) = app.get_webview_window(NOM) { let _ = f.destroy(); }
    let b = WebviewWindowBuilder::new(app, NOM, WebviewUrl::External(adresse.parse().map_err(|_| "Adresse refusée.")?))
        .title("X · connexion pour JARVIS").inner_size(1100.0, 900.0).data_directory(dossier(app))
        .on_navigation(|u| permise(u.as_str()) || u.as_str() == "about:blank")
        .on_new_window(|_, _| NewWindowResponse::Deny)
        .on_download(|_, _| false);
    // Pour lire, la fenêtre est hors de l'écran, sans focus et sans bouton dans la barre des tâches : cachée, X n'afficherait rien.
    let b = if visible { b.center() } else { b.position(-4000.0, 0.0).focused(false).focusable(false).skip_taskbar(true).decorations(false) };
    b.build().map_err(|e| format!("La fenêtre X ne s'ouvre pas : {e}"))
}
fn fermer(app: &AppHandle) { if let Some(f) = app.get_webview_window(NOM) { let _ = f.destroy(); } }

async fn regarder(f: &WebviewWindow, descendre: bool) -> Option<Lu> {
    // Le script ne part que sur une page de X : jamais sur une page de connexion d'Apple ou de Google.
    if !f.url().ok()?.host_str().is_some_and(|h| h == "x.com") { return None; }
    let (envoi, recu) = tokio::sync::oneshot::channel();
    let envoi = std::sync::Mutex::new(Some(envoi));
    f.eval_with_callback(format!("{}({descendre})", LECTURE.trim_end()), move |t| { if let Some(e) = envoi.lock().unwrap_or_else(|p| p.into_inner()).take() { let _ = e.send(t); } }).ok()?;
    let t = tokio::time::timeout(Duration::from_secs(5), recu).await.ok()?.ok()?;
    if t.len() > 2_000_000 { return None; }
    serde_json::from_str(&t).ok()
}

/// Kayd se connecte dans la fenêtre. JARVIS attend de voir son nom de compte, puis la ferme.
pub async fn connecter(app: &AppHandle, j: Jeton) -> Result<String, String> {
    let _g = prendre().ok_or("Une lecture de X est en cours. Réessaie dans une minute.")?;
    let f = ouvrir(app, "https://x.com/i/bookmarks", true)?;
    for _ in 0..450 {
        tokio::time::sleep(Duration::from_secs(2)).await;
        if !j.vivant() { fermer(app); return Err("Arrêté.".into()); }
        if app.get_webview_window(NOM).is_none() { return Err("Fenêtre fermée avant la connexion.".into()); }
        let Some(l) = regarder(&f, false).await else { continue };
        if app.state::<Etat>().x.connexion(&l).map_err(|p| p.0)? { fermer(app); nouvelles(app); return Ok("Compte relié.".into()); }
    }
    fermer(app);
    Err("Pas de connexion après 15 minutes.".into())
}

async fn lire(app: &AppHandle, page: &Page, adresse: &str, j: &Jeton) -> Result<usize, String> {
    let f = ouvrir(app, adresse, false)?;
    let mut l: Vec<Lu> = Vec::new();
    // Jusqu'à 30 s pour que la page se remplisse, puis quelques défilements lents.
    for _ in 0..15 {
        tokio::time::sleep(Duration::from_secs(2)).await;
        if !j.vivant() { fermer(app); return Err("Arrêté.".into()); }
        if let Some(x) = regarder(&f, false).await {
            let fini = !x.posts.is_empty() || !x.dossiers.is_empty() || x.vide || x.saisie;
            l = vec![x];
            if fini { break; }
        }
    }
    if l.iter().any(|x| !x.posts.is_empty()) {
        for _ in 0..DEFILEMENTS {
            if !j.vivant() { fermer(app); return Err("Arrêté.".into()); }
            if let Some(x) = regarder(&f, true).await { l.push(x); }
            tokio::time::sleep(Duration::from_secs(5)).await;
        }
    }
    fermer(app);
    // Pas de réseau : ce n'est pas X qui refuse, on réessaie plus tard sans pause de 24 h.
    if l.is_empty() && !joignable().await { return Err("Pas de réseau.".into()); }
    app.state::<Etat>().x.recevoir(page, &l).map_err(|p| p.0)
}
async fn joignable() -> bool { matches!(tokio::time::timeout(Duration::from_secs(5), tokio::net::TcpStream::connect(("x.com", 443))).await, Ok(Ok(_))) }

/// Toutes les 30 secondes : une page si c'est l'heure, puis le tri par thème avec l'IA du PC.
pub async fn suivre(app: &AppHandle) {
    let e = app.state::<Etat>();
    if !crate::nuit::petits(app) { return; }
    let (x, j) = (e.x.clone(), crate::nuit::droit(app, &e.mains.arret.jeton(), crate::nuit::Tant::QuePasDeJeu));
    if let Some((page, adresse)) = x.du() {
        // À part : une lecture dure une minute et ne doit retarder ni l'agenda ni les mails.
        let app = app.clone();
        tauri::async_runtime::spawn(async move {
            let Some(_g) = prendre() else { return };
            let _ = lire(&app, &page, &adresse, &j).await;
            nouvelles(&app);
        });
    } else if let Some(p) = x.media_du(mains::programmes::trouver(mains::programmes::Programme::YtDlp).is_some()) {
        // Les images et la vidéo d'un post enregistré : demandées sans son compte, hors de la fenêtre X. Jamais pendant une lecture.
        let app = app.clone();
        tauri::async_runtime::spawn(async move {
            let Some(_g) = prendre() else { return };
            let m = app.state::<Etat>().mains.clone();
            let r = coeur::analyse::public::prendre(&m, &p.compte, &p.id, &p.images, p.video, &j).await;
            // Arrêté par STOP : le post n'y est pour rien.
            if j.vivant() { let _ = app.state::<Etat>().x.media_recu(&p.id, r); }
            nouvelles(&app);
            let _ = app.emit("public", ());
        });
    } else if x.a_ranger() > 0 {
        if let Some(_g) = e.chantier.prendre() { if x.ranger(10, &j).await.is_ok_and(|n| n > 0) { nouvelles(app); } }
    }
}

/// Oublie le compte : la session de la fenêtre X et tout ce qui a été lu.
pub async fn oublier(app: &AppHandle) -> Result<(), String> {
    let _g = prendre().ok_or("Une lecture de X est en cours. Réessaie dans une minute.")?;
    fermer(app);
    app.state::<Etat>().x.ordre(reseau_x::Ordre::Oublier).map_err(|p| p.0)?;
    nouvelles(app);
    app.state::<Etat>().coeur.public_oublier_x();
    let d = dossier(app);
    // Windows garde ces fichiers quelques secondes après la fermeture.
    for _ in 0..10 {
        if !d.exists() { return Ok(()); }
        if std::fs::remove_dir_all(&d).is_ok() { return Ok(()); }
        tokio::time::sleep(Duration::from_secs(1)).await;
    }
    Err("Les posts sont oubliés, mais Windows retient encore la session. Ferme et rouvre JARVIS, puis recommence.".into())
}
