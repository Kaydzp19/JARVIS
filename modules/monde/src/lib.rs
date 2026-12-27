//! Le module Monde : ce qui vient de l'extérieur. Chaque source a son interrupteur, et tout est coupé par défaut.

pub mod mails;
pub mod meteo;
pub mod veille;
pub mod youtube;

use chrono::{DateTime, Duration, Local};
use coeur::{Coeur, Panne};
use mails::{Genre, Mail};
use mains::Jeton;
use meteo::{Meteo, Ville};
use reqwest::{redirect, Client};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use veille::{Flux, Nouvelle};

const MANIFESTE: &str = include_str!("../manifeste.json");
const SECRET: &str = "Mails iCloud";
const METEO: &str = "https://api.open-meteo.com";
const LIEUX: &str = "https://geocoding-api.open-meteo.com";

pub(crate) fn client() -> Client {
    // Une redirection n'est suivie que vers une adresse elle aussi permise.
    let suivre = redirect::Policy::custom(|a| if a.previous().len() > 4 || veille::permise(a.url().as_str()).is_err() { a.stop() } else { a.follow() });
    Client::builder().redirect(suivre).timeout(std::time::Duration::from_secs(25)).user_agent("JARVIS").build().expect("client HTTP")
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
struct Suivi { lu: Option<DateTime<Local>>, essai: Option<DateTime<Local>>, panne: String }
impl Suivi {
    fn du(&self, minutes: i64) -> bool { self.essai.is_none_or(|t| Local::now() - t > Duration::minutes(minutes)) }
    fn noter<T>(&mut self, r: &Result<T, Panne>) { self.essai = Some(Local::now()); match r { Ok(_) => { self.lu = self.essai; self.panne.clear(); } Err(p) => self.panne = p.0.clone() } }
}
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
struct Donnees {
    meteo_active: bool, ville: Option<Ville>, meteo: Meteo, meteo_suivi: Suivi,
    veille_active: bool, flux: Vec<Flux>, nouvelles: Vec<Nouvelle>, veille_suivi: Suivi,
    mails_actifs: bool, identifiant: String, mails: Vec<Mail>, mails_suivi: Suivi,
    /// Villes posées sur la carte par Kayd.
    lieux: Vec<Ville>,
}
impl Default for Donnees {
    fn default() -> Self { Donnees { meteo_active: false, ville: None, meteo: Meteo::default(), meteo_suivi: Suivi::default(), veille_active: false, flux: vec![], nouvelles: vec![], veille_suivi: Suivi::default(), mails_actifs: false, identifiant: String::new(), mails: vec![], mails_suivi: Suivi::default(), lieux: vec![] } }
}

pub struct Monde { pub youtube: youtube::Youtube, coeur: Arc<Coeur>, fichier: PathBuf, donnees: Mutex<Donnees>, http: std::sync::OnceLock<Client>, un: tokio::sync::Mutex<()> }

#[derive(Debug, Deserialize)]
#[serde(tag = "quoi", rename_all = "snake_case")]
pub enum Ordre {
    Meteo { active: bool, ville: Option<Ville> },
    Veille { active: bool },
    Flux { adresse: String, actif: bool },
    FluxAjouter { nom: String, theme: String, adresse: String },
    FluxRetirer { adresse: String },
    Mails { actifs: bool },
    MailsOublier,
    MeteoOublier,
    LieuAjouter { ville: Ville },
    LieuRetirer { nom: String },
}

impl Monde {
    pub fn ouvrir(coeur: Arc<Coeur>) -> Self {
        let fichier = coeur.mains.dossiers().racine.join("modules").join("monde.json");
        Monde { youtube: youtube::Youtube::ouvrir(&coeur.mains), donnees: Mutex::new(mains::lire_json(&fichier).unwrap_or_default()), fichier, coeur, http: Default::default(), un: Default::default() }
    }
    pub fn mots_prives() -> Vec<String> { serde_json::from_str::<Value>(MANIFESTE).ok().and_then(|v| serde_json::from_value(v["mots_prives"].clone()).ok()).unwrap_or_default() }
    /// Créé au premier besoin : une source coupée n'ouvre rien.
    fn http(&self) -> &Client { self.http.get_or_init(client) }
    fn lire<T>(&self, f: impl FnOnce(&Donnees) -> T) -> T { f(&self.donnees.lock().unwrap_or_else(|p| p.into_inner())) }
    fn changer<T>(&self, f: impl FnOnce(&mut Donnees) -> Result<T, Panne>) -> Result<T, Panne> {
        let mut g = self.donnees.lock().unwrap_or_else(|p| p.into_inner());
        let mut n = g.clone();
        let r = f(&mut n)?;
        if let Some(d) = self.fichier.parent() { std::fs::create_dir_all(d).map_err(|e| Panne::de(e.to_string()))?; }
        mains::ecrire_json(&self.fichier, &n).map_err(|e| Panne(e.0))?;
        *g = n;
        Ok(r)
    }

    pub fn vue(&self) -> Value {
        self.lire(|d| json!({
            "meteo": { "active": d.meteo_active, "ville": d.ville, "donnees": d.meteo_suivi.lu.map(|_| &d.meteo), "suivi": d.meteo_suivi },
            "veille": { "active": d.veille_active, "flux": d.flux, "nouvelles": d.nouvelles.iter().take(150).map(|n| json!({ "titre": n.titre, "lien": n.lien, "source": n.source, "theme": n.theme, "t": n.t.timestamp_millis(), "resume": n.resume })).collect::<Vec<_>>(), "themes": veille::THEMES, "proposes": veille::proposes().into_iter().filter(|p| !d.flux.iter().any(|f| f.adresse == p.adresse)).collect::<Vec<_>>(), "suivi": d.veille_suivi },
            "mails": { "actifs": d.mails_actifs, "relie": !d.identifiant.is_empty(), "liste": d.mails.iter().map(|m| { let mut v = json!(m); v["t"] = json!(m.t.timestamp_millis()); v }).collect::<Vec<_>>(), "suivi": d.mails_suivi },
            "lieux": d.lieux }))
    }

    pub fn ordre(&self, o: Ordre) -> Result<(), Panne> {
        if matches!(o, Ordre::MailsOublier) { self.coeur.mains.secret_oublier(SECRET).map_err(|e| Panne(e.0))?; }
        self.changer(|d| {
            match o {
                Ordre::Meteo { active, ville } => {
                    if let Some(v) = ville { if d.ville.as_ref() != Some(&v) { d.meteo = Meteo::default(); d.meteo_suivi = Suivi::default(); } d.ville = Some(v); }
                    if active && d.ville.is_none() { return Err(Panne::de("Choisis d'abord ta ville.")); }
                    d.meteo_active = active;
                }
                Ordre::Veille { active } => d.veille_active = active,
                Ordre::Flux { adresse, actif } => { let f = d.flux.iter_mut().find(|f| f.adresse == adresse).ok_or(Panne::de("Site introuvable."))?; f.actif = actif; f.panne.clear(); if actif { d.veille_suivi.essai = None; } }
                Ordre::FluxAjouter { nom, theme, adresse } => {
                    let a = veille::permise(&adresse)?.to_string();
                    if nom.trim().is_empty() || !veille::THEMES.contains(&theme.as_str()) { return Err(Panne::de("Il faut un nom et un sujet.")); }
                    if d.flux.iter().any(|f| f.adresse == a) { return Err(Panne::de("Ce site est déjà dans la liste.")); }
                    d.flux.push(Flux { nom: nom.trim().chars().take(60).collect(), theme, adresse: a, actif: true, panne: String::new() });
                    d.veille_suivi.essai = None;
                }
                Ordre::FluxRetirer { adresse } => { let nom = d.flux.iter().find(|f| f.adresse == adresse).map(|f| f.nom.clone()); d.flux.retain(|f| f.adresse != adresse); if let Some(n) = nom { d.nouvelles.retain(|x| x.source != n); } }
                Ordre::Mails { actifs } => { if actifs && d.identifiant.is_empty() { return Err(Panne::de("Relie d'abord ta boîte.")); } d.mails_actifs = actifs; }
                Ordre::MailsOublier => { d.mails_actifs = false; d.identifiant.clear(); d.mails.clear(); d.mails_suivi = Suivi::default(); }
                Ordre::MeteoOublier => { d.meteo_active = false; d.ville = None; d.meteo = Meteo::default(); d.meteo_suivi = Suivi::default(); }
                Ordre::LieuAjouter { ville } => { if d.lieux.len() >= 60 { return Err(Panne::de("60 lieux au plus.")); } if !(-90.0..=90.0).contains(&ville.lat) || !(-180.0..=180.0).contains(&ville.lon) { return Err(Panne::de("Lieu impossible.")); } d.lieux.retain(|v| v.nom != ville.nom); d.lieux.push(ville); }
                Ordre::LieuRetirer { nom } => d.lieux.retain(|v| v.nom != nom),
            }
            Ok(())
        })
    }

    pub async fn villes(&self, nom: &str) -> Result<Vec<Ville>, Panne> { meteo::villes(self.http(), LIEUX, nom).await }

    pub async fn meteo_lire(&self) -> Result<(), Panne> {
        let v = self.lire(|d| d.ville.clone().filter(|_| d.meteo_active)).ok_or(Panne::de("La météo est coupée."))?;
        let r = meteo::lire(self.http(), METEO, &v).await;
        self.changer(|d| { d.meteo_suivi.noter(&r); if let Ok(m) = &r { d.meteo = m.clone(); } Ok(()) })?;
        r.map(|_| ())
    }
    pub async fn veille_lire(&self) -> Result<(), Panne> {
        let l: Vec<Flux> = self.lire(|d| if d.veille_active { d.flux.iter().filter(|f| f.actif).cloned().collect() } else { vec![] });
        if l.is_empty() { return Err(Panne::de("Allume la veille et au moins un site.")); }
        let r = futures_util::future::join_all(l.into_iter().map(|f| async { let r = veille::lire(self.http(), &f).await; (f, r) })).await;
        let bilan = if r.iter().all(|x| x.1.is_err()) { Err(Panne::de("Aucun site n'a répondu.")) } else { Ok(()) };
        self.changer(|d| {
            for (f, r) in r {
                if let Some(x) = d.flux.iter_mut().find(|x| x.adresse == f.adresse) { x.panne = r.as_ref().err().map(|p| p.0.clone()).unwrap_or_default(); }
                if let Ok(l) = r { veille::joindre(&mut d.nouvelles, l); }
            }
            d.veille_suivi.noter(&bilan);
            Ok(())
        })?;
        bilan
    }

    /// Relie la boîte : le mot de passe d'application est essayé, puis rangé dans Windows.
    pub async fn mails_lier(&self, identifiant: &str, secret: &str) -> Result<(), Panne> {
        let (i, s) = (identifiant.trim(), secret.trim());
        if !i.contains('@') || s.is_empty() { return Err(Panne::de("Il faut ton adresse iCloud et un mot de passe d'application.")); }
        // On ne demande rien d'autre que « est-ce que la porte s'ouvre ? » : tous les mails seront relevés ensuite.
        mails::icloud(i, s, &[]).await?;
        self.coeur.mains.secret_garder(SECRET, s).map_err(|e| Panne(e.0))?;
        self.changer(|d| { d.identifiant = i.into(); d.mails_actifs = true; d.mails_suivi = Suivi::default(); Ok(()) })
    }
    /// Relève les nouveaux mails, puis les trie un par un. Rend le nombre d'urgences nouvelles.
    pub async fn mails_lire(&self, j: &Jeton, avance: &(dyn Fn() + Send + Sync)) -> Result<usize, Panne> {
        let _un = self.un.lock().await;
        let (i, connus) = self.lire(|d| (d.identifiant.clone(), d.mails.iter().filter(|m| m.genre.is_some()).map(|m| m.uid).collect::<Vec<_>>()));
        if i.is_empty() || !self.lire(|d| d.mails_actifs) { return Err(Panne::de("Les mails sont coupés.")); }
        let s = self.coeur.mains.secret_lire(SECRET).ok_or(Panne::de("Le mot de passe d'application n'est plus dans Windows : relie ta boîte."))?;
        let r = mails::icloud(&i, &s, &connus).await;
        self.changer(|d| { d.mails_suivi.noter(&r); Ok(()) })?;
        let mut l = r?;
        for m in &l { self.garder(&m.mail)?; }
        avance();
        let mut urgents = 0;
        for m in &mut l {
            if !j.vivant() { return Err(Panne::de(coeur::ARRETE)); }
            mails::trier(&self.coeur, m, j).await?;
            urgents += usize::from(m.mail.genre == Some(Genre::Urgent) && !m.mail.lu);
            self.garder(&m.mail)?;
            avance();
        }
        Ok(urgents)
    }
    fn garder(&self, m: &Mail) -> Result<(), Panne> {
        self.changer(|d| {
            // Coupée pendant la lecture : rien n'est gardé.
            if !d.mails_actifs { return Err(Panne::de("Les mails sont coupés.")); }
            d.mails.retain(|x| x.uid != m.uid && Local::now() - x.t < Duration::days(8));
            d.mails.push(m.clone());
            d.mails.sort_by(|a, b| b.t.cmp(&a.t));
            Ok(())
        })
    }

    /// Ce qui est à relire maintenant : météo chaque heure, veille toutes les 2 heures, mails tous les quarts d'heure.
    pub fn du(&self) -> (bool, bool, bool) {
        self.lire(|d| (d.meteo_active && d.meteo_suivi.du(60), d.veille_active && d.flux.iter().any(|f| f.actif) && d.veille_suivi.du(120), d.mails_actifs && d.mails_suivi.du(15)))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn monde() -> (tempfile::TempDir, Monde) {
        let d = tempfile::tempdir().unwrap();
        let m = Monde::ouvrir(Arc::new(Coeur::ouvrir(Arc::new(mains::Mains::ouvrir(mains::Dossiers { racine: d.path().join("donnees") })), coeur::ollama::Ollama::a_l_adresse("http://127.0.0.1:9"))));
        (d, m)
    }
    #[tokio::test]
    async fn tout_est_coupe_au_depart() {
        let (_d, m) = monde();
        assert_eq!(m.du(), (false, false, false));
        assert!(m.meteo_lire().await.is_err() && m.veille_lire().await.is_err() && m.mails_lire(&m.coeur.mains.arret.jeton(), &|| {}).await.is_err());
        assert!(m.http.get().is_none(), "rien n'a été ouvert vers l'extérieur");
        assert!(m.ordre(Ordre::Meteo { active: true, ville: None }).is_err() && m.ordre(Ordre::Mails { actifs: true }).is_err());
        assert!(m.ordre(Ordre::FluxAjouter { nom: "x".into(), theme: "IA".into(), adresse: "https://192.168.0.1/".into() }).is_err());
    }
    #[test]
    fn retirer_un_site_retire_ses_nouvelles() {
        let (_d, m) = monde();
        assert!(m.lire(|d| d.flux.is_empty()), "aucun site au départ");
        let f = veille::proposes().remove(0);
        m.ordre(Ordre::FluxAjouter { nom: f.nom.clone(), theme: f.theme.clone(), adresse: f.adresse.clone() }).unwrap();
        m.changer(|d| { d.nouvelles.push(Nouvelle { titre: "t".into(), lien: "l".into(), source: f.nom.clone(), theme: f.theme.clone(), t: Local::now(), resume: String::new() }); Ok(()) }).unwrap();
        m.ordre(Ordre::FluxRetirer { adresse: f.adresse }).unwrap();
        assert!(m.lire(|d| d.nouvelles.is_empty()) && Monde::ouvrir(m.coeur.clone()).lire(|d| d.flux.is_empty()));
    }
}
