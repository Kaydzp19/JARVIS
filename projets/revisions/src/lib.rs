//! Le projet Révisions. Étanche : `coeur` ne le connaît pas, et il n'écrit que dans son dossier du coffre et son carnet.
//!
//! - `planning` : quand réviser quoi, par du code ;
//! - `reviseur` : un cours déposé devient une note de chapitre ;
//! - `seance`   : quiz, exercices et correction, refaits depuis le cours ;
//! - `pronote`  : lecture seule, par un petit programme séparé ;
//! - `sortie`   : la porte à sens unique, seulement des matières et des dates ;
//! - `prediction` : quand tombera le prochain contrôle, par du code.
//!
//! Son dossier est scellé dans la mémoire : index, documents, fiches, leçons et écriture apprise vivent dans son tiroir.
//! Tout passe par l'IA locale. Les mots privés du manifeste empêchent aussi la conversation d'envoyer un cours en ligne.

pub mod calendrier;
pub mod planning;
pub mod prediction;
pub mod pronote;
pub mod reviseur;
pub mod seance;
pub mod sortie;

use chrono::{Local, NaiveDate};
use coeur::apprendre::dans;
use coeur::documents;
use coeur::memoire::{projets::Portee, projets::Projet, Memoire};
use coeur::{Coeur, Panne, ARRETE};
use mains::{Jeton, Origine};
use planning::{Chapitre, Controle, Etat as Fait, Niveau, Notion, Seance};
use reviseur::{COURS, LIENS, MES_AJOUTS};
use sortie::Sortie;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{BTreeMap, BTreeSet};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

pub const NOM: &str = "Révisions";
const MANIFESTE: &str = include_str!("../manifeste.json");
pub const A_CLASSER: &str = "À classer";
type Suivi<'a> = &'a (dyn Fn(&str, usize, usize) + Send + Sync);

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Reglages {
    pub actif: bool,
    /// Le dossier du coffre qui contient un sous-dossier par matière.
    pub dossier: String,
    /// Minutes par jour, du lundi au dimanche.
    pub minutes: [u32; 7],
    /// Les cartes de mémorisation. Coupées par défaut.
    pub cartes: bool,
    /// Ce que Kayd veut comme exercices, matière par matière.
    pub consignes: BTreeMap<String, String>,
    /// L'interrupteur de Pronote.
    pub pronote: bool,
    /// Nom de la matière dans Pronote -> dossier du coffre, choisi par Kayd.
    pub noms: BTreeMap<String, String>,
    /// L'interrupteur de l'agenda, et l'adresse du calendrier de révisions choisi par Kayd.
    pub agenda: bool,
    pub calendrier: String,
    /// Contrôles, devoirs à rendre et cours changés y sont posés aussi : une matière et un jour.
    pub agenda_infos: bool,
}
impl Default for Reglages {
    fn default() -> Self { Reglages { actif: false, dossier: String::new(), agenda_infos: true, minutes: [60, 60, 60, 60, 60, 180, 180], cartes: false, consignes: BTreeMap::new(), pronote: false, noms: BTreeMap::new(), agenda: false, calendrier: String::new() } }
}

/// Un document lu mais pas rangé : Kayd choisit.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Doute { pub note: String, pub raison: String, pub matiere: String, pub chapitre: String }

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
struct Carnet {
    reglages: Reglages,
    chapitres: Vec<Chapitre>,
    controles: Vec<Controle>,
    seances: Vec<Seance>,
    /// Contrôles qui auront moins de 2 séances.
    courts: Vec<u64>,
    /// Notes de documents déjà transformées en chapitre.
    traites: BTreeSet<String>,
    a_classer: Vec<Doute>,
    /// Chapitre -> empreinte de son cours et de ses voisins, quand ses liens ont été cherchés.
    relies: BTreeMap<String, String>,
    /// Ceux dont la note porte des liens.
    lies: BTreeSet<String>,
    /// Les documents qui ont servi à chaque chapitre.
    sources: BTreeMap<String, Vec<String>>,
    /// Chapitres écrits ou retouchés par Kayd : jamais refaits, seulement complétés en bas. Pour toujours.
    a_kayd: BTreeSet<String>,
    /// Le contenu des dernières séances, et leur correction.
    contenus: BTreeMap<u64, (seance::Contenu, Option<seance::Correction>)>,
    pronote: Lien,
    agenda: Agenda,
    /// Empreinte d'un document -> sa matière, quand Pronote la connaît.
    indices: BTreeMap<String, String>,
}

/// Ce que JARVIS sait de Pronote. Le jeton n'est pas ici : il est dans Windows.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
struct Lien {
    appareil: String,
    /// Dernière lecture réussie, puis dernier essai (ms).
    lu: Option<i64>,
    essai: Option<i64>,
    panne: Option<String>,
    echecs: u32,
    donnees: pronote::Lu,
    /// Contenus et pièces déjà pris.
    connus: BTreeSet<String>,
    /// Contrôles retirés par Kayd : « matière|jour ».
    ignores: BTreeSet<String>,
}
/// Ce que JARVIS a écrit dans l'agenda. Les accès sont dans Windows.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
struct Agenda {
    /// Tous les calendriers du compte.
    calendriers: Vec<coeur::agenda::Calendrier>,
    poses: BTreeMap<u64, chrono::DateTime<Local>>,
    refusees: BTreeSet<u64>,
    /// Contrôles, devoirs, cours changés déjà posés, et ceux que Kayd a retirés.
    infos: BTreeMap<String, NaiveDate>,
    infos_refusees: BTreeSet<String>,
    sans_bloc: Vec<u64>,
    lu: Option<i64>,
    essai: Option<i64>,
    panne: Option<String>,
}
const ACCES_AGENDA: &str = "Agenda Apple";
const JETON: &str = "Pronote";
/// Après 3 refus de suite, JARVIS arrête d'essayer : insister pourrait bloquer le compte.
const ECHECS: u32 = 3;

pub struct Revisions { coeur: Arc<Coeur>, fichier: PathBuf, carnet: Mutex<Carnet>,
    /// Une seule conversation avec Pronote à la fois : chacune change le jeton.
    pronote: tokio::sync::Mutex<()>, agenda: tokio::sync::Mutex<()> }

/// Ce que Kayd peut demander depuis la page.
#[derive(Debug, Deserialize)]
#[serde(tag = "quoi", rename_all = "snake_case")]
pub enum Ordre {
    Regler { reglages: Reglages },
    ControleAjouter { matiere: String, titre: String, jour: NaiveDate, chapitres: Vec<String> },
    ControleRetirer { id: u64 },
    SeanceDeplacer { id: u64, jour: NaiveDate },
    SeanceAjouter { chapitre: String, jour: NaiveDate },
    SeanceFinir { id: u64, faite: bool },
    /// Quiz ou carte : Kayd dit s'il savait.
    Su { chapitre: String, notion: String, su: bool },
    Classer { note: String, matiere: String, chapitre: String },
    ControleChapitres { id: u64, chapitres: Vec<String> },
    PronoteOublier,
    AgendaOublier,
}

fn aujourd_hui() -> NaiveDate { Local::now().date_naive() }
fn meme(a: &str, b: &str) -> bool { let n = |t: &str| coeur::sensible::simplifier(t).split(|c: char| !c.is_alphanumeric()).filter(|m| !m.is_empty()).collect::<Vec<_>>().join(" "); n(a) == n(b) }
/// Un nom de fichier sans surprise.
fn propre(t: &str) -> String { t.chars().map(|c| if c.is_control() || "\\/:*?\"<>|#^[]".contains(c) { ' ' } else { c }).collect::<String>().split_whitespace().collect::<Vec<_>>().join(" ").trim_matches(['.', ' ']).chars().take(80).collect() }

impl Revisions {
    pub fn ouvrir(coeur: Arc<Coeur>) -> Self {
        let fichier = coeur.mains.dossiers().racine.join("projets").join("revisions.json");
        let r = Revisions { carnet: Mutex::new(mains::lire_json(&fichier).unwrap_or_default()), fichier, coeur, pronote: Default::default(), agenda: Default::default() };
        r.sceller();
        r.replanifier().ok();
        r
    }
    /// Le dossier des cours est un projet étanche dès qu'il est connu, même quand Révisions est en pause : son index, ses fiches et ce qui y est appris vivent à part.
    fn sceller(&self) {
        let dossier = self.lire(|c| c.reglages.dossier.clone());
        if dossier.is_empty() { self.coeur.memoire.desceller(NOM); return; }
        self.coeur.memoire.sceller(Projet { nom: NOM.into(), dossier });
        self.coeur.ranger_les_etanches();
    }
    /// Ce qui a le droit de sortir : des dates et des matières.
    pub fn sortie(&self) -> Sortie {
        if !self.actif() { return Sortie::default(); }
        let (auj, rien) = (aujourd_hui(), pronote::Lu::default());
        self.lire(|c| sortie::preparer(auj, c.controles.iter().map(|k| (k.matiere.clone(), k.jour)), if c.reglages.pronote { &c.pronote.donnees } else { &rien }, c.seances.iter().filter(|s| s.jour == auj && s.etat == Fait::Prevue).count()))
    }
    pub fn mots_prives() -> Vec<String> {
        serde_json::from_str::<Value>(MANIFESTE).ok().and_then(|v| serde_json::from_value(v["mots_prives"].clone()).ok()).unwrap_or_default()
    }
    fn lire<T>(&self, f: impl FnOnce(&Carnet) -> T) -> T { f(&self.carnet.lock().unwrap_or_else(|p| p.into_inner())) }
    /// Tout ou rien : si le disque refuse, rien ne change.
    fn changer<T>(&self, f: impl FnOnce(&mut Carnet) -> Result<T, Panne>) -> Result<T, Panne> {
        let mut g = self.carnet.lock().unwrap_or_else(|p| p.into_inner());
        let mut n = g.clone();
        let r = f(&mut n)?;
        // Pronote ne dit pas ce qui est au programme : le dernier chapitre de la matière, en attendant que Kayd le confirme.
        for k in n.controles.iter_mut().filter(|k| k.devine) { if let Some(x) = n.chapitres.iter().rev().find(|x| x.matiere == k.matiere) { k.chapitres = vec![x.chemin.clone()]; } }
        let (l, courts) = planning::planifier(aujourd_hui(), &n.reglages.minutes, 21, &n.controles, &n.chapitres, &n.seances);
        (n.seances, n.courts) = (l, courts);
        mains::ecrire_json(&self.fichier, &n).map_err(|e| Panne(e.0))?;
        *g = n;
        Ok(r)
    }
    /// Combien de séances ont été faites ce jour-là.
    /// Ses notes de cours : les plus récentes, ou celles qui parlent de ces mots.
    pub fn notes(&self, mots: &str) -> Result<Vec<Value>, Panne> {
        let Some(m) = self.coeur.memoire.scellee(NOM) else { return Ok(vec![]) };
        let mut l = m.fiches()?;
        if mots.trim().is_empty() { l.sort_by_key(|f| std::cmp::Reverse(f.modifie)); }
        else {
            let ids = m.trouver(mots)?;
            let q = coeur::sensible::simplifier(mots.trim());
            let rang = |f: &coeur::memoire::index::Fiche| if coeur::sensible::simplifier(&f.titre).contains(&q) { Some(0) } else { ids.iter().position(|i| *i == f.id).map(|p| p + 1) };
            l.retain(|f| rang(f).is_some());
            l.sort_by_key(|f| rang(f));
        }
        Ok(l.into_iter().take(300).map(|f| json!({ "chemin": f.chemin, "titre": f.titre, "modifie": f.modifie })).collect())
    }
    pub fn faites_le(&self, jour: NaiveDate) -> usize { self.lire(|c| c.seances.iter().filter(|s| s.jour == jour && s.etat == planning::Etat::Faite).count()) }
    pub fn replanifier(&self) -> Result<(), Panne> { if self.actif() { self.changer(|_| Ok(())) } else { Ok(()) } }
    pub fn actif(&self) -> bool { self.lire(|c| c.reglages.actif && !c.reglages.dossier.is_empty()) }

    pub fn seance_du_jour(&self) -> bool { self.lire(|c| c.seances.iter().any(|s| s.jour == aujourd_hui() && s.etat == planning::Etat::Prevue)) }

    /// Les matières : les sous-dossiers que Kayd a déjà.
    pub fn matieres(&self) -> Vec<String> {
        let d = self.lire(|c| c.reglages.dossier.clone());
        if d.is_empty() { return vec![]; }
        let mut l: Vec<String> = std::fs::read_dir(self.coeur.mains.coffre().join(d)).into_iter().flatten().flatten().filter(|e| e.file_type().is_ok_and(|t| t.is_dir()))
            .map(|e| e.file_name().to_string_lossy().into_owned()).filter(|n| !n.starts_with('.') && !["Documents", "Dépôt", A_CLASSER].contains(&n.as_str())).collect();
        l.sort();
        l
    }

    pub fn vue(&self) -> Value {
        let c = self.lire(Carnet::clone);
        let dossiers: BTreeSet<String> = self.coeur.mains.notes().unwrap_or_default().iter().filter_map(|f| f.chemin.split_once('/').map(|x| x.0.to_string())).collect();
        let p = &c.pronote.donnees;
        let sues: Vec<String> = c.pronote.donnees.cours.iter().filter(|x| x.controle && !x.annule && x.debut.get(..10).is_some_and(|j| j >= aujourd_hui().to_string().as_str())).map(|x| x.matiere.clone()).collect();
        let lien = json!({ "installe": mains::programmes::trouver(mains::programmes::Programme::Pronote).is_some(), "relie": c.pronote.lu.is_some() || c.pronote.essai.is_some(), "lu": c.pronote.lu, "panne": c.pronote.panne, "a_relier": c.pronote.echecs >= ECHECS,
            "cours": p.cours, "devoirs": p.devoirs, "notes": p.notes.iter().map(|n| json!({ "matiere": n.matiere, "jour": n.jour, "note": n.note, "sur": n.sur, "sujet": n.sujet, "sur_20": n.sur_20() })).collect::<Vec<_>>(),
            "previsions": prediction::prevoir(aujourd_hui(), &p.notes, &p.cours.iter().filter(|x| !x.annule).cloned().collect::<Vec<_>>(), &p.contenus, &sues), "inconnues": self.inconnues(&c) });
        let chapitres: Vec<Value> = c.chapitres.iter().map(|x| json!({ "chemin": x.chemin, "matiere": x.matiere, "titre": x.titre, "maitrise": x.maitrise(), "notions": x.notions })).collect();
        json!({ "manifeste": serde_json::from_str::<Value>(MANIFESTE).unwrap_or_default(), "reglages": c.reglages, "dossiers": dossiers, "matieres": self.matieres(), "chapitres": chapitres, "controles": c.controles, "seances": c.seances,
            "documents": documents::liste_de(&self.coeur, NOM).into_iter().rev().take(200).collect::<Vec<_>>(), "sortie": self.sortie(), "pronote": lien, "agenda": { "relie": !c.agenda.calendriers.is_empty(), "calendriers": c.agenda.calendriers, "heures": c.agenda.poses, "sans_bloc": c.agenda.sans_bloc, "lu": c.agenda.lu, "panne": c.agenda.panne }, "courts": c.courts, "contenus": c.contenus, "a_classer": c.a_classer, "a_traiter": self.a_traiter().len(), "jour": aujourd_hui() })
    }

    pub fn ordre(&self, o: Ordre) -> Result<(), Panne> {
        let chapitre = |c: &Carnet, x: &str| c.chapitres.iter().any(|y| y.chemin == x).then_some(()).ok_or(Panne::de("Ce chapitre n'existe plus."));
        match o {
            Ordre::Regler { mut reglages } => {
                reglages.dossier = reglages.dossier.trim().trim_matches('/').into();
                for m in &mut reglages.minutes { *m = (*m).min(480); }
                if reglages.actif {
                    if reglages.dossier.is_empty() || !self.coeur.mains.coffre().join(&reglages.dossier).is_dir() { return Err(Panne::de("Choisis d'abord le dossier de tes matières.")); }
                    // Le dossier devient un projet scellé.
                    let mut l = self.coeur.memoire.projets();
                    l.retain(|p| p.nom != NOM && !meme(&p.dossier, &reglages.dossier));
                    l.push(Projet { nom: NOM.into(), dossier: reglages.dossier.clone() });
                    self.coeur.memoire.regler_projets(l)?;
                    // Kayd l'a accepté en l'activant : le Réviseur complète ses notes de cours, avec une sauvegarde à chaque fois.
                    self.coeur.mains.ecriture_libre("Réviseur", vec![reglages.dossier.clone()]).map_err(|e| Panne(e.0))?;
                    std::fs::create_dir_all(self.coeur.mains.coffre().join(&reglages.dossier).join("Dépôt")).map_err(|_| Panne::de("Dossier de dépôt impossible à créer."))?;
                } else { self.coeur.mains.ecriture_libre("Réviseur", vec![]).map_err(|e| Panne(e.0))?; }
                self.changer(|c| { c.reglages = reglages; Ok(()) })?;
                self.sceller();
                self.coeur.memoire.actualiser().map(|_| ())
            }
            Ordre::ControleAjouter { matiere, titre, jour, chapitres } => self.changer(|c| {
                if jour <= aujourd_hui() { return Err(Panne::de("Choisis une date à venir.")); }
                if chapitres.is_empty() { return Err(Panne::de("Choisis au moins un chapitre.")); }
                for x in &chapitres { chapitre(c, x)?; }
                let id = c.controles.iter().map(|x| x.id).max().unwrap_or(0) + 1;
                c.controles.push(Controle { id, matiere, titre: titre.trim().chars().take(100).collect(), jour, chapitres, pronote: false, devine: false });
                Ok(())
            }),
            Ordre::ControleRetirer { id } => self.changer(|c| {
                if let Some(k) = c.controles.iter().find(|x| x.id == id && x.pronote) { let k = format!("{}|{}", k.matiere, k.jour); c.pronote.ignores.insert(k); }
                c.controles.retain(|x| x.id != id);
                c.seances.retain(|s| s.controle != Some(id) || s.etat != Fait::Prevue || s.fixe);
                Ok(())
            }),
            Ordre::ControleChapitres { id, chapitres } => self.changer(|c| {
                if chapitres.is_empty() { return Err(Panne::de("Choisis au moins un chapitre.")); }
                for x in &chapitres { chapitre(c, x)?; }
                let k = c.controles.iter_mut().find(|k| k.id == id).ok_or(Panne::de("Ce contrôle n'existe plus."))?;
                (k.chapitres, k.devine) = (chapitres, false);
                c.seances.retain(|s| s.controle != Some(id) || s.etat != Fait::Prevue || s.fixe);
                Ok(())
            }),
            Ordre::AgendaOublier => {
                self.coeur.mains.secret_oublier(ACCES_AGENDA).map_err(|e| Panne(e.0))?;
                self.changer(|c| { c.agenda = Agenda::default(); c.reglages.agenda = false; c.reglages.calendrier.clear(); Ok(()) })
            }
            Ordre::PronoteOublier => {
                self.coeur.mains.secret_oublier(JETON).map_err(|e| Panne(e.0))?;
                self.changer(|c| { c.pronote = Lien::default(); c.reglages.pronote = false; c.controles.retain(|k| !k.pronote); Ok(()) })
            }
            Ordre::SeanceDeplacer { id, jour } => self.changer(|c| {
                if jour < aujourd_hui() { return Err(Panne::de("Ce jour est passé.")); }
                let s = c.seances.iter_mut().find(|s| s.id == id && s.etat == Fait::Prevue).ok_or(Panne::de("Cette séance n'est plus prévue."))?;
                (s.jour, s.fixe) = (jour, true);
                Ok(())
            }),
            Ordre::SeanceAjouter { chapitre: x, jour } => self.changer(|c| {
                chapitre(c, &x)?;
                if jour < aujourd_hui() { return Err(Panne::de("Ce jour est passé.")); }
                let id = c.seances.iter().map(|s| s.id).max().unwrap_or(0) + 1;
                c.seances.push(Seance { id, jour, chapitre: x, controle: None, fixe: true, ouverte: false, etat: Fait::Prevue, note: None, confiance: None });
                Ok(())
            }),
            Ordre::SeanceFinir { id, faite } => self.changer(|c| {
                let s = c.seances.iter_mut().find(|s| s.id == id).ok_or(Panne::de("Cette séance n'existe plus."))?;
                s.etat = if faite { Fait::Faite } else { Fait::PasFaite };
                if faite { s.jour = s.jour.min(aujourd_hui()); }
                Ok(())
            }),
            Ordre::Su { chapitre: x, notion, su } => self.changer(|c| { chapitre(c, &x)?; noter(c, &x, &notion, if su { Niveau::Acquis } else { Niveau::PasAcquis }); Ok(()) }),
            Ordre::Classer { note, matiere, chapitre } => {
                if !self.matieres().contains(&matiere) || propre(&chapitre).is_empty() { return Err(Panne::de("Choisis une matière et un titre de chapitre.")); }
                self.changer(|c| { let d = c.a_classer.iter_mut().find(|d| d.note == note).ok_or(Panne::de("Déjà classé."))?; (d.matiere, d.chapitre, d.raison) = (matiere, propre(&chapitre), String::new()); Ok(()) })
            }
        }
    }

    // ---------- Pronote ----------

    /// Le dossier d'une matière de Pronote : le choix de Kayd, sinon le même nom, sinon rien.
    fn dossier_de(&self, c: &Carnet, matieres: &[String], nom: &str) -> Option<String> {
        if let Some(d) = c.reglages.noms.get(nom) { return matieres.contains(d).then(|| d.clone()); }
        matieres.iter().find(|m| meme(m, nom)).cloned()
    }
    fn inconnues(&self, c: &Carnet) -> Vec<String> {
        let m = self.matieres();
        let d = &c.pronote.donnees;
        d.cours.iter().map(|x| &x.matiere).chain(d.notes.iter().map(|x| &x.matiere)).collect::<BTreeSet<_>>().into_iter().filter(|n| self.dossier_de(c, &m, n).is_none()).cloned().collect()
    }
    fn lecteur(&self) -> Result<std::process::Command, Panne> { mains::programmes::commande(mains::programmes::Programme::Pronote, &[]).ok_or(Panne::de("Le lecteur de Pronote n'est pas installé avec ce JARVIS.")) }
    fn garder_jeton(&self, t: &str) -> Result<(), Panne> { self.coeur.mains.secret_garder(JETON, t).map_err(|e| Panne(e.0)) }

    /// Relie Pronote avec la capture du QR code et son code à 4 chiffres. Une seule fois.
    pub async fn pronote_lier(&self, image: &[u8], pin: &str, jeton: &Jeton) -> Result<(), Panne> {
        if !self.actif() { return Err(Panne::de("Active d'abord le projet Révisions.")); }
        if pin.len() != 4 || !pin.bytes().all(|b| b.is_ascii_digit()) { return Err(Panne::de("Le code a 4 chiffres : celui que tu as choisi sur Pronote.")); }
        let qr = pronote::qr(image)?;
        let _seul = self.pronote.lock().await;
        // Un numéro au hasard pour cet appareil, comme le demande Pronote. Rien ne l'attache à Kayd.
        let appareil = uuid::Uuid::new_v4().to_string();
        pronote::demander(self.lecteur()?, &json!({ "action": "lier", "qr": qr, "pin": pin, "appareil": appareil }), jeton, &|t| self.garder_jeton(t)).await?;
        self.changer(|c| { c.pronote = Lien { appareil, essai: Some(0), ignores: std::mem::take(&mut c.pronote.ignores), connus: std::mem::take(&mut c.pronote.connus), ..Default::default() }; c.reglages.pronote = true; Ok(()) })
    }
    /// Faut-il relire ? Toutes les 3 heures ; avant une séance, si la lecture a plus de 10 minutes.
    pub fn pronote_du(&self, avant_seance: bool) -> bool {
        let t = Local::now().timestamp_millis();
        self.actif() && self.lire(|c| c.reglages.pronote && c.pronote.echecs < ECHECS && c.pronote.essai.is_some_and(|e| t - e > if avant_seance { 600_000 } else { 3 * 3_600_000 }))
    }
    /// Au moins une lecture a réussi : la suivante peut apporter du nouveau.
    pub fn pronote_deja_lu(&self) -> bool { self.lire(|c| c.pronote.lu.is_some()) }
    pub async fn pronote_lire(&self, jeton: &Jeton) -> Result<(), Panne> {
        let programme = self.lecteur()?;
        self.pronote_lire_avec(programme, jeton).await
    }
    async fn pronote_lire_avec(&self, programme: std::process::Command, jeton: &Jeton) -> Result<(), Panne> {
        if !self.lire(|c| c.reglages.pronote) || !self.actif() { return Err(Panne::de("Pronote est coupé.")); }
        let _seul = self.pronote.lock().await;
        let ids: Value = self.coeur.mains.secret_lire(JETON).and_then(|t| serde_json::from_str(&t).ok()).ok_or(Panne::de("Relie d'abord Pronote avec un QR code."))?;
        let pieces = self.coeur.mains.dossiers().racine.join("pronote");
        std::fs::create_dir_all(&pieces).map_err(|_| Panne::de("Dossier des pièces jointes impossible à créer."))?;
        // La première fois : 60 jours en arrière. Ensuite, une semaine suffit, avec de la marge si le PC est resté éteint.
        let (connus, lu) = self.lire(|c| (c.pronote.connus.clone(), c.pronote.lu));
        let absent = lu.map_or(60, |l| ((Local::now().timestamp_millis() - l) / 86_400_000).clamp(0, 53) as u64 + 7);
        let demande = json!({ "action": "lire", "identifiants": ids, "depuis": aujourd_hui() - chrono::Days::new(absent), "jusqua": aujourd_hui() + chrono::Days::new(21), "pieces": pieces, "connues": connus });
        self.changer(|c| { c.pronote.essai = Some(Local::now().timestamp_millis()); Ok(()) })?;
        match pronote::demander(programme, &demande, jeton, &|t| self.garder_jeton(t)).await {
            Ok(Some(l)) => self.integrer(l, &pieces),
            Err(p) if p.0 == ARRETE => Err(p),
            r => {
                let p = r.err().unwrap_or(Panne::de("Pronote n'a rien rendu."));
                self.changer(|c| { if p.0.contains("refusé") { c.pronote.echecs += 1; } c.pronote.panne = Some(p.0.clone()); Ok(()) })?;
                Err(p)
            }
        }
    }
    /// Range ce que Pronote a rendu : les cours vont au dépôt, les contrôles au planning.
    fn integrer(&self, mut l: pronote::Lu, pieces: &std::path::Path) -> Result<(), Panne> {
        let (matieres, connu) = (self.matieres(), self.lire(Carnet::clone));
        let pris = std::cell::RefCell::new(Vec::new());
        let mut indices = Vec::new();
        let mut deposer = |f: &std::path::Path, cle: &str, matiere: &str| {
            match documents::recevoir(&self.coeur, f, Some(NOM.into())) {
                Ok(r) => { if let Some(d) = self.dossier_de(&connu, &matieres, matiere) { indices.push((r.empreinte, d)); } pris.borrow_mut().push(cle.to_string()); }
                Err(p) if p.0.starts_with("Déjà reçu") || p.0.contains("type de fichier") => pris.borrow_mut().push(cle.to_string()),
                Err(_) => {} // repris à la prochaine lecture
            }
            let _ = std::fs::remove_file(f); // notre copie de passage ; l'original est gardé avec les documents
        };
        for p in &l.pieces {
            // Le nom rendu par le petit programme doit être une simple empreinte.
            let Some((e, ext)) = p.fichier.split_once('.') else { continue };
            if e != p.cle || !e.bytes().all(|b| b.is_ascii_hexdigit()) || !ext.bytes().all(|b| b.is_ascii_alphanumeric()) { continue; }
            let nom = propre(p.nom.rsplit_once('.').map_or(&p.nom, |x| x.0));
            let f = pieces.join(format!("{} {}.{ext}", if nom.is_empty() { "Pièce jointe" } else { &nom }, p.jour));
            if std::fs::rename(pieces.join(&p.fichier), &f).is_ok() { deposer(&f, &p.cle, &p.matiere); }
        }
        for k in &l.contenus {
            // Une ligne (« suite du cours ») n'est pas un cours.
            if k.texte.split_whitespace().count() < 30 { pris.borrow_mut().push(k.cle.clone()); continue; }
            let nom = propre(if k.titre.is_empty() { &k.matiere } else { &k.titre });
            let f = pieces.join(format!("{nom} {}.txt", k.jour));
            if std::fs::write(&f, format!("{}\n\n{}", k.titre, k.texte)).is_ok() { deposer(&f, &k.cle, &k.matiere); }
        }
        self.changer(|c| {
            let auj = aujourd_hui().to_string();
            c.pronote.connus.extend(pris.into_inner());
            c.indices.extend(indices);
            // Une partie que Pronote n'a pas rendue n'est pas « vide » : on garde l'ancienne.
            let a = &c.pronote.donnees;
            if l.manque.iter().any(|m| m == "cours") { l.cours = a.cours.clone(); }
            if l.manque.iter().any(|m| m == "devoirs") { l.devoirs = a.devoirs.clone(); }
            if l.manque.iter().any(|m| m == "notes") { l.notes = a.notes.clone(); }
            // Les contenus récents servent aux prévisions ; les plus vieux ne sont pas gardés ici.
            (l.informations, l.messages) = (l.informations.or(a.informations), l.messages.or(a.messages));
            let limite = (aujourd_hui() - chrono::Days::new(14)).to_string();
            let mut k: Vec<pronote::Contenu> = c.pronote.donnees.contenus.drain(..).chain(l.contenus.drain(..)).filter(|k| k.jour >= limite).collect();
            k.sort_by(|a, b| a.cle.cmp(&b.cle)); k.dedup_by(|a, b| a.cle == b.cle);
            l.contenus = k; l.pieces.clear();
            let mut vus = BTreeSet::new();
            for x in l.cours.iter().filter(|x| x.controle && !x.annule) {
                let (Some(j), Some(d)) = (x.debut.get(..10), self.dossier_de(c, &matieres, &x.matiere)) else { continue };
                let (cle, Ok(jour)) = (format!("{d}|{j}"), j.parse::<NaiveDate>()) else { continue };
                if j <= auj.as_str() || c.pronote.ignores.contains(&cle) { continue; }
                vus.insert(cle);
                if !c.controles.iter().any(|k| k.matiere == d && k.jour == jour) {
                    let id = c.controles.iter().map(|x| x.id).max().unwrap_or(0) + 1;
                    c.controles.push(Controle { id, matiere: d, titre: String::new(), jour, chapitres: vec![], pronote: true, devine: true });
                }
            }
            // Annulé ou déplacé dans Pronote : il s'en va d'ici aussi.
            c.controles.retain(|k| !k.pronote || k.jour <= aujourd_hui() || vus.contains(&format!("{}|{}", k.matiere, k.jour)));
            let manque = std::mem::take(&mut l.manque);
            c.pronote.donnees = l;
            (c.pronote.lu, c.pronote.panne, c.pronote.echecs) = (Some(Local::now().timestamp_millis()), (!manque.is_empty()).then(|| format!("Pronote n'a pas tout donné : {}.", manque.join(", "))), 0);
            Ok(())
        })
    }

    // ---------- L'agenda Apple ----------

    fn acces_agenda(&self) -> Result<coeur::agenda::Agenda, Panne> {
        let v: Value = self.coeur.mains.secret_lire(ACCES_AGENDA).and_then(|t| serde_json::from_str(&t).ok()).ok_or(Panne::de("Relie d'abord l'agenda."))?;
        let p = |k: &str| v[k].as_str().unwrap_or("").to_string();
        #[cfg(test)]
        if let Some(a) = v["adresse"].as_str() { return coeur::agenda::Agenda::a_l_adresse(a, &p("identifiant"), &p("mot_de_passe")); }
        coeur::agenda::Agenda::icloud(&p("identifiant"), &p("mot_de_passe"))
    }
    /// L'identifiant Apple et un mot de passe d'application : essayés, puis rangés dans Windows. Seulement s'ils marchent.
    pub async fn agenda_lier(&self, identifiant: &str, mot_de_passe: &str) -> Result<(), Panne> {
        let l = coeur::agenda::Agenda::icloud(identifiant, mot_de_passe)?.calendriers().await?;
        self.coeur.mains.secret_garder(ACCES_AGENDA, &json!({ "identifiant": identifiant.trim(), "mot_de_passe": mot_de_passe.trim() }).to_string()).map_err(|e| Panne(e.0))?;
        self.changer(|c| { c.agenda = Agenda { calendriers: l, ..Default::default() }; Ok(()) })
    }
    /// Un essai sans rien écrire. Rend le nombre de calendriers vus.
    pub async fn agenda_essayer(&self) -> Result<usize, Panne> { Ok(self.acces_agenda()?.calendriers().await?.len()) }
    pub fn agenda_du(&self) -> bool {
        let t = Local::now().timestamp_millis();
        self.actif() && self.lire(|c| c.reglages.agenda && !c.reglages.calendrier.is_empty() && c.agenda.essai.is_none_or(|e| t - e > 15 * 60_000))
    }
    /// Met l'agenda et le planning d'accord. Les gestes de Kayd d'abord, puis les séances dans ses blocs.
    pub async fn agenda_accorder(&self, jeton: &Jeton) -> Result<(), Panne> {
        let _seul = self.agenda.lock().await;
        let r = self.accorder(jeton).await;
        let t = Local::now().timestamp_millis();
        self.changer(|c| { c.agenda.essai = Some(t); match &r { Ok(()) => (c.agenda.lu, c.agenda.panne) = (Some(t), None), Err(p) if p.0 != ARRETE => c.agenda.panne = Some(p.0.clone()), _ => {} } Ok(()) })?;
        r
    }
    async fn accorder(&self, jeton: &Jeton) -> Result<(), Panne> {
        let (cal, tous) = self.lire(|c| (c.reglages.calendrier.clone(), c.agenda.calendriers.clone()));
        if !self.actif() || !self.lire(|c| c.reglages.agenda) || !tous.iter().any(|x| x.adresse == cal && x.ecriture) { return Err(Panne::de("Choisis d'abord ton calendrier de révisions.")); }
        let a = self.acces_agenda()?;
        let (t, de) = (Local::now(), Local::now() - chrono::Duration::hours(12));
        let fin = t + chrono::Duration::days(22);
        let (mut notre, mut ailleurs) = (vec![], vec![]);
        for x in &tous {
            jeton.verifier().map_err(|_| Panne::de(ARRETE))?;
            let l = a.rendez_vous(&x.adresse, de, fin).await?;
            if x.adresse == cal { notre = l } else { ailleurs.extend(l) }
        }
        let lue = |c: &Carnet| calendrier::comparer(t, &c.seances, &c.agenda.poses, &c.agenda.refusees, &notre, &ailleurs);
        // D'abord ce que Kayd a fait dans l'agenda : le planning s'y plie, et peut bouger autour.
        let d = self.lire(&lue);
        if !d.deplacees.is_empty() || !d.refusees.is_empty() {
            self.changer(|c| {
                for (id, quand) in &d.deplacees {
                    c.agenda.poses.insert(*id, *quand);
                    if let Some(s) = c.seances.iter_mut().find(|s| s.id == *id) { if s.jour != quand.date_naive() { (s.jour, s.fixe) = (quand.date_naive(), true); } }
                }
                for id in &d.refusees { c.agenda.poses.remove(id); c.agenda.refusees.insert(*id); }
                Ok(())
            })?;
        }
        let d = self.lire(&lue);
        for x in &d.retirer { jeton.verifier().map_err(|_| Panne::de(ARRETE))?; a.retirer(x).await?; }
        self.changer(|c| {
            // Ce qui vient d'être retiré par JARVIS n'est pas un refus de Kayd.
            let retires: Vec<String> = d.retirer.iter().map(|x| x.uid.clone()).collect();
            c.agenda.poses.retain(|id, _| !retires.iter().any(|u| u.starts_with(&format!("jarvis-{}{id}-", calendrier::CLE))));
            c.agenda.sans_bloc = d.sans_bloc.clone();
            Ok(())
        })?;
        // Les contrôles, les devoirs et les cours changés : une matière et un jour, si Kayd ne l'a pas coupé.
        let voulues = if self.lire(|c| c.reglages.agenda_infos) { self.sortie().infos } else { vec![] };
        let i = self.lire(|c| sortie::accorder(t.date_naive(), &voulues, &c.agenda.infos, &c.agenda.infos_refusees, &notre));
        for x in &i.retirer { jeton.verifier().map_err(|_| Panne::de(ARRETE))?; a.retirer(x).await?; }
        self.changer(|c| {
            let retires: Vec<&str> = i.retirer.iter().filter_map(|x| x.uid.strip_prefix("jarvis-")?.rsplit_once('-').map(|x| x.0)).collect();
            c.agenda.infos.retain(|k, j| !retires.contains(&k.as_str()) && !i.refusees.contains(k) && *j >= t.date_naive());
            c.agenda.infos_refusees.extend(i.refusees.iter().cloned());
            Ok(())
        })?;
        for x in &i.poser {
            jeton.verifier().map_err(|_| Panne::de(ARRETE))?;
            a.poser_jour(&cal, &format!("{}-{}", x.cle(), t.timestamp()), &x.titre(), x.jour).await?;
            self.changer(|c| { c.agenda.infos.insert(x.cle(), x.jour); Ok(()) })?;
        }
        for (id, quand) in &d.poser {
            jeton.verifier().map_err(|_| Panne::de(ARRETE))?;
            // Un nom neuf à chaque fois : un événement effacé garde parfois sa place chez Apple.
            a.poser(&cal, &format!("{}{id}-{}", calendrier::CLE, t.timestamp()), calendrier::TITRE, *quand, *quand + chrono::Duration::minutes(planning::SEANCE as i64)).await?;
            self.changer(|c| { c.agenda.poses.insert(*id, *quand); Ok(()) })?;
        }
        if !d.poser.is_empty() || !d.retirer.is_empty() { self.coeur.mains.journal.ecrire(mains::Evenement::Note { quoi: format!("agenda de révisions : {} séances placées, {} retirées", d.poser.len(), d.retirer.len()) }); }
        Ok(())
    }

    /// Les documents du projet qui attendent le Réviseur : (note, matière et chapitre déjà choisis par Kayd).
    fn a_traiter(&self) -> Vec<(String, Option<(String, String)>)> {
        if !self.actif() { return vec![]; }
        let recus = documents::liste(&self.coeur);
        self.lire(|c| {
            let choisis = c.a_classer.iter().filter(|d| d.raison.is_empty()).map(|d| (d.note.clone(), Some((d.matiere.clone(), d.chapitre.clone()))));
            choisis.chain(recus.iter().filter(|r| r.etat == "fini" && r.projet.as_deref() == Some(NOM)).filter_map(|r| r.note.clone()).filter(|n| !c.traites.contains(n) && !c.a_classer.iter().any(|d| d.note == *n)).map(|n| (n, None))).collect()
        })
    }

    /// Transforme en chapitres tout ce qui attend. Rend le nombre de documents rangés.
    pub async fn traiter(&self, jeton: &Jeton, continuer: &(dyn Fn() -> bool + Send + Sync), suivi: Suivi<'_>) -> Result<usize, Panne> { dans(NOM, async move {
        let mut n = 0;
        for (doc, choix) in self.a_traiter() {
            if !continuer() { break; }
            match self.un_document(&doc, choix, jeton, suivi).await {
                Ok(true) => n += 1,
                Ok(false) => {}
                Err(p) if p.0 == ARRETE => return Err(p),
                Err(p) => self.douter(&doc, "", "", &p.0)?,
            }
        }
        Ok(n)
    }).await }
    fn douter(&self, note: &str, matiere: &str, chapitre: &str, raison: &str) -> Result<(), Panne> {
        self.changer(|c| { c.a_classer.retain(|d| d.note != note); c.a_classer.push(Doute { note: note.into(), raison: raison.into(), matiere: matiere.into(), chapitre: chapitre.into() }); Ok(()) })
    }

    async fn un_document(&self, doc: &str, choix: Option<(String, String)>, jeton: &Jeton, suivi: Suivi<'_>) -> Result<bool, Panne> {
        let m = &self.coeur.mains;
        let texte = m.note_lire(doc).map_err(|e| Panne(e.0))?;
        let (propre_, transcription) = decouper(&texte);
        let sur = reviseur::confiance(transcription);
        let valide = choix.is_some();
        suivi("Classement", 0, 1);
        let (matiere, titre) = match choix {
            Some(x) => x,
            None => {
                let (matiere, titre, accord) = self.classer(propre_, self.indice(doc), jeton).await?;
                if !accord { self.douter(doc, &matiere, &titre, "Matière incertaine.")?; return Ok(false); }
                if !reviseur::assez_sur(sur) { self.douter(doc, &matiere, &titre, &format!("Lecture peu sûre : {:.0} % en moyenne, {:.0} % au plus bas. Corrige les ⚠, puis valide.", sur.0 * 100.0, sur.1 * 100.0))?; return Ok(false); }
                (matiere, titre)
            }
        };
        let dossier = self.lire(|c| c.reglages.dossier.clone());
        // Un chapitre au même nom existe : on le complète, jamais de doublon.
        let connu = self.lire(|c| c.chapitres.iter().find(|x| x.matiere == matiere && meme(&x.titre, &titre)).map(|x| x.chemin.clone()))
            .or_else(|| self.coeur.memoire.scellee(NOM)?.fiches().ok()?.into_iter().find(|f| f.chemin.starts_with(&format!("{dossier}/{matiere}/")) && meme(&f.titre, &titre)).map(|f| f.chemin));
        let chemin = connu.unwrap_or_else(|| self.coeur.memoire.chemin_libre(&format!("{dossier}/{matiere}"), &titre));
        let actuelle = if m.note_existe(&chemin) { Some(m.note_lire(&chemin).map_err(|e| Panne(e.0))?) } else { None };
        let mut sources = self.lire(|c| c.sources.get(&chemin).cloned().unwrap_or_default());
        if !sources.contains(&doc.to_string()) { sources.push(doc.into()); }
        // Kayd a retouché cette note (ou l'a écrite) : on ajoute en bas, on ne refait rien.
        let a_kayd = self.lire(|c| c.a_kayd.contains(&chemin)) || actuelle.as_deref().is_some_and(|t| m.note_de_kayd(&chemin, t));
        let nouveau = if a_kayd {
            let t = actuelle.as_deref().unwrap_or("");
            if documents::couverture(propre_, t).0 >= 90 { None } else { Some(format!("{}\n\n## Ajouté par le Réviseur le {}\n\nSource : [[{}]]\n\n{}\n", t.trim_end(), aujourd_hui().format("%d/%m/%Y"), Memoire::nom_de(doc), propre_.trim())) }
        } else {
            // Le cours complet : chaque document à la suite, sans répéter ce qui y est déjà.
            let mut cours = String::new();
            for s in &sources {
                let Ok(t) = m.note_lire(s) else { continue };
                let t = decouper(&t).0.trim().to_string();
                if !cours.is_empty() && documents::couverture(&t, &cours).0 >= 95 && documents::couverture(&t, &cours).1.is_empty() { continue; }
                cours += &t; cours += "\n\n";
            }
            let tire = reviseur::tirer(&self.coeur, &cours, jeton, suivi).await?;
            let controle = format!("- Lecture : {:.0} % sûre en moyenne, {:.0} % au plus bas{}\n- Écarté car absent du cours : {}\n", sur.0 * 100.0, sur.1 * 100.0, if valide { ", validée par toi" } else { "" }, tire.refuses);
            let noms: Vec<String> = sources.iter().map(|s| Memoire::nom_de(s).to_string()).collect();
            Some(reviseur::note(&titre, &matiere, &cours, &tire, &noms, actuelle.as_deref().map_or("", |t| reviseur::partie(t, MES_AJOUTS)), &controle))
        };
        if let Some(t) = &nouveau {
            let r = m.note_ecrire(&chemin, t, actuelle.as_deref().map(mains::empreinte_texte).as_deref(), Origine::Agent("Réviseur".into()), "Cours déposé");
            if !matches!(r.etat, mains::Etat::Fait | mains::Etat::EnAttente) { return Err(Panne(r.message)); }
            self.coeur.memoire.actualiser()?;
        }
        let notions: Vec<String> = nouveau.as_deref().map(notions_de).unwrap_or_default();
        let chapitre = chemin.clone();
        self.changer(|c| {
            if !c.chapitres.iter().any(|x| x.chemin == chemin) { c.chapitres.push(Chapitre { chemin: chemin.clone(), matiere, titre, notions: vec![] }); }
            let x = c.chapitres.iter_mut().find(|x| x.chemin == chemin).expect("juste ajouté");
            for n in notions { if !x.notions.iter().any(|y| meme(&y.nom, &n)) { x.notions.push(Notion::neuve(&n)); } }
            if a_kayd { c.a_kayd.insert(chemin.clone()); }
            c.sources.insert(chemin, sources);
            c.a_classer.retain(|d| d.note != doc);
            c.traites.insert(doc.into());
            Ok(())
        })?;
        // La fiche faite par l'analyseur devient celle du cours : elle mène au chapitre.
        if let Some(r) = documents::liste(&self.coeur).into_iter().find(|r| r.note.as_deref() == Some(doc)) { coeur::analyse::rattacher(&self.coeur, &r.empreinte, "cours", &chapitre); }
        Ok(true)
    }

    /// Cherche les liens entre chapitres, pour ceux dont le cours ou les voisins ont changé.
    pub async fn relier(&self, jeton: &Jeton, continuer: &(dyn Fn() -> bool + Send + Sync), suivi: Suivi<'_>) -> Result<usize, Panne> { dans(NOM, async move {
        let m = &self.coeur.mains;
        let l: Vec<(String, String, String)> = self.lire(|c| c.chapitres.iter().map(|x| (x.chemin.clone(), x.titre.clone())).collect::<Vec<_>>()).into_iter().filter_map(|(ch, t)| {
            let n = m.note_lire(&ch).ok()?;
            let p = reviseur::partie(&n, COURS);
            let cours = if p.is_empty() { n.clone() } else { p.to_string() };
            Some((ch, t, cours))
        }).collect();
        let mots: Vec<_> = l.iter().map(|x| (x.0.clone(), reviseur::mots(&x.2))).collect();
        let mut n = 0;
        for (i, (ch, titre, cours)) in l.iter().enumerate() {
            if !continuer() { break; }
            // Une note de Kayd n'est pas touchée.
            let avant = m.note_lire(ch).map_err(|e| Panne(e.0))?;
            if self.lire(|c| c.a_kayd.contains(ch)) || m.note_de_kayd(ch, &avant) { continue; }
            let proches: Vec<&(String, String, String)> = reviseur::voisins(ch, &mots, 6).iter().filter_map(|v| l.iter().find(|x| x.0 == *v)).collect();
            let marque = mains::empreinte_texte(&format!("{cours}|{}", proches.iter().map(|x| x.0.as_str()).collect::<Vec<_>>().join("|")));
            if proches.is_empty() || self.lire(|c| c.relies.get(ch) == Some(&marque)) && avant.contains(LIENS) == self.lire(|c| c.lies.contains(ch)) { continue; }
            suivi("Liens entre chapitres", i, l.len());
            let r = reviseur::relier(&self.coeur, titre, cours, &proches.iter().map(|x| (Memoire::nom_de(&x.0).to_string(), x.2.clone())).collect::<Vec<_>>(), jeton).await?;
            let apres = reviseur::avec_liens(&avant, &r);
            if apres != avant {
                let e = m.note_ecrire(ch, &apres, Some(&mains::empreinte_texte(&avant)), Origine::Agent("Réviseur".into()), "Liens entre chapitres");
                if !matches!(e.etat, mains::Etat::Fait | mains::Etat::EnAttente) { return Err(Panne(e.message)); }
                n += r.len();
            }
            self.changer(|c| { c.relies.insert(ch.clone(), marque); if r.is_empty() { c.lies.remove(ch); } else { c.lies.insert(ch.clone()); } Ok(()) })?;
        }
        if n > 0 { self.coeur.memoire.actualiser()?; }
        Ok(n)
    }).await }

    fn indice(&self, doc: &str) -> Option<String> {
        let e = documents::liste(&self.coeur).into_iter().find(|r| r.note.as_deref() == Some(doc))?.empreinte;
        self.lire(|c| c.indices.get(&e).cloned())
    }
    /// Trois avis séparés de l'IA locale. S'ils ne sont pas d'accord sur la matière, c'est à Kayd de trancher.
    async fn classer(&self, cours: &str, indice: Option<String>, jeton: &Jeton) -> Result<(String, String, bool), Panne> {
        // Venu de Pronote : la matière est sûre, il ne reste qu'à trouver le chapitre.
        let matieres = indice.map_or_else(|| self.matieres(), |m| vec![m]);
        if matieres.is_empty() { return Err(Panne::de("Aucun dossier de matière. Crée un dossier par matière dans ton coffre.")); }
        let connus = self.lire(|c| c.chapitres.iter().map(|x| format!("{} ({})", x.titre, x.matiere)).collect::<Vec<_>>());
        let debut: String = cours.chars().take(3000).collect();
        let forme = coeur::nuit::schema(&[("sujet", json!({ "type": "string" })), ("matiere", json!({ "type": "string", "enum": matieres.iter().map(String::as_str).chain(["aucune"]).collect::<Vec<_>>() })), ("chapitre", json!({ "type": "string" }))]);
        let mut avis: Vec<(String, String)> = Vec::new();
        for t in [0.0, 0.5, 0.8] {
            match self.coeur.interroger("Réviseur", "Tu ranges un cours. « sujet » : de quoi il parle. « matiere » : la matière de la liste qui correspond, ou « aucune ». « chapitre » : son titre, 6 mots au plus ; si c'est la suite d'un chapitre connu, recopie son titre exact.",
                &format!("Matières : {}\nChapitres connus : {}\n\nCours :\n{debut}", matieres.join(", "), if connus.is_empty() { "aucun".into() } else { connus.join(" ; ") }), &forme, t, jeton).await {
                Ok(v) => { let p = |k: &str| v[k].as_str().unwrap_or("").trim().to_string(); avis.push((p("matiere"), propre(&p("chapitre")))); }
                Err(p) if p.0 == ARRETE => return Err(p),
                Err(_) => {}
            }
        }
        let Some((m, t)) = avis.first().cloned() else { return Err(Panne::de("L'IA locale n'a pas su classer ce cours.")) };
        let accord = avis.len() == 3 && avis.iter().all(|a| a.0 == m) && matieres.contains(&m) && !t.is_empty();
        Ok((if matieres.contains(&m) { m } else { String::new() }, t, accord))
    }

    /// Écrit une séance neuve pour ce chapitre, depuis le cours d'aujourd'hui.
    pub async fn preparer(&self, chemin: &str, jeton: &Jeton, suivi: Suivi<'_>) -> Result<seance::Contenu, Panne> { dans(NOM, async move {
        let (x, consigne, controle) = self.lire(|c| {
            let x = c.chapitres.iter().find(|x| x.chemin == chemin).cloned();
            let k = c.controles.iter().filter(|k| k.jour >= aujourd_hui() && k.chapitres.iter().any(|y| y == chemin)).min_by_key(|k| k.jour).map(|k| k.titre.clone()).unwrap_or_default();
            let a = x.as_ref().and_then(|x| c.reglages.consignes.get(&x.matiere).cloned()).unwrap_or_default();
            (x, a, k)
        });
        let mut x = x.ok_or(Panne::de("Ce chapitre n'existe plus."))?;
        let t = self.coeur.mains.note_lire(chemin).map_err(|e| Panne(e.0))?;
        // Une note écrite par Kayd n'a pas nos titres : elle est prise en entier.
        let p = reviseur::partie(&t, COURS);
        let cours = if p.is_empty() { &t } else { p };
        x.notions.sort_by_key(|n| n.niveau.map_or(1, |n| match n { Niveau::PasAcquis => 0, Niveau::ARevoir => 2, Niveau::Acquis => 3 }));
        let notions: Vec<String> = x.notions.into_iter().filter(|n| n.niveau != Some(Niveau::Acquis)).map(|n| n.nom).collect();
        seance::preparer(&self.coeur, &x.titre, cours, &notions, &consigne, &controle, jeton, suivi).await
    }).await }

    /// Prépare une séance prévue. Une séance déjà corrigée n'est pas refaite.
    pub async fn preparer_seance(&self, id: u64, jeton: &Jeton, suivi: Suivi<'_>) -> Result<(), Panne> { dans(NOM, async move {
        let ch = self.lire(|c| c.seances.iter().find(|s| s.id == id && s.note.is_none()).map(|s| s.chapitre.clone())).ok_or(Panne::de("Cette séance n'est plus à préparer."))?;
        let x = self.preparer(&ch, jeton, suivi).await?;
        self.changer(|c| { c.contenus.insert(id, (x, None)); if let Some(s) = c.seances.iter_mut().find(|s| s.id == id) { s.ouverte = true; } while c.contenus.len() > 30 { c.contenus.pop_first(); } Ok(()) })
    }).await }
    /// La nuit : écrit les séances d'aujourd'hui qui ne le sont pas encore.
    pub async fn preparer_le_jour(&self, jeton: &Jeton, continuer: &(dyn Fn() -> bool + Send + Sync), suivi: Suivi<'_>) -> Result<(), Panne> { dans(NOM, async move {
        if !self.actif() { return Ok(()); }
        let l: Vec<u64> = self.lire(|c| c.seances.iter().filter(|s| s.etat == Fait::Prevue && s.jour == aujourd_hui() && !c.contenus.contains_key(&s.id)).map(|s| s.id).collect());
        for id in l {
            if !continuer() { break; }
            match self.preparer_seance(id, jeton, suivi).await { Err(p) if p.0 == ARRETE => return Err(p), _ => {} } // sinon, elle se préparera à l'ouverture
        }
        Ok(())
    }).await }
    pub async fn corriger_seance(&self, id: u64, copie: &str, jeton: &Jeton, suivi: Suivi<'_>) -> Result<(), Panne> { dans(NOM, async move {
        let x = self.lire(|c| c.contenus.get(&id).cloned()).ok_or(Panne::de("Prépare d'abord cette séance."))?.0;
        let r = self.corriger(id, &x, copie, jeton, suivi).await?;
        self.changer(|c| { if let Some(x) = c.contenus.get_mut(&id) { x.1 = Some(r); } Ok(()) })
    }).await }
    /// La copie en photo : lue deux fois, puis relue par Kayd avant la correction.
    pub async fn lire_copie(&self, fichier: &std::path::Path, jeton: &Jeton, suivi: Suivi<'_>) -> Result<String, Panne> { dans(NOM, async move {
        use documents::extraire::{extraire, Page};
        let d = extraire(fichier)?;
        let mut l = Vec::new();
        for (n, p) in d.pages.iter().enumerate() { suivi("Lecture de la copie", n, d.pages.len()); match p {
            Page::Texte(t) => l.push(t.clone()),
            Page::Audio(_) | Page::Video(_) => return Err(Panne::de("Une copie se rend en photo, en PDF ou en texte.")),
            Page::Titre(_) | Page::Doute(_) => {}
            // Le dessin d'une page dont le texte est déjà lu ne compte pas dans une réponse écrite.
            Page::Pdf { scannee: false, .. } => {}
            p => if let Some(i) = p.image() { l.push(self.coeur.lire_photo(&i?, jeton).await?.0) },
        } }
        Ok(l.join("\n\n"))
    }).await }

    /// Corrige la copie d'une séance, et retient ce qui est acquis ou pas.
    pub async fn corriger(&self, id: u64, contenu: &seance::Contenu, copie: &str, jeton: &Jeton, suivi: Suivi<'_>) -> Result<seance::Correction, Panne> { dans(NOM, async move {
        let r = seance::corriger(&self.coeur, contenu, copie, jeton, suivi).await?;
        self.changer(|c| {
            let s = c.seances.iter_mut().find(|s| s.id == id).ok_or(Panne::de("Cette séance n'existe plus."))?;
            (s.note, s.confiance, s.etat) = (Some(r.note), Some(r.confiance), Fait::Faite);
            s.jour = s.jour.min(aujourd_hui());
            let x = s.chapitre.clone();
            // Deux corrections trop différentes : la note est montrée, mais n'apprend rien.
            if r.confiance >= 0.6 { for (n, v) in &r.notions { noter(c, &x, n, *v); } }
            Ok(())
        })?;
        Ok(r)
    }).await }

    /// L'Atelier : les parties d'un chapitre, prêtes à afficher. Aucune IA : tout est déjà dans la note.
    pub fn fiche(&self, chemin: &str) -> Result<Value, Panne> {
        let x = self.lire(|c| c.chapitres.iter().find(|x| x.chemin == chemin).cloned()).ok_or(Panne::de("Ce chapitre n'existe plus."))?;
        let t = self.coeur.mains.note_lire(chemin).map_err(|e| Panne(e.0))?;
        let p = |k: &str| reviseur::nu(reviseur::partie(&t, k));
        let cours = reviseur::partie(&t, COURS);
        // Une note écrite par Kayd n'a pas nos parties : son plan vient de ses propres titres.
        let cours = if cours.is_empty() { coeur::memoire::note::sans_entete(&t).1 } else { cours };
        Ok(json!({ "titre": x.titre, "matiere": x.matiere, "fiche": p("## Fiche d'une page"), "simple": p("## Expliqué simplement"), "liens": p(LIENS).replace("[[", "").replace("]]", ""), "questions": reviseur::replies(reviseur::partie(&t, "## Questions de compréhension")),
            "cartes": reviseur::replies(reviseur::partie(&t, "## Définitions")), "carte": reviseur::branches(cours) }))
    }

    /// Une question, une réponse tirée seulement des cours, avec ses sources.
    pub async fn questionner(&self, question: &str, matiere: Option<String>, jeton: &Jeton) -> Result<Value, Panne> { dans(NOM, async move {
        if !self.actif() { return Err(Panne::de("Le projet Révisions est coupé.")); }
        let d = self.lire(|c| c.reglages.dossier.clone());
        let debut = matiere.filter(|m| !m.is_empty()).map_or(format!("{d}/"), |m| format!("{d}/{m}/"));
        let q: String = question.trim().chars().take(1000).collect();
        if q.is_empty() { return Err(Panne::de("Question vide.")); }
        let l = self.coeur.passages(q.clone(), Portee::Projet(NOM.into()), move |f| f.chemin.starts_with(&debut), jeton).await;
        let rien = json!({ "reponse": "Tes cours n'en parlent pas.", "sources": [] });
        if l.is_empty() { return Ok(rien); }
        let t: Vec<String> = l.iter().map(|s| format!("[{}] {} > {}\n{}", s.numero, s.titre, s.section, s.passage)).collect();
        let v = self.coeur.interroger("Réviseur", "Tu réponds à une question d'après ces passages de cours, et rien d'autre. Après chaque fait, le numéro du passage entre crochets : [2]. « repondu » : faux si les passages ne répondent pas.",
            &format!("Passages :\n{}\n\nQuestion : {q}", t.join("\n\n")), &coeur::nuit::schema(&[("repondu", json!({ "type": "boolean" })), ("reponse", json!({ "type": "string" }))]), 0.0, jeton).await?;
        let r = v["reponse"].as_str().unwrap_or("").trim();
        let cites = coeur::conversation::citees(r, l.len());
        // Sans citation, rien ne prouve que la réponse vient des cours.
        if v["repondu"] != true || r.is_empty() || cites.is_empty() { return Ok(rien); }
        Ok(json!({ "reponse": r, "sources": l.iter().filter(|s| cites.contains(&s.numero)).map(|s| json!({ "numero": s.numero, "chemin": s.chemin, "titre": s.titre, "section": s.section })).collect::<Vec<_>>() }))
    }).await }
}

/// Les notions d'un chapitre : ses définitions ; sinon les titres de son plan.
fn notions_de(note: &str) -> Vec<String> {
    let l: Vec<String> = reviseur::partie(note, "## Glossaire").lines().filter_map(|l| l.strip_prefix("- ")).map(Into::into).collect();
    if !l.is_empty() { return l; }
    reviseur::partie(note, "## Plan").lines().filter_map(|l| l.trim_start().strip_prefix("- ")).map(Into::into).take(12).collect()
}
/// Note une notion ; l'IA la nomme parfois un peu autrement : on retrouve la plus proche, sinon on l'ajoute.
fn noter(c: &mut Carnet, chapitre: &str, notion: &str, n: Niveau) {
    let Some(x) = c.chapitres.iter_mut().find(|x| x.chemin == chapitre) else { return };
    let s = |t: &str| coeur::sensible::simplifier(t);
    let i = x.notions.iter().position(|y| meme(&y.nom, notion)).or_else(|| x.notions.iter().position(|y| y.nom.len() > 3 && (s(notion).contains(&s(&y.nom)) || (notion.len() > 3 && s(&y.nom).contains(&s(notion))))));
    match i { Some(i) => x.notions[i].noter(n, aujourd_hui()), None if x.notions.len() < 60 && !notion.trim().is_empty() => { let mut y = Notion::neuve(notion.trim()); y.noter(n, aujourd_hui()); x.notions.push(y); } None => {} }
}
/// Une note de l'Analyseur : la version au propre, et la transcription complète.
fn decouper(note: &str) -> (&str, &str) {
    let corps = coeur::memoire::note::sans_entete(note).1;
    let (propre, reste) = corps.split_once("\n# Contrôle\n").unwrap_or((corps, corps));
    (propre, reste.split_once("# Transcription complète\n").map_or(reste, |x| x.1))
}

#[cfg(test)]
mod tests {
    use super::*;
    use coeur::ollama::Ollama;
    use mains::{Dossiers, Mains};

    fn pret() -> (tempfile::TempDir, Revisions) {
        let d = tempfile::tempdir().unwrap();
        let m = Arc::new(Mains::ouvrir(Dossiers { racine: d.path().into() }));
        for x in ["Arts/Poterie", "Arts/Astronomie", "Arts/Dépôt"] { std::fs::create_dir_all(m.coffre().join(x)).unwrap(); }
        let r = Revisions::ouvrir(Arc::new(Coeur::ouvrir(m, Ollama::a_l_adresse("http://127.0.0.1:9"))));
        r.ordre(Ordre::Regler { reglages: Reglages { actif: true, dossier: "Arts".into(), ..Default::default() } }).unwrap();
        (d, r)
    }
    fn poser(r: &Revisions, c: &str, t: &str) { let f = r.coeur.mains.coffre().join(c); std::fs::create_dir_all(f.parent().unwrap()).unwrap(); std::fs::write(f, t).unwrap(); r.coeur.memoire.actualiser().unwrap(); }
    async fn ranger(r: &Revisions, doc: &str, titre: &str) {
        r.douter(doc, "", "", "Matière incertaine.").unwrap();
        r.ordre(Ordre::Classer { note: doc.into(), matiere: "Poterie".into(), chapitre: titre.into() }).unwrap();
        r.traiter(&r.coeur.mains.arret.jeton(), &|| true, &|_, _, _| {}).await.unwrap();
    }

    #[test]
    fn etanche_et_coupe_par_defaut() {
        assert!(!Reglages::default().actif && Revisions::mots_prives().iter().any(|m| m == "mes cours"));
        let (_d, r) = pret();
        assert_eq!(r.matieres(), ["Astronomie", "Poterie"]);
        assert_eq!(r.coeur.memoire.projet("Arts/Poterie/x.md").as_deref(), Some(NOM));
        assert!(r.ordre(Ordre::Regler { reglages: Reglages { actif: true, dossier: "Rien".into(), ..Default::default() } }).is_err());
    }
    #[tokio::test]
    async fn ma_note_de_cours_n_est_jamais_refaite() {
        let (_d, r) = pret();
        poser(&r, "Arts/Poterie/La cuisson.md", "Ce que j'ai écrit moi-même en classe.");
        poser(&r, "Arts/Documents/Page 1.md", "---\nauteur: JARVIS\n---\n## Le four\nLa cuisson biscuit monte à 980 degrés pendant huit heures.\n\n# Contrôle\n- ok\n\n# Transcription complète\nLa cuisson biscuit monte à 980 degrés pendant huit heures.\n");
        poser(&r, "Arts/Documents/Page 2.md", "## L'émail\nL'émail fond vers 1250 degrés et devient brillant comme du verre.");
        // Ce document a déjà sa fiche : elle devient celle du cours et mène au chapitre.
        let empreinte = coeur::documents::recevoir(&r.coeur, &{ let f = r.coeur.mains.dossiers().racine.join("Page 1.txt"); std::fs::write(&f, "La cuisson.").unwrap(); f }, None).unwrap().empreinte;
        let f = r.coeur.mains.dossiers().racine.join("documents.json");
        let mut l: Value = mains::lire_json(&f).unwrap();
        l[0]["note"] = "Arts/Documents/Page 1.md".into();
        mains::ecrire_json(&f, &l).unwrap();
        coeur::analyse::garder(&r.coeur, &coeur::analyse::Fiche { id: empreinte.clone(), genre: "fichier".into(), resume: "La cuisson.".into(), ..Default::default() }).unwrap();
        ranger(&r, "Arts/Documents/Page 1.md", "la cuisson").await;
        let f = coeur::analyse::lire(&r.coeur, &empreinte).unwrap();
        assert_eq!((f.genre.as_str(), f.note.as_str(), f.resume.as_str()), ("cours", "Arts/Poterie/La cuisson.md", "La cuisson."));
        ranger(&r, "Arts/Documents/Page 2.md", "La Cuisson").await;
        let t = r.coeur.mains.note_lire("Arts/Poterie/La cuisson.md").unwrap();
        assert!(t.starts_with("Ce que j'ai écrit moi-même en classe.") && t.contains("980") && t.contains("1250"), "{t}");
        assert_eq!((r.vue()["chapitres"].as_array().unwrap().len(), t.matches("## Ajouté").count()), (1, 2), "un seul chapitre, jamais de doublon");
        // Le même contenu une deuxième fois n'est pas recopié.
        poser(&r, "Arts/Documents/Page 3.md", "L'émail fond vers 1250 degrés et devient brillant.");
        ranger(&r, "Arts/Documents/Page 3.md", "La cuisson").await;
        assert_eq!(r.coeur.mains.note_lire("Arts/Poterie/La cuisson.md").unwrap(), t);
    }
    #[tokio::test]
    async fn pronote_remplit_le_depot_et_le_planning() {
        let (d, r) = pret();
        poser(&r, "Arts/Poterie/Le tour.md", "Mes notes sur le tour.");
        poser(&r, "Arts/Documents/P.md", "Le centrage se fait à pleine vitesse, les coudes calés.");
        ranger(&r, "Arts/Documents/P.md", "Le tour").await;
        r.changer(|c| { c.reglages.pronote = true; Ok(()) }).unwrap();
        let j = r.coeur.mains.arret.jeton();
        assert!(r.pronote_lire_avec(std::process::Command::new("x"), &j).await.is_err(), "pas encore relié");
        r.garder_jeton("{\"password\":\"1\"}").unwrap();
        let dans = |n: u64| format!("{}T10:00:00", aujourd_hui() + chrono::Days::new(n));
        let faux = |v: Value| {
            let mut c = std::process::Command::new(if cfg!(windows) { "python" } else { "python3" });
            c.args(["-X", "utf8", "-c", "import sys,json,os\nq=json.loads(sys.stdin.readline())\nopen(os.path.join(q['pieces'],'ab12.txt'),'w').write('Le four monte lentement. '*9)\nopen(os.path.join(q['pieces'],'secret.txt'),'w').write('x')\nprint(json.dumps({'identifiants':{'password':'2'}}))\nprint(json.dumps({'donnees':json.loads(sys.argv[1])}))", &v.to_string()]);
            c
        };
        let long = "L'émail se pose au pinceau en trois couches fines, puis sèche une nuit entière avant de cuire. ".repeat(4);
        let v = json!({ "cours": [{ "matiere": "POTERIE", "debut": dans(9), "controle": true }, { "matiere": "Verrerie", "debut": dans(3), "controle": true }],
            "contenus": [{ "cle": "c1", "matiere": "POTERIE", "jour": aujourd_hui(), "titre": "L'émail", "texte": long }, { "cle": "c2", "matiere": "POTERIE", "jour": aujourd_hui(), "titre": "", "texte": "Suite" }],
            "pieces": [{ "cle": "ab12", "matiere": "POTERIE", "jour": aujourd_hui(), "nom": "Le four.txt", "fichier": "ab12.txt" }, { "cle": "p2", "matiere": "POTERIE", "nom": "x", "fichier": "../secret.txt" }] });
        r.pronote_lire_avec(faux(v.clone()), &j).await.unwrap();
        assert_eq!(r.coeur.mains.secret_lire(JETON).as_deref(), Some("{\"password\":\"2\"}"), "le jeton neuf remplace l'ancien");
        let docs = documents::liste(&r.coeur);
        assert_eq!(docs.len(), 2, "le cours et la pièce, pas la ligne « Suite » ni le chemin piégé");
        assert!(docs.iter().all(|x| x.projet.as_deref() == Some(NOM) && r.lire(|c| c.indices[&x.empreinte] == "Poterie")));
        let x = r.vue();
        assert_eq!((x["controles"].as_array().unwrap().len(), &x["controles"][0]["chapitres"][0], &x["controles"][0]["devine"], &x["pronote"]["inconnues"]), (1, &json!("Arts/Poterie/Le tour.md"), &json!(true), &json!(["Verrerie"])));
        assert_eq!(x["seances"].as_array().unwrap().iter().filter(|s| s["controle"] == 1).count(), 2);
        // Relu : rien en double. Retiré par Kayd : ne revient pas.
        r.pronote_lire_avec(faux(v.clone()), &j).await.unwrap();
        assert_eq!((documents::liste(&r.coeur).len(), r.vue()["controles"].as_array().unwrap().len()), (2, 1));
        r.ordre(Ordre::ControleRetirer { id: 1 }).unwrap();
        r.pronote_lire_avec(faux(v), &j).await.unwrap();
        assert!(r.vue()["controles"].as_array().unwrap().is_empty());
        // Trois refus de suite : on n'insiste plus. Le jeton n'est jamais dans un fichier.
        for _ in 0..3 { let mut c = std::process::Command::new(if cfg!(windows) { "python" } else { "python3" }); c.args(["-X", "utf8", "-c", "print('{\"panne\":\"Pronote a refusé.\"}')"]); assert!(r.pronote_lire_avec(c, &j).await.is_err()); }
        assert!(r.vue()["pronote"]["a_relier"] == true && !r.pronote_du(true));
        assert!(!std::fs::read_to_string(d.path().join("projets/revisions.json")).unwrap().contains("password"));
        r.ordre(Ordre::PronoteOublier).unwrap();
        assert!(r.coeur.mains.secret_lire(JETON).is_none() && r.vue()["pronote"]["relie"] == false);
    }
    /// RADICALE=…/python cargo test -p revisions --lib agenda_apple -- --ignored
    #[tokio::test]
    #[ignore = "demande Radicale"]
    async fn agenda_apple_de_bout_en_bout() {
        let (d, r) = pret();
        poser(&r, "Arts/Poterie/Le tour.md", "Mes notes sur le tour.");
        poser(&r, "Arts/Documents/P.md", "Le centrage se fait à pleine vitesse, les coudes calés.");
        ranger(&r, "Arts/Documents/P.md", "Le tour").await;
        r.ordre(Ordre::ControleAjouter { matiere: "Poterie".into(), titre: String::new(), jour: aujourd_hui() + chrono::Days::new(10), chapitres: vec!["Arts/Poterie/Le tour.md".into()] }).unwrap();
        let port = std::net::TcpListener::bind("127.0.0.1:0").unwrap().local_addr().unwrap().port();
        std::fs::write(d.path().join("qui"), "k:m\n").unwrap();
        let s = std::process::Command::new(std::env::var("RADICALE").unwrap()).args(["-m", "radicale", "--server-hosts", &format!("127.0.0.1:{port}"), "--auth-type", "htpasswd", "--auth-htpasswd-encryption", "plain", "--auth-htpasswd-filename"]).arg(d.path().join("qui")).arg("--storage-filesystem-folder").arg(d.path().join("s")).stdout(std::process::Stdio::null()).stderr(std::process::Stdio::null()).spawn().unwrap();
        struct Fin(std::process::Child);
        impl Drop for Fin { fn drop(&mut self) { let _ = self.0.kill(); } }
        let _s = Fin(s);
        let base = format!("http://127.0.0.1:{port}/");
        // JARVIS n'a aucun moyen de créer un calendrier : un petit programme prépare le serveur.
        assert!(std::process::Command::new(std::env::var("RADICALE").unwrap()).arg(concat!(env!("CARGO_MANIFEST_DIR"), "/essais/agenda_bloc.py")).arg(&base).status().unwrap().success());
        r.coeur.mains.secret_garder(ACCES_AGENDA, &json!({ "adresse": base, "identifiant": "k", "mot_de_passe": "m" }).to_string()).unwrap();
        let a = r.acces_agenda().unwrap();
        let l = a.calendriers().await.unwrap();
        let cal = l[0].adresse.clone();
        r.changer(|c| { (c.agenda.calendriers, c.reglages.agenda, c.reglages.calendrier) = (l, true, cal.clone()); Ok(()) }).unwrap();
        let j = r.coeur.mains.arret.jeton();
        let nous = || async { a.rendez_vous(&cal, Local::now(), Local::now() + chrono::Duration::days(20)).await.unwrap().into_iter().filter(|x| x.a_nous()).collect::<Vec<_>>() };
        r.agenda_accorder(&j).await.unwrap();
        let x = nous().await;
        assert_eq!((x.len(), x.iter().all(|e| e.titre == calendrier::TITRE && e.debut.format("%H:%M").to_string() == "17:00")), (2, true));
        r.agenda_accorder(&j).await.unwrap();
        assert_eq!(nous().await, x, "rien ne bouge sans raison");
        // Kayd déplace une séance dans le planning de JARVIS : l'agenda suit.
        let id = r.lire(|c| c.seances[0].id);
        r.ordre(Ordre::SeanceDeplacer { id, jour: aujourd_hui() + chrono::Days::new(2) }).unwrap();
        r.agenda_accorder(&j).await.unwrap();
        let x = nous().await;
        assert!(x.len() == 2 && x[0].debut.date_naive() == aujourd_hui() + chrono::Days::new(2));
        // Il en efface une dans l'agenda : elle ne revient pas, mais reste au planning.
        a.retirer(&x[1]).await.unwrap();
        for _ in 0..2 { r.agenda_accorder(&j).await.unwrap(); }
        assert_eq!((nous().await.len(), r.lire(|c| c.seances.iter().filter(|s| s.etat == Fait::Prevue).count())), (1, 2));
    }
    #[tokio::test]
    async fn controle_seances_et_notions() {
        let (_d, r) = pret();
        poser(&r, "Arts/Poterie/Le tour.md", "Mes notes sur le tour.");
        poser(&r, "Arts/Documents/P.md", "Le centrage se fait à pleine vitesse, les coudes calés.");
        ranger(&r, "Arts/Documents/P.md", "Le tour").await;
        let ch = "Arts/Poterie/Le tour.md".to_string();
        let jour = aujourd_hui() + chrono::Days::new(10);
        assert!(r.ordre(Ordre::ControleAjouter { matiere: "Poterie".into(), titre: "x".into(), jour, chapitres: vec!["Autre.md".into()] }).is_err());
        r.ordre(Ordre::ControleAjouter { matiere: "Poterie".into(), titre: "Pratique".into(), jour, chapitres: vec![ch.clone()] }).unwrap();
        let v = r.vue();
        assert_eq!((v["seances"].as_array().unwrap().len(), v["courts"].as_array().unwrap().len()), (2, 0));
        let id = v["seances"][0]["id"].as_u64().unwrap();
        r.ordre(Ordre::SeanceFinir { id, faite: true }).unwrap();
        r.ordre(Ordre::Su { chapitre: ch.clone(), notion: "Centrage".into(), su: false }).unwrap();
        r.ordre(Ordre::Su { chapitre: ch, notion: "le centrage".into(), su: true }).unwrap();
        // Relu après une fermeture.
        let r2 = Revisions::ouvrir(r.coeur.clone());
        let v = r2.vue();
        assert_eq!((v["chapitres"][0]["notions"].as_array().unwrap().len(), &v["chapitres"][0]["maitrise"]), (1, &json!(1.0)));
        r2.ordre(Ordre::ControleRetirer { id: 1 }).unwrap();
        assert!(r2.vue()["seances"].as_array().unwrap().iter().filter(|s| s["etat"] == "prevue").all(|s| s["controle"].is_null()));
    }
}
