//! Un export qui arrive dans Téléchargements est repéré et importé tout seul, une fois.
//!
//! Seuls les noms, les tailles et les dates sont regardés. Un .zip n'est ouvert que pour lire la liste de ses fichiers ;
//! son contenu, seulement si cette liste ressemble à un export. Rien n'est déplacé ni effacé.

use super::{formats, importer, Import, Index};
use crate::Panne;
use mains::Mains;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Reglages {
    /// Regarder Téléchargements.
    pub surveiller: bool,
    /// Joindre à Claude les passages relus par l'IA du PC.
    pub joindre: bool,
}
impl Default for Reglages { fn default() -> Self { Reglages { surveiller: true, joindre: true } } }
impl Reglages {
    fn fichier(m: &Mains) -> PathBuf { m.dossiers().racine.join("imports.json") }
    pub fn lire(m: &Mains) -> Self { mains::lire_json(&Self::fichier(m)).unwrap_or_default() }
    pub fn garder(&self, m: &Mains) -> Result<(), Panne> { mains::ecrire_json(&Self::fichier(m), self).map_err(|e| Panne(e.0)) }
}

#[derive(Clone, Copy, PartialEq)]
struct Etat { taille: u64, date: Option<std::time::SystemTime>, vu: bool }
/// Ce qui a déjà été regardé, en mémoire seulement : aucun nom de fichier de Kayd n'est écrit.
#[derive(Default)]
pub struct Depot(Mutex<HashMap<PathBuf, Etat>>);

/// Au-delà, ce n'est plus un export de conversations (Takeout coupe lui-même ses archives).
const TROP: u64 = 60 << 30;

impl Depot {
    /// Un passage. Un fichier n'est lu que s'il n'a pas bougé depuis le passage d'avant : son téléchargement est fini.
    pub fn passage(&self, m: &Mains, dossier: &Path) -> Vec<Result<Import, Panne>> {
        let (mut prets, jeton) = (Vec::new(), m.arret.jeton());
        if !jeton.vivant() { return Vec::new(); }
        {
            let mut vus = self.0.lock().unwrap_or_else(|p| p.into_inner());
            let mut la: HashMap<PathBuf, Etat> = HashMap::new();
            for f in std::fs::read_dir(dossier).into_iter().flatten().flatten().take(20_000) {
                let (p, nom) = (f.path(), f.file_name().to_string_lossy().into_owned());
                let zip = mains::extension(&p) == "zip";
                if !zip && !formats::nom_d_export(&nom) { continue; }
                let Ok(d) = f.metadata() else { continue };
                if !d.is_file() || d.len() == 0 || d.len() > TROP || mains::pas_telecharge(&d) { continue; }
                let e = Etat { taille: d.len(), date: d.modified().ok(), vu: false };
                match vus.get(&p) {
                    Some(a) if (a.taille, a.date) == (e.taille, e.date) => { if !a.vu && !en_cours(&p) { prets.push((p.clone(), zip)); la.insert(p, Etat { vu: true, ..e }); } else { la.insert(p, *a); } }
                    _ => { la.insert(p, e); }
                }
            }
            *vus = la;
        }
        prets.into_iter().filter_map(|(p, zip)| {
            if zip { let z = zip::ZipArchive::new(std::fs::File::open(&p).ok()?).ok()?; if !formats::ressemble(formats::noms(&z).iter().map(String::as_str)) { return None; } }
            let e = empreinte(&p)?;
            let base = Index::ouvrir(m).ok()?;
            if base.deja(&e) { return None; }
            let r = importer(m, &p, &jeton);
            // Arrêté par STOP : il sera repris quand JARVIS sera relancé.
            if !jeton.vivant() { return None; }
            // Même raté, il n'est pas relu à chaque passage : Kayd peut toujours le choisir à la main.
            let _ = base.noter(&e, match &r { Ok(i) => &i.message, Err(p) => &p.0 });
            Some(r)
        }).collect()
    }
}
/// Le navigateur garde à côté un fichier du même nom tant que ce n'est pas fini.
fn en_cours(p: &Path) -> bool {
    ["crdownload", "part", "partial", "download", "opdownload"].iter().any(|x| { let mut n = p.as_os_str().to_os_string(); n.push(format!(".{x}")); Path::new(&n).exists() })
}
fn empreinte(p: &Path) -> Option<String> {
    let (mut f, mut h, mut o) = (std::fs::File::open(p).ok()?, Sha256::new(), vec![0u8; 1 << 20]);
    loop { let n = f.read(&mut o).ok()?; if n == 0 { break; } h.update(&o[..n]); }
    Some(h.finalize().iter().map(|o| format!("{o:02x}")).collect())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::conversations::{en_attente, formats::tests::chatgpt};
    use serde_json::json;
    use std::io::Write;
    fn archive(p: &Path, l: &[(&str, String)]) {
        let mut z = zip::ZipWriter::new(std::fs::File::create(p).unwrap());
        for (n, t) in l { z.start_file(*n, zip::write::SimpleFileOptions::default()).unwrap(); z.write_all(t.as_bytes()).unwrap(); }
        z.finish().unwrap();
    }
    #[test]
    fn un_export_est_importe_tout_seul_une_seule_fois() {
        let d = tempfile::tempdir().unwrap();
        let (m, t) = (Mains::ouvrir(mains::Dossiers { racine: d.path().join("jarvis") }), d.path().join("Telechargements"));
        std::fs::create_dir_all(&t).unwrap();
        let un = |q: &str| json!([chatgpt("1", "Pain", q, "De la T65."), chatgpt("2", "Serre", "Quel bois ?", "Du mélèze.")]).to_string();
        archive(&t.join("abc-2026.zip"), &[("conversations-000.json", un("Quelle farine ?")), ("chat.html", "x".into()), ("image.png", "x".into())]);
        archive(&t.join("photos.zip"), &[("conversations.json", un("Quelle farine ?")), ("a.jpg", "x".into())]);
        std::fs::write(t.join("package.json"), "[]").unwrap();
        std::fs::write(t.join("abc-2026.zip.crdownload"), "x").unwrap();
        let depot = Depot::default();
        assert!(depot.passage(&m, &t).is_empty(), "le premier passage regarde seulement");
        assert!(depot.passage(&m, &t).is_empty(), "le téléchargement n'est pas fini");
        std::fs::remove_file(t.join("abc-2026.zip.crdownload")).unwrap();
        let r = depot.passage(&m, &t);
        assert_eq!((r.len(), r[0].as_ref().unwrap().message.as_str()), (1, "2 conversations de ChatGPT importées."));
        assert_eq!(en_attente(&m), 2, "lus quand le PC est libre");
        assert!(depot.passage(&m, &t).is_empty());
        // JARVIS relancé, et le même fichier sous un autre nom : toujours une seule fois.
        std::fs::copy(t.join("abc-2026.zip"), t.join("copie.zip")).unwrap();
        let depot = Depot::default();
        for _ in 0..3 { assert!(depot.passage(&m, &t).is_empty()); }
        // Un export plus récent met à jour, sans double.
        archive(&t.join("neuf.zip"), &[("conversations.json", un("Quelle farine pour le pain ?")), ("user.json", "{}".into())]);
        depot.passage(&m, &t);
        assert_eq!(depot.passage(&m, &t)[0].as_ref().unwrap().message, "2 conversations de ChatGPT importées (0 nouvelle, 1 mise à jour).");
        let l = Index::ouvrir(&m).unwrap().chercher("farine", 10).unwrap();
        assert_eq!((l.len(), l[0].texte.contains("pour le pain")), (1, true));
        assert_eq!(Index::ouvrir(&m).unwrap().vue().unwrap()["sources"][0]["n"], 2);
    }
    #[test]
    fn une_archive_piegee_ne_bloque_rien() {
        let d = tempfile::tempdir().unwrap();
        let m = Mains::ouvrir(mains::Dossiers { racine: d.path().join("jarvis") });
        let p = d.path().join("piege.zip");
        archive(&p, &[("../../conversations.json", format!("[{}", "[".repeat(100_000))), ("users.json", "{}".into()), ("projects/a.json", "{\"docs\":[],\"prompt_template\":\"\"".into())]);
        assert!(importer(&m, &p, &m.arret.jeton()).is_err() && !d.path().join("conversations.json").exists());
        // Coupé en route : ce qui a été lu est gardé.
        let t = json!([chatgpt("1", "Pain", "Farine ?", "T65"), chatgpt("2", "x", "y", "z")]).to_string();
        archive(&p, &[("conversations.json", t[..t.len() - 40].into())]);
        assert_eq!(importer(&m, &p, &m.arret.jeton()).unwrap().total, 1);
    }
}
