//! Le travail d'arrière-plan. PC libre : les longs travaux, dans l'ordre, chacun prêt à s'arrêter. PC utilisé : les petits, un par un.
//! Un jeu : la carte est rendue et tout attend. Qui est là se mesure dans `mains::presence` ; ici, quoi faire et quand.
//! (Le fichier, la commande et la page gardent leur nom d'origine, « nuit » : des boutons et des réglages y mènent.)

use crate::Etat;
use coeur::ollama::FOND;
use mains::presence::{Etat as Pc, Vue};
use mains::veille::Eveille;
use mains::Jeton;
use serde::Serialize;
use std::pin::Pin;
use std::sync::atomic::{AtomicBool, Ordering::SeqCst};
use std::sync::{Mutex, Weak};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager};

#[derive(Clone, Serialize)]
pub struct Etape { nom: String, fait: usize, total: usize }

impl Etape {
    pub fn de(nom: &str, fait: usize, total: usize) -> Self {
        Etape { nom: nom.into(), fait, total }
    }
}

// ---------- Le droit de travailler ----------

/// Jusqu'à quand un travail peut continuer.
#[derive(Clone, Copy, PartialEq)]
pub enum Tant { /** Que personne n'est devant le PC. */ QueLibre, /** Qu'aucun jeu n'a besoin de la carte. */ QuePasDeJeu }
static DROITS: Mutex<Vec<(Tant, Weak<AtomicBool>)>> = Mutex::new(Vec::new());

fn tient(app: &AppHandle, t: Tant) -> bool { let p = &app.state::<Etat>().mains.presence; match t { Tant::QueLibre => p.libre(), Tant::QuePasDeJeu => !p.ia_en_pause() } }
/// Le même droit de travailler, retiré tout seul quand le PC change d'état. Un travail arrêté ainsi garde sa place, et reprend.
pub fn droit(app: &AppHandle, j: &Jeton, t: Tant) -> Jeton {
    let (k, frein) = j.a_part();
    if !tient(app, t) { frein.store(true, SeqCst); }
    DROITS.lock().unwrap_or_else(|p| p.into_inner()).push((t, std::sync::Arc::downgrade(&frein)));
    k
}
fn couper(app: &AppHandle) {
    let (libre, sans_jeu) = (tient(app, Tant::QueLibre), tient(app, Tant::QuePasDeJeu));
    DROITS.lock().unwrap_or_else(|p| p.into_inner()).retain(|(t, f)| f.upgrade().is_some_and(|f| { if !(if *t == Tant::QueLibre { libre } else { sans_jeu }) { f.store(true, SeqCst); } true }));
}
/// Attend la fin du jeu. Faux si STOP est arrivé avant.
pub async fn fin_du_jeu(app: &AppHandle, j: &Jeton) -> bool {
    while j.vivant() && !tient(app, Tant::QuePasDeJeu) { tokio::time::sleep(Duration::from_secs(1)).await; }
    j.vivant()
}
/// Les petits travaux automatiques peuvent-ils passer ? Ni pendant un jeu, ni sous un film en plein écran, ni après un STOP.
pub fn petits(app: &AppHandle) -> bool { let m = &app.state::<Etat>().mains; !m.arret.est_arrete() && m.presence.petits_permis() }
pub fn libre(app: &AppHandle) -> bool { tient(app, Tant::QueLibre) }

// ---------- L'état du PC ----------

/// Des modèles que JARVIS n'a pas pu retirer de la carte : dit sur la page.
static RESTE: Mutex<Option<String>> = Mutex::new(None);
#[derive(Clone, Serialize)]
pub struct Presence { #[serde(flatten)] vue: Vue, /** L'IA du PC est arrêtée. */ pause: bool, reste: Option<String> }
pub fn presence(app: &AppHandle) -> Presence {
    let e = app.state::<Etat>();
    Presence { vue: e.mains.presence.vue(), pause: e.mains.presence.ia_en_pause(), reste: RESTE.lock().unwrap_or_else(|p| p.into_inner()).clone() }
}
/// L'IA suit l'état du PC : carte rendue, partagée, ou modèle remis en place.
pub async fn accorder(app: &AppHandle) -> Option<String> {
    couper(app);
    let r = app.state::<Etat>().coeur.suivre_presence().await;
    *RESTE.lock().unwrap_or_else(|p| p.into_inner()) = r.clone();
    let _ = app.emit("presence", presence(app));
    r
}
/// Regarde toutes les deux secondes qui est là. Un changement coupe ce qui doit l'être, puis prévient la page.
fn guetter(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        let (mut avant, mut regime, mut tours) = (None, None, 0u32);
        loop {
            let v = presence(&app);
            couper(&app);
            let ici = (v.vue.etat, v.vue.cause, v.vue.jeu.clone());
            let r = (v.pause, app.state::<Etat>().mains.profil() == mains::profils::Profil::Mixte);
            tours += 1;
            // Un modèle têtu : on lui redemande de partir toutes les trente secondes.
            if regime != Some(r) || (v.pause && v.reste.is_some() && tours % 15 == 0) {
                regime = Some(r);
                // À part : remettre un modèle en place peut durer, et un jeu ne doit pas attendre.
                let a = app.clone();
                tauri::async_runtime::spawn(async move { accorder(&a).await; });
            }
            if avant.as_ref() != Some(&ici) { avant = Some(ici); let _ = app.emit("presence", v); }
            tokio::time::sleep(Duration::from_secs(2)).await;
        }
    });
}

// ---------- Les longs travaux ----------

type Suivi<'a> = &'a (dyn Fn(&str, usize, usize) + Send + Sync);
type Continuer<'a> = &'a (dyn Fn() -> bool + Send + Sync);
type Futur<'a> = Pin<Box<dyn std::future::Future<Output = ()> + Send + 'a>>;
/// Un long travail. Pour en ajouter un : une ligne dans `TRAVAUX`.
struct Travail {
    nom: &'static str,
    /// Y a-t-il quelque chose à faire ? Sans IA, et vite : demandé toutes les trente secondes.
    du: fn(&Etat) -> bool,
    /// Passe aussi quand Kayd clique « Travailler maintenant », devant son PC.
    a_la_demande: bool,
    /// Garde le PC éveillé le jour, si Kayd l'a permis (jamais de 23 h à 7 h).
    eveille: bool,
    /// Doit s'arrêter dès que `continuer` est faux ou que le jeton est mort, en gardant ce qui est fait, et reprendre là au passage suivant.
    faire: for<'a> fn(&'a AppHandle, &'a Jeton, Continuer<'a>, Suivi<'a>) -> Futur<'a>,
}
fn permis(e: &Etat) -> bool { e.coeur.briques.active(coeur::briques::NUIT) && e.coeur.reglages().nuit_active }
/// Dans cet ordre : ce qui sert à Kayd d'abord, ce qui améliore JARVIS ensuite.
const TRAVAUX: &[Travail] = &[
    // Tri, étude, contradictions, idée, résumé : une fois par jour. Ensuite, seulement les notes arrivées depuis.
    Travail { nom: "notes", a_la_demande: true, eveille: false, du: |e| permis(e) && (e.coeur.tour_du() || e.coeur.a_etudier()),
        faire: |app, j, continuer, suivi| Box::pin(async move { let c = &app.state::<Etat>().coeur; if c.tour_du() { c.nuit(j, continuer, suivi).await; } else { let _ = c.reflechir(j, continuer, suivi).await; } }) },
    // Les corrections de Kayd sur les pages lues servent à la suite ; les vieilles photos sont allégées.
    Travail { nom: "écriture", a_la_demande: true, eveille: false, du: |e| permis(e) && une_fois_par_jour("écriture"),
        faire: |app, _, _, _| Box::pin(async move { let c = app.state::<Etat>().coeur.clone(); let _ = tauri::async_runtime::spawn_blocking(move || { c.apprendre_des_notes(); coeur::documents::ecriture::compresser(&c, 30) }).await; }) },
    // Les documents en attente, longues vidéos comprises.
    Travail { nom: "documents", a_la_demande: true, eveille: false, du: |e| e.coeur.briques.active(coeur::briques::DOCUMENTS) && coeur::documents::liste(&e.coeur).iter().any(|r| r.etat == "en attente"),
        faire: |app, j, continuer, _| Box::pin(async move { if app.state::<Etat>().coeur.modele_local().await.is_ok() { crate::documents::vider(app, j, true, continuer).await; } }) },
    // Les cours déposés deviennent des chapitres, et les séances du jour s'écrivent.
    Travail { nom: "révisions", a_la_demande: true, eveille: false, du: |e| permis(e) && e.coeur.briques.active("revisions"),
        faire: |app, j, continuer, _| Box::pin(async move { let _ = crate::revisions::traiter(app, j, continuer).await; }) },
    // Cinq règles essayées sur le passé, en papier.
    Travail { nom: "trading", a_la_demande: true, eveille: false, du: |e| permis(e) && e.coeur.briques.active("trading") && e.trading.recherche_due(),
        faire: |app, j, _, _| Box::pin(async move { let _ = app.state::<Etat>().trading.chercher(j).await; let _ = app.emit("trading", ()); }) },
    // Les fiches des notes neuves ou changées.
    Travail { nom: "fiches", a_la_demande: true, eveille: false, du: permis,
        faire: |app, j, continuer, suivi| Box::pin(async move { if app.state::<Etat>().coeur.ficher_les_notes(40, j, continuer, suivi).await.is_ok_and(|n| n > 0) { let _ = app.emit("documents", ()); } }) },
    // L'Évaluateur : les travaux relus, les corrections de Kayd devenues des leçons essayées.
    Travail { nom: "leçons", a_la_demande: true, eveille: false, du: |e| permis(e) && e.coeur.briques.active(coeur::briques::APPRIS) && (une_fois_par_jour("leçons") || { let a = &e.coeur.apprendre; a.espaces().iter().any(|x| !a.a_ranger(x).is_empty() || !a.a_noter(x, 1).is_empty()) }),
        faire: |app, j, continuer, suivi| Box::pin(async move { let _ = app.state::<Etat>().coeur.apprendre_au_calme(j, continuer, suivi).await; let _ = app.emit("lecons", ()); }) },
    // L'Entraîneur : un modèle à entraîner, sinon des exercices à préparer.
    Travail { nom: "entraînement", a_la_demande: false, eveille: true, du: crate::entrainement::du,
        faire: |app, j, continuer, suivi| Box::pin(crate::entrainement::au_calme(app, j, continuer, suivi)) },
];
/// Pour un travail qui ne sait pas dire s'il a à faire.
fn une_fois_par_jour(nom: &str) -> bool { FAITS.lock().unwrap_or_else(|p| p.into_inner()).iter().all(|x| x.0 != nom || x.1.elapsed() > Duration::from_secs(20 * 3600)) }
/// Quand chaque travail est allé au bout, ou a échoué. Interrompu, il n'est pas noté : il reprend dès que le PC est de nouveau libre.
static FAITS: Mutex<Vec<(&str, Instant)>> = Mutex::new(Vec::new());
/// Fini ou en panne, un travail se repose une demi-heure avant d'être redemandé.
fn repose(nom: &str) -> bool { FAITS.lock().unwrap_or_else(|p| p.into_inner()).iter().all(|x| x.0 != nom || x.1.elapsed() > Duration::from_secs(1800)) }

/// Un tour des longs travaux. `force` : lancé par Kayd, donc même si le PC sert. Faux si autre chose est en cours.
pub async fn lancer(app: &AppHandle, force: bool, j: Jeton) -> bool {
    let e = app.state::<Etat>();
    let Some(_garde) = e.chantier.prendre() else { return false };
    // Lancé par Kayd, le travail se met en pause pendant un jeu et continue après ; sinon, il s'arrête dès que le PC sert.
    let k = if force { j.clone() } else { droit(app, &j, Tant::QueLibre) };
    let continuer = || k.vivant();
    let suivi = |nom: &str, fait: usize, total: usize| {
        let x = Etape::de(nom, fait, total);
        *e.nuit.lock().unwrap_or_else(|p| p.into_inner()) = Some(x.clone());
        let _ = app.emit("nuit", Some(x));
    };
    let mut fait = false;
    for t in TRAVAUX {
        if !k.vivant() { break; }
        if !(if force { t.a_la_demande } else { repose(t.nom) }) || !(t.du)(&e) { continue; }
        fait = true;
        let _eveille = (t.eveille && !force).then(|| Eveille::le_jour(&e.mains.presence));
        FOND.scope(true, (t.faire)(app, &k, &continuer, &suivi)).await;
        if k.vivant() { let mut l = FAITS.lock().unwrap_or_else(|p| p.into_inner()); l.retain(|x| x.0 != t.nom); l.push((t.nom, Instant::now())); }
    }
    if fait {
        *e.nuit.lock().unwrap_or_else(|p| p.into_inner()) = None;
        let _ = app.emit("nuit", None::<Etape>);
        let _ = app.emit("memoire", ());
    }
    true
}

/// Kayd est devant son écran : il vient de toucher la souris ou le clavier, et rien n'est en plein écran.
fn present(e: &Etat) -> bool { e.mains.presence.etat() == Pc::Utilise && e.mains.presence.petits_permis() && mains::veille::inactif_depuis().is_some_and(|i| i < Duration::from_secs(120)) }

pub fn veiller(app: AppHandle) {
    guetter(app.clone());
    let a = app.clone();
    tauri::async_runtime::spawn(async move {
        loop {
            tokio::time::sleep(Duration::from_secs(30)).await;
            let (c, j) = { let e = a.state::<Etat>(); (e.coeur.clone(), e.mains.arret.jeton()) };
            // Sans modèle branché, il n'y a rien à lancer.
            if j.vivant() && libre(&a) && c.modele_nuit().await.is_ok() { lancer(&a, false, j).await; }
        }
    });
    // À part : un long travail ne retarde ni les mails, ni l'agenda.
    tauri::async_runtime::spawn(async move {
        loop {
            tokio::time::sleep(Duration::from_secs(30)).await;
            let c = app.state::<Etat>().coeur.clone();
            let oui = |b: &str| c.briques.active(b);
            if oui("matin") { let e = app.state::<Etat>(); if present(&e) { crate::avis::matin(&app); } }
            if oui("revisions") { crate::revisions::suivre(&app).await; }
            crate::vie::suivre(&app).await;
            if oui("x") { crate::x::suivre(&app).await; }
        }
    });
}
