//! Mettre JARVIS à jour, et revenir à la version d'avant si la nouvelle ne s'ouvre pas.
//! Le fichier vient de la page du projet sur GitHub (voir `coeur::majour`). Ici, il est comparé à son empreinte
//! juste avant d'être lancé, et rien ne se lance sans le verrou « Modifier le système ».

use crate::{rangement, Refus};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

/// Une nouvelle version qui ne s'est pas ouverte correctement 2 fois : on propose de revenir en arrière.
const ESSAIS: u32 = 2;

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Etat {
    /// Version -> empreinte de son installateur, gardé dans « majs ».
    pub installateurs: std::collections::BTreeMap<String, String>,
    /// Celle d'avant la dernière mise à jour.
    pub avant: String,
    pub vers: String,
    pub ouvertures: u32,
    pub bonne: bool,
}

pub fn dossier(racine: &Path) -> PathBuf { racine.join("majs") }
pub fn etat(racine: &Path) -> Etat { rangement::lire_json(&dossier(racine).join("etat.json")).unwrap_or_default() }
fn garder(racine: &Path, e: &Etat) -> Result<(), Refus> { std::fs::create_dir_all(dossier(racine))?; rangement::ecrire_json(&dossier(racine).join("etat.json"), e) }

/// « 1.2.3 », et rien d'autre : ce texte finit dans un nom de fichier.
pub fn version(t: &str) -> Option<[u32; 3]> {
    let l: Vec<u32> = t.split('.').map(|x| if x.is_empty() || x.len() > 6 || !x.bytes().all(|b| b.is_ascii_digit()) { None } else { x.parse().ok() }).collect::<Option<_>>()?;
    l.try_into().ok()
}
/// L'empreinte entière, celle que GitHub annonce (ailleurs dans JARVIS, une moitié suffit).
fn sha256(o: &[u8]) -> String { use sha2::Digest; sha2::Sha256::digest(o).iter().map(|x| format!("{x:02x}")).collect() }
fn fichier(racine: &Path, v: &str) -> PathBuf { dossier(racine).join(format!("JARVIS-Setup-{v}.exe")) }

/// Range un installateur téléchargé, s'il est bien celui annoncé.
pub fn ranger(racine: &Path, v: &str, octets: &[u8], attendue: &str) -> Result<(), Refus> {
    if version(v).is_none() { return Err(Refus::de("Numéro de version illisible.")); }
    if octets.len() < 1000 || !octets.starts_with(b"MZ") || !sha256(octets).eq_ignore_ascii_case(attendue) { return Err(Refus::de("Le fichier reçu n'est pas celui annoncé : il est jeté.")); }
    rangement::ecrire_atomique(&fichier(racine, v), octets)?;
    let mut e = etat(racine);
    e.installateurs.insert(v.into(), attendue.to_lowercase());
    // On ne garde que la version actuelle, celle d'avant et la nouvelle.
    let actuelle = env!("CARGO_PKG_VERSION");
    let trop: Vec<String> = e.installateurs.keys().filter(|k| ![v, actuelle, e.avant.as_str()].contains(&k.as_str())).cloned().collect();
    for k in trop { e.installateurs.remove(&k); let _ = std::fs::remove_file(fichier(racine, &k)); }
    garder(racine, &e)
}
/// L'installateur de cette version, comparé à son empreinte à l'instant.
pub fn pret(racine: &Path, v: &str) -> Result<PathBuf, Refus> {
    let attendue = version(v).and_then(|_| etat(racine).installateurs.get(v).cloned()).ok_or(Refus::de("Cette version n'est pas sur le PC."))?;
    let f = fichier(racine, v);
    if sha256(&std::fs::read(&f)?) != attendue { return Err(Refus::de("L'installateur a changé depuis son téléchargement : je ne le lance pas.")); }
    Ok(f)
}
/// Prépare l'installateur : il part quand JARVIS est en train de se fermer (`partir`), puis le rouvre. Appelé par `executer`, après l'accord de Kayd.
pub(crate) fn lancer(racine: &Path, v: &str) -> Result<(), Refus> {
    let f = pret(racine, v)?;
    let mut e = etat(racine);
    let actuelle = env!("CARGO_PKG_VERSION");
    if version(v) != version(actuelle) { e.avant = actuelle.into(); }
    (e.vers, e.ouvertures, e.bonne) = (v.into(), 0, false);
    garder(racine, &e)?;
    *PRET.lock().unwrap_or_else(|p| p.into_inner()) = Some(f);
    Ok(())
}
static PRET: std::sync::Mutex<Option<PathBuf>> = std::sync::Mutex::new(None);
/// Le tout dernier geste de JARVIS qui se ferme. Lancé plus tôt, l'installateur trouverait JARVIS à moitié fermé et renoncerait.
pub fn partir() {
    let Some(f) = PRET.lock().unwrap_or_else(|p| p.into_inner()).take() else { return };
    crate::garde::lever();
    // /P : une petite barre, aucune question. /R : rouvrir JARVIS à la fin.
    if std::process::Command::new(f).args(["/P", "/R"]).spawn().is_err() { if let Ok(e) = std::env::current_exe() { let _ = std::process::Command::new(e).spawn(); } }
}

/// À chaque ouverture. Rend la version où revenir si celle-ci n'arrive pas à s'ouvrir.
pub fn ouverture(racine: &Path, actuelle: &str) -> Option<String> {
    let mut e = etat(racine);
    if e.vers != actuelle || e.bonne { return None; }
    e.ouvertures += 1;
    let _ = garder(racine, &e);
    (e.ouvertures > ESSAIS && !e.avant.is_empty() && e.avant != actuelle && pret(racine, &e.avant).is_ok()).then_some(e.avant)
}
/// L'interface s'est affichée : la version est bonne.
pub fn ouverte(racine: &Path, actuelle: &str) { let mut e = etat(racine); if e.vers == actuelle && !e.bonne { e.bonne = true; let _ = garder(racine, &e); } }

#[cfg(test)]
mod tests {
    use super::*;
    fn exe(x: u8) -> (Vec<u8>, String) { let mut o = b"MZ".to_vec(); o.resize(2000, x); let e = sha256(&o); (o, e) }
    #[test]
    fn la_meme_empreinte_que_github() { assert_eq!(sha256(b"abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"); }
    #[test]
    fn seul_le_bon_fichier_est_range_et_relu() {
        let d = tempfile::tempdir().unwrap();
        let (o, e) = exe(1);
        assert!(ranger(d.path(), "0.2.0", &o, "00").is_err() && ranger(d.path(), "../x", &o, &e).is_err());
        assert!(ranger(d.path(), "0.2.0", b"<html>", &sha256(b"<html>")).is_err());
        ranger(d.path(), "0.2.0", &o, &e.to_uppercase()).unwrap();
        let f = pret(d.path(), "0.2.0").unwrap();
        std::fs::write(&f, exe(2).0).unwrap();
        assert!(pret(d.path(), "0.2.0").is_err(), "changé après coup");
        assert!(pret(d.path(), "0.3.0").is_err());
    }
    #[test]
    fn deux_ouvertures_ratees_puis_retour() {
        let d = tempfile::tempdir().unwrap();
        let (o, e) = exe(1);
        ranger(d.path(), "0.0.9", &o, &e).unwrap();
        let base = Etat { avant: "0.0.9".into(), vers: "0.1.0".into(), ..etat(d.path()) };
        garder(d.path(), &base).unwrap();
        assert_eq!([ouverture(d.path(), "0.1.0"), ouverture(d.path(), "0.1.0"), ouverture(d.path(), "0.1.0")], [None, None, Some("0.0.9".into())]);
        garder(d.path(), &base).unwrap();
        ouverture(d.path(), "0.1.0"); ouverte(d.path(), "0.1.0");
        for _ in 0..5 { assert!(ouverture(d.path(), "0.1.0").is_none()); }
        assert!(ouverture(d.path(), "0.5.0").is_none(), "une autre version n'est pas concernée");
    }
    #[test]
    fn numeros() { assert!(version("1.2.3") > version("1.2.0") && version("1.10.0") > version("1.9.9") && ["1.2", "1.2.3.4", "a.b.c", "1.2.-3", "1..2", ""].iter().all(|v| version(v).is_none())); }
}
