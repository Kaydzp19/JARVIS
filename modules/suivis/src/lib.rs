//! Le module Suivis : colis, rappels, garanties. Kayd note une date, JARVIS prévient une seule fois à chaque échéance.
//! Rien ne vient d'ailleurs : aucun site n'est lu, un lien s'ouvre seulement au clic, par l'action « ouvrir un site ».

use chrono::{DateTime, Duration, Local, NaiveDate, NaiveDateTime, TimeZone};
use coeur::Panne;
use mains::Mains;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

pub const MANIFESTE: &str = include_str!("../manifeste.json");
/// Une date sans heure : le matin, quand on peut encore agir dans la journée.
const MATIN: u32 = 9;
/// Une garantie se dit un mois avant, le temps de s'en servir.
const AVANT: i64 = 30;
const TROP: usize = 1000;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Genre { Colis, Rappel, Garantie, Autre }

/// Ce que Kayd écrit. `date` : « 2027-01-31 » ou « 2027-01-31T18:30 », à l'heure du PC.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Suivi {
    #[serde(default)] pub id: u64,
    pub genre: Genre,
    pub titre: String,
    #[serde(default)] pub date: Option<String>,
    #[serde(default)] pub lien: String,
    #[serde(default)] pub note: String,
    #[serde(default)] pub fait: bool,
    /// Posé par le code, en millisecondes.
    #[serde(default)] pub cree: i64,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
struct Garde {
    #[serde(flatten)] suivi: Suivi,
    /// Date posée ou changée à ce moment : ce qui était déjà passé ne sonne pas.
    depuis: DateTime<Local>,
    /// Les échéances déjà dites.
    #[serde(default)] dites: Vec<DateTime<Local>>,
}
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
struct Donnees { numero: u64, liste: Vec<Garde> }

#[derive(Debug, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum Ordre { Enregistrer { suivi: Suivi }, Fait { id: u64, fait: bool }, Supprimer { id: u64 } }

/// Une échéance arrivée. `texte` est complet, pour l'intérieur de JARVIS ; `discret` ne montre rien de privé.
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Echeance { pub id: u64, pub genre: Genre, pub titre: String, pub texte: String, pub discret: &'static str }

pub struct Suivis { fichier: PathBuf, donnees: Mutex<Donnees> }

fn local(d: NaiveDateTime) -> Option<DateTime<Local>> { Local.from_local_datetime(&d).earliest().or_else(|| Local.from_local_datetime(&(d + Duration::hours(1))).earliest()) }
/// Le jour, et l'heure si Kayd l'a dite.
fn lire_date(t: &str) -> Option<(NaiveDate, DateTime<Local>)> {
    if let Ok(j) = NaiveDate::parse_from_str(t, "%Y-%m-%d") { return Some((j, local(j.and_hms_opt(MATIN, 0, 0)?)?)); }
    let d = ["%Y-%m-%dT%H:%M", "%Y-%m-%dT%H:%M:%S", "%Y-%m-%d %H:%M"].iter().find_map(|f| NaiveDateTime::parse_from_str(t, f).ok())?;
    Some((d.date(), local(d)?))
}
fn moments(s: &Suivi) -> Vec<DateTime<Local>> {
    let Some((jour, m)) = s.date.as_deref().and_then(lire_date).filter(|_| !s.fait) else { return vec![] };
    let mois = (s.genre == Genre::Garantie).then(|| (jour - Duration::days(AVANT)).and_hms_opt(MATIN, 0, 0).and_then(local)).flatten();
    mois.into_iter().chain([m]).collect()
}
impl Garde {
    /// Celles qui restent à dire.
    fn reste(&self) -> impl Iterator<Item = DateTime<Local>> + '_ { moments(&self.suivi).into_iter().filter(|m| *m > self.depuis && !self.dites.contains(m)) }
}
fn echeance(s: &Suivi, avance: bool) -> Echeance {
    let (texte, discret) = match s.genre {
        Genre::Rappel => (format!("Rappel : {}", s.titre), "Un rappel t'attend dans Suivis."),
        Genre::Garantie if avance => (format!("Garantie : {}, plus que 30 jours.", s.titre), "Une garantie se termine dans 30 jours : ouvre Suivis."),
        Genre::Garantie => (format!("Garantie : {}, dernier jour.", s.titre), "Une garantie se termine : ouvre Suivis."),
        Genre::Colis => (format!("Colis prévu aujourd'hui : {}", s.titre), "Un colis est prévu : ouvre Suivis."),
        Genre::Autre => (format!("Suivi : {}", s.titre), "Un suivi arrive à sa date : ouvre Suivis."),
    };
    Echeance { id: s.id, genre: s.genre, titre: s.titre.clone(), texte, discret }
}
/// Seulement un vrai site, en https. Vide : pas de lien.
fn lien(t: &str) -> Result<String, Panne> {
    let t = t.trim();
    if t.is_empty() { return Ok(String::new()); }
    let refus = || Panne::de("Le lien doit commencer par « https:// ».");
    let u = url::Url::parse(t).map_err(|_| refus())?;
    if u.scheme() != "https" || u.host_str().is_none_or(|h| !h.contains('.')) || !u.username().is_empty() || u.password().is_some() || t.len() > 2000 { return Err(refus()); }
    Ok(u.to_string())
}
fn propre(t: &str, max: usize) -> String { t.trim().chars().filter(|c| !c.is_control() || *c == '\n').take(max).collect() }

impl Suivis {
    pub fn ouvrir(mains: &Arc<Mains>) -> Self { Self::du_fichier(mains.dossiers().racine.join("suivis.json")) }
    fn du_fichier(fichier: PathBuf) -> Self { Suivis { donnees: Mutex::new(mains::lire_json(&fichier).unwrap_or_default()), fichier } }
    pub fn mots_prives() -> Vec<String> { serde_json::from_str::<Value>(MANIFESTE).ok().and_then(|v| serde_json::from_value(v["mots_prives"].clone()).ok()).unwrap_or_default() }
    fn lire<T>(&self, f: impl FnOnce(&Donnees) -> T) -> T { f(&self.donnees.lock().unwrap_or_else(|p| p.into_inner())) }
    /// Tout ou rien : si le disque refuse, rien ne change.
    fn changer<T>(&self, f: impl FnOnce(&mut Donnees) -> Result<T, Panne>) -> Result<T, Panne> {
        let mut g = self.donnees.lock().unwrap_or_else(|p| p.into_inner());
        let mut n = g.clone();
        let r = f(&mut n)?;
        mains::ecrire_json(&self.fichier, &n).map_err(|e| Panne(e.0))?;
        *g = n;
        Ok(r)
    }

    /// Les prochains d'abord, puis sans date, puis ce qui est fait.
    pub fn vue(&self) -> Value {
        let mut l: Vec<Suivi> = self.lire(|d| d.liste.iter().map(|g| g.suivi.clone()).collect());
        l.sort_by_key(|s| { let m = s.date.as_deref().and_then(lire_date).map(|d| d.1); (s.fait, m.is_none(), m, std::cmp::Reverse(s.cree)) });
        json!({ "liste": l })
    }
    pub fn vide(&self) -> bool { self.lire(|d| d.liste.is_empty()) }
    pub fn ordre(&self, o: Ordre) -> Result<(), Panne> { self.ordonner(o, Local::now()) }
    fn ordonner(&self, o: Ordre, t: DateTime<Local>) -> Result<(), Panne> {
        let introuvable = || Panne::de("Introuvable : la page a changé, réessaie.");
        self.changer(|d| {
            match o {
                Ordre::Enregistrer { suivi: mut s } => {
                    (s.titre, s.note, s.lien) = (propre(&s.titre, 120).replace('\n', " "), propre(&s.note, 4000), lien(&s.lien)?);
                    if s.titre.is_empty() { return Err(Panne::de("Donne-lui un nom.")); }
                    s.date = s.date.map(|x| x.trim().to_string()).filter(|x| !x.is_empty());
                    if s.date.as_deref().is_some_and(|x| lire_date(x).is_none()) { return Err(Panne::de("Date illisible.")); }
                    if s.date.is_none() && s.genre == Genre::Rappel { return Err(Panne::de("Un rappel a besoin d'une date.")); }
                    if s.id == 0 {
                        if d.liste.len() >= TROP { return Err(Panne::de("1 000 suivis au plus : supprime les anciens.")); }
                        d.numero += 1;
                        (s.id, s.cree) = (d.numero, t.timestamp_millis());
                        d.liste.push(Garde { suivi: s, depuis: t, dites: vec![] });
                    } else {
                        let g = d.liste.iter_mut().find(|g| g.suivi.id == s.id).ok_or_else(introuvable)?;
                        s.cree = g.suivi.cree;
                        // Une autre date ou un autre genre : les échéances repartent. Le reste ne fait pas sonner deux fois.
                        if (&s.date, s.genre) != (&g.suivi.date, g.suivi.genre) { g.depuis = t; g.dites.clear(); }
                        g.suivi = s;
                    }
                }
                Ordre::Fait { id, fait } => { let g = d.liste.iter_mut().find(|g| g.suivi.id == id).ok_or_else(introuvable)?; g.suivi.fait = fait; if !fait { g.depuis = g.depuis.max(t); } }
                Ordre::Supprimer { id } => { let n = d.liste.len(); d.liste.retain(|g| g.suivi.id != id); if n == d.liste.len() { return Err(introuvable()); } }
            }
            Ok(())
        })
    }

    /// Ce qui est arrivé et n'a pas encore été dit. Chaque échéance n'est rendue qu'une fois : elle est notée comme dite avant d'être rendue.
    /// PC éteint au bon moment : dite à l'ouverture suivante, et seulement la plus récente du même suivi.
    pub fn echeances(&self, maintenant: DateTime<Local>) -> Result<Vec<Echeance>, Panne> {
        if !self.lire(|d| d.liste.iter().any(|g| g.reste().any(|m| m <= maintenant))) { return Ok(vec![]); }
        self.changer(|d| {
            Ok(d.liste.iter_mut().filter_map(|g| {
                let dues: Vec<_> = g.reste().filter(|m| *m <= maintenant).collect();
                let derniere = *dues.iter().max()?;
                g.dites.extend(dues);
                Some(echeance(&g.suivi, moments(&g.suivi).last() != Some(&derniere)))
            }).collect())
        })
    }
    /// Quand se réveiller. `None` : rien à attendre, donc aucun réveil.
    pub fn prochaine(&self) -> Option<DateTime<Local>> { self.lire(|d| d.liste.iter().flat_map(Garde::reste).min()) }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn t(x: &str) -> DateTime<Local> { local(NaiveDateTime::parse_from_str(x, "%Y-%m-%d %H:%M").unwrap()).unwrap() }
    fn s(genre: Genre, titre: &str, date: &str) -> Suivi { Suivi { id: 0, genre, titre: titre.into(), date: (!date.is_empty()).then(|| date.into()), lien: String::new(), note: String::new(), fait: false, cree: 0 } }
    fn neuf() -> (tempfile::TempDir, Suivis) { let d = tempfile::tempdir().unwrap(); let x = Suivis::du_fichier(d.path().join("suivis.json")); (d, x) }
    fn dit(x: &Suivis, quand: &str) -> Vec<String> { x.echeances(t(quand)).unwrap().into_iter().map(|e| e.texte).collect() }

    #[test]
    fn chaque_echeance_une_seule_fois() {
        let (d, x) = neuf();
        let ne = t("2027-01-01 10:00");
        for y in [s(Genre::Rappel, "Dentiste", "2027-01-02T18:30"), s(Genre::Garantie, "Lampe", "2027-03-01"), s(Genre::Colis, "Livre", "2027-01-05"), s(Genre::Autre, "Sans date", "")] { x.ordonner(Ordre::Enregistrer { suivi: y }, ne).unwrap(); }
        assert_eq!(x.prochaine(), Some(t("2027-01-02 18:30")));
        assert!(dit(&x, "2027-01-02 18:29").is_empty());
        assert_eq!(dit(&x, "2027-01-02 18:30"), ["Rappel : Dentiste"]);
        // Relu depuis le disque : toujours une seule fois.
        let x = Suivis::du_fichier(d.path().join("suivis.json"));
        assert!(dit(&x, "2027-01-03 10:00").is_empty());
        assert_eq!(x.prochaine(), Some(t("2027-01-05 09:00")));
        assert_eq!(dit(&x, "2027-01-05 09:00"), ["Colis prévu aujourd'hui : Livre"]);
        assert_eq!(dit(&x, "2027-01-30 09:00"), ["Garantie : Lampe, plus que 30 jours."]);
        assert_eq!(dit(&x, "2027-03-01 12:00"), ["Garantie : Lampe, dernier jour."]);
        assert!(dit(&x, "2028-01-01 12:00").is_empty() && x.prochaine().is_none());
    }
    #[test]
    fn pc_eteint_deja_passe_ou_fait() {
        let (_d, x) = neuf();
        let ne = t("2027-01-01 10:00");
        // Achat noté tard : le « 30 jours avant » est déjà passé, il ne sonne pas.
        x.ordonner(Ordre::Enregistrer { suivi: s(Genre::Garantie, "A", "2027-01-10") }, ne).unwrap();
        // PC éteint pendant les deux échéances : une seule phrase, la dernière.
        x.ordonner(Ordre::Enregistrer { suivi: s(Genre::Garantie, "B", "2027-04-01") }, ne).unwrap();
        x.ordonner(Ordre::Enregistrer { suivi: s(Genre::Rappel, "C", "2027-01-03") }, ne).unwrap();
        x.ordonner(Ordre::Fait { id: 3, fait: true }, ne).unwrap();
        x.ordonner(Ordre::Enregistrer { suivi: s(Genre::Rappel, "Déjà passé", "2026-12-01") }, ne).unwrap();
        assert_eq!(dit(&x, "2027-06-01 10:00"), ["Garantie : A, dernier jour.", "Garantie : B, dernier jour."]);
        assert!(x.prochaine().is_none());
    }
    #[test]
    fn changer_la_date_repart_changer_la_note_non() {
        let (_d, x) = neuf();
        x.ordonner(Ordre::Enregistrer { suivi: s(Genre::Rappel, "A", "2027-01-02T08:00") }, t("2027-01-01 10:00")).unwrap();
        assert_eq!(dit(&x, "2027-01-02 08:00").len(), 1);
        x.ordonner(Ordre::Enregistrer { suivi: Suivi { id: 1, note: "n".into(), ..s(Genre::Rappel, "A", "2027-01-02T08:00") } }, t("2027-01-02 08:05")).unwrap();
        assert!(dit(&x, "2027-01-02 09:00").is_empty());
        x.ordonner(Ordre::Enregistrer { suivi: Suivi { id: 1, ..s(Genre::Rappel, "A", "2027-01-03T08:00") } }, t("2027-01-02 09:05")).unwrap();
        assert_eq!(dit(&x, "2027-01-03 08:00").len(), 1);
    }
    #[test]
    fn refus_et_vue() {
        let (_d, x) = neuf();
        assert!(x.vide() && x.vue()["liste"].as_array().unwrap().is_empty());
        for l in ["http://exemple.fr/", "javascript:alert(1)", "file:///C:/x", "https://", "https://a:b@exemple.fr/", "https://localhost/"] { assert!(x.ordre(Ordre::Enregistrer { suivi: Suivi { lien: l.into(), ..s(Genre::Colis, "x", "") } }).is_err(), "{l}"); }
        for y in [s(Genre::Colis, " ", ""), s(Genre::Rappel, "x", ""), s(Genre::Colis, "x", "demain"), s(Genre::Colis, "x", "2027-02-30")] { assert!(x.ordre(Ordre::Enregistrer { suivi: y }).is_err()); }
        assert!(x.ordre(Ordre::Fait { id: 9, fait: true }).is_err() && x.ordre(Ordre::Supprimer { id: 9 }).is_err());
        // Tel que la page l'envoie.
        let o: Ordre = serde_json::from_value(json!({ "type": "enregistrer", "suivi": { "id": 0, "genre": "colis", "titre": "Livre", "date": null, "lien": "https://suivi.exemple.fr/1?a=b", "note": "", "fait": false } })).unwrap();
        x.ordre(o).unwrap();
        x.ordre(Ordre::Enregistrer { suivi: s(Genre::Garantie, "Lampe", "2099-01-01") }).unwrap();
        let v = x.vue();
        assert_eq!((v["liste"][0]["titre"].as_str(), v["liste"][1]["lien"].as_str(), v["liste"][1]["genre"].as_str()), (Some("Lampe"), Some("https://suivi.exemple.fr/1?a=b"), Some("colis")));
        assert!(v["liste"][0].get("dites").is_none() && v["liste"][0]["cree"].as_i64().unwrap() > 0);
        x.ordre(Ordre::Supprimer { id: 1 }).unwrap();
        assert!(!Suivis::mots_prives().is_empty() && !x.vide());
    }
}
