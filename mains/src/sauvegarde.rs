//! La sauvegarde de la semaine : les données de JARVIS et les notes, dans un seul fichier, sur ce PC et hors d'iCloud.
//! Une sauvegarde ne compte que si elle a été ressortie et comparée, fichier par fichier.
//! Restaurer n'écrase rien : les données actuelles sont mises de côté, et une note qui existe déjà n'est pas touchée.

use crate::{empreinte_octets, rangement, Mains, Refus};
use chrono::{DateTime, Local};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::io::{Read, Write};
use std::path::{Component, Path, PathBuf};

const GARDEES: usize = 5;
const TAILLE_MAX: u64 = 300 * 1024 * 1024;
/// Ce qui se refabrique, se retélécharge, ou ne doit pas sortir (la connexion du navigateur de X).
const SANS: &[&str] = &["sauvegardes", "travail", "atelier", "entrainement", "x-navigateur", "x-medias", "majs", "avant-restauration", "avant-reprise", crate::rangement::COQUE];
const TABLE: &str = "contenu.json";
const DEMANDE: &str = "restaurer.json";

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Bilan { pub nom: String, /** Faite avant un changement de version : elle ne part pas avec les vieilles. */ pub gardee: bool, pub quand: Option<DateTime<Local>>, pub fichiers: usize, pub notes: usize, pub octets: u64, /** Ressortie et comparée, tout était pareil. */ pub verifiee: bool, pub panne: String, /** Des fichiers illisibles à ce moment-là : ils manquent. */ pub manquants: usize }

fn dossier(racine: &Path) -> PathBuf { racine.join("sauvegardes").join("completes") }
fn zip<T>(r: Result<T, ::zip::result::ZipError>) -> Result<T, Refus> { r.map_err(|_| Refus::de("Le fichier de sauvegarde est abîmé.")) }

pub(crate) fn a_garder(racine: &Path) -> Vec<(String, PathBuf)> {
    let (mut l, mut a_voir) = (vec![], vec![(racine.to_path_buf(), String::new())]);
    while let Some((d, rel)) = a_voir.pop() {
        for e in std::fs::read_dir(&d).into_iter().flatten().flatten() {
            let nom = e.file_name().to_string_lossy().into_owned();
            let Ok(m) = std::fs::symlink_metadata(e.path()) else { continue };
            if m.is_symlink() || nom.ends_with(".tmp") || nom.ends_with(".part") || nom == DEMANDE { continue; }
            let ch = if rel.is_empty() { nom.clone() } else { format!("{rel}/{nom}") };
            if m.is_dir() {
                // Les modèles de voix et les prix se retéléchargent ; la voix de référence, non.
                if !(rel.is_empty() && SANS.contains(&nom.as_str())) && rel != "voix" && ch != "trading/prix" { a_voir.push((e.path(), ch)); }
                continue;
            }
            let ext = Path::new(&nom).extension().unwrap_or_default().to_string_lossy().to_lowercase();
            // La copie d'une grosse vidéo remplirait la sauvegarde ; sa note et sa fiche y sont.
            if m.len() > TAILLE_MAX || (rel == "originaux" && m.len() > 50 << 20) || ["db", "db-wal", "db-shm"].contains(&ext.as_str()) || (rel == "voix" && ext != "wav" && ext != "json") { continue; }
            l.push((ch, e.path()));
        }
    }
    l.sort();
    l
}

/// Ce qui a été dépensé ce mois-ci : une vieille sauvegarde ne doit pas rouvrir le plafond.
const COMPTES: &str = "xai.json";
/// Les réglages abîmés à la racine : copiés tels quels, et nommés à Kayd (JARVIS relit leur « .avant »).
pub(crate) fn illisibles(racine: &Path) -> Vec<String> {
    a_garder(racine).into_iter().filter(|(rel, p)| !rel.contains('/') && rel.ends_with(".json") && std::fs::read(p).is_ok_and(|o| serde_json::from_slice::<serde::de::IgnoredAny>(&o).is_err())).map(|x| x.0).collect()
}

/// Ressort chaque fichier et le compare à ce qui avait été noté. Rien n'est écrit : la comparaison se fait en mémoire.
pub fn verifier(f: &Path) -> Result<BTreeMap<String, String>, Refus> {
    let mut z = zip(::zip::ZipArchive::new(std::fs::File::open(f)?))?;
    let mut t = String::new();
    zip(z.by_name(TABLE))?.read_to_string(&mut t)?;
    let table: BTreeMap<String, String> = serde_json::from_str(&t).map_err(|_| Refus::de("Le fichier de sauvegarde est abîmé."))?;
    if table.is_empty() || table.len() + 1 != z.len() { return Err(Refus::de("La sauvegarde est incomplète.")); }
    for (nom, attendue) in &table {
        let mut o = Vec::new();
        zip(z.by_name(nom))?.read_to_end(&mut o).map_err(|_| Refus::de("Un fichier de la sauvegarde est abîmé."))?;
        if empreinte_octets(&o) != *attendue { return Err(Refus::de("Un fichier de la sauvegarde a changé.")); }
    }
    Ok(table)
}

/// Un nom venu du fichier : jamais au-dessus du dossier, jamais un chemin complet.
fn sur(nom: &str) -> bool { !nom.contains(['\\', ':']) && Path::new(nom).components().all(|c| matches!(c, Component::Normal(_))) }

/// `sans_notes` : les notes du dossier « notes » passent par `notes`.
fn ecrire_zip(racine: &Path, f: &Path, b: &mut Bilan, sans_notes: bool, notes: &mut dyn Iterator<Item = (String, String)>) -> Result<(), Refus> {
    let part = f.with_extension("zip.part");
    let fait = (|| {
        let mut z = ::zip::ZipWriter::new(std::fs::File::create(&part)?);
        let o = ::zip::write::SimpleFileOptions::default().compression_method(::zip::CompressionMethod::Deflated).large_file(true);
        let mut table = BTreeMap::new();
        let mut mettre = |nom: String, t: &[u8]| -> Result<(), Refus> { zip(z.start_file(&nom, o))?; z.write_all(t)?; table.insert(nom, empreinte_octets(t)); Ok(()) };
        for (rel, p) in a_garder(racine) {
            // Un fichier qui vient de disparaître n'est pas une panne ; les notes du dossier « notes » passent plus bas.
            if rel.starts_with("notes/") && rel.ends_with(".md") && sans_notes { continue; }
            // Avant un changement de version : les originaux ne sont jamais convertis, ils restent où ils sont. L'ouverture ne les attend pas.
            if b.gardee && rel.starts_with("originaux/") { continue; }
            let t = match std::fs::read(&p) { Ok(t) => t, Err(e) => { if e.kind() != std::io::ErrorKind::NotFound { b.manquants += 1; } continue } };
            mettre(format!("donnees/{rel}"), &t)?;
            b.fichiers += 1;
        }
        // Une note encore dans iCloud n'est pas là : elle sera dans la prochaine sauvegarde.
        for (n, t) in notes { mettre(format!("notes/{n}"), t.as_bytes())?; b.notes += 1; }
        let t = serde_json::to_vec(&table).map_err(|e| Refus::de(e.to_string()))?;
        zip(z.start_file(TABLE, o))?;
        z.write_all(&t)?;
        zip(z.finish())?.sync_all()?;
        verifier(&part)?;
        Ok::<_, Refus>(())
    })();
    if let Err(e) = fait { let _ = std::fs::remove_file(&part); return Err(e); }
    b.octets = std::fs::metadata(&part)?.len();
    std::fs::rename(part, f)?;
    Ok(())
}

/// Les plus vieilles partent, jamais une sauvegarde faite avant un changement de version (les deux dernières).
fn ranger(d: &Path, l: Vec<Bilan>) -> Result<(), Refus> {
    let (mut gardees, mut l): (Vec<Bilan>, Vec<Bilan>) = l.into_iter().partition(|b| b.gardee);
    let (a, b) = (l.len().saturating_sub(GARDEES), gardees.len().saturating_sub(2));
    for v in l.drain(..a).chain(gardees.drain(..b)) { if !v.nom.is_empty() { let _ = std::fs::remove_file(d.join(v.nom)); } }
    l.extend(gardees);
    l.sort_by_key(|b| b.quand);
    rangement::ecrire_json(&d.join("bilans.json"), &l)
}
/// Les données de JARVIS sans les notes du coffre, que JARVIS ne convertit jamais. Rapide : se fait à l'ouverture.
/// Cette sauvegarde d'avant mise à jour existe déjà, entière ?
pub(crate) fn deja(racine: &Path, quoi: &str) -> bool {
    let debut = format!("jarvis-{quoi}-");
    std::fs::read_dir(dossier(racine)).is_ok_and(|l| l.flatten().any(|e| { let n = e.file_name(); let n = n.to_string_lossy(); n.starts_with(&debut) && n.ends_with(".zip") && verifier(&e.path()).is_ok() }))
}
pub(crate) fn donnees_seules(racine: &Path, quoi: &str) -> Result<Bilan, Refus> {
    let d = dossier(racine);
    std::fs::create_dir_all(&d)?;
    // Une ouverture coupée au milieu a pu laisser un morceau.
    for e in std::fs::read_dir(&d)?.flatten() { if e.file_name().to_string_lossy().ends_with(".zip.part") { let _ = std::fs::remove_file(e.path()); } }
    let nom = format!("jarvis-{quoi}-{}.zip", Local::now().format("%Y-%m-%d-%H%M%S"));
    let mut b = Bilan { nom: nom.clone(), quand: Some(Local::now()), gardee: true, ..Default::default() };
    ecrire_zip(racine, &d.join(&nom), &mut b, false, &mut std::iter::empty())?;
    if b.manquants > 0 { let _ = std::fs::remove_file(d.join(&nom)); return Err(Refus::de("Un fichier de JARVIS est illisible : rien n'est changé.")); }
    b.verifiee = true;
    let mut l: Vec<Bilan> = rangement::lire_json(&d.join("bilans.json")).unwrap_or_default();
    l.push(b.clone());
    ranger(&d, l)?;
    Ok(b)
}

impl Mains {
    pub fn sauvegardes_completes(&self) -> Vec<Bilan> {
        let mut l: Vec<Bilan> = rangement::lire_json(&dossier(&self.dossiers().racine).join("bilans.json")).unwrap_or_default();
        l.retain(|b| b.nom.is_empty() || dossier(&self.dossiers().racine).join(&b.nom).is_file());
        l
    }
    pub fn sauvegarder(&self) -> Result<Bilan, Refus> {
        let racine = self.dossiers().racine.clone();
        let d = dossier(&racine);
        std::fs::create_dir_all(&d)?;
        let nom = format!("jarvis-{}.zip", Local::now().format("%Y-%m-%d-%H%M%S"));
        let mut b = Bilan { nom: nom.clone(), quand: Some(Local::now()), ..Default::default() };
        let sans = self.coffre() == self.dossiers().notes();
        let r = self.notes().and_then(|l| ecrire_zip(&racine, &d.join(&nom), &mut b, sans, &mut l.into_iter().filter_map(|n| self.note_lire(&n.chemin).ok().map(|t| (n.chemin, t)))));
        if let Err(e) = &r { b.panne = e.0.clone(); b.nom = String::new(); let _ = std::fs::remove_file(d.join(&nom)); } else { b.verifiee = true; }
        let mut l = self.sauvegardes_completes();
        l.push(b.clone());
        // Les plus vieilles partent, jamais la dernière vérifiée.
        ranger(&d, l)?;
        self.journal.ecrire(crate::Evenement::Note { quoi: if r.is_ok() { "sauvegarde faite et vérifiée".into() } else { "sauvegarde ratée".into() } });
        r.map(|_| b)
    }
    /// Une semaine depuis la dernière bonne sauvegarde.
    pub fn sauvegarde_due(&self) -> bool {
        let l = self.sauvegardes_completes();
        let bonne = l.iter().rev().find(|b| b.verifiee).and_then(|b| b.quand);
        // Après un raté, on attend une heure avant de réessayer.
        let essai = l.last().and_then(|b| b.quand);
        bonne.is_none_or(|t| Local::now() - t >= chrono::Duration::days(7)) && essai.is_none_or(|t| Local::now() - t >= chrono::Duration::hours(1))
    }
    /// Se fera à la prochaine ouverture : on ne change pas les données d'un programme qui tourne.
    pub fn restaurer(&self, nom: &str) -> Result<(), Refus> {
        let b = self.sauvegardes_completes().into_iter().find(|b| b.nom == nom && !nom.is_empty()).ok_or(Refus::de("Sauvegarde introuvable."))?;
        verifier(&dossier(&self.dossiers().racine).join(&b.nom))?;
        rangement::ecrire_json(&self.dossiers().racine.join(DEMANDE), &b.nom)
    }
}

/// À l'ouverture, avant tout le reste. Rend ce qui a été fait, à dire à Kayd.
pub fn restaurer_si_demande(racine: &Path) -> Option<Result<String, Refus>> {
    let f = racine.join(DEMANDE);
    if !f.is_file() { return None; }
    let nom: Option<String> = rangement::lire_json(&f);
    // Une seule tentative : une restauration qui rate ne doit pas empêcher JARVIS de s'ouvrir.
    let _ = std::fs::remove_file(&f);
    let _ = std::fs::remove_file(f.with_extension("avant"));
    Some(nom.filter(|n| sur(n)).ok_or(Refus::de("Sauvegarde introuvable.")).and_then(|n| remettre(racine, &dossier(racine).join(n))))
}
fn remettre(racine: &Path, f: &Path) -> Result<String, Refus> {
    let table = verifier(f)?;
    let mut z = zip(::zip::ZipArchive::new(std::fs::File::open(f)?))?;
    // Tout sort d'abord à côté : si la place manque, rien n'a encore bougé.
    let neuf = tempfile::tempdir_in(racine)?;
    let mut donnees = Vec::new();
    for nom in table.keys().filter(|n| sur(n)) {
        let mut o = Vec::new();
        zip(z.by_name(nom))?.read_to_end(&mut o)?;
        rangement::ecrire_atomique(&neuf.path().join(nom), &o)?;
        if let Some(r) = nom.strip_prefix("donnees/") { donnees.push(r.to_string()); }
    }
    let cote = racine.join("avant-restauration").join(Local::now().format("%Y-%m-%d-%H%M%S").to_string());
    std::fs::create_dir_all(&cote)?;
    // Les données actuelles sont déplacées, jamais effacées.
    let mut bouge: Vec<(PathBuf, PathBuf)> = Vec::new();
    let fait = (|| {
        let mut passer = |de: PathBuf, vers: PathBuf| -> std::io::Result<()> { if let Some(p) = vers.parent() { std::fs::create_dir_all(p)?; } std::fs::rename(&de, &vers)?; bouge.push((de, vers)); Ok(()) };
        let originaux = donnees.iter().any(|r| r.starts_with("originaux/"));
        for (rel, p) in a_garder(racine) { if rel != COMPTES && (originaux || !rel.starts_with("originaux/")) && !(rel.starts_with("notes/") && rel.ends_with(".md")) && !p.starts_with(neuf.path()) { passer(p, cote.join(rel))?; } }
        // La base d'à côté est remplacée par la copie remise : l'ancienne est gardée avec le reste.
        for r in donnees.iter().filter(|r| r.ends_with(".copie")) { for x in ["db", "db-wal", "db-shm"] { let rel = Path::new(r).with_extension(x); if racine.join(&rel).exists() { passer(racine.join(&rel), cote.join(&rel))?; } } }
        for r in &donnees { let v = racine.join(r); if !v.exists() { passer(neuf.path().join("donnees").join(r), v)?; } }
        Ok::<_, std::io::Error>(())
    })();
    if let Err(e) = fait { for (de, vers) in bouge.into_iter().rev() { let _ = std::fs::rename(vers, de); } return Err(e.into()); }
    let m = Mains::ouvrir(crate::Dossiers { racine: racine.into() });
    let (mut n, mut gardees) = (0, 0);
    for nom in table.keys().filter_map(|n| n.strip_prefix("notes/")) {
        let Ok(t) = std::fs::read_to_string(neuf.path().join("notes").join(nom)) else { continue };
        if m.note_existe(nom) { if m.note_lire(nom).ok().as_deref() != Some(&t) { gardees += 1; } continue; }
        let cible = m.coffre().join(nom);
        if sur(nom) && !cible.exists() && rangement::ecrire_atomique(&cible, t.as_bytes()).is_ok() { n += 1; }
    }
    Ok(format!("Sauvegarde remise. {n} note{} retrouvée{}, {gardees} plus récente{} laissée{} telle{} quelle{}.", if n > 1 { "s" } else { "" }, if n > 1 { "s" } else { "" }, if gardees > 1 { "s" } else { "" }, if gardees > 1 { "s" } else { "" }, if gardees > 1 { "s" } else { "" }, if gardees > 1 { "s" } else { "" }))
}

#[cfg(test)]
mod tests {
    use super::*;
    fn pc() -> (tempfile::TempDir, PathBuf) {
        let d = tempfile::tempdir().unwrap();
        let r = d.path().join("donnees");
        for (f, t) in [("ia.json", "{\"a\":1}"), ("trading/trading.json", "{}"), ("trading/prix/BTC-EUR.csv", "x"), ("x-navigateur/cookies", "secret"), ("fichiers.db", "x"), ("voix/modele/gros.bin", "x"), ("voix/reference.wav", "son"), ("notes/Une.md", "un"), ("notes/Projets/Deux.md", "deux")] {
            rangement::ecrire_atomique(&r.join(f), t.as_bytes()).unwrap();
        }
        (d, r)
    }
    fn mains(r: &Path) -> Mains { Mains::ouvrir(crate::Dossiers { racine: r.into() }) }
    #[test]
    fn sauver_verifier_remettre() {
        let (_d, r) = pc();
        let m = mains(&r);
        assert!(m.sauvegarde_due());
        std::fs::write(r.join(COMPTES), "0 $").unwrap();
        let b = m.sauvegarder().unwrap();
        std::fs::write(r.join(COMPTES), "5 $").unwrap();
        assert!(b.verifiee && b.notes == 2 && !m.sauvegarde_due());
        let t = verifier(&dossier(&r).join(&b.nom)).unwrap();
        assert!(t.contains_key("donnees/ia.json") && t.contains_key("donnees/voix/reference.wav") && t.contains_key("notes/Projets/Deux.md"));
        for x in ["cookies", "prix", ".db", "gros", "sauvegardes"] { assert!(!t.keys().any(|k| k.contains(x)), "{x}"); }
        // Tout se casse, puis revient. La note changée depuis reste.
        std::fs::write(r.join("ia.json"), "abîmé").unwrap();
        std::fs::remove_file(r.join("notes/Une.md")).unwrap();
        std::fs::write(r.join("notes/Projets/Deux.md"), "deux, plus récent").unwrap();
        m.restaurer(&b.nom).unwrap();
        drop(m);
        let dit = restaurer_si_demande(&r).unwrap().unwrap();
        assert!(dit.contains("1 note retrouvée") && dit.contains("1 plus récente"), "{dit}");
        let lu = |f: &str| std::fs::read_to_string(r.join(f)).unwrap();
        assert_eq!((lu("ia.json").as_str(), lu("notes/Une.md").as_str(), lu("notes/Projets/Deux.md").as_str()), ("{\"a\":1}", "un", "deux, plus récent"));
        assert_eq!(lu(COMPTES), "5 $", "ce qui a été dépensé reste compté");
        let cote = r.join("avant-restauration").read_dir().unwrap().next().unwrap().unwrap().path();
        assert_eq!(std::fs::read_to_string(cote.join("ia.json")).unwrap(), "abîmé");
        assert!(r.join("x-navigateur/cookies").exists() && restaurer_si_demande(&r).is_none());
    }
    #[test]
    fn une_sauvegarde_abimee_ne_touche_a_rien() {
        let (_d, r) = pc();
        let b = mains(&r).sauvegarder().unwrap();
        let f = dossier(&r).join(&b.nom);
        let mut o = std::fs::read(&f).unwrap();
        let i = o.len() / 3; for x in &mut o[i..i + 40] { *x ^= 0x5a; }
        std::fs::write(&f, o).unwrap();
        assert!(verifier(&f).is_err() && mains(&r).restaurer(&b.nom).is_err());
        rangement::ecrire_json(&r.join(DEMANDE), &b.nom).unwrap();
        assert!(restaurer_si_demande(&r).unwrap().is_err());
        assert_eq!(std::fs::read_to_string(r.join("ia.json")).unwrap(), "{\"a\":1}");
    }
    #[test]
    fn cinq_au_plus_et_aucun_nom_piege() {
        let (_d, r) = pc();
        let m = mains(&r);
        for i in 0..7 { let b = m.sauvegarder().unwrap(); let d = dossier(&r); std::fs::rename(d.join(&b.nom), d.join(format!("s{i}.zip"))).unwrap(); let mut l: Vec<Bilan> = rangement::lire_json(&d.join("bilans.json")).unwrap(); l.last_mut().unwrap().nom = format!("s{i}.zip"); rangement::ecrire_json(&d.join("bilans.json"), &l).unwrap(); }
        assert_eq!((m.sauvegardes_completes().len(), dossier(&r).join("s0.zip").exists(), dossier(&r).join("s6.zip").exists()), (5, false, true));
        for n in ["../x", "/etc/passwd", "C:\\x", "a/../../b"] { assert!(!sur(n), "{n}"); }
        assert!(m.restaurer("../../ia.json").is_err() && m.restaurer("").is_err());
    }
}
