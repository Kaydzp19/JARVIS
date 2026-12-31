//! L'équipe au travail : une tâche à la fois, avec les nouvelles à l'écran, arrêtée par STOP.

use crate::{Etat, documents, nuit, revisions};
use coeur::entreprise::{Agent, Tache, COACH, DEVELOPPEUR};
use coeur::{nuit::Carnet, ollama::FOND, Panne};
use mains::Jeton;
use serde::Deserialize;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

/// Ce que Kayd peut faire depuis la page Entreprise.
#[derive(Deserialize)]
#[serde(tag = "quoi", rename_all = "snake_case")]
pub enum Geste {
    Lancer { id: u64 },
    Arreter { id: u64 },
    Valider { id: u64, bon: bool },
    /// « Corriger » : ce qui n'allait pas, et la bonne réponse si Kayd l'écrit.
    Corriger { id: u64, #[serde(default)] correction: String, #[serde(default)] bonne: String },
    Annuler { id: u64 },
    Regler { agent: Agent },
    Revenir { nom: String },
    Renvoyer { nom: String },
    Creer { nom: String, service: String, role: String },
    Embauche { id: u64, oui: bool },
    /// Les gestes de l'Atelier.
    Enregistrer { agent: Agent, nouveau: bool },
    Dupliquer { nom: String, nouveau: String },
    Supprimer { nom: String },
    Couper { nom: String, pause: bool },
    /// La fiche telle qu'elle était à la création.
    Origine { nom: String },
    /// La fiche de l'Orchestrateur.
    Orchestre { reglages: coeur::orchestrateur::Orchestre },
    /// « Ce n'était pas pour lui » : un autre agent, ou JARVIS lui-même. Il s'en souvient.
    Aiguiller { id: u64, agent: String },
    /// « C'était pour lui » : JARVIS avait répondu lui-même. La demande part chez cet agent, et il s'en souvient.
    Confier { phrase: String, agent: String, prive: bool },
    AiguillageOublier { phrase: String },
}
/// La page dit « type » ou « quoi » selon son âge : les deux se lisent.
pub fn lire(mut v: serde_json::Value) -> Result<Geste, String> {
    if let Some(o) = v.as_object_mut() { if let Some(t) = o.remove("type") { o.entry("quoi").or_insert(t); } }
    serde_json::from_value(v).map_err(|_| "Ce geste est illisible.".into())
}

/// L'agent part, et ses versions entraînées rendent leur place sur le disque.
fn partir(app: &AppHandle, nom: &str) -> Result<(), coeur::Panne> {
    let e = &app.state::<Etat>().coeur.entreprise;
    let espace = e.agent(nom).map_or(String::new(), |a| a.projet);
    e.agent_renvoyer(nom)?;
    let (app, nom) = (app.clone(), nom.to_string());
    tauri::async_runtime::spawn(async move { crate::entrainement::agent_parti(&app, &nom, &espace).await });
    Ok(())
}
pub fn geste(app: &AppHandle, g: Geste) -> Result<String, String> {
    let e = &app.state::<Etat>().coeur.entreprise;
    let r = match g {
        Geste::Lancer { id } => { app.state::<Etat>().mains.reprendre(); e.tache_lancer(id).map(|_| String::new()) }
        Geste::Arreter { id } => e.tache_arreter(id).map(|_| "Arrêtée.".into()),
        // Le travail du Développeur s'installe (ou se range) avant que la fiche soit fermée : un raté se voit.
        Geste::Valider { id, bon } => (if e.tache(id).is_some_and(|t| t.agent == DEVELOPPEUR) { app.state::<Etat>().coeur.developpeur_trancher(id, bon) } else { Ok(()) }).and_then(|_| app.state::<Etat>().coeur.tache_trancher(id, bon)).map(|_| String::new()),
        Geste::Corriger { id, correction, bonne } => app.state::<Etat>().coeur.tache_corriger(id, &correction, &bonne).map(|_| "C'est noté : j'en tiens compte dès maintenant.".into()),
        Geste::Annuler { id } => e.tache_annuler(id),
        Geste::Regler { agent } => e.agent_regler(agent).map(|_| String::new()),
        Geste::Revenir { nom } => e.agent_revenir(&nom).map(|_| "Ancienne fiche remise.".into()),
        Geste::Renvoyer { nom } => partir(app, &nom).map(|_| format!("{nom} est parti.")),
        Geste::Creer { nom, service, role } => e.agent_creer(&nom, &service, &role).map(|_| "Embauché. Il commence à l'essai : tu valides chacun de ses résultats.".into()),
        Geste::Enregistrer { agent, nouveau } => e.agent_enregistrer(agent, nouveau).map(|_| "Agent enregistré.".into()),
        Geste::Dupliquer { nom, nouveau } => e.agent_dupliquer(&nom, &nouveau).map(|_| format!("« {nouveau} » est prêt.")),
        Geste::Supprimer { nom } => partir(app, &nom).map(|_| format!("« {nom} » est supprimé.")),
        Geste::Couper { nom, pause } => e.agent_couper(&nom, pause).map(|_| String::new()),
        Geste::Origine { nom } => e.agent_origine(&nom).map(|_| format!("« {nom} » a retrouvé son réglage d'origine.")),
        Geste::Orchestre { reglages } => e.orchestre_regler(reglages).map(|_| "C'est noté.".into()),
        Geste::Aiguiller { id, agent } => { app.state::<Etat>().mains.reprendre(); e.aiguiller(id, &agent).map(|n| if let Some(n) = n { n.to_string() } else { String::new() }) }
        Geste::Confier { phrase, agent, prive } => { app.state::<Etat>().mains.reprendre(); e.confier_a(&phrase, &agent, prive).map(|n| n.to_string()) }
        Geste::AiguillageOublier { phrase } => e.aiguillage_oublier(&phrase).map(|_| "Oublié.".into()),
        Geste::Embauche { id, oui } => e.embauche_trancher(id, oui).map(|_| String::new()),
    };
    avancer(app);
    r.map_err(|p| p.0)
}

/// Fait les tâches prêtes, l'une après l'autre. Sans effet si l'équipe est déjà au travail.
pub fn avancer(app: &AppHandle) {
    static OCCUPE: AtomicBool = AtomicBool::new(false);
    static ENCORE: AtomicBool = AtomicBool::new(false);
    let _ = app.emit("entreprise", ());
    ENCORE.store(true, Ordering::SeqCst);
    if OCCUPE.swap(true, Ordering::SeqCst) { return; }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let c = app.state::<Etat>().coeur.clone();
        loop {
            // Un ordre arrivé pendant qu'on finissait relance un tour : il n'est jamais oublié.
            while ENCORE.swap(false, Ordering::SeqCst) {
                let j = c.mains.arret.jeton();
                let bouge = || { let _ = app.emit("entreprise", ()); };
                while j.vivant() && c.travailler(&j, |t, j| FOND.scope(true, Box::pin(interne(&app, t, j))), &bouge).await.is_some() {}
            }
            OCCUPE.store(false, Ordering::SeqCst);
            if !ENCORE.load(Ordering::SeqCst) || OCCUPE.swap(true, Ordering::SeqCst) { break; }
        }
        let _ = app.emit("entreprise", ());
    });
}

/// Attend son tour derrière un autre long travail, sans jamais bloquer STOP.
macro_rules! a_son_tour {
    ($j:expr, $essai:expr) => { loop {
        if !$j.vivant() { return Err(Panne::de(coeur::ARRETE)); }
        if let Some(r) = $essai { if $j.vivant() { break r } else { return Err(Panne::de(coeur::ARRETE)) } }
        tokio::time::sleep(Duration::from_secs(2)).await;
    } };
}

/// Les agents qui sont une partie de JARVIS : on lance leur vrai travail et on compte ce qui a changé.
async fn interne(app: &AppHandle, t: Tache, j: Jeton) -> Result<String, Panne> {
    let e = app.state::<Etat>();
    let c = e.coeur.clone();
    let s = |n: usize| if n > 1 { "s" } else { "" };
    match t.agent.as_str() {
        "Analyseur" | "Archiviste" => {
            let attend = || coeur::documents::liste(&c).iter().filter(|r| r.etat == "en attente").count();
            let avant = attend();
            if avant == 0 { return Ok("Aucun document en attente : dépose-en un dans « Documents ».".into()); }
            a_son_tour!(j, documents::traiter(app, j.clone()).await.then_some(()));
            let n = avant.saturating_sub(attend());
            if n == 0 { return Err(Panne::de("Rien n'a pu être lu : regarde la page « Documents ».")); }
            Ok(format!("{n} document{} traité{} sur {avant}. Détails dans « Documents ».", s(n), s(n)))
        }
        "Rêveur" => {
            let debut = chrono::Local::now();
            a_son_tour!(j, nuit::lancer(app, true, j.clone()).await.then_some(()));
            let n = Carnet::de(&c).nuits();
            let b = n.last().filter(|b| b.fin >= debut).ok_or(Panne::de("Le rêve n'a rien laissé."))?;
            if b.etat != coeur::nuit::FINIE { return Err(Panne(b.etat.clone())); }
            Ok(format!("{} note{} étudiée{}, {} idée{}. {}", b.etudiees, s(b.etudiees), s(b.etudiees), b.idees, s(b.idees), if b.idees > 0 { "À lire dans « Pendant ton absence »." } else { "Il faut au moins 3 notes, et une seule idée naît par projet et par jour." }))
        }
        "Évaluateur" => {
            let _g = a_son_tour!(j, e.chantier.prendre());
            let (n, r) = c.apprendre_au_calme(&j, &|| true, &|_, _, _| {}).await?;
            Ok(format!("{n} travail{} relu{}, {r} leçon{} changée{}. Voir « Ce que j'ai appris ».", if n > 1 { "x" } else { "" }, s(n), s(r), s(r)).replace("travailx", "travaux"))
        }
        "Réviseur" => {
            a_son_tour!(j, match revisions::travailler(app, revisions::Travail::Traiter, j.clone()).await { Err(x) if x == revisions::OCCUPE => None, r => Some(r) }).map_err(Panne)?;
            Ok("Cours traités. Voir « Révisions ».".into())
        }
        COACH => {
            // Chaque moitié ne parle que si sa brique est allumée.
            let l: Vec<String> = [("sante", vie::Vie::point_sante as fn(&vie::Vie) -> String), ("maxxing", vie::Vie::point_objectifs)].into_iter().filter(|(b, _)| c.briques.active(b)).map(|(_, f)| f(&e.vie)).collect();
            Ok(l.join("\n\n"))
        }
        "Statisticien" => { let x = e.x.clone(); if x.a_ranger() > 0 { let _g = a_son_tour!(j, e.chantier.prendre()); x.ranger(100, &j).await?; } Ok(x.point()) }
        "Analyste papier" => Ok(e.trading.point()),
        DEVELOPPEUR => crate::developpeur::travailler(app, &t, &j).await,
        _ => Err(Panne::de("Cet agent n'a pas encore de travail à faire.")),
    }
}

/// STOP : rien de ce qui attendait ne repart tout seul.
pub fn stop(app: &AppHandle) { app.state::<Etat>().coeur.entreprise.tout_arreter(); let _ = app.emit("entreprise", ()); }

/// Un ordre écrit par Kayd. Rend les numéros des tâches créées.
pub async fn ordre(app: &AppHandle, texte: &str) -> Result<Vec<Tache>, String> {
    let c = app.state::<Etat>().coeur.clone();
    c.mains.reprendre();
    c.mains.kayd_ecrit(texte);
    let r = c.ordonner(texte, &c.mains.arret.jeton()).await;
    avancer(app);
    r.map(|l| l.into_iter().filter_map(|i| c.entreprise.tache(i)).collect()).map_err(|p| p.0)
}
