//! Pronote, en lecture seule. Un petit programme séparé (Python, pronotepy) parle au site ; ici : le QR code, le jeton, et ce qu'on en fait.
//! Le jeton change à chaque connexion : il est rangé dans Windows dès la première ligne, avant tout le reste.

use coeur::{Panne, ARRETE};
use mains::Jeton;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::process::{Command, Stdio};
use std::time::Duration;
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Cours { pub matiere: String, pub debut: String, pub fin: String, pub salle: Option<String>, pub controle: bool,
    /// Annulé ; ou déplacé, autre salle, professeur absent…
    pub annule: bool, pub change: bool }
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Devoir { pub matiere: String, pub pour: String, pub texte: String, pub fait: bool }
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Note { pub matiere: String, pub jour: String, pub note: String, pub sur: String, pub coefficient: String, pub classe: String, pub sujet: String }
impl Note {
    /// Sur 20. Absent : « Absent », « Dispensé »…
    pub fn sur_20(&self) -> Option<f32> {
        let n = |t: &str| t.trim().replace(',', ".").parse::<f32>().ok();
        let (a, b) = (n(&self.note)?, n(&self.sur)?);
        (b > 0.0).then_some(a / b * 20.0)
    }
}
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Contenu { pub cle: String, pub matiere: String, pub jour: String, pub titre: String, pub texte: String }
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Piece { pub cle: String, pub matiere: String, pub jour: String, pub nom: String, pub fichier: String }
/// Ce que Pronote a rendu.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Lu { pub cours: Vec<Cours>, pub devoirs: Vec<Devoir>, pub notes: Vec<Note>, pub contenus: Vec<Contenu>, pub pieces: Vec<Piece>,
    /// Non lus sur Pronote : seulement combien. Rien : Pronote ne l'a pas dit.
    pub informations: Option<u32>, pub messages: Option<u32>,
    /// Les parties que Pronote n'a pas rendues cette fois.
    pub manque: Vec<String> }

/// Le QR code d'une capture d'écran : seulement celui de Pronote, seulement en https.
pub fn qr(image: &[u8]) -> Result<Value, Panne> {
    if image.len() > 20_000_000 { return Err(Panne::de("Image trop lourde.")); }
    let g = image::load_from_memory(image).map_err(|_| Panne::de("Je ne sais pas lire cette image."))?.to_luma8();
    let non = || Panne::de("Je ne vois pas de QR code de Pronote sur cette image. Capture-le en entier, bien net.");
    // Une petite capture se lit mieux agrandie.
    for k in [1, 2, 3] {
        let i = if k == 1 { g.clone() } else if g.width() * k > 4000 { break } else { image::imageops::resize(&g, g.width() * k, g.height() * k, image::imageops::FilterType::Nearest) };
        let mut p = rqrr::PreparedImage::prepare_from_greyscale(i.width() as usize, i.height() as usize, |x, y| i.get_pixel(x as u32, y as u32).0[0]);
        for t in p.detect_grids().iter().filter_map(|g| g.decode().ok()) {
            let v: Value = serde_json::from_str(&t.1).unwrap_or_default();
            if ["login", "jeton"].iter().all(|c| v[c].as_str().is_some_and(|x| !x.is_empty())) && v["url"].as_str().is_some_and(|u| u.starts_with("https://")) {
                return Ok(json!({ "login": v["login"], "jeton": v["jeton"], "url": v["url"] }));
            }
        }
    }
    Err(non())
}

/// Une demande au petit programme. `identifiants` range le nouveau jeton : appelé dès qu'il arrive, même si STOP vient d'être pressé.
pub async fn demander(programme: Command, demande: &Value, jeton: &Jeton, identifiants: &(dyn Fn(&str) -> Result<(), Panne> + Send + Sync)) -> Result<Option<Lu>, Panne> {
    let casse = || Panne::de("Le lecteur de Pronote ne répond pas.");
    let mut c = tokio::process::Command::from(programme);
    let mut enfant = c.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).kill_on_drop(true).spawn().map_err(|_| casse())?;
    let mut entree = enfant.stdin.take().ok_or_else(casse)?;
    entree.write_all(format!("{demande}\n").as_bytes()).await.map_err(|_| casse())?;
    drop(entree);
    let mut lignes = BufReader::new(enfant.stdout.take().ok_or_else(casse)?).lines();
    let (mut range, mut lu, debut) = (false, None, std::time::Instant::now());
    loop {
        let ligne = tokio::select! {
            l = lignes.next_line() => l.map_err(|_| casse())?,
            _ = tokio::time::sleep(Duration::from_millis(200)) => {
                // Avant l'arrivée du nouveau jeton, l'ancien est peut-être déjà mort : on attend un peu pour ne pas perdre la liaison.
                if !jeton.vivant() && (range || debut.elapsed() > Duration::from_secs(20)) { return Err(Panne::de(ARRETE)); }
                if debut.elapsed() > Duration::from_secs(240) { return Err(casse()); }
                continue;
            }
        };
        let Some(l) = ligne else { break };
        let v: Value = serde_json::from_str(&l).map_err(|_| casse())?;
        if let Some(p) = v["panne"].as_str() { return Err(Panne::de(p.chars().take(200).collect::<String>())); }
        if v["identifiants"].is_object() { identifiants(&v["identifiants"].to_string())?; range = true; }
        if v["donnees"].is_object() { lu = Some(serde_json::from_value(v["donnees"].clone()).map_err(|_| casse())?); }
    }
    if range { Ok(lu) } else { Err(casse()) }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex;

    fn faux(script: &str) -> Command { let mut c = Command::new(if cfg!(windows) { "python" } else { "python3" }); c.args(["-X", "utf8", "-c", script]); c }

    #[test]
    fn qr_de_pronote_seulement() {
        let (bon, autre) = (include_bytes!("../essais/qr_invente.png"), include_bytes!("../essais/qr_autre.png"));
        assert_eq!(qr(bon).unwrap()["url"], "https://exemple.invalid/pronote/mobile.eleve.html");
        assert!(qr(autre).is_err() && qr(b"rien").is_err());
    }
    #[tokio::test]
    async fn le_jeton_est_range_avant_tout() {
        let m = mains::Mains::ouvrir(mains::Dossiers { racine: tempfile::tempdir().unwrap().path().into() });
        let vus = Mutex::new(vec![]);
        let garder = |t: &str| { vus.lock().unwrap().push(t.to_string()); Ok(()) };
        let l = demander(faux("import sys,json\nq=json.loads(sys.stdin.readline())\nprint(json.dumps({'identifiants':{'password':q['n']+1}}),flush=True)\nprint(json.dumps({'donnees':{'notes':[{'note':'7,5','sur':'10'}],'inconnu':1}}))"), &json!({ "n": 1 }), &m.arret.jeton(), &garder).await.unwrap().unwrap();
        assert_eq!((l.notes[0].sur_20(), vus.lock().unwrap().as_slice()), (Some(15.0), &["{\"password\":2}".to_string()][..]));
        // STOP : le nouveau jeton est quand même gardé, puis le programme est coupé.
        let (j, t) = (m.arret.jeton(), std::time::Instant::now());
        m.stop();
        let e = demander(faux("import time\ntime.sleep(1)\nprint('{\"identifiants\":{}}',flush=True)\ntime.sleep(30)"), &json!({}), &j, &garder).await.unwrap_err();
        assert!(e.0 == ARRETE && vus.lock().unwrap().len() == 2 && t.elapsed().as_secs() < 15);
        m.reprendre();
        assert_eq!(demander(faux("print('{\"panne\":\"Refusé.\"}')"), &json!({}), &m.arret.jeton(), &garder).await.unwrap_err().0, "Refusé.");
        assert!(demander(faux("print('bonjour')"), &json!({}), &m.arret.jeton(), &garder).await.is_err());
    }
}
