//! Le module Vie : carnet, santé, sport, objectifs, réflexion. Tout est calculé et gardé sur le PC.

pub mod carnet;
pub mod maxxing;
pub mod motra;
pub mod reflexion;
pub mod sante;
pub mod sport;

use carnet::{Jour, Jours, Libre, Matin, Soir};
use chrono::{DateTime, Duration, Local, NaiveDate};
use coeur::{Coeur, Panne};
use mains::Jeton;
use maxxing::Objectif;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sport::Seance;
use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

const MANIFESTE: &str = include_str!("../manifeste.json");
const ACCES: &str = "Motra (accès)";
const RETOUR: &str = "Motra (renouvellement)";

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Reglages {
    /// Le dossier où Kayd dépose ses fichiers d'Apple Santé. Vide : coupé.
    pub dossier_sante: String,
    /// Écrire aussi une note par jour dans « Carnet ». Coupé par défaut : la santé resterait lisible dans iCloud.
    pub note_du_jour: bool,
    /// Si Motra ne dit pas l'unité, ses poids sont en livres.
    pub motra_livres: bool,
}
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
struct Source { client: String, lu: Option<DateTime<Local>>, essai: Option<DateTime<Local>>, panne: String, attend: usize, /** nom → taille et date : un fichier inchangé n'est pas relu. */ fichiers: BTreeMap<String, (u64, i64)> }
#[derive(Debug, Clone, Serialize, Deserialize)]
struct Retour { t: DateTime<Local>, texte: String }

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
struct Donnees { reglages: Reglages, jours: Jours, seances: Vec<Seance>, objectifs: Vec<Objectif>, motra: Source, sante: Source, retours: Vec<Retour>, numero: u64 }

pub struct Vie { coeur: Arc<Coeur>, fichier: PathBuf, donnees: Mutex<Donnees>, motra: tokio::sync::Mutex<()> }

#[derive(Debug, Deserialize)]
#[serde(tag = "quoi", rename_all = "snake_case")]
pub enum Ordre {
    Regler { reglages: Reglages },
    Matin { matin: Matin },
    Soir { soir: Soir },
    Ecrire { texte: String },
    LibreRetirer { jour: NaiveDate, numero: usize },
    SeanceAjouter { nom: String, minutes: f64, jour: NaiveDate },
    SeanceRetirer { id: String },
    ObjectifGarder { objectif: Objectif },
    ObjectifRetirer { id: u64 },
    Jalon { id: u64, numero: usize, fait: bool },
    Palier { id: u64, numero: usize, fait: bool },
    Pratique { id: u64, minutes: u32 },
    PratiqueRetirer { id: u64 },
    MotraOublier,
}

fn auj() -> NaiveDate { Local::now().date_naive() }
fn propre(t: &str, max: usize) -> String { t.trim().chars().take(max).collect() }
fn sur_5(n: u8) -> Result<(), Panne> { if (1..=5).contains(&n) { Ok(()) } else { Err(Panne::de("Choisis de 1 à 5.")) } }

impl Vie {
    pub fn ouvrir(coeur: Arc<Coeur>) -> Self {
        let fichier = coeur.mains.dossiers().racine.join("modules").join("vie.json");
        Vie { donnees: Mutex::new(mains::lire_json(&fichier).unwrap_or_default()), fichier, coeur, motra: Default::default() }
    }
    pub fn mots_prives() -> Vec<String> { serde_json::from_str::<Value>(MANIFESTE).ok().and_then(|v| serde_json::from_value(v["mots_prives"].clone()).ok()).unwrap_or_default() }
    fn lire<T>(&self, f: impl FnOnce(&Donnees) -> T) -> T { f(&self.donnees.lock().unwrap_or_else(|p| p.into_inner())) }
    /// Tout ou rien : si le disque refuse, rien ne change.
    fn changer<T>(&self, f: impl FnOnce(&mut Donnees) -> Result<T, Panne>) -> Result<T, Panne> {
        let mut g = self.donnees.lock().unwrap_or_else(|p| p.into_inner());
        let mut n = g.clone();
        let r = f(&mut n)?;
        if let Some(d) = self.fichier.parent() { std::fs::create_dir_all(d).map_err(|e| Panne::de(e.to_string()))?; }
        mains::ecrire_json(&self.fichier, &n).map_err(|e| Panne(e.0))?;
        *g = n;
        Ok(r)
    }

    pub fn ordre(&self, o: Ordre) -> Result<(), Panne> {
        let du_carnet = matches!(o, Ordre::Matin { .. } | Ordre::Soir { .. } | Ordre::Ecrire { .. });
        if matches!(o, Ordre::MotraOublier) { for s in [ACCES, RETOUR] { self.coeur.mains.secret_oublier(s).map_err(|e| Panne(e.0))?; } }
        self.changer(|d| {
            let introuvable = || Panne::de("Introuvable : la page a changé, réessaie.");
            match o {
                Ordre::Regler { reglages } => { if reglages.dossier_sante != d.reglages.dossier_sante { d.sante = Source::default(); } d.reglages = reglages; }
                Ordre::Matin { matin: m } => {
                    sur_5(m.energie)?; sur_5(m.humeur)?;
                    if m.sommeil.is_some_and(|h| !(0.0..=24.0).contains(&h)) { return Err(Panne::de("Sommeil : entre 0 et 24 heures.")); }
                    d.jours.entry(auj()).or_default().matin = Some(Matin { intention: propre(&m.intention, 300), ..m });
                }
                Ordre::Soir { soir: s } => {
                    sur_5(s.energie)?; sur_5(s.humeur)?;
                    // Le soir d'hier se remplit encore jusqu'à 4 h du matin.
                    let j = (Local::now() - Duration::hours(4)).date_naive();
                    d.jours.entry(j).or_default().soir = Some(Soir { bien: propre(&s.bien, 1000), dur: propre(&s.dur, 1000), demain: propre(&s.demain, 1000), ..s });
                }
                Ordre::Ecrire { texte } => { if texte.trim().is_empty() { return Err(Panne::de("Rien à garder.")); } d.jours.entry(auj()).or_default().libre.push(Libre { t: Local::now(), texte: propre(&texte, 20_000) }); }
                Ordre::LibreRetirer { jour, numero } => { let l = &mut d.jours.get_mut(&jour).ok_or_else(introuvable)?.libre; if numero >= l.len() { return Err(introuvable()); } l.remove(numero); }
                Ordre::SeanceAjouter { nom, minutes, jour } => {
                    if propre(&nom, 80).is_empty() || !(1.0..=600.0).contains(&minutes) || jour > auj() { return Err(Panne::de("Il faut un nom, une durée de 1 à 600 minutes, et un jour déjà passé.")); }
                    d.numero += 1;
                    let debut = if jour == auj() { Local::now() } else { jour.and_hms_opt(12, 0, 0).and_then(|t| t.and_local_timezone(Local).earliest()).ok_or_else(introuvable)? };
                    sport::joindre(&mut d.seances, vec![Seance { id: format!("main-{}", d.numero), debut, nom: propre(&nom, 80), minutes, exercices: vec![], source: "main".into(), volume_dit: None }]);
                    sport::dans_le_carnet(&d.seances, &mut d.jours);
                }
                Ordre::SeanceRetirer { id } => {
                    let i = d.seances.iter().position(|s| s.id == id && s.source == "main").ok_or(Panne::de("Seules les séances ajoutées à la main se retirent ici."))?;
                    let s = d.seances.remove(i);
                    if let Some(j) = d.jours.get_mut(&s.jour()) { j.auto.remove("seances"); j.auto.remove("volume"); }
                    sport::dans_le_carnet(&d.seances, &mut d.jours);
                }
                Ordre::ObjectifGarder { objectif: mut n } => {
                    let o = d.objectifs.iter_mut().find(|o| o.id == n.id).ok_or_else(introuvable)?;
                    n.titre = propre(&n.titre, 90); n.scenario = propre(&n.scenario, 900); n.projet = propre(&n.projet, 60);
                    n.jalons.retain(|j| !j.quoi.trim().is_empty());
                    for c in &mut n.competences { c.paliers.retain(|p| !p.quoi.trim().is_empty()); }
                    n.competences.retain(|c| !c.nom.trim().is_empty() && !c.paliers.is_empty());
                    if n.titre.is_empty() || !maxxing::DOMAINES.contains(&n.domaine.as_str()) { return Err(Panne::de("Il faut un titre et un domaine.")); }
                    *o = Objectif { valide: true, cree: o.cree, reponses: o.reponses.clone(), ..n };
                }
                Ordre::ObjectifRetirer { id } => { let n = d.objectifs.len(); d.objectifs.retain(|o| o.id != id); if n == d.objectifs.len() { return Err(introuvable()); } }
                Ordre::Jalon { id, numero, fait } => d.objectifs.iter_mut().find(|o| o.id == id).and_then(|o| o.jalons.get_mut(numero)).ok_or_else(introuvable)?.fait = fait.then(auj),
                Ordre::Palier { id, numero, fait } => { let p = competence(d, id)?.paliers.get_mut(numero).ok_or_else(introuvable)?; if fait { p.fait = Some(auj()); } else { p.fait = None; p.depart = false; } }
                Ordre::Pratique { id, minutes } => {
                    if !(1..=960).contains(&minutes) { return Err(Panne::de("Entre 1 et 960 minutes.")); }
                    competence(d, id)?.pratique.push(maxxing::Pratique { jour: auj(), minutes });
                    pratique_du_jour(d);
                }
                Ordre::PratiqueRetirer { id } => { let l = &mut competence(d, id)?.pratique; if l.last().is_none_or(|p| p.jour != auj()) { return Err(Panne::de("Rien à retirer aujourd'hui.")); } l.pop(); pratique_du_jour(d); }
                Ordre::MotraOublier => { d.motra = Source::default(); }
            }
            Ok(())
        })?;
        if du_carnet { self.note_du_jour(); }
        Ok(())
    }

    /// Ce que l'application compte elle-même (tâches faites, notes écrites…). Zéro n'est pas écrit : ce n'est pas une mesure.
    pub fn compter(&self, jour: NaiveDate, l: &[(&str, f64)]) -> Result<(), Panne> {
        let change = self.lire(|d| l.iter().any(|(c, v)| d.jours.get(&jour).and_then(|j| j.auto.get(*c)).copied().unwrap_or(0.0) != *v));
        if !change { return Ok(()); }
        self.changer(|d| { let a = &mut d.jours.entry(jour).or_default().auto; for (c, v) in l { if *v > 0.0 { a.insert(c.to_string(), *v); } else { a.remove(*c); } } Ok(()) })
    }

    pub fn vue(&self, revisions: bool) -> Value {
        self.lire(|d| {
            let (recup, raisons) = carnet::recuperation(&d.jours, auj());
            let bilan = sport::bilan(&d.seances, auj());
            let secret = self.coeur.mains.secret_lire(RETOUR).is_some();
            let recents: BTreeMap<&NaiveDate, &Jour> = d.jours.range(auj() - Duration::days(120)..).collect();
            json!({ "reglages": d.reglages, "jours": recents, "semaine": carnet::rapport(&d.jours, auj(), 7), "mois": carnet::rapport(&d.jours, auj(), 30), "suivis": carnet::SUIVIS,
                "recuperation": recup, "raisons": raisons, "conseil": sport::conseil(recup, bilan.charge, revisions), "sport": bilan,
                "seances": d.seances.iter().rev().take(60).map(|s| json!({ "id": s.id, "debut": s.debut.timestamp_millis(), "nom": s.nom, "minutes": s.minutes, "volume": s.volume(), "source": s.source, "exercices": s.exercices })).collect::<Vec<_>>(),
                "retours": d.retours.iter().rev().take(10).map(|r| json!({ "t": r.t.timestamp_millis(), "texte": r.texte })).collect::<Vec<_>>(),
                "motra": { "relie": secret, "lu": d.motra.lu, "panne": d.motra.panne }, "sante": { "lu": d.sante.lu, "panne": d.sante.panne, "attend": d.sante.attend },
                "objectifs": d.objectifs, "radar": maxxing::radar(&d.objectifs), "realisations": maxxing::realisations(&d.objectifs), "domaines": maxxing::DOMAINES, "questions": maxxing::QUESTIONS })
        })
    }

    /// Le point du matin et du soir, dans une note du coffre, si Kayd l'a voulu. La note modifiée à la main n'est jamais touchée.
    fn note_du_jour(&self) {
        let Some(j) = self.lire(|d| d.reglages.note_du_jour.then(|| d.jours.get(&auj()).cloned()).flatten()) else { return };
        let (chemin, m) = (format!("Carnet/{}.md", auj()), &self.coeur.mains);
        let avant = if m.note_existe(&chemin) { match m.note_lire(&chemin) { Ok(t) => Some(t), Err(_) => return } } else { None };
        if avant.as_ref().is_some_and(|t| m.note_de_kayd(&chemin, t)) { return; }
        let _ = m.note_ecrire(&chemin, &texte_du_jour(&j), avant.as_deref().map(mains::empreinte_texte).as_deref(), mains::Origine::Agent("Carnet".into()), "le point du jour");
    }

    // ---------- Apple Santé ----------
    pub fn sante_du(&self) -> bool { self.lire(|d| !d.reglages.dossier_sante.is_empty() && d.sante.essai.is_none_or(|t| Local::now() - t > Duration::hours(1))) }
    /// Lit les fichiers nouveaux du dossier choisi. Un gros export prend une minute ou deux : à lancer dans son propre fil.
    pub fn sante_lire(&self, continuer: &dyn Fn() -> bool) -> Result<usize, Panne> {
        let (dossier, connus) = self.lire(|d| (d.reglages.dossier_sante.clone(), d.sante.fichiers.clone()));
        if dossier.is_empty() { return Err(Panne::de("Choisis d'abord le dossier d'Apple Santé.")); }
        let r = self.sante_fichiers(&PathBuf::from(dossier), connus, continuer);
        let panne = r.as_ref().err().map(|p| p.0.clone()).unwrap_or_default();
        self.changer(|d| { d.sante.essai = Some(Local::now()); d.sante.panne = panne; Ok(()) })?;
        r
    }
    fn sante_fichiers(&self, dossier: &std::path::Path, connus: BTreeMap<String, (u64, i64)>, continuer: &dyn Fn() -> bool) -> Result<usize, Panne> {
        let l = std::fs::read_dir(dossier).map_err(|_| Panne::de("Le dossier d'Apple Santé est introuvable."))?;
        let (mut n, mut attend) = (0, 0);
        for f in l.flatten().take(5000) {
            let (p, nom) = (f.path(), f.file_name().to_string_lossy().into_owned());
            if !["zip", "xml", "csv"].contains(&mains::extension(&p).as_str()) { continue; }
            let Ok(m) = std::fs::metadata(&p) else { continue };
            if !m.is_file() { continue; }
            // Pas encore descendu d'iCloud : on attend, on ne force pas.
            if mains::pas_telecharge(&m) { attend += 1; continue; }
            let marque = (m.len(), m.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map_or(0, |t| t.as_secs() as i64));
            if connus.get(&nom) == Some(&marque) { continue; }
            let (mesures, efforts) = sante::lire(&p, auj() - Duration::days(400), continuer)?;
            self.changer(|d| {
                for (j, l) in mesures { d.jours.entry(j).or_default().auto.extend(l); }
                let s = efforts.into_iter().map(|e| Seance { id: format!("sante-{}", e.debut.timestamp()), debut: e.debut.with_timezone(&Local), nom: e.nom, minutes: e.minutes.round(), exercices: vec![], source: "sante".into(), volume_dit: None }).collect();
                recevoir(d, s);
                d.sante.lu = Some(Local::now());
                d.sante.fichiers.insert(nom, marque);
                Ok(())
            })?;
            n += 1;
        }
        self.changer(|d| { d.sante.attend = attend; Ok(()) })?;
        Ok(n)
    }

    // ---------- Motra ----------
    pub async fn motra_commencer(&self) -> Result<motra::Connexion, Panne> { motra::Motra::officiel().commencer().await }
    pub async fn motra_finir(&self, c: motra::Connexion, j: &Jeton) -> Result<(), Panne> {
        let client = c.client.clone();
        let k = motra::Motra::officiel().finir(c, j).await?;
        self.garder_jetons(&k)?;
        self.changer(|d| { d.motra = Source { client, ..Source::default() }; Ok(()) })
    }
    fn garder_jetons(&self, k: &motra::Jetons) -> Result<(), Panne> {
        self.coeur.mains.secret_garder(ACCES, &k.acces).map_err(|e| Panne(e.0))?;
        if k.renouveler.is_empty() { Ok(()) } else { self.coeur.mains.secret_garder(RETOUR, &k.renouveler).map_err(|e| Panne(e.0)) }
    }
    /// Une fois par nuit ou au réveil : 20 heures au moins entre deux lectures.
    pub fn motra_du(&self) -> bool { self.lire(|d| !d.motra.client.is_empty() && d.motra.essai.is_none_or(|t| Local::now() - t > Duration::hours(20))) }
    pub fn motra_relie(&self) -> bool { self.lire(|d| !d.motra.client.is_empty()) }
    pub async fn motra_lire(&self, j: &Jeton) -> Result<usize, Panne> {
        let _un = self.motra.lock().await;
        let r = self.motra_seances(j).await;
        let panne = r.as_ref().err().map(|p| p.0.clone()).unwrap_or_default();
        self.changer(|d| {
            d.motra.essai = Some(Local::now()); d.motra.panne = panne;
            Ok(match r { Ok(l) => { d.motra.lu = d.motra.essai; Ok(recevoir(d, l)) } Err(p) => Err(p) })
        })?
    }
    async fn motra_seances(&self, j: &Jeton) -> Result<Vec<Seance>, Panne> {
        let m = motra::Motra::officiel();
        let (client, lu, livres) = self.lire(|d| (d.motra.client.clone(), d.motra.lu, d.reglages.motra_livres));
        let acces = self.coeur.mains.secret_lire(ACCES).filter(|_| !client.is_empty()).ok_or(Panne::de("Motra n'est pas relié."))?;
        // La première fois : un an. Ensuite, deux semaines : une séance corrigée après coup est reprise.
        let depuis = lu.map_or(auj() - Duration::days(365), |t| t.date_naive() - Duration::days(14));
        if let Some(l) = m.seances(&acces, depuis, livres, j).await? { return Ok(l); }
        let r = self.coeur.mains.secret_lire(RETOUR).ok_or(Panne::de("Motra demande de te reconnecter."))?;
        let k = m.renouveler(&client, &r).await?;
        self.garder_jetons(&k)?;
        m.seances(&k.acces, depuis, livres, j).await?.ok_or(Panne::de("Motra demande de te reconnecter."))
    }

    // ---------- Objectifs ----------
    pub async fn objectif_proposer(&self, domaine: &str, reponses: Vec<String>, j: &Jeton) -> Result<u64, Panne> {
        let reponses: Vec<String> = maxxing::QUESTIONS.iter().enumerate().map(|(i, _)| propre(reponses.get(i).map_or("", String::as_str), 1000)).collect();
        if reponses[0].is_empty() { return Err(Panne::de("Dis d'abord quel est ton objectif.")); }
        let texte = format!("Domaine : {domaine}\nAujourd'hui : {}\n\n{}", auj(), maxxing::QUESTIONS.iter().zip(&reponses).map(|(q, r)| format!("{q}\n{}", if r.is_empty() { "(pas de réponse)" } else { r })).collect::<Vec<_>>().join("\n\n"));
        let v = self.coeur.interroger("Coach maxxing", maxxing::CONSIGNE, &texte, &maxxing::forme(), 0.3, j).await?;
        self.changer(|d| {
            let mut n = d.numero;
            let o = maxxing::proposer(&v, domaine, reponses, || { n += 1; n })?;
            d.numero = n;
            let id = o.id;
            d.objectifs.push(o);
            Ok(id)
        })
    }
    pub async fn eclaircir(&self, texte: &str, j: &Jeton) -> Result<reflexion::Reflexion, Panne> { reflexion::eclaircir(&self.coeur, texte, j).await }
    /// Garde une pensée dans une note nouvelle. Elle est de Kayd : aucun agent ne la changera sans demander.
    pub fn garder_pensee(&self, titre: &str, depart: &str, clair: &str, critiques: &[String], liens: &[String]) -> Result<String, Panne> {
        if depart.trim().is_empty() { return Err(Panne::de("Rien à garder.")); }
        let t: String = titre.chars().filter(|c| !"\\/:*?\"<>|#[]^".contains(*c)).take(70).collect();
        let (chemin, r) = self.coeur.memoire.nouvelle(if t.trim().is_empty() { "Pensée" } else { t.trim() }, "Réflexions", &reflexion::note(depart, clair, critiques, liens), mains::Origine::Kayd);
        if r.etat == mains::Etat::Fait { Ok(chemin) } else { Err(Panne(r.message)) }
    }

    /// Le point d'un agent, écrit par du code à partir des vraies mesures.
    pub fn point_sante(&self) -> String {
        self.lire(|d| {
            let (r, raisons) = carnet::recuperation(&d.jours, auj());
            let b = sport::bilan(&d.seances, auj());
            let mut l = carnet::rapport(&d.jours, auj(), 7).phrases;
            l.extend(sport::conseil(r, b.charge, false));
            l.extend(raisons.into_iter().map(|r| format!("Aujourd'hui, {r}.")));
            l.push("Ce n'est pas un avis médical.".into());
            l.join("\n")
        })
    }
    pub fn point_objectifs(&self) -> String {
        self.lire(|d| {
            let l: Vec<String> = d.objectifs.iter().filter(|o| o.valide).map(|o| {
                let fait = o.jalons.iter().filter(|j| j.fait.is_some()).count();
                let suite = o.jalons.iter().find(|j| j.fait.is_none()).map_or("tous les jalons sont atteints".into(), |j| format!("prochain jalon : {}", j.quoi));
                format!("{} : {fait} jalon{} sur {}, {suite}.", o.titre, if fait > 1 { "s" } else { "" }, o.jalons.len())
            }).collect();
            if l.is_empty() { "Aucun objectif validé : ouvre « Maxxing » pour en créer un.".into() } else { l.join("\n") }
        })
    }
}

fn competence(d: &mut Donnees, id: u64) -> Result<&mut maxxing::Competence, Panne> { d.objectifs.iter_mut().filter(|o| o.valide).flat_map(|o| &mut o.competences).find(|c| c.id == id).ok_or(Panne::de("Compétence introuvable.")) }
fn pratique_du_jour(d: &mut Donnees) {
    let n: u32 = d.objectifs.iter().flat_map(|o| &o.competences).flat_map(|c| &c.pratique).filter(|p| p.jour == auj()).map(|p| p.minutes).sum();
    let a = &mut d.jours.entry(auj()).or_default().auto;
    if n > 0 { a.insert("pratique".into(), n as f64); } else { a.remove("pratique"); }
}
/// Des séances arrivent d'ailleurs : rangées, comptées, et un retour court pour les plus récentes.
fn recevoir(d: &mut Donnees, l: Vec<Seance>) -> usize {
    let neuves = sport::joindre(&mut d.seances, l);
    sport::dans_le_carnet(&d.seances, &mut d.jours);
    let recentes: Vec<Seance> = d.seances.iter().filter(|s| neuves.contains(&s.id) && (auj() - s.jour()).num_days() <= 3).cloned().collect();
    for s in recentes { let texte = sport::retour(&d.seances, &s); d.retours.push(Retour { t: s.debut, texte }); }
    d.retours.sort_by_key(|r| r.t);
    let trop = d.retours.len().saturating_sub(50);
    d.retours.drain(..trop);
    neuves.len()
}
fn texte_du_jour(j: &Jour) -> String {
    let mut t = String::new();
    if let Some(m) = &j.matin { t += &format!("## Matin\n\nÉnergie {}/5, humeur {}/5.{}\n", m.energie, m.humeur, if m.intention.is_empty() { String::new() } else { format!("\n{}", m.intention) }); }
    for l in &j.libre { t += &format!("\n## {}\n\n{}\n", l.t.format("%H:%M"), l.texte); }
    if let Some(s) = &j.soir {
        t += &format!("\n## Soir\n\nÉnergie {}/5, humeur {}/5.\n", s.energie, s.humeur);
        for (n, x) in [("Bien", &s.bien), ("Difficile", &s.dur), ("Demain", &s.demain)] { if !x.is_empty() { t += &format!("- {n} : {x}\n"); } }
    }
    t.trim_start().to_string()
}

#[cfg(test)]
mod tests;
