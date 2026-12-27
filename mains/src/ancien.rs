//! Les données de la 0.1 : gardées à part, et reprises seulement si Kayd le demande.
//!
//! La reprise copie : rien n'est déplacé, changé ou effacé dans l'ancien dossier. Ce que la coque contenait
//! déjà est mis de côté dans « avant-reprise ». Elle se fait à l'ouverture, avant que quoi que ce soit ne soit ouvert.

use crate::{rangement, sauvegarde, Dossiers, Refus};
use chrono::{DateTime, Local};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

const DEMANDE: &str = "reprendre.json";
const MARQUE: &str = "reprise.json";
/// Ce que la 0.1 écrivait dès sa première ouverture.
const TRACES: &[&str] = &["donnees.json", "ia.json", "entreprise.json", "coffre.json", "projets_libres.json"];

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
pub struct Ancien { pub existe: bool, pub taille: u64, /** Dernier changement. */ pub depuis: Option<DateTime<Local>>, pub reprise: Option<DateTime<Local>> }

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
struct Marque { quand: Option<DateTime<Local>>, /** Le programme doit encore allumer ce qui servait. */ a_ranger: bool }

fn base(racine: &Path) -> Option<&Path> { let b = Dossiers::base(racine); (b != racine).then_some(b) }

pub fn etat(racine: &Path) -> Ancien {
    let Some(b) = base(racine) else { return Ancien::default() };
    let depuis = TRACES.iter().filter_map(|t| std::fs::metadata(b.join(t)).ok()?.modified().ok()).max().map(DateTime::<Local>::from);
    if depuis.is_none() { return Ancien::default(); }
    let taille = sauvegarde::a_garder(b).iter().chain(&voix(b)).filter_map(|(_, p)| p.metadata().ok()).map(|m| m.len()).sum();
    Ancien { existe: true, taille, depuis, reprise: marque(racine).quand }
}
fn marque(racine: &Path) -> Marque { rangement::lire_json(&racine.join(MARQUE)).unwrap_or_default() }

/// Se fera à la prochaine ouverture.
pub fn demander(racine: &Path) -> Result<(), Refus> {
    if !etat(racine).existe { return Err(Refus::de("Aucune donnée de la version 0.1 sur ce PC.")); }
    rangement::ecrire_json(&racine.join(DEMANDE), &true)
}

/// Les voix et modèles d'écoute déjà téléchargés : gros, donc partagés sans copie quand Windows le permet.
fn voix(b: &Path) -> Vec<(String, PathBuf)> {
    let (mut l, mut a_voir) = (vec![], vec![(b.join("voix"), "voix".to_string())]);
    while let Some((d, rel)) = a_voir.pop() {
        for e in std::fs::read_dir(d).into_iter().flatten().flatten() {
            let nom = e.file_name().to_string_lossy().into_owned();
            let Ok(m) = std::fs::symlink_metadata(e.path()) else { continue };
            if m.is_symlink() || nom.ends_with(".tmp") || nom.ends_with(".part") { continue; }
            let ch = format!("{rel}/{nom}");
            if m.is_dir() { a_voir.push((e.path(), ch)) } else { l.push((ch, e.path())) }
        }
    }
    l
}

/// À l'ouverture. Rend la phrase à dire à Kayd.
pub fn reprendre_si_demande(racine: &Path) -> Option<Result<String, Refus>> {
    let f = racine.join(DEMANDE);
    if !f.is_file() { return None; }
    // Une seule tentative : une reprise qui rate ne doit pas empêcher JARVIS de s'ouvrir.
    let _ = std::fs::remove_file(&f);
    Some(base(racine).ok_or(Refus::de("Aucune donnée de la version 0.1 sur ce PC.")).and_then(|b| copier(b, racine)))
}
fn copier(b: &Path, racine: &Path) -> Result<String, Refus> {
    let l = sauvegarde::a_garder(b);
    if l.is_empty() { return Err(Refus::de("Aucune donnée de la version 0.1 sur ce PC.")); }
    // Tout est d'abord copié à côté : si la place manque, la coque n'a pas bougé.
    let neuf = tempfile::tempdir_in(racine)?;
    for (rel, p) in &l { let v = neuf.path().join(rel); if let Some(d) = v.parent() { std::fs::create_dir_all(d)?; } std::fs::copy(p, &v)?; }
    let cote = racine.join("avant-reprise").join(Local::now().format("%Y-%m-%d-%H%M%S").to_string());
    let mut bouge: Vec<(PathBuf, PathBuf)> = Vec::new();
    let mut passer = |de: PathBuf, vers: PathBuf| -> std::io::Result<()> { if let Some(d) = vers.parent() { std::fs::create_dir_all(d)?; } std::fs::rename(&de, &vers)?; bouge.push((de, vers)); Ok(()) };
    let fait = (|| {
        for (rel, _) in &l {
            let v = racine.join(rel);
            if v.exists() { passer(v.clone(), cote.join(rel))?; }
            passer(neuf.path().join(rel), v)?;
        }
        Ok::<_, std::io::Error>(())
    })();
    if let Err(e) = fait { for (de, vers) in bouge.into_iter().rev() { let _ = std::fs::rename(vers, de); } return Err(e.into()); }
    // Le reste peut manquer sans rien casser : il se retélécharge.
    for (rel, p) in voix(b) { let v = racine.join(&rel); if v.exists() { continue; } if let Some(d) = v.parent() { let _ = std::fs::create_dir_all(d); } if std::fs::hard_link(&p, &v).is_err() { let _ = std::fs::copy(&p, &v); } }
    rangement::ecrire_json(&racine.join(MARQUE), &Marque { quand: Some(Local::now()), a_ranger: true })?;
    Ok("Tes données de la 0.1 sont là. L'ancien dossier n'a pas changé.".into())
}
/// Vrai une seule fois après une reprise : il reste à allumer ce qui servait et à recopier les secrets.
pub fn a_ranger(racine: &Path) -> bool {
    let m = marque(racine);
    m.a_ranger && rangement::ecrire_json(&racine.join(MARQUE), &Marque { a_ranger: false, ..m }).is_ok()
}

#[cfg(test)]
mod tests {
    use super::*;
    fn ecrire(p: &Path, t: &str) { rangement::ecrire_atomique(p, t.as_bytes()).unwrap() }
    #[test]
    fn la_reprise_copie_et_garde_tout() {
        let d = tempfile::tempdir().unwrap();
        let (b, r) = (d.path().join("JARVIS"), d.path().join("JARVIS").join(rangement::COQUE));
        std::fs::create_dir_all(&r).unwrap();
        assert!(!etat(&r).existe && demander(&r).is_err(), "rien de la 0.1 : rien à reprendre");
        for (f, t) in [("ia.json", "{\"a\":1}"), ("notes/Une.md", "un"), ("voix/modele/gros.bin", "gros"), ("fichiers.db", "x"), ("x-navigateur/cookies", "x"), ("sauvegardes/completes/a.zip", "x")] { ecrire(&b.join(f), t); }
        ecrire(&r.join("ia.json"), "neuf");
        assert!(etat(&r).existe && etat(&r).reprise.is_none() && etat(&r).taille == 13);
        assert!(reprendre_si_demande(&r).is_none());
        demander(&r).unwrap();
        reprendre_si_demande(&r).unwrap().unwrap();
        let lu = |p: PathBuf| std::fs::read_to_string(p).unwrap();
        assert_eq!((lu(r.join("ia.json")), lu(r.join("notes/Une.md")), lu(r.join("voix/modele/gros.bin"))), ("{\"a\":1}".into(), "un".into(), "gros".into()));
        assert!(!r.join("fichiers.db").exists() && !r.join("x-navigateur").exists() && !r.join("sauvegardes").exists() && !r.join(rangement::COQUE).exists());
        assert_eq!(lu(b.join("ia.json")), "{\"a\":1}", "la 0.1 n'a pas bougé");
        let cote = r.join("avant-reprise").read_dir().unwrap().next().unwrap().unwrap().path();
        assert_eq!(lu(cote.join("ia.json")), "neuf");
        assert!(reprendre_si_demande(&r).is_none() && a_ranger(&r) && !a_ranger(&r) && etat(&r).reprise.is_some());
    }
    #[test]
    fn personne_ne_touche_a_la_0_1() {
        let d = tempfile::tempdir().unwrap();
        let r = d.path().join("JARVIS").join(rangement::COQUE);
        std::fs::create_dir_all(&r).unwrap();
        ecrire(&d.path().join("JARVIS/ia.json"), "{}");
        let m = crate::Mains::ouvrir(Dossiers { racine: r });
        let x = m.demander(&crate::Action::Corbeille { chemin: d.path().join("JARVIS/ia.json").to_string_lossy().into() }, crate::Origine::Conversation);
        assert_eq!(x.etat, crate::Etat::Interdit);
    }
}
