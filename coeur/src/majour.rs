//! Les nouvelles versions de JARVIS : la page « Releases » du projet, sur GitHub. Lecture seule.
//! Rien ne s'installe d'ici : le fichier est rangé, puis `mains` demande l'accord de Kayd.

use crate::Panne;
use mains::{maj, Jeton};
use serde::Serialize;
use serde_json::Value;
use std::path::Path;

pub const PAGE: &str = "https://api.github.com/repos/Kaydzp19/JARVIS/releases";
const FICHIER: &str = "JARVIS-Setup.exe";
const TAILLE_MAX: usize = 1024 * 1024 * 1024;

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Version { pub numero: String, pub notes: String, pub octets: u64, #[serde(skip)] pub adresse: String, #[serde(skip)] pub empreinte: String }

/// Une version publiée, avec un installateur et son empreinte. Sans empreinte, elle est ignorée.
fn lire(v: &Value) -> Option<Version> {
    if v["draft"] == true || v["prerelease"] == true { return None; }
    let numero = v["tag_name"].as_str()?.trim_start_matches('v').to_string();
    maj::version(&numero)?;
    let f = v["assets"].as_array()?.iter().find(|a| a["name"] == FICHIER)?;
    let empreinte = f["digest"].as_str()?.strip_prefix("sha256:")?.to_string();
    let adresse = f["browser_download_url"].as_str()?.to_string();
    if empreinte.len() != 64 || !adresse.starts_with("https://github.com/Kaydzp19/JARVIS/releases/download/") { return None; }
    Some(Version { numero, notes: v["body"].as_str().unwrap_or("").chars().take(1500).collect(), octets: f["size"].as_u64().unwrap_or(0), adresse, empreinte })
}
fn client() -> reqwest::Client { reqwest::Client::builder().user_agent("JARVIS").connect_timeout(std::time::Duration::from_secs(10)).build().expect("client HTTP") }

/// Toutes les versions installables, la plus récente d'abord.
pub async fn versions(page: &str) -> Result<Vec<Version>, Panne> {
    let r = client().get(format!("{page}?per_page=20")).header("accept", "application/vnd.github+json").timeout(std::time::Duration::from_secs(20)).send().await.map_err(|_| Panne::de("GitHub ne répond pas."))?;
    if !r.status().is_success() { return Err(Panne(format!("GitHub refuse ({}).", r.status().as_u16()))); }
    let v: Vec<Value> = r.json().await.map_err(|_| Panne::de("Réponse illisible de GitHub."))?;
    let mut l: Vec<Version> = v.iter().filter_map(lire).collect();
    l.sort_by_key(|x| std::cmp::Reverse(maj::version(&x.numero)));
    Ok(l)
}
/// La plus récente, si elle est plus récente que celle-ci.
pub fn plus_recente(l: &[Version], actuelle: &str) -> Option<Version> { l.first().filter(|x| maj::version(&x.numero) > maj::version(actuelle)).cloned() }

pub async fn telecharger(racine: &Path, v: &Version, j: &Jeton, suivi: &(dyn Fn(usize, u64) + Send + Sync)) -> Result<(), Panne> {
    let mut r = client().get(&v.adresse).send().await.map_err(|_| Panne::de("Téléchargement impossible."))?;
    if !r.status().is_success() { return Err(Panne(format!("GitHub refuse ({}).", r.status().as_u16()))); }
    let mut o = Vec::new();
    while let Some(m) = r.chunk().await.map_err(|_| Panne::de("Téléchargement coupé."))? {
        if !j.vivant() { return Err(Panne::de(crate::ARRETE)); }
        o.extend_from_slice(&m);
        if o.len() > TAILLE_MAX { return Err(Panne::de("Fichier trop gros.")); }
        suivi(o.len(), v.octets);
    }
    maj::ranger(racine, &v.numero, &o, &v.empreinte).map_err(|e| Panne(e.0))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    fn page(tag: &str, digest: Value, url: &str) -> Value { json!({ "tag_name": tag, "draft": false, "prerelease": false, "body": "", "assets": [{ "name": FICHIER, "size": 9, "digest": digest, "browser_download_url": url }] }) }
    #[test]
    fn seules_les_vraies_versions_comptent() {
        let (e, u) = (json!(format!("sha256:{}", "a".repeat(64))), "https://github.com/Kaydzp19/JARVIS/releases/download/v0.2.0/JARVIS-Setup.exe");
        let v = lire(&page("v0.2.0", e.clone(), u)).unwrap();
        assert!(plus_recente(&[v.clone()], "0.1.0").is_some() && plus_recente(&[v.clone()], "0.2.0").is_none() && plus_recente(&[v], "0.10.0").is_none());
        for x in [page("v0.2.0", json!(null), u), page("dernier", e.clone(), u), page("v0.2.0", e.clone(), "https://exemple.com/JARVIS-Setup.exe"), json!({ "tag_name": "v0.2.0", "draft": true })] { assert!(lire(&x).is_none(), "{x}"); }
    }
    #[tokio::test]
    #[ignore = "demande Internet"]
    async fn la_vraie_page() { println!("{:?}", versions(PAGE).await.map(|l| l.len())); }
}
