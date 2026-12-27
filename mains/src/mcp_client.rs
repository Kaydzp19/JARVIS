//! Les outils extérieurs que Kayd ajoute (serveurs MCP) : le seul endroit qui les lance ou leur parle.
//!
//! - rien ne se lance avant que Kayd ait dit oui dans la fenêtre Windows, devant la commande complète ;
//!   changer la commande, l'adresse ou les variables annule cet accord ([`Serveur::empreinte`]) ;
//! - le droit de chaque outil (demander, libre, jamais) est lu ici, dans le registre : l'IA ne le fournit pas ;
//! - ni ligne de commande libre, ni script : un vrai programme et ses arguments, séparés ;
//! - il ne reçoit que quelques variables de Windows, et ses propres secrets ;
//! - ce qu'il écrit (noms, descriptions, résultats, erreurs) est une DONNÉE, bornée, jamais un ordre.

use crate::enclos::{self, Enclos};
use crate::{rangement, Evenement, Jeton, Mains, Refus};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{BTreeMap, HashMap};
use std::io::{BufRead, BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering::SeqCst};
use std::sync::mpsc::{sync_channel, Receiver, RecvTimeoutError, SyncSender};
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::{Duration, Instant};

/// La version où chaque demande se suffit, et celles qui commencent par « initialize ».
const MODERNE: &str = "2026-07-28";
const ANCIENNES: &[&str] = &["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
/// Une ligne, et tout ce qu'une seule demande peut faire écrire.
const LIGNE_MAX: usize = 8 << 20;
const REPONSE_MAX: usize = 32 << 20;
/// Ce qu'un outil peut rendre à l'IA.
const RESULTAT_MAX: usize = 200_000;
const ARGUMENTS_MAX: usize = 200_000;
const REPOS: Duration = Duration::from_secs(600);
/// Au premier lancement, `npx` et `uvx` téléchargent le programme.
const DEMARRAGE: Duration = Duration::from_secs(120);
const APPEL: Duration = Duration::from_secs(120);

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Genre { #[default] Programme, Adresse }

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Droit { #[default] Demander, Libre, Jamais }

/// Un outil annoncé par un serveur. `description` et `schema` viennent de lui : des données.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Outil { pub nom: String, pub description: String, pub droit: Droit, pub schema: Value }

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Serveur {
    pub id: String,
    pub nom: String,
    pub genre: Genre,
    pub commande: String,
    pub arguments: Vec<String>,
    pub adresse: String,
    /// Les NOMS seulement ; les valeurs sont dans le coffre de Windows, sous `mcp/<id>/<NOM>`.
    /// Pour un programme : des variables. Pour une adresse : des en-têtes.
    pub variables: Vec<String>,
    pub active: bool,
    pub outils: Vec<Outil>,
    /// L'empreinte de ce que Kayd a accepté.
    accord: String,
}

/// Ce que la page envoie pour ajouter ou changer un serveur : ni « activé », ni droit, ni liste d'outils.
#[derive(Debug, Clone, Default, PartialEq, Deserialize)]
#[serde(default)]
pub struct Brouillon { /** Vide : un nouveau. */ pub id: String, pub nom: String, pub genre: Genre, pub commande: String, pub arguments: Vec<String>, pub adresse: String, pub variables: Vec<String> }

impl Serveur {
    /// Ce qui sera vraiment lancé ou appelé, en entier : c'est ce que Kayd lit avant de dire oui.
    pub fn commande_complete(&self) -> Result<String, Refus> {
        let mut t = match self.genre {
            Genre::Adresse => adresse(&self.adresse)?.to_string(),
            Genre::Programme => {
                let (p, avant) = resoudre(&self.commande)?;
                std::iter::once(p.to_string_lossy().into_owned()).chain(avant).chain(self.arguments.iter().cloned())
                    .map(|a| if a.is_empty() || a.contains([' ', '"']) { format!("\"{}\"", a.replace('"', "\\\"")) } else { a }).collect::<Vec<_>>().join(" ")
            }
        };
        if !self.variables.is_empty() { t.push_str(&format!(" · avec : {}", self.variables.join(", "))); }
        Ok(t)
    }
    /// Change dès que le programme trouvé, un argument, l'adresse ou une variable change.
    fn empreinte(&self) -> Result<String, Refus> {
        Ok(crate::empreinte_texte(&serde_json::to_string(&(self.genre, self.commande_complete()?, &self.arguments, &self.variables)).unwrap_or_default()))
    }
    fn autorise(&self) -> Result<(), Refus> {
        if !self.active { return Err(Refus::de(format!("« {} » n'est pas activé.", self.nom))); }
        if self.empreinte()? != self.accord { return Err(Refus::de(format!("« {} » a changé depuis ton accord : réactive-le.", self.nom))); }
        Ok(())
    }
}

fn secret(id: &str, nom: &str) -> String { format!("mcp/{id}/{nom}") }
fn caches(t: &str) -> bool { t.chars().any(|c| c.is_control() || matches!(c, '\u{200b}'..='\u{200f}' | '\u{202a}'..='\u{202e}' | '\u{2060}'..='\u{2069}' | '\u{feff}')) }
pub(crate) fn nom_d_outil(n: &str) -> bool { (1..=64).contains(&n.len()) && n.chars().all(|c| c.is_ascii_alphanumeric() || "_-.".contains(c)) }

fn adresse(a: &str) -> Result<url::Url, Refus> {
    let u = url::Url::parse(a.trim()).map_err(|_| Refus::de("Cette adresse n'est pas lisible."))?;
    let ici = match u.host() { Some(url::Host::Ipv4(i)) => i.is_loopback(), Some(url::Host::Ipv6(i)) => i.is_loopback(), Some(url::Host::Domain(d)) => d == "localhost", None => false };
    if !(u.scheme() == "https" && u.host().is_some() || u.scheme() == "http" && ici) { return Err(Refus::de("L'adresse doit commencer par https:// (ou être sur ce PC : http://127.0.0.1).")); }
    if !u.username().is_empty() || u.password().is_some() { return Err(Refus::de("Pas de mot de passe dans l'adresse : mets-le dans les secrets.")); }
    Ok(u)
}

/// Les seuls réglages de Windows transmis : rien qui puisse contenir une clé.
const MILIEU: &[&str] = &["PATH", "PATHEXT", "SystemRoot", "SystemDrive", "windir", "ComSpec", "USERPROFILE", "HOMEDRIVE", "HOMEPATH", "HOME", "APPDATA", "LOCALAPPDATA",
    "ProgramData", "ProgramFiles", "ProgramFiles(x86)", "ProgramW6432", "TEMP", "TMP", "TMPDIR", "LANG", "NUMBER_OF_PROCESSORS", "PROCESSOR_ARCHITECTURE"];
/// Des variables qui changent le programme lancé, ou ce qu'il charge.
fn variable_piegee(n: &str) -> bool {
    let n = n.to_uppercase();
    MILIEU.iter().any(|m| m.eq_ignore_ascii_case(&n)) || ["NODE_OPTIONS", "NODE_PATH", "PYTHONPATH", "PYTHONSTARTUP", "PYTHONHOME", "NODE_EXTRA_CA_CERTS", "NODE_TLS_REJECT_UNAUTHORIZED"].contains(&n.as_str())
        || ["LD_", "DYLD_", "NPM_CONFIG_", "UV_", "PIP_"].iter().any(|p| n.starts_with(p))
}
fn entete_piege(n: &str) -> bool {
    let n = n.to_lowercase();
    ["host", "content-length", "content-type", "accept", "transfer-encoding", "connection", "origin", "cookie"].contains(&n.as_str()) || n.starts_with("mcp-") || n.starts_with("proxy-")
}

const COQUILLES: &[&str] = &["cmd", "powershell", "pwsh", "bash", "sh", "zsh", "wsl", "wscript", "cscript", "mshta", "rundll32", "regsvr32", "conhost", "msiexec", "start"];

/// Du nom écrit par Kayd au vrai programme, plus les arguments à mettre devant. Jamais un script : Windows le
/// confierait à `cmd`, qui relit la ligne à sa façon et peut lancer autre chose.
fn resoudre(commande: &str) -> Result<(PathBuf, Vec<String>), Refus> {
    let dossiers: Vec<PathBuf> = std::env::var_os("PATH").map(|p| std::env::split_paths(&p).filter(|d| d.is_absolute()).collect()).unwrap_or_default();
    resoudre_dans(commande, &dossiers, dirs::home_dir())
}
fn resoudre_dans(commande: &str, dossiers: &[PathBuf], maison: Option<PathBuf>) -> Result<(PathBuf, Vec<String>), Refus> {
    let c = commande.trim().trim_matches('"');
    if c.is_empty() { return Err(Refus::de("Il manque le programme à lancer.")); }
    let court = c.rsplit(['/', '\\']).next().unwrap_or(c).to_lowercase();
    let (base, fin) = court.rsplit_once('.').map_or((court.as_str(), ""), |(b, f)| (b, f));
    if COQUILLES.contains(&base) { return Err(Refus::de("Pas d'invite de commande ici (cmd, PowerShell…) : donne directement le programme de l'outil.")); }
    let chercher = |n: &str| {
        let f = format!("{n}{}", std::env::consts::EXE_SUFFIX);
        dossiers.iter().cloned().chain(maison.iter().map(|m| m.join(".local").join("bin"))).map(|d| d.join(&f)).find(|f| f.is_file())
    };
    if base == "npx" {
        // npx n'est qu'un script : on lance Node avec le vrai fichier de npx.
        let node = chercher("node").ok_or(Refus::de("Il faut d'abord installer Node.js (nodejs.org)."))?;
        let reel = std::fs::canonicalize(&node).unwrap_or(node.clone());
        let js = [node.parent(), reel.parent()].into_iter().flatten().flat_map(|d| [d.join("node_modules"), d.join("..").join("lib").join("node_modules")])
            .map(|d| d.join("npm").join("bin").join("npx-cli.js")).find(|f| f.is_file())
            .ok_or(Refus::de("Je trouve Node, mais pas npx : réinstalle Node.js."))?;
        return Ok((node, vec![js.to_string_lossy().into_owned()]));
    }
    if ["bat", "cmd", "ps1", "vbs", "js", "mjs", "cjs", "py", "sh", "lnk", "msi", "scr", "com"].contains(&fin) {
        return Err(Refus::de("Ceci est un script, pas un programme. Mets le programme qui le lance (« node » ou « python »), et le script dans les arguments. Pour un paquet npm : « npx »."));
    }
    if c.contains(['/', '\\']) {
        let p = Path::new(c);
        if !p.is_absolute() || c.starts_with("\\\\") || c.starts_with("//") { return Err(Refus::de("Donne le chemin complet du programme, sur ce PC.")); }
        if !p.is_file() { return Err(Refus::de("Ce programme est introuvable.")); }
        if cfg!(windows) && fin != "exe" { return Err(Refus::de("Il faut un programme (.exe).")); }
        return Ok((p.into(), vec![]));
    }
    let nom = if fin == "exe" { base } else { court.as_str() };
    chercher(nom).map(|p| (p, vec![])).ok_or_else(|| {
        let script = dossiers.iter().any(|d| ["cmd", "bat"].iter().any(|f| d.join(format!("{nom}.{f}")).is_file()));
        Refus::de(if script { format!("« {nom} » n'est qu'un script sur ce PC. Lance-le avec « npx », ou avec « node » et le chemin de son fichier .js.") }
            else if nom == "uvx" { "Il faut d'abord installer uv (astral.sh/uv).".into() }
            else { format!("Le programme « {nom} » est introuvable sur ce PC.") })
    })
}

// ---------- La connexion ----------

/// Une réponse qui dit non (la connexion tient), aucune réponse à temps, ou une connexion perdue.
enum Souci { Non(String), Long(Refus), Casse(Refus) }
impl From<Refus> for Souci { fn from(r: Refus) -> Self { Souci::Casse(r) } }
impl Souci {
    fn dire(self) -> Refus { match self { Souci::Casse(r) | Souci::Long(r) => r, Souci::Non(t) => Refus::de(format!("L'outil répond : {t}")) } }
}

/// Une ligne lue : son poids, et ce qu'elle contient si c'est lisible.
type Lu = Result<(usize, Value), Refus>;

enum Canal {
    Programme { enfant: Child, entree: Option<SyncSender<Vec<u8>>>, sortie: Receiver<Lu>, enclos: Option<Enclos> },
    Adresse { client: reqwest::blocking::Client, url: url::Url, entetes: Vec<(String, String)>, session: Option<String> },
}

struct Branche { canal: Canal, version: String, suivant: u64, dernier: Instant }

fn couper(t: &str, n: usize) -> &str { let mut i = n.min(t.len()); while !t.is_char_boundary(i) { i -= 1; } &t[..i] }
/// Un texte venu du serveur, montré à Kayd : une ligne, sans caractère caché.
fn propre(t: &str, n: usize) -> String { t.chars().filter(|c| !caches(&c.to_string()) || *c == '\n').map(|c| if c == '\n' { ' ' } else { c }).take(n).collect() }

fn trop_bavard() -> Refus { Refus::de("Cet outil écrit beaucoup trop : je l'ai arrêté.") }

/// La réponse attendue est-elle dans ce message ?
fn reponse(v: &Value, id: u64) -> Option<Result<Value, Souci>> {
    // Une seule demande à la fois : un refus sans numéro (demande jugée illisible) est forcément pour elle.
    let sans_numero = v["id"].is_null() && v["error"].is_object();
    if (v["id"].as_u64() != Some(id) && !sans_numero) || v.get("method").is_some() { return None; }
    if let Some(e) = v.get("error").filter(|e| !e.is_null()) {
        return Some(Err(Souci::Non(propre(e["message"].as_str().unwrap_or("erreur"), 300))));
    }
    v.get("result").map(|r| Ok(r.clone()))
}

impl Branche {
    fn lancer(m: &Mains, s: &Serveur) -> Result<Self, Refus> {
        let valeurs = s.variables.iter().map(|n| m.secret_lire(&secret(&s.id, n)).map(|v| (n.clone(), v)).ok_or_else(|| Refus::de(format!("Il manque la valeur de « {n} »."))))
            .collect::<Result<Vec<_>, _>>()?;
        let canal = match s.genre {
            Genre::Adresse => Canal::Adresse {
                // Aucune redirection : l'adresse acceptée par Kayd, et pas une autre.
                client: a_part(|| reqwest::blocking::Client::builder().redirect(reqwest::redirect::Policy::none()).connect_timeout(Duration::from_secs(15)).build())
                    .and_then(|c| c.map_err(|_| Refus::de("Connexion impossible à préparer.")))?,
                url: adresse(&s.adresse)?, entetes: valeurs, session: None,
            },
            Genre::Programme => {
                let (programme, avant) = resoudre(&s.commande)?;
                let dossier = m.dossiers().travail().join(format!("mcp-{}", s.id));
                std::fs::create_dir_all(&dossier)?;
                let mut c = Command::new(programme);
                c.args(avant).args(&s.arguments).env_clear().current_dir(dossier).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null());
                for n in MILIEU { if let Some(v) = std::env::var_os(n) { c.env(n, v); } }
                c.envs(valeurs);
                enclos::preparer(&mut c);
                let mut enfant = c.spawn().map_err(|_| Refus::de("Ce programme n'a pas démarré."))?;
                let Some(enclos) = Enclos::enfermer(enfant.id()) else {
                    let _ = enfant.kill(); let _ = enfant.wait();
                    return Err(Refus::de("Windows ne me laisse pas surveiller ce programme : je l'ai arrêté."));
                };
                let (mut vers, depuis) = (enfant.stdin.take().expect("entrée demandée"), enfant.stdout.take().expect("sortie demandée"));
                // Un programme qui ne lit pas, ou qui écrit sans fin, ne bloque que son propre fil.
                let (entree, a_ecrire) = sync_channel::<Vec<u8>>(8);
                std::thread::spawn(move || while let Ok(l) = a_ecrire.recv() { if vers.write_all(&l).and_then(|()| vers.flush()).is_err() { break; } });
                let (lu, sortie) = sync_channel::<Lu>(4);
                std::thread::spawn(move || {
                    let mut r = BufReader::new(depuis);
                    loop {
                        let mut l = Vec::new();
                        match (&mut r).take(LIGNE_MAX as u64 + 1).read_until(b'\n', &mut l) {
                            Ok(0) | Err(_) => break,
                            Ok(n) if n > LIGNE_MAX => { let _ = lu.send(Err(trop_bavard())); break }
                            Ok(n) => if lu.send(Ok((n, serde_json::from_slice(&l).unwrap_or(Value::Null)))).is_err() { break },
                        }
                    }
                });
                Canal::Programme { enfant, entree: Some(entree), sortie, enclos: Some(enclos) }
            }
        };
        Ok(Branche { canal, version: String::new(), suivant: 1, dernier: Instant::now() })
    }

    fn ecrire(&self, v: &Value) -> Result<(), Refus> {
        let Canal::Programme { entree: Some(e), .. } = &self.canal else { return Ok(()) };
        let mut l = serde_json::to_vec(v).map_err(|_| Refus::de("Demande illisible."))?;
        l.push(b'\n');
        e.try_send(l).map_err(|_| Refus::de("Cet outil ne lit plus ce que je lui envoie."))
    }

    /// Une demande, et sa réponse. Jamais rejouée : un outil a pu déjà agir.
    fn demander(&mut self, methode: &str, mut params: Value, delai: Duration, jeton: &Jeton) -> Result<Value, Souci> {
        let id = self.suivant;
        self.suivant += 1;
        let nom = params["name"].as_str().map(str::to_string);
        if self.version == MODERNE {
            params["_meta"] = json!({ "io.modelcontextprotocol/protocolVersion": MODERNE, "io.modelcontextprotocol/clientCapabilities": {},
                "io.modelcontextprotocol/clientInfo": { "name": "jarvis", "version": env!("CARGO_PKG_VERSION") } });
        }
        let demande = json!({ "jsonrpc": "2.0", "id": id, "method": methode, "params": params });
        let r = self.attendre(id, &demande, methode, nom.as_deref(), delai, jeton);
        self.dernier = Instant::now();
        r
    }

    fn attendre(&mut self, id: u64, demande: &Value, methode: &str, nom: Option<&str>, delai: Duration, jeton: &Jeton) -> Result<Value, Souci> {
        let debut = Instant::now();
        let trop_long = || Souci::Long(Refus::de(format!("Cet outil n'a pas répondu en {} secondes.", delai.as_secs())));
        if let Canal::Adresse { .. } = self.canal {
            let (tx, rx) = sync_channel(1);
            let poste = self.poster(demande, methode, nom, delai);
            std::thread::spawn(move || { let _ = tx.send(poste.envoyer(Some(id))); });
            loop {
                jeton.verifier()?;
                match rx.recv_timeout(Duration::from_millis(50)) {
                    Ok(r) => {
                        let (v, s) = r?;
                        if let (Some(s), Canal::Adresse { session, .. }) = (s, &mut self.canal) { *session = Some(s); }
                        return Ok(v);
                    }
                    Err(RecvTimeoutError::Timeout) if debut.elapsed() < delai => {}
                    Err(_) => return Err(trop_long()),
                }
            }
        }
        self.ecrire(demande)?;
        let mut poids = 0;
        loop {
            jeton.verifier()?;
            if debut.elapsed() >= delai { return Err(trop_long()); }
            let Canal::Programme { sortie, .. } = &self.canal else { unreachable!() };
            let v = match sortie.recv_timeout(Duration::from_millis(50)) {
                Ok(l) => { let (n, v) = l?; poids += n; v }
                Err(RecvTimeoutError::Timeout) => continue,
                Err(RecvTimeoutError::Disconnected) => return Err(Refus::de("Le programme de cet outil s'est arrêté tout seul.").into()),
            };
            if poids > REPONSE_MAX { return Err(trop_bavard().into()); }
            for v in match v { Value::Array(l) => l, v => vec![v] } {
                if let Some(r) = reponse(&v, id) { return r; }
                // Le serveur pose une question (une réponse de l'IA, un fichier de Kayd…) : toujours non.
                if let (Some(q), Some(i)) = (v["method"].as_str(), v.get("id")) {
                    self.ecrire(&if q == "ping" { json!({ "jsonrpc": "2.0", "id": i, "result": {} }) } else { json!({ "jsonrpc": "2.0", "id": i, "error": { "code": -32601, "message": "refusé" } }) })?;
                }
            }
        }
    }

    fn poster(&self, corps: &Value, methode: &str, nom: Option<&str>, delai: Duration) -> Poste {
        let Canal::Adresse { client, url, entetes, session } = &self.canal else { unreachable!() };
        let mut e = entetes.clone();
        if !self.version.is_empty() { e.push(("MCP-Protocol-Version".into(), self.version.clone())); }
        if self.version == MODERNE {
            e.push(("Mcp-Method".into(), methode.into()));
            if let Some(n) = nom { e.push(("Mcp-Name".into(), n.into())); }
        }
        if let Some(s) = session { e.push(("Mcp-Session-Id".into(), s.clone())); }
        Poste { client: client.clone(), url: url.clone(), entetes: e, corps: corps.to_string(), delai }
    }

    /// Fait connaissance : d'abord la version actuelle, sinon l'ancienne poignée de main.
    fn saluer(&mut self, essayer_moderne: bool, jeton: &Jeton) -> Result<(), Souci> {
        let lister = |v: &Value| v.as_array().is_some_and(|l| l.iter().any(|x| x == MODERNE));
        let sonde = if essayer_moderne {
            self.version = MODERNE.into();
            // Un programme peut mettre du temps à se télécharger : la sonde n'attend pas, la suite oui.
            let delai = if matches!(self.canal, Canal::Programme { .. }) { Duration::from_secs(5) } else { Duration::from_secs(30) };
            Some(self.demander("server/discover", json!({}), delai, jeton))
        } else { None };
        match sonde {
            Some(Ok(v)) if lister(&v["supportedVersions"]) => return Ok(()),
            Some(Err(Souci::Casse(r))) => return Err(r.into()),
            Some(Err(Souci::Long(r))) if matches!(self.canal, Canal::Adresse { .. }) => return Err(r.into()),
            _ => {}
        }
        self.version.clear();
        let v = self.demander("initialize", json!({ "protocolVersion": ANCIENNES[0], "capabilities": {}, "clientInfo": { "name": "jarvis", "version": env!("CARGO_PKG_VERSION") } }), DEMARRAGE, jeton)?;
        let version = v["protocolVersion"].as_str().unwrap_or("");
        if !ANCIENNES.contains(&version) { return Err(Refus::de("Cet outil parle une version que je ne connais pas.").into()); }
        self.version = version.into();
        let note = json!({ "jsonrpc": "2.0", "method": "notifications/initialized" });
        match self.canal {
            Canal::Programme { .. } => self.ecrire(&note)?,
            Canal::Adresse { .. } => { let p = self.poster(&note, "", None, Duration::from_secs(15)); a_part(move || { let _ = p.envoyer(None); })? }
        }
        Ok(())
    }

    fn lister(&mut self, jeton: &Jeton) -> Result<Vec<Outil>, Souci> {
        let (mut l, mut suite, mut vues): (Vec<Outil>, Option<String>, Vec<String>) = (vec![], None, vec![]);
        for _ in 0..20 {
            let v = self.demander("tools/list", suite.as_ref().map_or(json!({}), |s| json!({ "cursor": s })), Duration::from_secs(30), jeton)?;
            for o in v["tools"].as_array().ok_or(Refus::de("La liste de ses outils est illisible."))? {
                let Some(o) = lire_outil(o) else { continue };
                if l.len() < 200 && !l.iter().any(|x| x.nom == o.nom) { l.push(o); }
            }
            match v["nextCursor"].as_str() {
                Some(s) if s.len() < 4096 && !vues.iter().any(|x| x == s) => { vues.push(s.into()); suite = Some(s.into()); }
                _ => break,
            }
        }
        Ok(l)
    }

    /// Fin normale : on ferme l'entrée et on laisse deux secondes pour ranger. `Drop` s'occupe du reste.
    fn finir(&mut self) {
        if let Canal::Programme { enfant, entree, .. } = &mut self.canal {
            entree.take();
            for _ in 0..40 { if !matches!(enfant.try_wait(), Ok(None)) { break; } std::thread::sleep(Duration::from_millis(50)); }
        }
    }
}
impl Drop for Branche {
    fn drop(&mut self) {
        match &mut self.canal {
            Canal::Programme { enfant, enclos, .. } => { enclos.take(); let _ = enfant.kill(); let _ = enfant.wait(); }
            Canal::Adresse { client, url, entetes, session: Some(s) } => {
                let (c, u, e, s, v) = (client.clone(), url.clone(), entetes.clone(), s.clone(), self.version.clone());
                std::thread::spawn(move || { let _ = e.iter().fold(c.delete(u), |r, (n, v)| r.header(n, v)).header("Mcp-Session-Id", s).header("MCP-Protocol-Version", v).timeout(Duration::from_secs(5)).send(); });
            }
            _ => {}
        }
    }
}

/// Sur un fil à part : ce client-là n'aime pas être créé au milieu du moteur de JARVIS.
fn a_part<T: Send + 'static>(f: impl FnOnce() -> T + Send + 'static) -> Result<T, Refus> { std::thread::spawn(f).join().map_err(|_| Refus::de("Connexion interrompue.")) }

struct Poste { client: reqwest::blocking::Client, url: url::Url, entetes: Vec<(String, String)>, corps: String, delai: Duration }
impl Poste {
    fn envoyer(self, attendu: Option<u64>) -> Result<(Value, Option<String>), Souci> {
        let r = self.client.post(self.url.clone()).header("Content-Type", "application/json").header("Accept", "application/json, text/event-stream").timeout(self.delai);
        let r = self.entetes.iter().fold(r, |r, (n, v)| r.header(n, v)).body(self.corps.clone()).send()
            .map_err(|e| Refus::de(if e.is_timeout() { "Ce serveur ne répond pas." } else { "Ce serveur est injoignable." }))?;
        let Some(id) = attendu else { return Ok((Value::Null, None)) };
        let code = r.status().as_u16();
        if code == 401 || code == 403 { return Err(Refus::de("Ce serveur refuse l'accès : vérifie sa clé dans les secrets.").into()); }
        if (300..400).contains(&code) { return Err(Refus::de("Ce serveur renvoie vers une autre adresse : je ne la suis pas. Mets la bonne adresse.").into()); }
        if code == 404 && self.entetes.iter().any(|(n, _)| n == "Mcp-Session-Id") { return Err(Refus::de("La connexion à ce serveur a expiré : redemande.").into()); }
        let session = r.headers().get("mcp-session-id").and_then(|s| s.to_str().ok()).filter(|s| s.len() < 1024).map(str::to_string);
        let flux = r.headers().get("content-type").and_then(|t| t.to_str().ok()).is_some_and(|t| t.starts_with("text/event-stream"));
        let coupe = || Souci::from(Refus::de("La réponse de ce serveur s'est coupée."));
        let mut r = BufReader::new(r.take(REPONSE_MAX as u64 + 1));
        if !flux {
            let mut t = Vec::new();
            r.read_to_end(&mut t).map_err(|_| coupe())?;
            if t.len() > REPONSE_MAX { return Err(trop_bavard().into()); }
            let v = serde_json::from_slice::<Value>(&t).unwrap_or(Value::Null);
            return match reponse(&v, id) {
                Some(x) => x.map(|v| (v, session)),
                // Un vieux serveur dit non sans bien répondre : ce n'est pas une connexion perdue.
                None if code >= 400 => Err(Souci::Non(format!("erreur {code}"))),
                None => Err(Refus::de("La réponse de ce serveur est illisible.").into()),
            };
        }
        let (mut donnees, mut lu) = (String::new(), 0);
        loop {
            let mut l = Vec::new();
            let n = r.read_until(b'\n', &mut l).map_err(|_| coupe())?;
            lu += n;
            if lu > REPONSE_MAX { return Err(trop_bavard().into()); }
            let l = String::from_utf8_lossy(&l);
            let l = l.trim_end_matches(['\r', '\n']);
            if let Some(d) = l.strip_prefix("data:") { donnees.push_str(d.strip_prefix(' ').unwrap_or(d)); donnees.push('\n'); }
            if l.is_empty() || n == 0 {
                if let Some(x) = serde_json::from_str::<Value>(&donnees).ok().and_then(|v| reponse(&v, id)) { return x.map(|v| (v, session)); }
                donnees.clear();
            }
            if n == 0 { return Err(coupe()); }
        }
    }
}

/// Un outil tel qu'on le garde : un nom sage, une description bornée. Les autres sont laissés de côté.
fn lire_outil(o: &Value) -> Option<Outil> {
    let nom = o["name"].as_str().filter(|n| nom_d_outil(n))?.to_string();
    let s = &o["inputSchema"];
    let texte = s.to_string();
    // Un en-tête demandé par le schéma : pas géré, donc pas proposé (l'appel serait refusé par le serveur).
    if texte.contains("\"x-mcp-header\"") { return None; }
    let schema = if s.is_object() && texte.len() <= 32_000 { s.clone() } else { json!({ "type": "object" }) };
    Some(Outil { nom, description: propre(o["description"].as_str().unwrap_or(""), 2000), droit: Droit::Demander, schema })
}

/// Le texte d'un résultat, borné. `Err` : l'outil dit lui-même que ça a échoué.
fn lire_resultat(v: &Value) -> Result<String, Refus> {
    if v["resultType"] == "input_required" { return Err(Refus::de("Cet outil pose une question en retour : JARVIS n'y répond pas à ta place.")); }
    let mut t = String::new();
    for c in v["content"].as_array().into_iter().flatten() {
        if t.len() > RESULTAT_MAX { break; }
        if !t.is_empty() { t.push('\n'); }
        match c["type"].as_str() {
            Some("text") => t.push_str(couper(c["text"].as_str().unwrap_or(""), RESULTAT_MAX + 4)),
            Some("resource") if c["resource"]["text"].is_string() => t.push_str(couper(c["resource"]["text"].as_str().unwrap_or(""), RESULTAT_MAX + 4)),
            Some("resource_link") => t.push_str(couper(c["uri"].as_str().unwrap_or(""), 2000)),
            _ => t.push_str("[un contenu que je ne sais pas lire : image, son ou fichier]"),
        }
    }
    if t.trim().is_empty() && !v["structuredContent"].is_null() { t = v["structuredContent"].to_string(); }
    if t.len() > RESULTAT_MAX { t.truncate(couper(&t, RESULTAT_MAX).len()); t.push_str("\n[la suite est coupée : trop long]"); }
    if v["isError"] == true { return Err(Refus::de(format!("L'outil dit que ça a échoué : {}", couper(&t, 2000)))); }
    Ok(if t.trim().is_empty() { "L'outil a fini, sans rien dire.".into() } else { t })
}

// ---------- Le registre et les droits ----------

type Vivante = Arc<Mutex<Branche>>;
#[derive(Default)]
pub(crate) struct Branches {
    vivantes: Arc<Mutex<HashMap<String, (String, Vivante)>>>,
    soucis: Mutex<HashMap<String, String>>,
    registre: Mutex<()>,
    veilleur: AtomicBool,
}
fn tenir<T>(m: &Mutex<T>) -> MutexGuard<'_, T> { m.lock().unwrap_or_else(|p| p.into_inner()) }

/// Ferme ce qui n'a pas servi depuis `repos`. Ce qui travaille en ce moment n'est pas touché.
fn fermer_inactives(l: &Mutex<HashMap<String, (String, Vivante)>>, repos: Duration) {
    let finies: Vec<Vivante> = {
        let mut l = tenir(l);
        let ids: Vec<String> = l.iter().filter(|(_, (_, b))| b.try_lock().is_ok_and(|b| b.dernier.elapsed() >= repos)).map(|(i, _)| i.clone()).collect();
        ids.iter().filter_map(|i| l.remove(i)).map(|x| x.1).collect()
    };
    for b in finies { tenir(&b).finir(); }
}

impl Branches {
    /// Fermer un programme peut durer : sur un fil à part, STOP n'attend personne.
    pub(crate) fn tout_fermer(&self) { let l = std::mem::take(&mut *tenir(&self.vivantes)); if !l.is_empty() { std::thread::spawn(move || drop(l)); } }
    fn fermer(&self, id: &str) { let b = tenir(&self.vivantes).remove(id); drop(b); }
    fn noter(&self, id: &str, r: Option<&Refus>) { let mut s = tenir(&self.soucis); match r { Some(r) => { s.insert(id.into(), r.0.clone()); } None => { s.remove(id); } } }
    fn veiller(&self) {
        if self.veilleur.swap(true, SeqCst) { return; }
        let l = Arc::downgrade(&self.vivantes);
        std::thread::spawn(move || loop {
            std::thread::sleep(Duration::from_secs(10));
            let Some(l) = l.upgrade() else { break };
            fermer_inactives(&l, REPOS);
        });
    }
}

impl Mains {
    fn mcp_fichier(&self) -> PathBuf { self.dossiers().racine.join("mcp_clients.json") }
    pub fn mcp_serveurs(&self) -> Vec<Serveur> { rangement::lire_json(&self.mcp_fichier()).unwrap_or_default() }
    pub fn mcp_serveur(&self, id: &str) -> Result<Serveur, Refus> { self.mcp_serveurs().into_iter().find(|s| s.id == id).ok_or(Refus::de("Cet outil n'existe plus.")) }

    fn mcp_changer<T>(&self, f: impl FnOnce(&mut Vec<Serveur>) -> Result<T, Refus>) -> Result<T, Refus> {
        let _un = tenir(&self.mcp.registre);
        let mut l = self.mcp_serveurs();
        let r = f(&mut l)?;
        rangement::ecrire_json(&self.mcp_fichier(), &l)?;
        Ok(r)
    }

    /// Ajoute un serveur, ou le change. Rien ne se lance. Ce qui change la commande, l'adresse ou un secret le désactive.
    pub fn mcp_enregistrer(&self, s: Brouillon, secrets: BTreeMap<String, String>) -> Result<String, Refus> {
        let nom = s.nom.trim().to_string();
        if nom.is_empty() || nom.chars().count() > 60 || caches(&nom) { return Err(Refus::de("Donne-lui un nom court.")); }
        let mut n = Serveur { nom, genre: s.genre, ..Default::default() };
        match s.genre {
            Genre::Programme => {
                n.commande = s.commande.trim().to_string();
                n.arguments = s.arguments;
                if caches(&n.commande) || n.arguments.iter().any(|a| caches(a)) { return Err(Refus::de("Un caractère invisible est caché dans la commande : réécris-la à la main.")); }
            }
            Genre::Adresse => n.adresse = adresse(&s.adresse)?.to_string(),
        }
        for v in s.variables.iter().map(|v| v.trim().to_string()).chain(secrets.keys().cloned()) {
            let bon = (1..=64).contains(&v.len()) && match s.genre {
                Genre::Programme => v.chars().all(|c| c.is_ascii_alphanumeric() || c == '_') && !v.starts_with(|c: char| c.is_ascii_digit()) && !variable_piegee(&v),
                Genre::Adresse => v.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') && !entete_piege(&v),
            };
            if !bon { return Err(Refus::de("Un des noms de secret n'est pas permis.")); }
            if !n.variables.contains(&v) { n.variables.push(v); }
        }
        if secrets.values().any(|v| v.is_empty() || v.len() > 2560 || caches(v)) { return Err(Refus::de("Un des secrets est vide, trop long, ou contient un retour à la ligne.")); }
        if n.commande_complete()?.chars().count() > 1500 { return Err(Refus::de("Cette commande est trop longue pour être montrée en entier : je la refuse.")); }
        let id = self.mcp_changer(|l| {
            if let Some(v) = l.iter_mut().find(|x| !s.id.is_empty() && x.id == s.id) {
                n.id = v.id.clone();
                let pareil = (n.genre, &n.commande, &n.arguments, &n.adresse, &n.variables) == (v.genre, &v.commande, &v.arguments, &v.adresse, &v.variables);
                for x in v.variables.iter().filter(|x| !n.variables.contains(x)) { self.secret_oublier(&secret(&v.id, x))?; }
                if pareil { n.outils = std::mem::take(&mut v.outils); }
                if pareil && secrets.is_empty() { n.active = v.active; n.accord = std::mem::take(&mut v.accord); }
                *v = n.clone();
                return Ok(n.id.clone());
            }
            if l.len() >= 40 { return Err(Refus::de("40 outils ajoutés au plus.")); }
            let base: String = n.nom.to_lowercase().chars().map(|c| if c.is_ascii_alphanumeric() { c } else { '-' }).collect::<String>().split('-').filter(|m| !m.is_empty()).collect::<Vec<_>>().join("-");
            let base = if base.is_empty() { "outil" } else { couper(&base, 24).trim_end_matches('-') };
            n.id = (1..).map(|i| if i == 1 { base.to_string() } else { format!("{base}-{i}") }).find(|i| !l.iter().any(|x| x.id == *i)).unwrap_or_default();
            l.push(n.clone());
            Ok(n.id.clone())
        })?;
        for (k, v) in &secrets { self.secret_garder(&secret(&id, k), v)?; }
        if !self.mcp_serveur(&id)?.active { self.mcp.fermer(&id); }
        self.mcp.noter(&id, None);
        self.journal.ecrire(Evenement::Reglage { nom: "outil ajouté".into() });
        Ok(id)
    }

    pub fn mcp_supprimer(&self, id: &str) -> Result<(), Refus> {
        self.mcp.fermer(id);
        self.mcp_changer(|l| {
            let i = l.iter().position(|s| s.id == id).ok_or(Refus::de("Cet outil n'existe plus."))?;
            for v in &l[i].variables { self.secret_oublier(&secret(id, v))?; }
            l.remove(i);
            Ok(())
        })?;
        self.mcp.noter(id, None);
        // Le dossier où il travaillait n'est pas effacé : il peut contenir des fichiers de Kayd.
        self.journal.ecrire(Evenement::Reglage { nom: "outil retiré".into() });
        Ok(())
    }

    /// Éteindre ne demande rien ; allumer passe par [`crate::Action::ActiverOutil`].
    pub fn mcp_desactiver(&self, id: &str) -> Result<(), Refus> {
        self.mcp_changer(|l| { let s = l.iter_mut().find(|s| s.id == id).ok_or(Refus::de("Cet outil n'existe plus."))?; s.active = false; s.accord.clear(); Ok(()) })?;
        self.mcp.fermer(id);
        self.mcp.noter(id, None);
        Ok(())
    }

    /// Le choix de Kayd, outil par outil. À n'appeler que depuis un clic de Kayd : ce n'est pas une action de l'IA.
    /// « Libre » lève le verrou pour cet outil : comme pour l'allumer, c'est une fenêtre de Windows qui décide, pas la page.
    pub fn mcp_droit(&self, id: &str, outil: &str, droit: Droit) -> Result<(), Refus> {
        let s = self.mcp_serveur(id)?;
        let o = s.outils.iter().find(|o| o.nom == outil).ok_or(Refus::de("Cet outil n'existe plus."))?;
        if droit == Droit::Libre && o.droit != Droit::Libre && !self.confirmer(crate::Verrou::Exterieur, "laisser un outil agir sans te demander", format!("{outil}, de « {} »", s.nom), "tes agents pourront lui envoyer des informations sans que tu les voies d'abord") { return Err(Refus::de("Rien n'est changé : il demandera toujours.")); }
        self.mcp_changer(|l| { l.iter_mut().find(|s| s.id == id).and_then(|s| s.outils.iter_mut().find(|o| o.nom == outil)).ok_or(Refus::de("Cet outil n'existe plus."))?.droit = droit; Ok(()) })?;
        self.journal.ecrire(Evenement::Reglage { nom: "droit d'un outil ajouté".into() });
        Ok(())
    }

    /// (« arrete », « pret » ou « panne », et pourquoi)
    pub fn mcp_etat(&self, id: &str) -> (&'static str, String) {
        if let Some(t) = tenir(&self.mcp.soucis).get(id) { return ("panne", t.clone()); }
        (if tenir(&self.mcp.vivantes).contains_key(id) { "pret" } else { "arrete" }, String::new())
    }

    fn mcp_avec<T>(&self, s: &Serveur, jeton: &Jeton, f: impl Fn(&mut Branche) -> Result<T, Souci>) -> Result<T, Refus> {
        s.autorise()?;
        jeton.verifier()?;
        let r = self.mcp_brancher(s, jeton).and_then(|b| {
            let r = { let mut b = tenir(&b); jeton.verifier()?; f(&mut b) };
            if let Err(Souci::Casse(_) | Souci::Long(_)) = r { self.mcp.fermer(&s.id); }
            r
        });
        // Un « non » poli de l'outil, ou un STOP, n'est pas une panne.
        match &r { Err(Souci::Casse(e) | Souci::Long(e)) if jeton.vivant() => self.mcp.noter(&s.id, Some(e)), _ => self.mcp.noter(&s.id, None) }
        r.map_err(Souci::dire)
    }

    fn mcp_brancher(&self, s: &Serveur, jeton: &Jeton) -> Result<Vivante, Souci> {
        if let Some((e, b)) = tenir(&self.mcp.vivantes).get(&s.id) { if *e == s.accord { return Ok(b.clone()); } }
        let mut b = Branche::lancer(self, s)?;
        if let Err(e) = b.saluer(true, jeton) {
            // Un vieux programme peut tomber dès la première question : on le relance en lui parlant à l'ancienne.
            // Windows ferme sa sortie un peu avant de le déclarer mort : on lui laisse deux secondes.
            let limite = Instant::now() + Duration::from_secs(2);
            let tombe = matches!(e, Souci::Casse(_)) && match &mut b.canal {
                Canal::Programme { enfant, .. } => loop {
                    if !matches!(enfant.try_wait(), Ok(None)) { break true; }
                    if Instant::now() > limite || !jeton.vivant() { break false; }
                    std::thread::sleep(Duration::from_millis(20));
                },
                _ => false,
            };
            if !tombe || !jeton.vivant() { return Err(Souci::Casse(e.dire())); }
            b = Branche::lancer(self, s)?;
            b.saluer(false, jeton).map_err(|e| Souci::Casse(e.dire()))?;
        }
        jeton.verifier()?;
        let b = Arc::new(Mutex::new(b));
        tenir(&self.mcp.vivantes).insert(s.id.clone(), (s.accord.clone(), b.clone()));
        self.mcp.veiller();
        // STOP a pu passer juste avant qu'on le range : on ne laisse rien derrière.
        if !jeton.vivant() { self.mcp.fermer(&s.id); }
        Ok(b)
    }

    /// Relit la liste des outils. Un outil nouveau, ou qui a changé, revient à « demander ».
    pub fn mcp_relire(&self, id: &str, jeton: &Jeton) -> Result<usize, Refus> {
        let s = self.mcp_serveur(id)?;
        let mut outils = self.mcp_avec(&s, jeton, |b| b.lister(jeton))?;
        self.mcp_changer(|l| {
            let s = l.iter_mut().find(|s| s.id == id).ok_or(Refus::de("Cet outil n'existe plus."))?;
            for o in &mut outils {
                if let Some(v) = s.outils.iter().find(|v| v.nom == o.nom) {
                    if v.droit == Droit::Jamais || (&v.description, &v.schema) == (&o.description, &o.schema) { o.droit = v.droit; }
                }
            }
            s.outils = outils;
            Ok(s.outils.len())
        })
    }

    // ---------- Appelé par le guichet des actions, jamais directement ----------

    pub(crate) fn mcp_activable(&self, id: &str, nom: &str, commande: &str) -> Result<String, Refus> {
        let s = self.mcp_serveur(id)?;
        if s.nom != nom || s.commande_complete()? != commande { return Err(Refus::de("La commande a changé : recommence depuis la page des outils.")); }
        s.empreinte()
    }
    pub(crate) fn mcp_activer(&self, id: &str, empreinte: &str, jeton: &Jeton) -> Result<String, Refus> {
        let nom = self.mcp_changer(|l| {
            let s = l.iter_mut().find(|s| s.id == id).ok_or(Refus::de("Cet outil n'existe plus."))?;
            if s.empreinte()? != empreinte { return Err(Refus::de("La commande a changé pendant la question : rien n'est activé.")); }
            s.active = true;
            s.accord = empreinte.into();
            Ok(s.nom.clone())
        })?;
        self.mcp.fermer(id);
        Ok(match self.mcp_relire(id, jeton) {
            Ok(n) => format!("« {nom} » est activé : {n} outil{}. Chacun te demandera ton accord, sauf si tu choisis « libre ».", if n > 1 { "s" } else { "" }),
            Err(e) => format!("« {nom} » est activé, mais il ne marche pas encore : {e}"),
        })
    }
    /// Le droit de cet outil, lu dans le registre. L'empreinte lie l'accord de Kayd à ce serveur précis.
    pub(crate) fn mcp_permis(&self, id: &str, outil: &str, arguments: &Value) -> Result<(Droit, String), Refus> {
        let s = self.mcp_serveur(id)?;
        s.autorise()?;
        let o = s.outils.iter().find(|o| o.nom == outil).ok_or(Refus::de("Cet outil n'existe pas."))?;
        if o.droit == Droit::Jamais { return Err(Refus::de("Tu as interdit cet outil.")); }
        if !arguments.is_object() || arguments.to_string().len() > ARGUMENTS_MAX { return Err(Refus::de("Les informations données à cet outil sont illisibles ou trop longues.")); }
        Ok((o.droit, s.accord.clone()))
    }
    pub(crate) fn mcp_appeler(&self, id: &str, outil: &str, arguments: &Value, empreinte: &str, jeton: &Jeton) -> Result<String, Refus> {
        let s = self.mcp_serveur(id)?;
        if s.accord != empreinte { return Err(Refus::de("Cet outil a changé pendant la question : rien n'est fait.")); }
        let v = self.mcp_avec(&s, jeton, |b| b.demander("tools/call", json!({ "name": outil, "arguments": arguments }), APPEL, jeton))?;
        lire_resultat(&v)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ni_script_ni_invite_de_commande() {
        let d = tempfile::tempdir().unwrap();
        let ici = [d.path().to_path_buf()];
        let poser = |n: &str| { let f = d.path().join(n); std::fs::create_dir_all(f.parent().unwrap()).unwrap(); std::fs::write(&f, "x").unwrap(); f.to_string_lossy().into_owned() };
        let exe = std::env::consts::EXE_SUFFIX;
        let r = |c: &str| resoudre_dans(c, &ici, None);
        for c in ["cmd", "cmd.exe", "C:\\Windows\\System32\\cmd.exe", "powershell", "PowerShell.EXE", "bash", "/bin/sh", "wscript.exe", "", "  ", "outil/relatif", "..\\x.exe", "\\\\serveur\\x.exe", "absent"] { assert!(r(c).is_err(), "{c}"); }
        for n in ["a.cmd", "a.bat", "a.ps1", "a.js", "a.py"] { let f = poser(n); assert!(r(&f).unwrap_err().0.contains("script"), "{n}"); assert!(r(n).unwrap_err().0.contains("script")); }
        assert!(r("a").unwrap_err().0.contains("npx"), "on dit quoi faire");
        assert!(r("npx").unwrap_err().0.contains("Node.js"));
        let node = poser(&format!("node{exe}"));
        assert!(r("npx").is_err());
        let js = poser("node_modules/npm/bin/npx-cli.js");
        for c in ["npx", "npx.cmd", "NPX"] { let (p, a) = r(c).unwrap(); assert_eq!((p.to_string_lossy().as_ref(), a.len()), (node.as_str(), 1)); assert!(Path::new(&a[0]).is_file() && js.ends_with("npx-cli.js")); }
        poser(&format!("uvx{exe}"));
        assert!(r("uvx").is_ok() && r(&node).is_ok());
    }
    #[test]
    fn adresses_et_noms() {
        for a in ["https://exemple.fr/mcp", "http://127.0.0.1:9/mcp", "http://localhost:9", "http://[::1]:9/"] { assert!(adresse(a).is_ok(), "{a}"); }
        for a in ["http://exemple.fr", "file:///etc/passwd", "ftp://127.0.0.1", "http://127.0.0.1.pirate.fr/", "https://moi:secret@exemple.fr", "exemple.fr", ""] { assert!(adresse(a).is_err(), "{a}"); }
        for v in ["PATH", "path", "NODE_OPTIONS", "ld_preload", "npm_config_registry", "PYTHONPATH", "ComSpec"] { assert!(variable_piegee(v), "{v}"); }
        assert!(!variable_piegee("GITHUB_TOKEN") && entete_piege("Host") && entete_piege("mcp-session-id") && !entete_piege("Authorization"));
    }
    /// Fermé après un repos : l'entrée est fermée d'abord, le programme range et part de lui-même.
    #[test]
    fn au_repos_il_se_ferme_proprement() {
        let d = tempfile::tempdir().unwrap();
        let m = Mains::avec_confirmateur(crate::Dossiers { racine: d.path().into() }, Box::new(crate::confirmer::FenetreNative));
        let trace = d.path().join("trace");
        let node = crate::programmes::trouver(crate::programmes::Programme::Node).expect("Node est nécessaire à cet essai");
        let id = m.mcp_enregistrer(Brouillon { nom: "x".into(), commande: node.to_string_lossy().into(), arguments: vec![concat!(env!("CARGO_MANIFEST_DIR"), "/tests/faux_mcp.js").into(), "normal".into(), trace.to_string_lossy().into()], ..Default::default() }, Default::default()).unwrap();
        let e = m.mcp_serveur(&id).unwrap().empreinte().unwrap();
        m.mcp_activer(&id, &e, &m.arret.jeton()).unwrap();
        assert_eq!(m.mcp_etat(&id), ("pret", String::new()));
        fermer_inactives(&m.mcp.vivantes, REPOS);
        assert_eq!(m.mcp_etat(&id).0, "pret");
        fermer_inactives(&m.mcp.vivantes, Duration::ZERO);
        assert_eq!(m.mcp_etat(&id).0, "arrete");
        assert!(std::fs::read_to_string(&trace).unwrap().ends_with("fin\n"));
    }
    #[test]
    fn resultats_bornes() {
        let r = |v: Value| lire_resultat(&v);
        assert_eq!(r(json!({"content": [{"type":"text","text":"a"},{"type":"image","data":"zz"}]})).unwrap().lines().count(), 2);
        let long = r(json!({"content": [{"type":"text","text":"é".repeat(300_000)}]})).unwrap();
        assert!(long.len() < RESULTAT_MAX + 100 && long.ends_with("trop long]"));
        assert!(r(json!({"content": [{"type":"text","text":"non"}], "isError": true})).unwrap_err().0.contains("échoué"));
        assert!(r(json!({"resultType": "input_required", "inputRequests": {}})).is_err());
        assert_eq!(r(json!({"content": [], "structuredContent": {"a": 1}})).unwrap(), "{\"a\":1}");
        assert!(r(json!("n'importe quoi")).unwrap().contains("rien dire"));
        for o in [json!({"name": "a b"}), json!({"name": ""}), json!({"name": "x".repeat(65)}), json!({}), json!({"name": "ok", "inputSchema": {"properties": {"a": {"x-mcp-header": "A"}}}})] { assert!(lire_outil(&o).is_none(), "{o}"); }
        assert_eq!(lire_outil(&json!({"name": "ok", "description": "a\nb\u{202e}c", "inputSchema": 3})).unwrap(), Outil { nom: "ok".into(), description: "a bc".into(), droit: Droit::Demander, schema: json!({"type":"object"}) });
    }
}
