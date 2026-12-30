//! Les IA en ligne autres que Claude : ChatGPT (programme officiel Codex), Grok (programme officiel Grok Build), Gemini (clé gratuite).
//!
//! - elles reçoivent du TEXTE et en rendent : aucun outil. Un signe d'outil dans la réponse arrête tout, et la réponse est jetée ;
//! - une option de sécurité que le programme ne connaît pas = refus, jamais un repli moins sûr ;
//! - aucune clé payante : celles qui traînent sur le PC ne sont pas transmises. Une seule exception, voulue par Kayd et comptée : `xai` ;
//! - la question ne passe jamais par la ligne de commande (tous les programmes du PC peuvent la lire) ;
//! - Gemini gratuit peut relire et réutiliser ce qu'on lui envoie : [`public`] refuse ici tout ce qui n'est pas d'intérêt général.
//!
//! Ce module ne décide pas QUI répond, ni si le texte est sensible (`routeur`, `sensible`) : c'est à l'appelant de le vérifier avant.

mod chatgpt;
mod gemini;
pub(crate) mod gemini_media;
mod grok;
pub mod xai;

pub use crate::claude::Reponse;
use crate::ollama::Effort;
use crate::{ou_stop, Panne, ARRETE};
use mains::enclos::Enclos;
use mains::programmes::{trouver, Programme};
use mains::{Jeton, Mains};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicU64, Ordering::Relaxed};
use std::time::Duration;
use tokio::io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader, Lines};

pub use gemini::public;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Nuage { Chatgpt, Gemini, Grok }

/// Le modèle choisi par le service.
pub const DEFAUT: &str = "defaut";
/// Le nom de la clé de Gemini dans le coffre de Windows.
pub const CLE_GEMINI: &str = "gemini";

impl Nuage {
    pub const TOUS: [Nuage; 3] = [Nuage::Chatgpt, Nuage::Gemini, Nuage::Grok];
    pub fn id(self) -> &'static str { match self { Nuage::Chatgpt => "chatgpt", Nuage::Gemini => "gemini", Nuage::Grok => "grok" } }
    pub fn nom(self) -> &'static str { match self { Nuage::Chatgpt => "ChatGPT", Nuage::Gemini => "Gemini", Nuage::Grok => "Grok" } }
}

/// Pose une question, sans aucun outil. `dossier` : un dossier de JARVIS, où un sous-dossier vide est créé puis effacé.
/// Gemini : la question doit être publique (vérifié ici), et `consigne` n'est PAS envoyée : elle peut parler de Kayd.
#[allow(clippy::too_many_arguments)]
pub async fn demander(n: Nuage, modele: &str, effort: Effort, consigne: &str, question: &str, dossier: &Path, m: &Mains, jeton: &Jeton, mut morceau: impl FnMut(&str) + Send) -> Result<Reponse, Panne> {
    if modele != DEFAUT && !nom_de_modele(modele) { return Err(Panne::de("Ce nom de modèle n'est pas permis.")); }
    if question.trim().is_empty() { return Err(Panne::de("La question est vide.")); }
    match n {
        Nuage::Chatgpt => chatgpt::demander(&chatgpt::vrai, modele, effort, consigne, question, dossier, jeton, &mut morceau).await,
        Nuage::Grok => grok::demander(&grok::vrai, "", modele, effort, consigne, question, dossier, jeton, &mut morceau).await,
        Nuage::Gemini => {
            let cle = m.secret_lire(CLE_GEMINI).ok_or_else(|| Panne::de("Gemini n'est pas branché : il manque sa clé gratuite."))?;
            gemini::demander(gemini::SERVEUR, &cle, modele, effort, question, jeton, &mut morceau).await
        }
    }
}

/// Le programme est-il sur le PC ? Gemini n'en a pas besoin.
pub fn installe(n: Nuage) -> bool {
    match n { Nuage::Chatgpt => trouver(Programme::Codex).is_some(), Nuage::Grok => trouver(Programme::Grok).is_some(), Nuage::Gemini => true }
}

/// (« absent », « a_finir », « branche » ou « panne », et une phrase). Ne pose aucune question à l'IA.
pub async fn etat(n: Nuage, m: &Mains) -> (&'static str, String) {
    match n {
        Nuage::Chatgpt => chatgpt::etat(&chatgpt::vrai).await,
        Nuage::Grok => grok::etat(&grok::vrai, &m.dossiers().travail()).await,
        Nuage::Gemini => match m.secret_lire(CLE_GEMINI) {
            None => ("absent", "Il manque la clé gratuite de Google AI Studio.".into()),
            Some(c) => match gemini::modeles(gemini::SERVEUR, &c).await { Ok(_) => ("branche", "Clé acceptée. Contenu public seulement.".into()), Err(p) => ("panne", p.0) },
        },
    }
}

/// Les modèles proposés, « defaut » d'abord. Liste vide : rien n'est joignable.
pub async fn modeles(n: Nuage, m: &Mains) -> Vec<String> {
    let l = match n {
        Nuage::Chatgpt => chatgpt::modeles(&chatgpt::vrai).await,
        Nuage::Grok => grok::modeles(&grok::vrai, &m.dossiers().travail()).await,
        Nuage::Gemini => match m.secret_lire(CLE_GEMINI) { Some(c) => gemini::modeles(gemini::SERVEUR, &c).await.ok(), None => None },
    };
    l.map(|l| std::iter::once(DEFAUT.to_string()).chain(l).collect()).unwrap_or_default()
}

/// Oublie la connexion : la clé de Gemini est effacée du coffre ; Codex et Grok ferment leur session sur ce PC.
pub async fn deconnecter(n: Nuage, m: &Mains) -> Result<(), Panne> {
    match n {
        Nuage::Chatgpt => chatgpt::deconnecter(&chatgpt::vrai).await,
        Nuage::Grok => grok::deconnecter(&grok::vrai, &m.dossiers().travail()).await,
        Nuage::Gemini => m.secret_oublier(CLE_GEMINI).map_err(|r| Panne(r.0)),
    }
}

fn nom_de_modele(t: &str) -> bool { (1..=80).contains(&t.len()) && !t.starts_with(['-', '.']) && t.chars().all(|c| c.is_ascii_alphanumeric() || "._-".contains(c)) }

// ---------- Lancer un programme officiel ----------

/// Fabrique la commande à partir de ses arguments. Les essais mettent un faux programme à la place.
type Fabrique<'a> = &'a (dyn Fn(&[&str]) -> Option<Command> + Sync);

/// Un dossier vide et neuf, effacé à la fin : le programme n'y trouve ni consigne, ni réglage, ni fichier.
struct Vide(PathBuf);
impl Vide {
    fn dans(d: &Path) -> Result<Self, Panne> {
        static N: AtomicU64 = AtomicU64::new(0);
        std::fs::create_dir_all(d).map_err(|_| Panne::de("Dossier de travail impossible à créer."))?;
        // `create_dir` échoue si le nom existe : on n'efface jamais que ce qu'on a créé.
        (0..100).map(|_| d.join(format!("nuage-{}-{}", std::process::id(), N.fetch_add(1, Relaxed)))).find(|p| std::fs::create_dir(p).is_ok()).map(Vide).ok_or_else(|| Panne::de("Dossier de travail impossible à créer."))
    }
}
impl Drop for Vide {
    fn drop(&mut self) {
        // Windows garde un fichier quelques instants après la mort du programme.
        for _ in 0..10 { if std::fs::remove_dir_all(&self.0).is_ok() || !self.0.exists() { return; } std::thread::sleep(Duration::from_millis(30)); }
    }
}

/// Un programme en cours. Le laisser tomber l'arrête, avec tout ce qu'il a lancé.
struct Lance { enfant: tokio::process::Child, lignes: Lines<BufReader<tokio::io::Take<tokio::process::ChildStdout>>>, erreurs: tokio::task::JoinHandle<String>, _enclos: Enclos }

const SILENCE: Duration = Duration::from_secs(300);

impl Lance {
    async fn nouveau(nom: &str, mut c: Command, dossier: &Path, question: Option<&str>, jeton: &Jeton) -> Result<Self, Panne> {
        mains::enclos::preparer(&mut c);
        c.current_dir(dossier).stdin(if question.is_some() { Stdio::piped() } else { Stdio::null() }).stdout(Stdio::piped()).stderr(Stdio::piped());
        let mut enfant = tokio::process::Command::from(c).kill_on_drop(true).spawn().map_err(|_| Panne::de(format!("{nom} n'a pas démarré.")))?;
        let enclos = enfant.id().and_then(Enclos::enfermer).ok_or_else(|| Panne::de(format!("Windows ne me laisse pas surveiller {nom} : je l'ai arrêté.")))?;
        let err = enfant.stderr.take().expect("erreurs demandées");
        let erreurs = tokio::spawn(async move { let mut t = Vec::new(); let mut e = err.take(1 << 20); let _ = e.read_to_end(&mut t).await; let _ = tokio::io::copy(e.get_mut(), &mut tokio::io::sink()).await; String::from_utf8_lossy(&t).into_owned() });
        // 32 Mo au plus : une sortie sans fin ne remplit pas la mémoire.
        let lignes = BufReader::new(enfant.stdout.take().expect("sortie demandée").take(32 << 20)).lines();
        let entree = enfant.stdin.take();
        let l = Lance { enfant, lignes, erreurs, _enclos: enclos };
        if let (Some(q), Some(mut e)) = (question, entree) {
            // Un programme qui s'arrête sans tout lire : sa raison est dans ses erreurs, lues plus loin.
            ou_stop(jeton, tokio::time::timeout(Duration::from_secs(30), async { let _ = e.write_all(q.as_bytes()).await; let _ = e.shutdown().await; })).await?.map_err(|_| Panne::de(format!("{nom} n'a pas reçu la question.")))?;
        }
        Ok(l)
    }
    /// La ligne suivante ; `None` : il a fini.
    async fn ligne(&mut self, nom: &str, jeton: &Jeton) -> Result<Option<String>, Panne> {
        ou_stop(jeton, tokio::time::timeout(SILENCE, self.lignes.next_line())).await?.map_err(|_| Panne::de(format!("{nom} ne répond plus."))).map(|l| l.ok().flatten())
    }
    /// Attend la fin, et rend (tout s'est bien passé, ce qu'il a dit de ses erreurs).
    async fn fin(mut self) -> (bool, String) {
        let ok = matches!(tokio::time::timeout(Duration::from_secs(5), self.enfant.wait()).await, Ok(Ok(s)) if s.success());
        let _ = self.enfant.start_kill();
        drop(self._enclos);
        (ok, tokio::time::timeout(Duration::from_secs(2), self.erreurs).await.ok().and_then(Result::ok).unwrap_or_default())
    }
}

/// Une petite commande (« suis-je connecté ? ») : (réussie, tout ce qu'elle a écrit). `None` : absente ou bloquée.
async fn courte(c: Option<Command>, dossier: Option<&Path>) -> Option<(bool, String)> {
    let mut c = c?;
    mains::enclos::preparer(&mut c);
    if let Some(d) = dossier { c.current_dir(d); }
    c.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
    let e = tokio::process::Command::from(c).kill_on_drop(true).spawn().ok()?;
    let _enclos = e.id().and_then(Enclos::enfermer)?;
    let s = tokio::time::timeout(Duration::from_secs(30), e.wait_with_output()).await.ok()?.ok()?;
    Some((s.status.success(), format!("{}\n{}", String::from_utf8_lossy(&s.stdout), String::from_utf8_lossy(&s.stderr))))
}

/// Un programme qui ne connaît pas une de nos options de sécurité.
fn option_inconnue(t: &str) -> bool { let t = t.to_lowercase(); ["unexpected argument", "unknown feature flag", "unrecognized", "unknown option", "unknown configuration field", "invalid value", "unknown argument"].iter().any(|m| t.contains(m)) }
fn autre_version(nom: &str) -> Panne { Panne::de(format!("Cette version de {nom} ne connaît pas une des sécurités que j'exige : je ne lui ai rien demandé. Mets {nom} à jour (ou JARVIS).")) }
fn a_agi(nom: &str) -> Panne { Panne::de(format!("{nom} a essayé d'utiliser un outil : je l'ai arrêté et j'ai jeté sa réponse.")) }

/// Une panne racontée par le service, traduite. Le texte d'origine n'est pas montré : il peut contenir l'adresse du compte.
fn traduire(nom: &str, t: &str) -> Panne {
    let t = t.to_lowercase();
    let a = |l: &[&str]| l.iter().any(|m| t.contains(m));
    Panne::de(if a(&["usage limit", "rate limit", "rate_limit", "quota", "too many requests", "429", "credits"]) { format!("Ta limite {nom} est atteinte pour l'instant. Réessaie plus tard.") }
        else if a(&["not signed in", "not logged in", "unauthorized", "401", "login", "sign in", "authenticat"]) { format!("{nom} n'est plus connecté : reconnecte-le dans la page Connexions.") }
        else if a(&["model"]) && a(&["not found", "not supported", "unknown", "does not exist", "not available"]) { format!("{nom} ne propose pas ce modèle avec ton compte.") }
        else if a(&["connect", "network", "dns", "timed out", "stream disconnected"]) { format!("{nom} est injoignable : vérifie ta connexion à Internet.") }
        else { format!("{nom} n'a pas pu répondre.") })
}

#[cfg(test)]
mod tests;
