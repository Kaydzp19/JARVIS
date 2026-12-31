//! L'entraînement dans l'application : l'atelier (caisse `entrainement`) apprend, `coeur::apprendre` choisit, examine et décide.
//!
//! Un entraînement passe par trois temps : apprendre (points de reprise), fabriquer le modèle pour Ollama, passer l'examen.
//! Il s'arrête dès que Kayd revient ou qu'un jeu démarre, et reprend là, même après une fermeture. Un souvenir effacé
//! entre-temps fait tout recommencer sans lui. Les exemples d'un entraînement fini sont effacés.

use crate::nuit::{droit, Tant};
use crate::Etat;
use ::entrainement::{Atelier, Avance, Commande, Demande, Issue, Reglages};
use chrono::{DateTime, Local, TimeDelta};
use coeur::apprendre::versions::{Etat as Sort, Plan};
use coeur::briques::ENTRAINEUR;
use mains::{Evenement, Jeton};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{BTreeMap, HashSet};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering::SeqCst};
use std::sync::{Arc, Mutex, MutexGuard, OnceLock};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager};

#[derive(Debug, Clone, Serialize, Deserialize)]
struct EnCours { plan: Plan, /** Le modèle est dans Ollama : il reste l'examen. */ #[serde(default)] fabrique: bool, #[serde(default)] pannes: u8 }
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
struct Essai { ok: bool, texte: String, reglages: Option<Reglages> }
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
struct Suivi { en_cours: Option<EnCours>, /** Commencés, puis doublés par un « Entraîner maintenant » d'un autre agent. */ attente: Vec<EnCours>, /** Le dernier modèle essayé par Kayd. */ dernier_essai: String, /** Par modèle d'origine : ce que l'essai a donné sur cette carte. */ essais: BTreeMap<String, Essai>, /** Par modèle : pas d'autre essai tout seul avant. */ repos: BTreeMap<String, DateTime<Local>> }

fn l<T>(m: &Mutex<T>) -> MutexGuard<'_, T> { m.lock().unwrap_or_else(|p| p.into_inner()) }
/// Ce que l'atelier fait en ce moment, montré sur la page.
static TRAVAIL: Mutex<Option<Value>> = Mutex::new(None);
/// Comment le dernier travail demandé par Kayd s'est fini.
static DERNIER: Mutex<Option<Essai>> = Mutex::new(None);
static FREIN: Mutex<Option<Arc<AtomicBool>>> = Mutex::new(None);
static SUIVI: Mutex<()> = Mutex::new(());

fn fichier(e: &Etat) -> PathBuf { e.mains.dossiers().racine.join("entrainement-suivi.json") }
fn lire(e: &Etat) -> Suivi { mains::lire_json(&fichier(e)).unwrap_or_default() }
fn changer<T>(e: &Etat, f: impl FnOnce(&mut Suivi) -> T) -> Result<T, String> {
    let _g = l(&SUIVI);
    let mut s = lire(e);
    let r = f(&mut s);
    mains::ecrire_json(&fichier(e), &s).map_err(|x| x.0)?;
    Ok(r)
}

fn atelier(e: &Etat) -> &'static Atelier {
    static A: OnceLock<Atelier> = OnceLock::new();
    A.get_or_init(|| {
        let donnees = e.mains.dossiers().racine.clone();
        let programme = std::env::current_exe().ok().and_then(|p| Some(p.parent()?.join("atelier").join("atelier.py"))).unwrap_or_default();
        // Les essais automatiques n'ont pas de carte : un modèle minuscule, dans leur dossier de données jetable.
        if std::env::var_os("JARVIS_DONNEES").is_some() && std::env::var_os("JARVIS_ATELIER_ESSAI").is_some() { return Atelier::essais(&donnees, programme, "http://127.0.0.1:11434"); }
        Atelier::ouvrir(&donnees, programme)
    })
}
static VU: Mutex<Option<(Instant, ::entrainement::Etat)>> = Mutex::new(None);
/// Combien de travaux sont finis : un état lu avant la fin d'un travail ne se garde pas.
static FINIS: AtomicU32 = AtomicU32::new(0);
/// L'état de l'atelier interroge la carte : hors du fil de la page, et pas à chaque question.
async fn etat(e: &Etat) -> Result<::entrainement::Etat, String> {
    if let Some((t, x)) = l(&VU).as_ref() { if t.elapsed() < Duration::from_secs(if l(&TRAVAIL).is_some() { 30 } else { 5 }) { return Ok(x.clone()); } }
    let (a, avant) = (atelier(e), FINIS.load(SeqCst));
    let x = tauri::async_runtime::spawn_blocking(move || a.etat()).await.map_err(|_| "L'atelier ne répond pas.")?;
    if FINIS.load(SeqCst) == avant { *l(&VU) = Some((Instant::now(), x.clone())); }
    Ok(x)
}
/// Ce modèle peut-il s'entraîner sur ce PC ? Sinon, pourquoi.
fn possible(x: &::entrainement::Etat, modele: &str) -> Result<(), String> {
    let Some(m) = x.modeles.iter().find(|m| m.noms.contains(&modele)) else { return Err("Son modèle ne s'entraîne pas ici : JARVIS ne connaît pas ses poids d'origine. Les leçons et les exemples lui servent quand même.".into()) };
    if let Some(r) = &m.refus { return Err(r.clone()); }
    if !x.installe { return Err("Il faut d'abord installer l'atelier d'entraînement.".into()); }
    if let Some(t) = x.manque.first().filter(|_| !x.possible) { return Err(t.clone()); }
    if !m.present { return Err(format!("Il manque les poids d'origine de {} : télécharge-les une fois.", m.nom)); }
    Ok(())
}

pub async fn vue(e: &Etat, espace: &str) -> Value {
    let x = etat(e).await;
    let mut v = e.coeur.progression(espace, &|m| x.as_ref().map_err(String::clone).and_then(|x| possible(x, m))).await;
    if let (Ok(x), true) = (x, e.coeur.briques.active(ENTRAINEUR)) { v["atelier"] = panneau(e, &x); }
    v
}
fn panneau(e: &Etat, x: &::entrainement::Etat) -> Value {
    let s = lire(e);
    let siens: Vec<String> = e.coeur.modeles.carte().miens.iter().filter_map(|m| m.cle.strip_prefix("ollama:").map(String::from)).collect();
    // Seulement les modèles que Kayd a branchés : rien n'est proposé d'avance.
    let poids: Vec<Value> = x.modeles.iter().filter_map(|m| {
        let nom = m.noms.iter().find(|n| siens.iter().any(|s| s == *n)).or(m.noms.first().filter(|_| m.present))?;
        Some(json!({ "modele": nom, "octets": m.octets, "present": m.present, "pourquoi": m.refus, "avertissement": m.avertissement }))
    }).collect();
    json!({ "installe": x.installe, "libre": x.place_libre, "voulue": x.place_voulue, "carte": x.carte.as_ref().map(|c| json!({ "nom": c.nom, "totale": c.totale_mo << 20, "libre": c.libre_mo << 20 })),
        "sans_carte": (x.carte.is_none() && !x.possible).then(|| x.manque.first()).flatten(), "empeche": x.manque.first().filter(|_| !x.possible),
        "morceaux": x.morceaux.iter().map(|m| json!({ "nom": m.nom, "octets": m.octets, "present": m.fait })).collect::<Vec<_>>(), "poids": poids,
        "essai": s.essais.get(&s.dernier_essai).or(s.essais.values().next()).map(|y| json!({ "ok": y.ok, "texte": y.texte })), "travail": l(&TRAVAIL).clone(), "dernier": l(&DERNIER).as_ref().map(|y| json!({ "ok": y.ok, "texte": y.texte })),
        "attente": s.en_cours.map(|c| format!("{} : entraînement commencé, {}.", if c.plan.espace.is_empty() { c.plan.agent } else { "Un agent d'un projet".into() }, if e.coeur.apprendre.reglages().actif { "il reprendra quand le PC sera libre" } else { "mais l'entraînement est coupé : il attend" })) })
}

// ---------- Un travail à la fois ----------

fn dire(app: &AppHandle, v: Option<Value>) { *l(&TRAVAIL) = v.clone(); let _ = app.emit("entrainement", v); }
fn suivre<'a>(app: &'a AppHandle, nom: &'a str) -> impl Fn(Avance) + Sync + 'a {
    let vu = Mutex::new((String::new(), Instant::now()));
    move |a: Avance| {
        // Une nouvelle par seconde suffit à la page.
        { let mut v = l(&vu); if v.0 == a.etape && v.1.elapsed() < Duration::from_secs(1) { return; } *v = (a.etape.clone(), Instant::now()); }
        let reste = a.reste_s.filter(|s| *s > 60).map(|s| format!(", encore {} min environ", s / 60)).unwrap_or_default();
        dire(app, Some(json!({ "nom": nom, "detail": format!("{}{reste}", a.etape), "fait": a.fait, "sur": a.total })));
    }
}
/// Prend la place. Le jeton rendu meurt avec STOP ou « Arrêter ».
fn commencer(app: &AppHandle, nom: &str) -> Result<Jeton, String> {
    let e = app.state::<Etat>();
    { let mut t = l(&TRAVAIL); if t.is_some() { return Err("L'atelier travaille déjà : attends qu'il ait fini, ou arrête-le.".into()); } *t = Some(json!({ "nom": nom, "detail": "", "fait": 0, "sur": 0 })); }
    let (j, frein) = e.mains.arret.jeton().a_part();
    *l(&FREIN) = Some(frein);
    // Hors de l'appel : le verrou serait encore tenu quand « dire » le demande.
    let v = l(&TRAVAIL).clone();
    dire(app, v);
    Ok(j)
}
fn finir(app: &AppHandle, r: Option<Result<String, String>>) {
    *l(&FREIN) = None;
    // Ce qui vient d'arriver sur le disque se voit tout de suite.
    FINIS.fetch_add(1, SeqCst);
    *l(&VU) = None;
    if let Some(r) = r { *l(&DERNIER) = Some(Essai { ok: r.is_ok(), texte: r.unwrap_or_else(|t| t), reglages: None }); }
    dire(app, None);
}
pub fn arreter() { if let Some(f) = l(&FREIN).as_ref() { f.store(true, SeqCst); } }

/// « Installer l'atelier », sur un clic de Kayd.
pub fn installer(app: &AppHandle) -> Result<(), String> {
    app.state::<Etat>().mains.reprendre();
    let j = commencer(app, "Installation de l'atelier")?;
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let e = app.state::<Etat>();
        let r = atelier(&e).installer(&j, &suivre(&app, "Installation de l'atelier")).await;
        if r.is_ok() { e.mains.journal.ecrire(Evenement::Reglage { nom: "atelier d'entraînement installé".into() }); }
        finir(&app, Some(r.map(|_| "L'atelier est installé.".into()).map_err(|p| p.0)));
    });
    Ok(())
}
/// Les poids d'origine d'un modèle que Kayd a choisi.
pub fn poids(app: &AppHandle, modele: String) -> Result<(), String> {
    app.state::<Etat>().mains.reprendre();
    let j = commencer(app, "Téléchargement des poids d'origine")?;
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let r = atelier(&app.state::<Etat>()).poids(&modele, &j, &suivre(&app, "Téléchargement des poids d'origine")).await;
        finir(&app, Some(r.map(|_| format!("Les poids d'origine de {modele} sont là.")).map_err(|p| p.0)));
    });
    Ok(())
}
/// Quelques pas sur la carte, mémoire mesurée, résultat jeté.
pub async fn essai(app: &AppHandle) -> Result<(), String> {
    let e = app.state::<Etat>();
    let x = etat(&e).await?;
    let conversation = e.coeur.eleve(coeur::lecons::CONVERSATION).await.unwrap_or_default();
    let mut l: Vec<String> = x.modeles.iter().filter(|m| m.present && m.refus.is_none()).map(|m| m.noms.iter().find(|n| **n == conversation).unwrap_or(&m.noms[0]).to_string()).collect();
    l.sort_by_key(|m| *m != conversation);
    let Some(modele) = l.into_iter().next() else { return Err("Télécharge d'abord les poids d'origine d'un modèle.".into()) };
    e.mains.reprendre();
    let j = commencer(app, "Essai d'entraînement")?;
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let e = app.state::<Etat>();
        let Some(_garde) = e.chantier.prendre() else { finir(&app, Some(Err("Un autre long travail est en cours : réessaie après.".into()))); return };
        let k = droit(&app, &j, Tant::QuePasDeJeu);
        let v = atelier(&e).essai_carte(&modele, &|| k.vivant(), &j, &suivre(&app, "Essai d'entraînement")).await;
        let texte = format!("{modele} : {}", v.texte);
        // Le dernier essai de Kayd remplace les autres ; un essai arrêté ne dit rien de la carte.
        if k.vivant() { let _ = changer(&e, |s| { s.repos.remove(&modele); s.dernier_essai = modele.clone(); s.essais.insert(modele.clone(), Essai { ok: v.reussi, texte, reglages: v.reglages }); }); finir(&app, None); }
        else { finir(&app, Some(Err("Essai arrêté.".into()))); }
        e.coeur.suivre_presence().await;
    });
    Ok(())
}
/// Effacer l'atelier : la fenêtre de Windows demande d'abord.
pub async fn desinstaller(app: &AppHandle) -> Result<String, String> {
    let e = app.state::<Etat>();
    let (a, m) = (atelier(&e), e.mains.clone());
    if l(&TRAVAIL).is_some() { return Err("L'atelier travaille : arrête-le d'abord.".into()); }
    let oui = tauri::async_runtime::spawn_blocking(move || a.desinstaller(&m)).await.map_err(|_| "Interrompu.")?.map_err(|p| p.0)?;
    if oui { FINIS.fetch_add(1, SeqCst); *l(&VU) = None; let s = lire(&e); for c in s.en_cours.iter().chain(&s.attente) { jeter(&e, c).await; } changer(&e, |s| *s = Suivi::default())?; }
    Ok(if oui { "L'atelier est effacé. Les versions déjà adoptées restent.".into() } else { "Rien n'est effacé.".into() })
}

// ---------- Un entraînement ----------

/// Les exemples et les points de reprise d'un entraînement. Le nom ne dit rien du projet.
fn dossier(e: &Etat, p: &Plan) -> PathBuf { e.mains.dossiers().racine.join("entrainement").join("travaux").join(&mains::empreinte_texte(&format!("{}\n{}", p.espace, p.agent))[..16]) }
/// Une ligne du fichier, sans le métier de l'agent : ce qui a été appris de Kayd.
fn appris(ligne: &Value) -> String { ligne["messages"].as_array().map(|m| json!(m[1..]).to_string()).unwrap_or_default() }
/// Tout ce que cet entraînement apprend est-il encore permis ? Un souvenir effacé : non.
fn encore_permis(e: &Etat, p: &Plan) -> bool {
    let Ok(t) = std::fs::read_to_string(dossier(e, p).join("exemples.jsonl")) else { return false };
    let permis: HashSet<String> = e.coeur.apprendre.jeu(&p.espace, &p.agent, "").iter().map(|x| appris(&json!(x))).collect();
    t.lines().all(|x| serde_json::from_str(x).is_ok_and(|v: Value| permis.contains(&appris(&v))))
}
/// Oublie l'entraînement en cours, ses exemples, et le modèle fabriqué s'il n'a pas été jugé.
async fn jeter(e: &Etat, c: &EnCours) {
    let _ = std::fs::remove_dir_all(dossier(e, &c.plan));
    if c.plan.modele.starts_with("jarvis-") && !e.coeur.apprendre.versions(&c.plan.espace).iter().any(|v| v.modele == c.plan.modele) { let _ = e.coeur.ollama.effacer(&c.plan.modele).await; }
    let _ = changer(e, |s| { s.attente.retain(|x| x.plan != c.plan); if s.en_cours.as_ref().is_some_and(|x| x.plan == c.plan) { s.en_cours = None; } });
}
/// Un agent est parti : ce qui l'entraînait aussi.
pub async fn agent_parti(app: &AppHandle, agent: &str, espace: &str) {
    let e = app.state::<Etat>();
    let s = lire(&e);
    if s.en_cours.as_ref().is_some_and(|c| c.plan.agent == agent && c.plan.espace == espace) { arreter(); }
    for _ in 0..60 { if l(&TRAVAIL).is_none() { break; } tokio::time::sleep(Duration::from_secs(1)).await; }
    for c in s.en_cours.iter().chain(&s.attente).filter(|c| c.plan.agent == agent && c.plan.espace == espace) { jeter(&e, c).await; }
    e.coeur.versions_rendre(espace, agent).await;
}
/// Kayd vient d'effacer quelque chose : l'entraînement en cours qui l'apprenait est jeté tout de suite.
pub fn souvenir_efface(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let e = app.state::<Etat>();
        for c in lire(&e).attente { if !encore_permis(&e, &c.plan) { jeter(&e, &c).await; } }
        let Some(c) = lire(&e).en_cours else { return };
        if encore_permis(&e, &c.plan) { return; }
        // Un téléchargement sans rapport continue.
        if l(&TRAVAIL).as_ref().is_some_and(|t| t["nom"].as_str().is_some_and(|n| n.starts_with("Entraînement"))) { arreter(); }
        for _ in 0..60 { if l(&TRAVAIL).is_none() { break; } tokio::time::sleep(Duration::from_secs(1)).await; }
        if l(&TRAVAIL).is_none() && lire(&e).en_cours.is_some_and(|x| x.plan == c.plan) { jeter(&e, &c).await; }
    });
}

enum Fin { /** Le PC sert : la suite plus tard. */ Pause, /** Rien de cassé, mais rien de possible maintenant : tout est gardé. */ Attend(String), Jugee(coeur::apprendre::versions::Version) }
/// Mène l'entraînement en cours aussi loin que possible. `continuer` faux : pause, tout est gardé.
async fn mener(app: &AppHandle, c: &mut EnCours, j: &Jeton, k: &Jeton) -> Result<Fin, String> {
    let e = app.state::<Etat>();
    let (a, p, d) = (atelier(&e), c.plan.clone(), dossier(&e, &c.plan));
    let nom = if p.espace.is_empty() { format!("Entraînement : {}", p.agent) } else { "Entraînement d'un agent d'un projet".into() };
    let continuer = || k.vivant();
    let suivi = suivre(app, &nom);
    let exemples = d.join("exemples.jsonl");
    if !c.fabrique {
        std::fs::create_dir_all(&d).map_err(|_| "Impossible d'écrire sur le disque.")?;
        if let Err(x) = a.de_quoi_finir(&p.origine, &d).await { return Ok(Fin::Attend(x.0)); }
        if !exemples.is_file() {
            let jeu = e.coeur.apprendre.jeu(&p.espace, &p.agent, &e.coeur.metier_propre(&p.agent));
            let t = jeu.iter().map(|x| json!(x).to_string()).collect::<Vec<_>>().join("\n");
            std::fs::create_dir_all(&d).and_then(|_| std::fs::write(&exemples, t)).map_err(|_| "Impossible d'écrire les exemples : le disque est peut-être plein.")?;
        }
        let reglages = lire(&e).essais.get(&p.origine).filter(|x| x.ok).and_then(|x| x.reglages.clone());
        // STOP coupe net ; un retour de Kayd ou un jeu laisse le temps d'un point de reprise, quelques secondes.
        let adaptateur = match a.entrainer(&Demande { travail: d.clone(), origine: p.origine.clone(), exemples, reglages, essai: false }, &continuer, j, &suivi).await {
            Ok(Issue::EnPause { .. }) => return Ok(Fin::Pause),
            Ok(Issue::Fini { adaptateur: Some(x), .. }) => x,
            Ok(_) => return Err("L'entraînement n'a rien rendu.".into()),
            Err(_) if !j.vivant() || !k.vivant() => return Ok(Fin::Pause),
            Err(x) if x.0.contains("garde sa place") => return Ok(Fin::Attend(x.0)),
            Err(x) => return Err(x.0),
        };
        if !encore_permis(&e, &p) { return Err(OUBLI.into()); }
        // Resté d'une fabrication coupée : c'est JARVIS qui l'avait fait.
        if p.modele.starts_with("jarvis-") { let _ = e.coeur.ollama.effacer(&p.modele).await; }
        match a.fabriquer(&Commande { travail: d.clone(), adaptateur, origine: p.origine.clone(), nom: p.modele.clone() }, k, &suivi).await { Ok(_) => {} Err(_) if !k.vivant() => return Ok(Fin::Pause), Err(x) => return Err(x.0) }
        (c.fabrique, c.pannes) = (true, 0);
        let x = c.clone();
        changer(&e, |s| s.en_cours = Some(x))?;
    }
    let examen = |etape: &str, fait: usize, sur: usize| dire(app, Some(json!({ "nom": nom, "detail": etape, "fait": fait, "sur": sur })));
    match coeur::ollama::FOND.scope(true, e.coeur.version_juger(&p, k, &continuer, &examen)).await {
        Ok(v) if encore_permis(&e, &p) => Ok(Fin::Jugee(v)),
        // Effacé pendant l'examen : la version ne sert pas.
        Ok(v) => { let _ = e.coeur.version_effacer(&p.espace, &p.agent, v.n).await; Err(OUBLI.into()) }
        Err(_) if !k.vivant() => Ok(Fin::Pause),
        Err(x) => Err(x.0),
    }
}
const OUBLI: &str = "Tu as effacé un souvenir pendant cet entraînement : il recommencera sans lui.";

/// Reprend ou commence un entraînement, et range ce qu'il donne. Rend la phrase pour Kayd ; `None` : en pause.
async fn avancer(app: &AppHandle, j: &Jeton, k: &Jeton) -> Result<Option<String>, String> {
    let e = app.state::<Etat>();
    let Some(mut c) = lire(&e).en_cours else { return Ok(None) };
    if dossier(&e, &c.plan).join("exemples.jsonl").is_file() && !encore_permis(&e, &c.plan) { jeter(&e, &c).await; return Err(OUBLI.into()); }
    match mener(app, &mut c, j, k).await {
        Ok(Fin::Pause) => Ok(None),
        Ok(Fin::Attend(t)) => { let m = c.plan.origine.clone(); let _ = changer(&e, |s| s.repos.insert(m, Local::now() + TimeDelta::hours(1))); Err(t) }
        Ok(Fin::Jugee(v)) => {
            let _ = std::fs::remove_dir_all(dossier(&e, &c.plan));
            changer(&e, |s| s.en_cours = None)?;
            // Rien de privé dans une notification : ni l'agent d'un projet, ni ce qu'il a appris.
            if v.etat == Sort::Active { crate::avis::prevenir(app, "Un agent a progressé : sa nouvelle version sert déjà. Le détail est dans « Progression »."); }
            let _ = app.emit("lecons", ());
            Ok(Some(format!("Version {} : {}", v.n, v.raison)))
        }
        Err(t) => {
            c.pannes += 1;
            // Une panne : on réessaie une heure après. Deux : le lendemain. Trois : on jette, le travail gardé est sans doute en cause.
            if c.pannes >= 3 || t == OUBLI { jeter(&e, &c).await; } else { let x = c.clone(); let _ = changer(&e, |s| s.en_cours = Some(x)); }
            if t != OUBLI { let (m, h) = (c.plan.origine.clone(), if c.pannes == 1 { 1 } else { 24 }); let _ = changer(&e, |s| s.repos.insert(m, Local::now() + TimeDelta::hours(h))); }
            e.mains.journal.ecrire(Evenement::Note { quoi: format!("entraînement en panne : {t}") });
            Err(t)
        }
    }
}

/// « Entraîner maintenant » : même si le PC sert. Un jeu ou « Arrêter » le met en pause.
pub async fn maintenant(app: &AppHandle, espace: String, agent: String) -> Result<(), String> {
    let e = app.state::<Etat>();
    e.mains.reprendre();
    let plan = e.coeur.pret_a_entrainer(&espace, &agent, true).await.map_err(|p| p.0)?;
    possible(&etat(&e).await?, &plan.origine)?;
    if e.mains.presence.ia_en_pause() { return Err("Un jeu se sert de la carte : l'entraînement attend.".into()); }
    let j = commencer(app, &format!("Entraînement : {}", if espace.is_empty() { &agent } else { "un agent d'un projet" }))?;
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let e = app.state::<Etat>();
        let r = async {
            let Some(_garde) = e.chantier.prendre() else { return Err("Un autre long travail est en cours : réessaie après.".to_string()) };
            // Un autre entraînement attendait la suite : il garde sa place, derrière. Le même : il continue.
            match lire(&e).en_cours { Some(c) if c.plan.espace == plan.espace && c.plan.agent == plan.agent && c.plan.origine == plan.origine => {} _ => changer(&e, |s| {
                let sien = s.attente.iter().position(|c| c.plan.espace == plan.espace && c.plan.agent == plan.agent && c.plan.origine == plan.origine).map(|i| s.attente.remove(i));
                if let Some(c) = s.en_cours.take() { s.attente.push(c); }
                s.en_cours = Some(sien.unwrap_or(EnCours { plan, fabrique: false, pannes: 0 }));
            })?, }
            let k = droit(&app, &j, Tant::QuePasDeJeu);
            // « Arrêter » laisse garder l'avancement, comme un jeu : 20 secondes au plus. Seul STOP coupe net.
            avancer(&app, &e.mains.arret.jeton(), &k).await.map(|t| t.unwrap_or("En pause : je reprends quand le PC sera libre.".into()))
        }.await;
        finir(&app, Some(r));
        e.coeur.suivre_presence().await;
    });
    Ok(())
}

/// Y a-t-il de quoi faire quand le PC est libre ?
pub fn du(e: &Etat) -> bool { e.coeur.briques.active(ENTRAINEUR) && e.coeur.apprendre.reglages().actif }
/// PC libre : finir l'entraînement commencé, lancer celui qui est prêt, sinon préparer des exercices. Trois heures au plus,
/// pour que les autres travaux aient leur tour.
pub async fn au_calme(app: &AppHandle, k: &Jeton, continuer: &(dyn Fn() -> bool + Send + Sync), suivi: &(dyn Fn(&str, usize, usize) + Send + Sync)) {
    let e = app.state::<Etat>();
    for x in e.coeur.apprendre.espaces() { e.coeur.apprendre.bilan_de_la_semaine(&x, Local::now().date_naive()); }
    let debut = Instant::now();
    while continuer() && debut.elapsed() < Duration::from_secs(3 * 3600) {
        let x = match etat(&e).await { Ok(x) => x, Err(_) => return };
        let s = lire(&e);
        let libre = |m: &str| possible(&x, m).is_ok() && s.repos.get(m).is_none_or(|t| *t <= Local::now());
        if s.en_cours.is_none() && !s.attente.is_empty() { let _ = changer(&e, |s| if s.en_cours.is_none() { s.en_cours = s.attente.pop() }); }
        else if s.en_cours.is_none() { if let Some(plan) = e.coeur.prochain_entrainement(&libre).await { let _ = changer(&e, |s| s.en_cours = Some(EnCours { plan, fabrique: false, pannes: 0 })); } }
        // Kayd a changé le modèle de cet agent, ou l'a supprimé : cet entraînement ne servirait plus à rien.
        if let Some(c) = lire(&e).en_cours {
            let a = &c.plan.agent;
            if match e.coeur.eleve(a).await { Ok(m) => m != c.plan.origine, Err(_) => a != coeur::lecons::CONVERSATION && a != coeur::lecons::EVALUATEUR && e.coeur.entreprise.agent(a).is_none() } { jeter(&e, &c).await; continue; }
        }
        if lire(&e).en_cours.is_some_and(|c| libre(&c.plan.origine)) {
            let Ok(j) = commencer(app, "Entraînement") else { return };
            // Le jour, le PC ne s'endort pas au milieu. Sans entraînement, rien ne le retient.
            let _eveille = mains::veille::Eveille::le_jour(&e.mains.presence);
            // « Arrêter » pendant un entraînement automatique : il attend le prochain moment libre.
            let r = avancer(app, &e.mains.arret.jeton(), &droit(app, &j, Tant::QueLibre)).await;
            finir(app, match r { Ok(None) => None, Ok(Some(t)) => Some(Ok(t)), Err(t) => Some(Err(t)) });
            if !j.vivant() { return; }
            continue;
        }
        let tour = Instant::now();
        let encore = || continuer() && tour.elapsed() < Duration::from_secs(45 * 60);
        match e.coeur.preparer_exercices(k, &encore, suivi).await { Ok((n, _)) => { if n > 0 { let _ = app.emit("entrainement", None::<Value>); } if encore() { return; } } Err(_) => return }
    }
}
