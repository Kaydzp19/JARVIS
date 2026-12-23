//! Télécharger un gros fichier précis (un modèle), sur un clic de Kayd. Adresse et empreinte sont écrites dans le code :
//! un fichier qui n'est pas exactement celui attendu est jeté.

use crate::{ou_stop, Panne};
use mains::Jeton;
use sha2::{Digest, Sha256};
use std::io::Write;
use std::path::Path;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Fichier { pub nom: &'static str, pub adresse: &'static str, pub octets: u64, pub empreinte: &'static str }

fn permise(u: &reqwest::Url) -> bool {
    let h = u.host_str().unwrap_or("");
    u.scheme() == "https" && ["huggingface.co", "hf.co"].iter().any(|d| h == *d || h.ends_with(&format!(".{d}")))
}
/// Déjà là, entier ? La taille suffit : l'empreinte a été vérifiée à l'arrivée.
pub fn present(dossier: &Path, f: &Fichier) -> bool { std::fs::metadata(dossier.join(f.nom)).is_ok_and(|m| m.is_file() && m.len() == f.octets) }

pub async fn telecharger(dossier: &Path, f: &Fichier, jeton: &Jeton, suivi: &(dyn Fn(u64, u64) + Send + Sync)) -> Result<(), Panne> {
    if present(dossier, f) { return Ok(()); }
    let coupe = |_| Panne::de("Le téléchargement a été coupé. Réessaie.");
    let http = reqwest::Client::builder().connect_timeout(std::time::Duration::from_secs(20)).read_timeout(std::time::Duration::from_secs(60)).user_agent("JARVIS")
        .redirect(reqwest::redirect::Policy::custom(|a| if a.previous().len() < 5 && permise(a.url()) { a.follow() } else { a.stop() })).build().map_err(coupe)?;
    let u = reqwest::Url::parse(f.adresse).ok().filter(permise).ok_or(Panne::de("Adresse de téléchargement refusée."))?;
    let mut r = ou_stop(jeton, http.get(u).send()).await?.map_err(coupe)?;
    if !r.status().is_success() { return Err(Panne::de(format!("Le site a répondu {}.", r.status().as_u16()))); }
    std::fs::create_dir_all(dossier).map_err(|_| Panne::de("Dossier impossible à créer."))?;
    let partiel = dossier.join(format!("{}.partiel", f.nom));
    let place = |_| Panne::de("Pas assez de place sur le disque.");
    let fait = async {
        let mut s = std::fs::File::create(&partiel).map_err(place)?;
        let (mut h, mut n) = (Sha256::new(), 0u64);
        while let Some(m) = ou_stop(jeton, r.chunk()).await?.map_err(coupe)? {
            n += m.len() as u64;
            if n > f.octets { break; }
            h.update(&m);
            s.write_all(&m).map_err(place)?;
            suivi(n, f.octets);
        }
        s.sync_all().map_err(place)?;
        let e: String = h.finalize().iter().map(|o| format!("{o:02x}")).collect();
        if n != f.octets || e != f.empreinte { return Err(Panne::de("Le fichier reçu n'est pas le bon : il a été jeté.")); }
        Ok(())
    }.await;
    if let Err(p) = fait { let _ = std::fs::remove_file(&partiel); return Err(p); }
    std::fs::rename(&partiel, dossier.join(f.nom)).map_err(place)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn seulement_le_site_des_modeles() {
        for (u, ok) in [("https://huggingface.co/x", true), ("https://us.aws.cdn.hf.co/x", true), ("http://huggingface.co/x", false), ("https://huggingface.co.pirate.fr/x", false), ("https://pirate-hf.co/x", false)] { assert_eq!(permise(&reqwest::Url::parse(u).unwrap()), ok, "{u}"); }
    }
}
