//! Ce que l'Entraîneur lit sur le web : des pages de sites libres (Wikipédia, Vikidia, Wikiversité), par leur accès officiel.
//!
//! Rien de Kayd ne peut partir : les recherches sont écrites ici, dans le code, une liste par type de tâche. Aucune IA ne les choisit,
//! et ce module ne reçoit jamais une demande, une note ou un nom. Les pages lues sont des données, jamais des ordres.

use super::Apprendre;
use crate::Panne;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::time::Duration;

const ENCYCLOPEDIE: &str = "https://fr.wikipedia.org";
const SECONDE: &str = "https://fr.vikidia.org";
const COURS_LIBRES: &str = "https://fr.wikiversity.org";
/// Une page qui arrive de l'extérieur : bornée.
const OCTETS: usize = 600_000;
const TEXTE: usize = 6000;

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Page { pub site: String, pub titre: String, pub texte: String }

/// Les recherches permises : générales, sur la façon de faire. Rien d'autre ne sort.
pub fn recherches(genre: &str) -> &'static [&'static str] {
    match genre {
        "resumer" => &["méthode du résumé de texte", "prise de notes synthèse", "compte rendu de réunion"],
        "chercher" => &["recherche documentaire méthode", "évaluer la fiabilité d'une source", "comparaison de produits critères"],
        "calculer" => &["résolution de problème arithmétique", "erreurs fréquentes proportionnalité", "pourcentage calcul exemples"],
        "organiser" => &["gestion du temps priorités", "planification de tâches méthode", "liste de tâches organisation"],
        "ecrire" => &["rédaction technique clarté", "courrier formel rédaction", "fautes fréquentes français"],
        "ranger" => &["classement de documents méthode", "nommage de fichiers"],
        "rassembler" => &["synthèse de documents méthode", "travail en équipe répartition"],
        _ => &["répondre à une question méthode", "erreurs de raisonnement", "expliquer simplement vulgarisation"],
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub(crate) struct Compteur { jour: String, faites: u32, /** Le site a dit non : plus rien avant demain. */ refuse: bool }

impl Apprendre {
    /// Une recherche de plus aujourd'hui ? Compte avant de partir : une panne compte aussi.
    fn sortir(&self) -> Result<(), Panne> {
        let jour = chrono::Local::now().format("%Y-%m-%d").to_string();
        let mut c: Compteur = super::lire(&self.mains, "", "web.json");
        if c.jour != jour { c = Compteur { jour, ..Default::default() }; }
        if c.refuse { return Err(Panne::de("Le site a demandé d'attendre : reprise demain.")); }
        if c.faites >= self.reglages().web { return Err(Panne::de("Le plafond de recherches du jour est atteint.")); }
        c.faites += 1;
        super::ecrire(&self.mains, "", "web.json", &c)
    }
    pub fn recherches_du_jour(&self) -> u32 { let c: Compteur = super::lire(&self.mains, "", "web.json"); if c.jour == chrono::Local::now().format("%Y-%m-%d").to_string() { c.faites } else { 0 } }
    async fn demander(&self, site: &str, suite: &[(&str, &str)]) -> Result<Value, Panne> {
        self.sortir()?;
        // Un accès sans compte : dix demandes par minute au plus, l'une après l'autre.
        if !cfg!(test) { tokio::time::sleep(Duration::from_secs(7)).await; }
        let base = [("action", "query"), ("format", "json"), ("formatversion", "2"), ("prop", "extracts"), ("explaintext", "1"), ("exlimit", "1"), ("exchars", "6000"), ("maxlag", "5")];
        let adresse = reqwest::Url::parse_with_params(&format!("{site}/w/api.php"), base.iter().chain(suite)).map_err(|e| Panne::de(e.to_string()))?;
        let http = reqwest::Client::builder().timeout(Duration::from_secs(20)).redirect(reqwest::redirect::Policy::none()).user_agent(concat!("JARVIS/", env!("CARGO_PKG_VERSION"))).build().map_err(|e| Panne::de(e.to_string()))?;
        let mut r = http.get(adresse).send().await.map_err(|_| Panne::de("Le site ne répond pas."))?;
        if !r.status().is_success() {
            let mut c: Compteur = super::lire(&self.mains, "", "web.json");
            c.refuse = true;
            let _ = super::ecrire(&self.mains, "", "web.json", &c);
            return Err(Panne::de("Le site a demandé d'attendre : reprise demain."));
        }
        let mut b = Vec::new();
        while let Some(m) = r.chunk().await.map_err(|_| Panne::de("Page coupée."))? { b.extend_from_slice(&m); if b.len() > OCTETS { return Err(Panne::de("Page trop longue.")); } }
        serde_json::from_slice(&b).map_err(|_| Panne::de("Page illisible."))
    }
    /// Une page prise au hasard, puis la page du même sujet sur un second site, écrite par d'autres gens.
    pub(crate) async fn deux_sources(&self) -> Result<Option<(Page, Page)>, Panne> { self.deux_sources_sur(SECONDE, ENCYCLOPEDIE).await }
    async fn deux_sources_sur(&self, un: &str, deux: &str) -> Result<Option<(Page, Page)>, Panne> {
        let Some(a) = page(un, &self.demander(un, &[("generator", "random"), ("grnnamespace", "0"), ("grnlimit", "1")]).await?) else { return Ok(None) };
        let b = self.demander(deux, &[("titles", a.titre.as_str()), ("redirects", "1")]).await?;
        Ok(page(deux, &b).map(|b| (a, b)))
    }
    /// Une page sur la façon de faire ce type de tâche.
    pub(crate) async fn methode(&self, genre: &str, tour: usize) -> Result<Option<Page>, Panne> {
        let l = recherches(genre);
        let site = if tour % 2 == 0 { COURS_LIBRES } else { ENCYCLOPEDIE };
        let v = self.demander(site, &[("generator", "search"), ("gsrsearch", l[tour % l.len()]), ("gsrnamespace", "0"), ("gsrlimit", "1")]).await?;
        Ok(page(site, &v))
    }
}
fn page(site: &str, v: &Value) -> Option<Page> {
    let p = v["query"]["pages"].as_array()?.first()?;
    let texte: String = p["extract"].as_str()?.chars().filter(|c| !c.is_control() || *c == '\n').take(TEXTE).collect();
    (texte.chars().count() > 400).then(|| Page { site: site.trim_start_matches("https://").into(), titre: p["title"].as_str().unwrap_or("").chars().take(150).collect(), texte })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::sensible::{niveau, Niveau};
    use std::sync::{Arc, Mutex};
    use tokio::io::{AsyncReadExt, AsyncWriteExt};

    #[test]
    fn les_recherches_sont_generales() {
        for g in ["resumer", "chercher", "calculer", "organiser", "ecrire", "ranger", "rassembler", "repondre", "juger"] {
            for r in recherches(g) { assert!(niveau(r, &[]) == Niveau::Libre && !r.chars().any(|c| c.is_ascii_digit() || c == '@' || c.is_uppercase()), "{r}"); }
        }
    }
    #[tokio::test]
    async fn deux_sites_un_plafond_et_un_refus() {
        let l = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let ici = format!("http://{}", l.local_addr().unwrap());
        let recu: Arc<Mutex<Vec<String>>> = Arc::default();
        let r2 = recu.clone();
        tokio::spawn(async move { loop {
            let (mut s, _) = l.accept().await.unwrap();
            let mut b = [0u8; 8192];
            let n = s.read(&mut b).await.unwrap();
            let t = String::from_utf8_lossy(&b[..n]).into_owned();
            let refus = r2.lock().unwrap().len() >= 2;
            r2.lock().unwrap().push(t);
            let corps = serde_json::json!({ "query": { "pages": [{ "title": "Tour Eiffel", "extract": "La tour date de 1889. ".repeat(30) }] } }).to_string();
            let _ = s.write_all(format!("HTTP/1.1 {}\r\nConnection: close\r\n\r\n{corps}", if refus { "429 Trop" } else { "200 OK" }).as_bytes()).await;
        } });
        let d = tempfile::tempdir().unwrap();
        let a = Apprendre::ouvrir(Arc::new(mains::Mains::ouvrir(mains::Dossiers { racine: d.path().into() })));
        let (x, y) = a.deux_sources_sur(&ici, &ici).await.unwrap().unwrap();
        assert!(x.titre == "Tour Eiffel" && y.texte.contains("1889") && recu.lock().unwrap()[1].contains("titles=Tour"));
        assert!(a.deux_sources_sur(&ici, &ici).await.is_err() && a.recherches_du_jour() == 3);
        // Refusé une fois : plus rien ne part aujourd'hui.
        assert!(a.deux_sources_sur(&ici, &ici).await.is_err() && recu.lock().unwrap().len() == 3);
        let d = tempfile::tempdir().unwrap();
        let a = Apprendre::ouvrir(Arc::new(mains::Mains::ouvrir(mains::Dossiers { racine: d.path().into() })));
        a.regler(super::super::jeu::Reglages { web: 0, ..Default::default() }).unwrap();
        assert!(a.deux_sources_sur(&ici, &ici).await.unwrap_err().0.contains("plafond"));
    }
}
