//! Les routines de Kayd : « quand ceci, faire cela ». Écrites par lui dans l'Atelier, exécutées par du code, jamais inventées par une IA.
//!
//! Trois départs : une heure, un fichier déposé dans un dossier, une phrase écrite. Un agent peut avoir le même déclencheur.
//! Un geste qui touche un verrou attend dans « À valider » : une routine ne se donne jamais son propre accord.

use crate::sensible::simplifier;
use crate::Panne;
use chrono::{DateTime, Datelike, Local, NaiveDate, NaiveTime, TimeDelta};
use mains::{Action, Mains};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Genre { #[default] Aucun, Heure, Fichier, Phrase }
/// `jours` : 0 = lundi … 6 = dimanche ; vide : tous les jours.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Quand { pub genre: Genre, pub heure: String, pub jours: Vec<u8>, pub dossier: String, pub extension: String, pub texte: String }

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "genre", rename_all = "snake_case")]
pub enum Faire {
    Action { action: Action },
    Agent { agent: String, texte: String },
    Dire { texte: String },
    Note { titre: String, texte: String },
    Sauvegarder,
}
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Passage { pub t: DateTime<Local>, pub ok: bool, pub message: String }
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Automate { pub id: u64, pub nom: String, pub quand: Quand, pub faire: Vec<Faire>, pub active: bool, pub journal: Vec<Passage> }

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
struct Donnees {
    prochain: u64,
    liste: Vec<Automate>,
    /// Le dernier jour où chaque heure a sonné, par départ (« r3 », « a:Nom »).
    sonnes: BTreeMap<String, NaiveDate>,
    /// Les fichiers déjà vus dans chaque dossier surveillé.
    vus: BTreeMap<String, BTreeSet<String>>,
}

const HEURE_LIBRE: TimeDelta = TimeDelta::minutes(60);
const PAR_HEURE: usize = 30;
const FICHIERS: usize = 3000;

fn heure(t: &str) -> Option<NaiveTime> { NaiveTime::parse_from_str(t.trim(), "%H:%M").ok() }
fn meme_phrase(a: &str, b: &str) -> bool { let n = |t: &str| simplifier(t).split_whitespace().collect::<Vec<_>>().join(" ").trim_end_matches(['.', '!', '?', ' ']).to_string(); let a = n(a); !a.is_empty() && a == n(b) }
fn coupe(t: &str, n: usize) -> String { t.trim().chars().take(n).collect() }

impl Quand {
    /// Une forme sûre, ou la phrase qui dit ce qui manque.
    pub fn propre(mut self) -> Result<Self, Panne> {
        self.jours.retain(|j| *j < 7);
        self.jours.sort();
        self.jours.dedup();
        self.extension = self.extension.trim().trim_start_matches(['.', '*']).to_lowercase().chars().filter(|c| c.is_ascii_alphanumeric()).take(10).collect();
        (self.dossier, self.texte) = (coupe(&self.dossier, 400), coupe(&self.texte, 200));
        match self.genre {
            Genre::Heure => { let h = heure(&self.heure).ok_or(Panne::de("Écris l'heure comme ceci : 08:30."))?; self.heure = h.format("%H:%M").to_string(); }
            Genre::Fichier if self.dossier.is_empty() => return Err(Panne::de("Choisis le dossier à surveiller.")),
            Genre::Phrase if self.texte.chars().filter(|c| c.is_alphanumeric()).count() < 3 => return Err(Panne::de("Écris la phrase qui lance la routine (au moins trois lettres).")),
            _ => {}
        }
        Ok(self)
    }
    /// Est-ce son heure ? JARVIS ouvert un peu tard rattrape dans l'heure, pas après.
    fn sonne(&self, t: DateTime<Local>, dernier: Option<NaiveDate>) -> bool {
        let Some(h) = heure(&self.heure).filter(|_| self.genre == Genre::Heure) else { return false };
        let jour = t.date_naive();
        let depuis = t.time() - h;
        (self.jours.is_empty() || self.jours.contains(&(jour.weekday().num_days_from_monday() as u8))) && dernier != Some(jour) && depuis >= TimeDelta::zero() && depuis < HEURE_LIBRE
    }
}

/// Les gestes qu'une routine peut faire : ceux de l'IA, jamais un réglage du système.
fn geste_permis(a: &Action) -> bool {
    matches!(a, Action::CreerDossier { .. } | Action::CreerFichier { .. } | Action::Copier { .. } | Action::Deplacer { .. } | Action::Renommer { .. } | Action::Corbeille { .. } | Action::OuvrirFichier { .. } | Action::OuvrirSite { .. } | Action::OuvrirApplication { .. })
}
/// {fichier}, {nom}, {date} et {heure} dans un texte de Kayd.
pub fn remplir(t: &str, fichier: Option<&str>, quand: DateTime<Local>) -> String {
    let f: String = fichier.unwrap_or("").chars().filter(|c| !c.is_control()).take(400).collect();
    let nom = f.rsplit(['\\', '/']).next().unwrap_or("").to_string();
    // Un seul passage : un fichier nommé « {date} » reste tel quel.
    let (mut r, mut reste) = (String::new(), t);
    while let Some(i) = reste.find('{') {
        r.push_str(&reste[..i]);
        reste = &reste[i..];
        let Some((m, v)) = [("{fichier}", f.clone()), ("{nom}", nom.clone()), ("{date}", quand.format("%Y-%m-%d").to_string()), ("{heure}", quand.format("%Hh%M").to_string())].into_iter().find(|(m, _)| reste.starts_with(m)) else { r.push('{'); reste = &reste[1..]; continue };
        r.push_str(&v);
        reste = &reste[m.len()..];
    }
    r + reste
}
/// Le geste, avec ses mots remplacés.
pub fn geste(a: &Action, fichier: Option<&str>, t: DateTime<Local>) -> Option<Action> {
    let mut v = serde_json::to_value(a).ok()?;
    for (k, x) in v.as_object_mut()? { if let Some(s) = x.as_str().filter(|_| k != "action") { *x = remplir(s, fichier, t).into(); } }
    serde_json::from_value(v).ok().filter(geste_permis)
}

pub struct Automates { mains: Arc<Mains>, fichier: PathBuf, donnees: Mutex<Donnees> }
/// Une routine qui doit partir maintenant. `cle` : « r<numéro> » ou « a:<agent> ».
#[derive(Debug, Clone, PartialEq)]
pub struct Depart { pub cle: String, pub fichier: Option<String> }

impl Automates {
    pub fn ouvrir(mains: Arc<Mains>) -> Self { let fichier = mains.dossiers().racine.join("automates.json"); Automates { donnees: Mutex::new(mains::lire_json(&fichier).unwrap_or_default()), fichier, mains } }
    pub fn liste(&self) -> Vec<Automate> { self.donnees.lock().unwrap_or_else(|p| p.into_inner()).liste.clone() }
    pub fn trouver(&self, id: u64) -> Option<Automate> { self.liste().into_iter().find(|a| a.id == id) }
    fn changer<T>(&self, f: impl FnOnce(&mut Donnees) -> Result<T, Panne>) -> Result<T, Panne> {
        let mut g = self.donnees.lock().unwrap_or_else(|p| p.into_inner());
        let mut n = g.clone();
        let r = f(&mut n)?;
        mains::ecrire_json(&self.fichier, &n).map_err(|e| Panne(e.0))?;
        *g = n;
        Ok(r)
    }
    /// Range une routine. `id` 0 : une nouvelle.
    pub fn enregistrer(&self, mut a: Automate) -> Result<u64, Panne> {
        a.nom = coupe(&a.nom, 80);
        if a.nom.is_empty() { return Err(Panne::de("Donne un nom à ta routine.")); }
        a.quand = a.quand.propre()?;
        if a.quand.genre == Genre::Aucun { return Err(Panne::de("Choisis quand elle se lance.")); }
        if a.quand.genre == Genre::Fichier {
            let d = self.mains.dossier_permis(&a.quand.dossier).map_err(|r| Panne(r.0))?;
            if std::fs::read_dir(d).into_iter().flatten().take(FICHIERS + 1).count() > FICHIERS { return Err(Panne::de("Ce dossier a trop de fichiers pour être surveillé (3000 au plus). Choisis un dossier d'arrivée plus petit.")); }
        }
        if a.faire.is_empty() || a.faire.len() > 10 { return Err(Panne::de("Il faut entre 1 et 10 choses à faire.")); }
        for f in &mut a.faire {
            match f {
                Faire::Action { action } => if !geste_permis(action) { return Err(Panne::de("Une routine ne peut pas faire ce geste.")); },
                Faire::Agent { agent, texte } => { *texte = coupe(texte, 2000); if agent.trim().is_empty() || texte.is_empty() { return Err(Panne::de("Choisis l'agent, et écris ce qu'il doit faire.")); } }
                Faire::Dire { texte } => { *texte = coupe(texte, 500); if texte.is_empty() { return Err(Panne::de("Écris ce que JARVIS doit dire.")); } }
                Faire::Note { titre, texte } => { (*titre, *texte) = (coupe(titre, 120), coupe(texte, 8000)); if titre.is_empty() { return Err(Panne::de("Donne un titre à la note.")); } }
                Faire::Sauvegarder => {}
            }
        }
        self.changer(|d| {
            if a.id != 0 {
                let x = d.liste.iter_mut().find(|x| x.id == a.id).ok_or(Panne::de("Cette routine n'existe plus."))?;
                a.journal = std::mem::take(&mut x.journal);
                // Une autre heure ou un autre dossier : elle repart de zéro.
                if x.quand != a.quand { let c = format!("r{}", a.id); d.sonnes.remove(&c); d.vus.remove(&c); }
                let id = a.id;
                *x = a;
                return Ok(id);
            }
            if d.liste.len() >= 100 { return Err(Panne::de("100 routines au plus.")); }
            d.prochain += 1;
            (a.id, a.journal) = (d.prochain, vec![]);
            d.liste.push(a);
            Ok(d.prochain)
        })
    }
    pub fn supprimer(&self, id: u64) -> Result<(), Panne> { self.changer(|d| { d.liste.retain(|a| a.id != id); let c = format!("r{id}"); d.sonnes.remove(&c); d.vus.remove(&c); Ok(()) }) }
    pub fn activer(&self, id: u64, oui: bool) -> Result<(), Panne> {
        self.changer(|d| { d.liste.iter_mut().find(|a| a.id == id).ok_or(Panne::de("Cette routine n'existe plus."))?.active = oui; if !oui { d.vus.remove(&format!("r{id}")); } Ok(()) })
    }
    pub fn noter(&self, id: u64, ok: bool, message: &str) {
        let _ = self.changer(|d| { if let Some(a) = d.liste.iter_mut().find(|a| a.id == id) { a.journal.push(Passage { t: Local::now(), ok, message: coupe(message, 400) }); let trop = a.journal.len().saturating_sub(50); a.journal.drain(..trop); } Ok(()) });
    }
    /// Une routine qui s'emballe (elle dépose un fichier dans le dossier qu'elle surveille) est coupée.
    pub fn trop(&self, id: u64) -> bool {
        let il_y_a = Local::now() - TimeDelta::hours(1);
        if self.trouver(id).is_none_or(|a| a.journal.iter().filter(|p| p.t > il_y_a).count() < PAR_HEURE) { return false; }
        let _ = self.activer(id, false);
        self.noter(id, false, "Coupée : elle s'est lancée 30 fois en une heure. Regarde si elle ne se relance pas elle-même.");
        true
    }

    /// Y a-t-il quelque chose à surveiller ? Sinon, le veilleur ne touche même pas au disque.
    pub fn a_surveiller(&self, agents: &[(String, Quand)]) -> bool { self.departs(agents).iter().any(|(_, q)| matches!(q.genre, Genre::Heure | Genre::Fichier)) }
    fn departs(&self, agents: &[(String, Quand)]) -> Vec<(String, Quand)> {
        self.liste().into_iter().filter(|a| a.active).map(|a| (format!("r{}", a.id), a.quand)).chain(agents.iter().map(|(n, q)| (format!("a:{n}"), q.clone()))).collect()
    }
    /// Ce qui doit partir maintenant. Chaque heure sonne une fois par jour, chaque fichier compte une fois.
    pub fn dus(&self, t: DateTime<Local>, agents: &[(String, Quand)]) -> Vec<Depart> {
        let l = self.departs(agents);
        let (sonnes, vus) = { let d = self.donnees.lock().unwrap_or_else(|p| p.into_inner()); (d.sonnes.clone(), d.vus.clone()) };
        let (mut r, mut n_sonnes, mut n_vus) = (Vec::new(), sonnes.clone(), vus.clone());
        for (cle, q) in &l {
            if q.sonne(t, sonnes.get(cle).copied()) { n_sonnes.insert(cle.clone(), t.date_naive()); r.push(Depart { cle: cle.clone(), fichier: None }); }
            if q.genre != Genre::Fichier { continue; }
            let Ok(d) = self.mains.dossier_permis(&q.dossier) else { continue };
            // La première fois, ce qui est déjà là ne compte pas.
            let connus = vus.get(cle);
            let mut la = BTreeSet::new();
            // Trop de fichiers : l'ordre de Windows change d'un passage à l'autre, on ne devine pas lequel est nouveau.
            let fichiers: Vec<_> = std::fs::read_dir(&d).into_iter().flatten().flatten().take(FICHIERS + 1).collect();
            if fichiers.len() > FICHIERS { continue; }
            for f in fichiers {
                let (p, nom) = (f.path(), f.file_name().to_string_lossy().into_owned());
                let Ok(m) = f.metadata() else { continue };
                let en_route = ["tmp", "part", "crdownload", "download"].iter().any(|e| nom.to_lowercase().ends_with(&format!(".{e}"))) || nom.starts_with(['.', '~']);
                if !m.is_file() || en_route || mains::pas_telecharge(&m) { continue; }
                if !q.extension.is_empty() && !p.extension().is_some_and(|e| e.eq_ignore_ascii_case(&q.extension)) { continue; }
                let date = m.modified().ok().and_then(|x| x.duration_since(std::time::UNIX_EPOCH).ok()).map_or(0, |x| x.as_millis());
                let marque = format!("{nom}|{date}");
                if connus.is_some_and(|c| !c.contains(&marque)) {
                    // Encore en train d'arriver : au prochain passage.
                    if m.modified().ok().and_then(|x| x.elapsed().ok()).is_some_and(|a| a.as_secs() < 5) { continue; }
                    r.push(Depart { cle: cle.clone(), fichier: Some(p.to_string_lossy().into_owned()) });
                }
                la.insert(marque);
            }
            n_vus.insert(cle.clone(), la);
        }
        // Les départs qui n'existent plus sont oubliés.
        n_sonnes.retain(|c, _| l.iter().any(|x| x.0 == *c));
        n_vus.retain(|c, _| l.iter().any(|x| x.0 == *c));
        if n_sonnes != sonnes || n_vus != vus { let _ = self.changer(|d| { (d.sonnes, d.vus) = (n_sonnes, n_vus); Ok(()) }); }
        r
    }
    /// La phrase que Kayd vient d'écrire lance-t-elle quelque chose ?
    pub fn pour_phrase(&self, phrase: &str, agents: &[(String, Quand)]) -> Option<Depart> {
        self.departs(agents).into_iter().find(|(_, q)| q.genre == Genre::Phrase && meme_phrase(&q.texte, phrase)).map(|(cle, _)| Depart { cle, fichier: None })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeZone;
    fn neuf() -> (tempfile::TempDir, Automates) {
        let d = tempfile::Builder::new().prefix("essai-automates-").tempdir_in(std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" }).unwrap()).unwrap();
        std::fs::create_dir_all(d.path().join("depot")).unwrap();
        std::fs::create_dir_all(d.path().join("donnees")).unwrap();
        let a = Automates::ouvrir(Arc::new(Mains::ouvrir(mains::Dossiers { racine: d.path().join("donnees") })));
        (d, a)
    }
    fn une(q: Quand) -> Automate { Automate { nom: "Essai".into(), quand: q, faire: vec![Faire::Dire { texte: "Bonjour".into() }], active: true, ..Default::default() } }

    #[test]
    fn l_heure_sonne_une_fois_les_bons_jours() {
        let (_d, a) = neuf();
        a.enregistrer(une(Quand { genre: Genre::Heure, heure: "8:30".into(), jours: vec![0, 9, 0], ..Default::default() })).unwrap();
        assert_eq!((a.liste()[0].quand.heure.as_str(), &a.liste()[0].quand.jours[..]), ("08:30", &[0u8][..]));
        let t = |j, h, m| Local.with_ymd_and_hms(2026, 12, j, h, m, 0).unwrap(); // le 21 est un lundi
        assert!(a.dus(t(21, 8, 29), &[]).is_empty() && a.dus(t(22, 8, 30), &[]).is_empty());
        assert_eq!(a.dus(t(21, 8, 45), &[]), [Depart { cle: "r1".into(), fichier: None }]);
        assert!(a.dus(t(21, 8, 46), &[]).is_empty() && a.dus(t(28, 9, 31), &[]).is_empty(), "trop tard : pas de rattrapage");
        assert_eq!(a.dus(t(28, 9, 29), &[]).len(), 1);
        a.activer(1, false).unwrap();
        assert!(!a.a_surveiller(&[]));
        assert!(a.enregistrer(une(Quand { genre: Genre::Heure, heure: "25:00".into(), ..Default::default() })).is_err());
    }
    #[test]
    fn un_fichier_depose_compte_une_fois() {
        let (d, a) = neuf();
        let depot = d.path().join("depot");
        std::fs::write(depot.join("vieux.pdf"), "x").unwrap();
        a.enregistrer(une(Quand { genre: Genre::Fichier, dossier: depot.to_string_lossy().into(), extension: ".PDF".into(), ..Default::default() })).unwrap();
        assert!(a.dus(Local::now(), &[]).is_empty(), "ce qui est déjà là ne compte pas");
        for n in ["neuf.pdf", "autre.txt", "encours.pdf.part"] { std::fs::write(depot.join(n), "x").unwrap(); }
        assert!(a.dus(Local::now(), &[]).is_empty(), "à peine arrivé : on attend qu'il soit complet");
        let f = std::fs::File::options().write(true).open(depot.join("neuf.pdf")).unwrap();
        f.set_modified(std::time::SystemTime::now() - std::time::Duration::from_secs(30)).unwrap();
        let l = a.dus(Local::now(), &[]);
        assert!(l.len() == 1 && l[0].fichier.as_ref().unwrap().ends_with("neuf.pdf"), "{l:?}");
        assert!(a.dus(Local::now(), &[]).is_empty());
        assert!(a.enregistrer(une(Quand { genre: Genre::Fichier, dossier: d.path().join("donnees").to_string_lossy().into(), ..Default::default() })).is_err(), "jamais le dossier de JARVIS");
    }
    #[test]
    fn une_phrase_et_un_agent() {
        let (_d, a) = neuf();
        a.enregistrer(une(Quand { genre: Genre::Phrase, texte: "On commence".into(), ..Default::default() })).unwrap();
        let agents = [("Trieur".to_string(), Quand { genre: Genre::Phrase, texte: "trie tout".into(), ..Default::default() })];
        assert_eq!(a.pour_phrase("on COMMENCE !", &agents).unwrap().cle, "r1");
        assert_eq!(a.pour_phrase("Trie tout.", &agents).unwrap().cle, "a:Trieur");
        assert!(a.pour_phrase("on commence demain", &agents).is_none() && a.pour_phrase("", &agents).is_none());
    }
    #[test]
    fn jamais_un_geste_du_systeme() {
        let (_d, a) = neuf();
        let q = Quand { genre: Genre::Phrase, texte: "essai".into(), ..Default::default() };
        let avec = |x: Action| Automate { faire: vec![Faire::Action { action: x }], ..une(q.clone()) };
        assert!(a.enregistrer(avec(Action::TachesCarte { actif: true })).is_err() && a.enregistrer(avec(Action::SupprimerDefinitivement { chemin: "Documents\\a".into() })).is_err());
        assert!(a.enregistrer(avec(Action::CreerDossier { chemin: "Documents\\{date}".into() })).is_ok());
        let t = Local.with_ymd_and_hms(2026, 12, 21, 8, 5, 0).unwrap();
        assert_eq!(geste(&Action::Copier { source: "{fichier}".into(), destination: "Documents\\{nom} {date}".into() }, Some("C:\\a\\{date}.pdf"), t), Some(Action::Copier { source: "C:\\a\\{date}.pdf".into(), destination: "Documents\\{date}.pdf 2026-12-21".into() }));
    }
    #[test]
    fn une_routine_qui_s_emballe_est_coupee() {
        let (_d, a) = neuf();
        let id = a.enregistrer(une(Quand { genre: Genre::Phrase, texte: "essai".into(), ..Default::default() })).unwrap();
        for _ in 0..29 { a.noter(id, true, "fait"); }
        assert!(!a.trop(id));
        a.noter(id, true, "fait");
        assert!(a.trop(id) && !a.trouver(id).unwrap().active);
    }
}
