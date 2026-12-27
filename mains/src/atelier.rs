//! L'atelier du Développeur : une copie de travail d'un dépôt, sur une branche « jarvis/… » à elle.
//!
//! Le dossier de Kayd n'est jamais modifié, rien n'est envoyé en ligne, rien n'est fusionné : c'est lui qui fusionne.
//! Lancer les tests exécute du code écrit par une IA : verrou « Modifier le système », à chaque fois.

use crate::programmes::{commande, trouver, Programme};
use crate::{Demande, Jeton, Mains, Refus, Reponse, Verrou};
use serde::{Deserialize, Serialize};
use std::io::{Read, Seek};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{Duration, Instant};

/// Les seules façons de lancer des tests.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum Tests { Aucun, Cargo, Npm, Pytest }

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Travail { pub branche: String, pub dossier: PathBuf, pub depot: PathBuf, /** D'où elle part. */ pub base: String }

/// Ce qui a changé sur la branche.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct Changements { pub fichiers: Vec<String>, pub ajouts: u64, pub retraits: u64, pub diff: String }

/// git, sans les programmes qu'un dépôt peut brancher sur lui (crochets, filtres de fichiers surveillés).
fn git(dossier: &Path, a: &[&str]) -> Result<String, Refus> {
    let rien = if cfg!(windows) { "core.hooksPath=NUL" } else { "core.hooksPath=/dev/null" };
    let mut l = vec!["-c", rien, "-c", "core.fsmonitor=false", "-c", "commit.gpgsign=false"];
    l.extend(a);
    let mut c = commande(Programme::Git, &l).ok_or_else(|| Refus::de("Git n'est pas installé sur ce PC."))?;
    for v in ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE"] { c.env_remove(v); }
    let s = c.current_dir(dossier).env("GIT_TERMINAL_PROMPT", "0").output()?;
    if !s.status.success() { return Err(Refus::de(format!("Git a refusé ({}).", String::from_utf8_lossy(&s.stderr).lines().last().unwrap_or("sans raison")))); }
    Ok(String::from_utf8_lossy(&s.stdout).trim().to_string())
}

/// Un fichier qui a l'air de garder un secret : le dépôt n'est pas donné à un modèle en ligne.
fn a_l_air_secret(f: &str) -> bool {
    let n = f.rsplit('/').next().unwrap_or(f).to_lowercase();
    (n.starts_with(".env") && !n.ends_with(".example") && !n.ends_with(".sample")) || n.starts_with("id_rsa") || n.starts_with("id_ed25519") || ["credentials.json", "secrets.json", "secrets.toml", ".npmrc", ".pypirc", "cookies.txt"].contains(&n.as_str())
        || [".pem", ".pfx", ".p12", ".kdbx", ".key"].iter().any(|e| n.ends_with(e))
}

impl Mains {
    /// Ce dossier est-il un dépôt git utilisable ? Rend sa racine.
    pub fn depot(&self, dossier: &Path) -> Result<PathBuf, Refus> {
        let r = PathBuf::from(git(dossier, &["rev-parse", "--show-toplevel"])?);
        let secrets: Vec<String> = git(&r, &["ls-files"])?.lines().filter(|f| a_l_air_secret(f)).map(String::from).collect();
        if let Some(f) = secrets.first() { return Err(Refus::de(format!("Ce dépôt suit un fichier qui ressemble à un secret ({f}) : retire-le d'abord."))); }
        Ok(r)
    }
    /// Une copie de travail neuve, à partir du dernier commit.
    pub fn atelier_ouvrir(&self, depot: &Path, nom: &str) -> Result<Travail, Refus> {
        let depot = self.depot(depot)?;
        let base = git(&depot, &["rev-parse", "HEAD"])?;
        let racine = self.dossiers().racine.join("atelier");
        std::fs::create_dir_all(&racine)?;
        let (branche, dossier) = (1..200).map(|n| if n == 1 { nom.to_string() } else { format!("{nom}-{n}") }).map(|n| (format!("jarvis/{n}"), racine.join(&n)))
            .find(|(b, d)| !d.exists() && git(&depot, &["rev-parse", "--verify", "--quiet", &format!("refs/heads/{b}")]).is_err()).ok_or_else(|| Refus::de("Trop de branches de ce nom."))?;
        git(&depot, &["worktree", "add", "--quiet", "-b", &branche, &dossier.to_string_lossy(), &base])?;
        Ok(Travail { branche, dossier, depot, base })
    }
    /// Enregistre ce qui a été fait sur la branche. Rien de changé : erreur.
    pub fn atelier_garder(&self, t: &Travail, message: &str) -> Result<Changements, Refus> {
        git(&t.dossier, &["add", "--all"])?;
        if !git(&t.dossier, &["status", "--porcelain"])?.is_empty() {
            git(&t.dossier, &["-c", "user.name=JARVIS", "-c", "user.email=jarvis@localhost", "commit", "--quiet", "--no-verify", "-m", message])?;
        }
        let c = self.atelier_changements(t)?;
        if c.fichiers.is_empty() { return Err(Refus::de("Rien n'a été changé.")); }
        Ok(c)
    }
    pub fn atelier_changements(&self, t: &Travail) -> Result<Changements, Refus> {
        let d = |a: &str| git(&t.dossier, &["diff", "--no-ext-diff", "--no-textconv", a, &t.base, "HEAD"]);
        let mut c = Changements::default();
        for l in d("--numstat")?.lines() {
            let mut x = l.splitn(3, '\t');
            c.ajouts += x.next().and_then(|n| n.parse::<u64>().ok()).unwrap_or(0);
            c.retraits += x.next().and_then(|n| n.parse::<u64>().ok()).unwrap_or(0);
            if let Some(f) = x.next() { c.fichiers.push(f.into()); }
        }
        c.diff = d("--patch")?.chars().take(60_000).collect();
        Ok(c)
    }
    /// Range la copie de travail. La branche reste dans le dépôt de Kayd, à fusionner ou non.
    pub fn atelier_fermer(&self, t: &Travail) -> Result<(), Refus> {
        // Seulement un dossier de notre atelier.
        if t.dossier.parent() != Some(self.dossiers().racine.join("atelier").as_path()) { return Err(Refus::de("Ce dossier n'est pas à JARVIS.")); }
        if !t.dossier.exists() { return Ok(()); }
        git(&t.depot, &["worktree", "remove", "--force", &t.dossier.to_string_lossy()]).map(|_| ())
    }
    /// Lance les tests du projet, après le clic de Kayd dans la fenêtre Windows. Dix minutes au plus.
    pub fn atelier_tester(&self, t: &Travail, tests: Tests, jeton: &Jeton) -> Result<(bool, String), Refus> {
        let mut c = commande_de_tests(tests)?;
        let d = Demande { verrou: Verrou::Systeme, action: "lancer les tests d'un code écrit par une IA", cible: t.dossier.to_string_lossy().into(), raison: "ce code va s'exécuter sur ton PC".into() };
        let r = self.questionner(&d);
        self.journal.ecrire(crate::Evenement::Reglage { nom: if r == Reponse::Oui { "tests lancés".into() } else { "tests refusés".into() } });
        if r != Reponse::Oui { return Err(Refus::de("Tests non lancés.")); }
        jeton.verifier()?;
        let mut sortie = tempfile::tempfile()?;
        c.current_dir(&t.dossier).stdout(sortie.try_clone()?).stderr(sortie.try_clone()?);
        // Les programmes lancés par ces tests s'arrêtent avec eux.
        crate::enclos::preparer(&mut c);
        let mut e = c.spawn()?;
        let Some(_enclos) = crate::enclos::Enclos::enfermer(e.id()) else { let _ = e.kill(); let _ = e.wait(); return Err(Refus::de("Windows n'a pas pu surveiller ces tests : rien n'est lancé.")); };
        let debut = Instant::now();
        let fini = loop {
            if let Some(s) = e.try_wait()? { break s.success(); }
            if !jeton.vivant() || debut.elapsed() > Duration::from_secs(600) { let _ = e.kill(); let _ = e.wait(); return Err(Refus::de(if jeton.vivant() { "Les tests durent plus de 10 minutes : arrêtés." } else { "Arrêté par STOP." })); }
            std::thread::sleep(Duration::from_millis(200));
        };
        let taille = sortie.metadata()?.len();
        sortie.seek(std::io::SeekFrom::Start(taille.saturating_sub(4000)))?;
        let mut fin = Vec::new();
        sortie.read_to_end(&mut fin)?;
        Ok((fini, String::from_utf8_lossy(&fin).into()))
    }
}

fn commande_de_tests(t: Tests) -> Result<Command, Refus> {
    let absent = |n: &str| Refus::de(format!("{n} n'est pas installé sur ce PC."));
    let c = match t {
        Tests::Aucun => return Err(Refus::de("Ce projet n'a pas de tests choisis.")),
        Tests::Cargo => commande(Programme::Cargo, &["test"]).ok_or_else(|| absent("Rust"))?,
        Tests::Pytest => commande(Programme::Python, &["-m", "pytest", "-q"]).ok_or_else(|| absent("Python"))?,
        Tests::Npm => {
            let node = trouver(Programme::Node).ok_or_else(|| absent("Node.js"))?;
            // npm est un script : on lance son vrai code avec Node, jamais « npm.cmd ».
            let d = node.parent().ok_or_else(|| absent("npm"))?;
            let f = [d.join("node_modules"), d.join("../lib/node_modules")].into_iter().map(|x| x.join("npm").join("bin").join("npm-cli.js")).find(|f| f.is_file()).ok_or_else(|| absent("npm"))?;
            commande(Programme::Node, &[&f.to_string_lossy(), "test"]).ok_or_else(|| absent("npm"))?
        }
    };
    Ok(c)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{Confirmateur, Dossiers};
    struct Dit(Reponse);
    impl Confirmateur for Dit { fn demander(&self, d: &Demande) -> Reponse { assert_eq!(d.verrou, Verrou::Systeme); self.0 } }
    fn depot() -> tempfile::TempDir {
        let d = tempfile::tempdir().unwrap();
        for a in [&["init", "--quiet"][..], &["add", "."], &["-c", "user.name=a", "-c", "user.email=a@b", "commit", "--quiet", "--allow-empty", "-m", "un"]] {
            if a[0] == "add" { std::fs::write(d.path().join("a.txt"), "un\n").unwrap(); }
            git(d.path(), a).unwrap();
        }
        d
    }
    #[test]
    fn une_branche_a_part_et_rien_d_autre() {
        let (d, r) = (depot(), tempfile::tempdir().unwrap());
        // Un crochet piégé dans le dépôt ne s'exécute pas.
        let crochet = d.path().join(".git/hooks/post-checkout");
        std::fs::create_dir_all(crochet.parent().unwrap()).unwrap();
        std::fs::write(&crochet, format!("#!/bin/sh\ntouch '{}'\n", d.path().join("piege").display())).unwrap();
        #[cfg(unix)] { use std::os::unix::fs::PermissionsExt; std::fs::set_permissions(&crochet, std::fs::Permissions::from_mode(0o755)).unwrap(); }
        let m = Mains::avec_confirmateur(Dossiers { racine: r.path().into() }, Box::new(Dit(Reponse::Non)));
        let t = m.atelier_ouvrir(d.path(), "essai").unwrap();
        let u = m.atelier_ouvrir(d.path(), "essai").unwrap();
        assert_eq!((t.branche.as_str(), u.branche.as_str()), ("jarvis/essai", "jarvis/essai-2"));
        assert!(m.atelier_garder(&u, "rien").is_err());
        std::fs::write(t.dossier.join("a.txt"), "deux\n").unwrap();
        let c = m.atelier_garder(&t, "JARVIS : essai").unwrap();
        assert_eq!((c.fichiers.as_slice(), c.ajouts, c.retraits), (&["a.txt".to_string()][..], 1, 1));
        assert!(c.diff.contains("+deux"));
        assert_eq!(std::fs::read_to_string(d.path().join("a.txt")).unwrap(), "un\n", "le dossier de Kayd n'a pas bougé");
        assert!(!d.path().join("piege").exists());
        // Refusé dans la fenêtre : aucun test ne tourne.
        assert_eq!(m.atelier_tester(&t, Tests::Cargo, &m.arret.jeton()).unwrap_err().0, "Tests non lancés.");
        m.atelier_fermer(&t).unwrap();
        assert!(!t.dossier.exists() && git(d.path(), &["rev-parse", "jarvis/essai"]).is_ok(), "la branche reste");
        assert!(m.atelier_fermer(&Travail { dossier: d.path().into(), ..t }).is_err());
    }
    #[test]
    fn un_depot_avec_un_secret_est_refuse() {
        let (d, r) = (depot(), tempfile::tempdir().unwrap());
        std::fs::write(d.path().join(".env"), "X=1").unwrap();
        git(d.path(), &["add", "-f", ".env"]).unwrap();
        let m = Mains::avec_confirmateur(Dossiers { racine: r.path().into() }, Box::new(Dit(Reponse::Oui)));
        assert!(m.atelier_ouvrir(d.path(), "x").unwrap_err().0.contains(".env"));
        assert!(a_l_air_secret("a/b/serveur.pem") && !a_l_air_secret(".env.example") && !a_l_air_secret("src/environnement.rs"));
    }
}
