//! L'horloge de la nuit : quand la lancer, la suspendre si Kayd revient, réveiller le PC et le remettre en veille.

use crate::Etat;
use coeur::nuit::{dans_la_nuit, est_l_heure, prochain_reveil, Carnet};
use mains::Jeton;
use mains::veille::{inactif_depuis, mettre_en_veille, plein_ecran, Eveille, Reveil};
use chrono::{DateTime, Local, Timelike};
use serde::Serialize;
use std::sync::mpsc;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

#[derive(Clone, Serialize)]
pub struct Etape { nom: String, fait: usize, total: usize }

impl Etape {
    pub fn de(nom: &str, fait: usize, total: usize) -> Self {
        Etape { nom: nom.into(), fait, total }
    }
}

/// Sans mesure possible, on suppose que Kayd est là : la nuit attend.
pub(crate) fn inactif() -> Duration {
    if plein_ecran() { Duration::ZERO } else { inactif_depuis().unwrap_or_default() }
}

/// Une nuit entière. `force` : lancée par Kayd, donc même si le PC sert. Faux si autre chose est en cours.
pub async fn lancer(app: &AppHandle, force: bool, j: Jeton) -> bool {
    let e = app.state::<Etat>();
    let Some(_garde) = e.chantier.prendre() else { return false };
    let c = e.coeur.clone();
    // Garder le PC éveillé appartient à un fil : il attend simplement la fin.
    let (fin, attente) = mpsc::channel::<()>();
    let fil = std::thread::spawn(move || { let _eveille = Eveille::garder(); let _ = attente.recv(); });
    let suivi = |nom: &str, fait: usize, total: usize| {
        let x = Etape::de(nom, fait, total);
        *e.nuit.lock().unwrap_or_else(|p| p.into_inner()) = Some(x.clone());
        let _ = app.emit("nuit", Some(x));
    };
    c.nuit(&j, &|| force || (dans_la_nuit(Local::now()) && inactif() > Duration::from_secs(60)), &suivi).await;
    // Les corrections de Kayd sur les pages lues servent à la suite ; les vieilles photos sont allégées.
    let c2 = c.clone();
    let _ = tauri::async_runtime::spawn_blocking(move || { coeur::documents::ecriture::apprendre(&c2); coeur::documents::ecriture::compresser(&c2, 30) }).await;
    // Les longues vidéos ont attendu ce moment.
    let suite = || force || (dans_la_nuit(Local::now()) && inactif() > Duration::from_secs(60));
    if j.vivant() && c.modele_local().await.is_ok() { crate::documents::vider(app, &j, true, &suite).await; }
    // Les cours déposés deviennent des chapitres, la même nuit.
    if j.vivant() && c.briques.active("revisions") { let _ = crate::revisions::traiter(app, &j, &|| force || (dans_la_nuit(Local::now()) && inactif() > Duration::from_secs(60))).await; }
    // La recherche de nuit du Trading, s'il est ouvert : 5 règles essayées sur le passé, en papier.
    if j.vivant() && c.briques.active("trading") && e.trading.recherche_due() { let _ = e.trading.chercher(&j).await; let _ = app.emit("trading", ()); }
    // Les fiches des notes neuves ou changées.
    if j.vivant() { let _ = c.ficher_les_notes(40, &j, &suite, &suivi).await; let _ = app.emit("documents", ()); }
    drop(fin);
    let _ = tauri::async_runtime::spawn_blocking(move || fil.join()).await;
    *e.nuit.lock().unwrap_or_else(|p| p.into_inner()) = None;
    let _ = app.emit("nuit", None::<Etape>);
    let _ = app.emit("memoire", ());
    true
}

/// La réflexion de jour. S'arrête dès que Kayd revient ; ce qui est fait est gardé.
async fn reflechir(app: &AppHandle) {
    let e = app.state::<Etat>();
    let c = e.coeur.clone();
    if !c.a_etudier() || c.modele_nuit().await.is_err() { return; }
    let Some(_garde) = e.chantier.prendre() else { return };
    let j = c.mains.arret.jeton();
    let calme = || inactif() > Duration::from_secs(60);
    let _ = c.reflechir(&j, &calme, &|_, _, _| {}).await;
    if j.vivant() { let _ = c.ficher_les_notes(10, &j, &calme, &|_, _, _| {}).await; let _ = app.emit("documents", ()); }
    let _ = app.emit("nuit", None::<Etape>);
    let _ = app.emit("memoire", ());
}

pub fn veiller(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        let mut reveil: Option<(DateTime<Local>, Option<Reveil>)> = None;
        let mut dernier = Local::now();
        let mut reveille_par_jarvis = false;
        let mut pause = Local::now();
        loop {
            tokio::time::sleep(Duration::from_secs(30)).await;
            let t = Local::now();
            let c = app.state::<Etat>().coeur.clone();
            let r = c.reglages();
            let oui = |b: &str| c.briques.active(b);
            // Un trou dans le temps, juste après 23 h 55 : c'est notre réveil qui a sorti le PC de la veille.
            if let Some((prevu, Some(_))) = &reveil {
                if t >= *prevu && t - *prevu < chrono::TimeDelta::minutes(5) && *prevu - dernier > chrono::TimeDelta::minutes(2) { reveille_par_jarvis = true; }
            }
            dernier = t;
            let voulu = (r.nuit_active && r.nuit_reveil).then(|| prochain_reveil(t)).flatten();
            if voulu != reveil.as_ref().map(|x| x.0) { reveil = voulu.map(|q| (q, Reveil::a(q))); }

            if r.nuit_active && !c.mains.arret.est_arrete() && est_l_heure(t, inactif(), &Carnet::de(&c).nuits()) {
                lancer(&app, false, c.mains.arret.jeton()).await;
            }
            if oui("matin") { crate::avis::matin(&app, inactif() < Duration::from_secs(120)); }
            if oui("revisions") { crate::revisions::suivre(&app).await; }
            crate::vie::suivre(&app).await;
            if oui("x") { crate::x::suivre(&app).await; }
            // Le jour, après 10 minutes sans souris ni clavier : étudier ce qui est nouveau. Un film ou un jeu passe avant.
            if r.nuit_active && !c.mains.arret.est_arrete() && !dans_la_nuit(t) && inactif() > Duration::from_secs(600) && !mains::veille::plein_ecran() && t > pause {
                pause = Local::now() + chrono::TimeDelta::minutes(30);
                reflechir(&app).await;
            }
            // Réveillé par JARVIS et jamais touché depuis : il se rendort à 6 h.
            if reveille_par_jarvis && (6..12).contains(&Local::now().hour()) {
                reveille_par_jarvis = false;
                if inactif() > Duration::from_secs(5 * 3600) { mettre_en_veille(); }
            }
        }
    });
}
