//! Le coffre : les notes .md de Kayd (Obsidian) ou, tant qu'aucun coffre n'est choisi, le dossier de notes de JARVIS.
//!
//! La garde d'écriture est ici, pas dans l'IA :
//! - une note écrite ou retouchée par Kayd n'est jamais changée par un agent : il ne peut que **proposer** ;
//! - « ne pas toucher » dans une note : ni changement, ni proposition ;
//! - chaque écriture garde la version d'avant, hors du coffre ;
//! - un fichier pas encore téléchargé par iCloud est attendu, jamais lu ni remplacé ;
//! - rien ne sort du coffre (raccourcis et « .. » refusés).

use crate::action::{Etat, Resultat};
use crate::annuler::Inverse;
use crate::chemins::{self, verifier_nom};
use crate::journal::Evenement;
use crate::{rangement, Mains, Origine, Refus};
use chrono::Local;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

pub(crate) const TAILLE_MAX: usize = 2_000_000;
const VERSIONS_GARDEES: usize = 50;

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
struct Reglage {
    /// Le coffre choisi par Kayd ; absent : le dossier de notes de JARVIS.
    chemin: Option<PathBuf>,
    /// Agent -> dossiers où il peut modifier les notes de Kayd (avec sauvegarde). Choisis par Kayd.
    ecriture_libre: BTreeMap<String, Vec<String>>,
}

pub(crate) struct Coffre {
    fichier: PathBuf,
    reglage: Mutex<Reglage>,
    /// Ce que les agents ont écrit : chemin → empreinte. Si l'empreinte a changé, Kayd est passé par là : la note est à Kayd.
    ecrites: Mutex<BTreeMap<String, String>>,
    propositions: Mutex<Vec<Proposition>>,
    /// Une écriture à la fois : personne ne se glisse entre la lecture et l'écriture d'une note.
    pub(crate) ecriture: Mutex<()>,
    /// Ce que Kayd est en train d'écrire : ses enregistrements rapprochés ne font qu'une version, et un seul « Annuler ».
    saisie: Mutex<Option<Saisie>>,
    /// Les images et autres fichiers du coffre, vus au dernier passage.
    pub(crate) pieces: Mutex<Option<(std::time::Instant, std::sync::Arc<Vec<Fichier>>, std::sync::Arc<crate::liens::Plan>)>>,
}

struct Saisie { chemin: String, empreinte: String, version: Option<i64>, numero: u64, debut: std::time::Instant }

/// Ce que devient une note que Kayd vient d'écrire dans JARVIS.
#[derive(Debug, Clone, Serialize)]
pub struct Ecrite {
    #[serde(flatten)]
    pub resultat: Resultat,
    /// La note avait changé ailleurs, les deux changements ont été réunis : le texte qui est maintenant dans le fichier.
    pub fusion: Option<String>,
    /// Les deux changements se touchaient : la version de Kayd est ici, celle du fichier n'a pas bougé.
    pub conflit: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum Presence {
    Ici,
    /// Encore dans iCloud : Windows doit d'abord le télécharger.
    PasTelecharge,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Fichier {
    /// Chemin dans le coffre, avec des « / ».
    pub chemin: String,
    pub modifie: i64,
    pub octets: u64,
    pub presence: Presence,
}

/// Un changement qu'un agent voudrait faire dans une note de Kayd.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Proposition {
    pub numero: u64,
    pub t: i64,
    pub agent: String,
    pub chemin: String,
    pub raison: String,
    /// L'empreinte de la note au moment de la proposition (absente : note nouvelle).
    pub avant: Option<String>,
    pub contenu: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct Version {
    pub numero: i64,
    pub octets: u64,
}

pub fn empreinte_texte(t: &str) -> String {
    empreinte_octets(t.as_bytes())
}
/// Le contenu d'un fichier est-il encore dans le nuage ?
pub fn pas_telecharge(m: &std::fs::Metadata) -> bool {
    presence(m) == Presence::PasTelecharge
}
pub fn empreinte_octets(o: &[u8]) -> String {
    Sha256::digest(o).iter().take(16).map(|o| format!("{o:02x}")).collect()
}

/// La même empreinte, sans charger tout le fichier : une vidéo pèse parfois plus que la mémoire.
pub fn empreinte_flux(mut f: impl std::io::Read) -> std::io::Result<String> {
    let (mut h, mut bloc) = (Sha256::new(), vec![0u8; 1 << 20]);
    loop { match f.read(&mut bloc)? { 0 => break, n => h.update(&bloc[..n]) } }
    Ok(h.finalize().iter().take(16).map(|o| format!("{o:02x}")).collect())
}

/// Kayd a-t-il interdit qu'on touche à cette note ? (« jarvis: ne pas toucher » dans l'en-tête, ou #ne-pas-toucher)
pub fn ne_pas_toucher(texte: &str) -> bool {
    let t = texte.to_lowercase();
    let entete = t.strip_prefix("---").and_then(|r| r.split("\n---").next()).unwrap_or("");
    entete.lines().any(|l| l.trim().strip_prefix("jarvis:").is_some_and(|v| v.trim().trim_matches(['"', '\'']).replace('-', " ") == "ne pas toucher"))
        || t.split(|c: char| c.is_whitespace() || c == ',').any(|m| m.trim_matches(['"', '\'', '[', ']']) == "#ne-pas-toucher")
        || entete.split(|c: char| c.is_whitespace() || ",[]\"'".contains(c)).any(|m| m == "ne-pas-toucher")
}

impl Coffre {
    pub fn ouvrir(racine: &Path) -> Self {
        Coffre {
            fichier: racine.join("coffre.json"),
            reglage: Mutex::new(rangement::lire_json(&racine.join("coffre.json")).unwrap_or_default()),
            ecrites: Mutex::new(rangement::lire_json(&racine.join("notes_ecrites.json")).unwrap_or_default()),
            propositions: Mutex::new(rangement::lire_json(&racine.join("propositions.json")).unwrap_or_default()),
            ecriture: Mutex::default(),
            saisie: Mutex::default(),
            pieces: Mutex::default(),
        }
    }
}

pub(crate) fn cle_windows(ch: &str) -> String {
    ch.to_lowercase()
}

/// Vérifie un chemin de note : relatif, en .md, sans dossier caché, sans piège de nom.
fn verifier_relatif(chemin: &str) -> Result<String, Refus> {
    let c = verifier_dedans(chemin)?;
    if chemins::extension(Path::new(&c)) != "md" { return Err(Refus::de("Une note est un fichier .md.")); }
    Ok(c)
}
/// Le nom d'attente d'iCloud : « .Idée.md.icloud » veut dire « Idée.md, pas encore là ».
fn attente_icloud(nom: &str) -> Option<&str> {
    nom.strip_prefix('.')?.strip_suffix(".icloud").filter(|n| !n.is_empty() && !n.starts_with('.'))
}
/// Pareil, pour tout fichier du coffre.
pub(crate) fn verifier_dedans(chemin: &str) -> Result<String, Refus> {
    let m: Vec<&str> = chemin.split(['/', '\\']).filter(|m| !m.is_empty()).collect();
    if m.is_empty() || m.len() > 20 { return Err(Refus::de("Chemin de note illisible.")); }
    for x in &m {
        verifier_nom(x)?;
        if x.starts_with('.') { return Err(Refus::de("Ce dossier est réservé à Obsidian.")); }
    }
    Ok(m.join("/"))
}

#[cfg(windows)]
pub(crate) fn presence(m: &std::fs::Metadata) -> Presence {
    use std::os::windows::fs::MetadataExt;
    // OFFLINE, RECALL_ON_OPEN, RECALL_ON_DATA_ACCESS : le contenu est encore dans le nuage.
    if m.file_attributes() & (0x1000 | 0x4_0000 | 0x40_0000) != 0 { Presence::PasTelecharge } else { Presence::Ici }
}
#[cfg(not(windows))]
pub(crate) fn presence(_: &std::fs::Metadata) -> Presence {
    Presence::Ici
}

fn millis(m: &std::fs::Metadata) -> i64 {
    m.modified().ok().and_then(|d| d.duration_since(std::time::UNIX_EPOCH).ok()).map_or(0, |d| d.as_millis() as i64)
}

/// Le texte d'une note, quel que soit le programme qui l'a écrite : UTF-8, UTF-16, ou le vieux codage de Windows (« é » sur un seul octet).
/// Rien n'est remplacé par « � » : réécrire la note ensuite garde tous ses accents.
pub(crate) fn texte_de(o: &[u8]) -> String {
    let seize = |o: &[u8], lire: fn([u8; 2]) -> u16| String::from_utf16_lossy(&o.chunks_exact(2).map(|c| lire([c[0], c[1]])).collect::<Vec<_>>());
    if let Some(r) = o.strip_prefix(&[0xff, 0xfe]) { return seize(r, u16::from_le_bytes); }
    if let Some(r) = o.strip_prefix(&[0xfe, 0xff]) { return seize(r, u16::from_be_bytes); }
    const HAUT: [char; 32] = ['€', '\u{81}', '‚', 'ƒ', '„', '…', '†', '‡', 'ˆ', '‰', 'Š', '‹', 'Œ', '\u{8d}', 'Ž', '\u{8f}', '\u{90}', '‘', '’', '“', '”', '•', '–', '—', '˜', '™', 'š', '›', 'œ', '\u{9d}', 'ž', 'Ÿ'];
    let mut t = String::with_capacity(o.len());
    for m in o.strip_prefix(&[0xef, 0xbb, 0xbf]).unwrap_or(o).utf8_chunks() {
        t.push_str(m.valid());
        for b in m.invalid() { t.push(if (0x80..0xa0).contains(b) { HAUT[*b as usize - 0x80] } else { *b as char }); }
    }
    t
}

impl Mains {
    /// Le dossier des notes en ce moment.
    pub fn coffre(&self) -> PathBuf {
        self.coffre.reglage.lock().unwrap_or_else(|p| p.into_inner()).chemin.clone().unwrap_or_else(|| self.dossiers().notes())
    }
    /// Kayd a-t-il choisi son coffre Obsidian ?
    pub fn coffre_choisi(&self) -> bool {
        self.coffre.reglage.lock().unwrap_or_else(|p| p.into_inner()).chemin.is_some()
    }
    /// Change de coffre. À appeler seulement avec un dossier choisi par Kayd dans la fenêtre de Windows.
    pub fn coffre_choisir(&self, dossier: Option<PathBuf>) -> Result<(), Refus> {
        let dossier = match dossier {
            None => None,
            Some(d) => {
                let l = chemins::situer(&d.to_string_lossy(), self.protections())?;
                if !l.reel.is_dir() { return Err(Refus::de("Ce n'est pas un dossier.")); }
                if matches!(l.zone, chemins::Zone::Systeme) { return Err(Refus::de("Ce dossier appartient à Windows ou à un programme.")); }
                Some(l.reel)
            }
        };
        let mut r = self.coffre.reglage.lock().unwrap_or_else(|p| p.into_inner());
        if r.chemin == dossier { return Ok(()); }
        let n = Reglage { chemin: dossier, ecriture_libre: BTreeMap::new() };
        rangement::ecrire_json(&self.coffre.fichier, &n)?;
        *r = n;
        // Les empreintes et les propositions parlaient de l'autre coffre.
        self.garder_ecrites(|e| e.clear());
        self.garder_propositions(|p| p.clear());
        self.journal.ecrire(Evenement::Reglage { nom: "coffre de notes".into() });
        Ok(())
    }
    /// Les dossiers où cet agent, et lui seul, peut modifier les notes de Kayd. À appeler seulement sur un clic de Kayd.
    pub fn ecriture_libre(&self, agent: &str, dossiers: Vec<String>) -> Result<(), Refus> {
        let mut r = self.coffre.reglage.lock().unwrap_or_else(|p| p.into_inner());
        let mut n = Reglage { chemin: r.chemin.clone(), ecriture_libre: r.ecriture_libre.clone() };
        if dossiers.is_empty() { n.ecriture_libre.remove(agent); } else { n.ecriture_libre.insert(agent.into(), dossiers); }
        rangement::ecrire_json(&self.coffre.fichier, &n)?;
        *r = n;
        Ok(())
    }

    pub(crate) fn garder_ecrites(&self, f: impl FnOnce(&mut BTreeMap<String, String>)) {
        let mut e = self.coffre.ecrites.lock().unwrap_or_else(|p| p.into_inner());
        f(&mut e);
        let _ = rangement::ecrire_json(&self.dossiers().racine.join("notes_ecrites.json"), &*e);
    }
    fn garder_propositions<T>(&self, f: impl FnOnce(&mut Vec<Proposition>) -> T) -> T {
        let mut e = self.coffre.propositions.lock().unwrap_or_else(|p| p.into_inner());
        let r = f(&mut e);
        let _ = rangement::ecrire_json(&self.dossiers().racine.join("propositions.json"), &*e);
        r
    }

    /// Toutes les notes, sans les ouvrir. Les dossiers cachés (.obsidian, .trash) et les raccourcis sont ignorés.
    pub fn notes(&self) -> Result<Vec<Fichier>, Refus> {
        let racine = self.coffre();
        if !racine.is_dir() {
            if self.coffre_choisi() { return Err(Refus::de("Ton coffre de notes est introuvable. iCloud est peut-être fermé.")); }
            return Ok(Vec::new());
        }
        let (mut l, mut pieces, mut a_voir) = (Vec::new(), Vec::new(), vec![(racine, String::new())]);
        while let Some((d, rel)) = a_voir.pop() {
            for e in std::fs::read_dir(&d)?.flatten() {
                let nom = e.file_name().to_string_lossy().into_owned();
                // Pas encore là : une note qui attend iCloud n'est pas une note supprimée.
                let (nom, dehors) = match attente_icloud(&nom) { Some(n) => (n.to_string(), true), None => (nom, false) };
                if nom.starts_with('.') { continue; }
                let ch = if rel.is_empty() { nom.clone() } else { format!("{rel}/{nom}") };
                let md = chemins::extension(Path::new(&nom)) == "md";
                let liste = if md { &mut l } else { &mut pieces };
                let Ok(m) = e.metadata() else { if md { liste.push(Fichier { chemin: ch, modifie: 0, octets: 0, presence: Presence::PasTelecharge }); } continue };
                if m.is_symlink() { continue; }
                if m.is_dir() {
                    if ch.matches('/').count() < 19 && !jonction(&m) { a_voir.push((e.path(), ch)); }
                } else if liste.len() < 100_000 {
                    liste.push(Fichier { chemin: ch, modifie: millis(&m), octets: m.len(), presence: if dehors { Presence::PasTelecharge } else { presence(&m) } });
                }
            }
        }
        for l in [&mut l, &mut pieces] { l.sort_by(|a, b| a.chemin.cmp(&b.chemin)); l.dedup_by(|a, b| a.chemin == b.chemin); }
        *self.coffre.pieces.lock().unwrap_or_else(|p| p.into_inner()) = { let plan = crate::liens::Plan::de(pieces.iter().map(|f| f.chemin.as_str())); Some((std::time::Instant::now(), std::sync::Arc::new(pieces), std::sync::Arc::new(plan))) };
        Ok(l)
    }

    /// Le vrai chemin d'une note, garanti dans le coffre.
    fn chemin_note(&self, chemin: &str) -> Result<(String, PathBuf), Refus> {
        let rel = verifier_relatif(chemin)?;
        let p = self.chemin_dedans(&rel)?;
        Ok((rel, p))
    }
    /// Le vrai chemin d'un fichier du coffre, déjà vérifié par `verifier_dedans`.
    pub(crate) fn chemin_dedans(&self, rel: &str) -> Result<PathBuf, Refus> {
        let racine = self.coffre();
        std::fs::create_dir_all(&racine)?;
        let vraie = std::fs::canonicalize(&racine)?;
        let voulu = racine.join(rel);
        // Le plus profond des dossiers existants doit rester dans le coffre, raccourcis suivis.
        let mut base = voulu.as_path();
        while std::fs::symlink_metadata(base).is_err() { base = base.parent().ok_or_else(|| Refus::de("Chemin de note illisible."))?; }
        if !std::fs::canonicalize(base)?.starts_with(&vraie) { return Err(Refus::de("Ce chemin sort du coffre.")); }
        Ok(voulu)
    }
    /// iCloud a gardé seulement le nom de ce fichier (« .nom.icloud »).
    pub(crate) fn en_attente_icloud(p: &Path) -> bool {
        std::fs::symlink_metadata(p.with_file_name(format!(".{}.icloud", p.file_name().unwrap_or_default().to_string_lossy()))).is_ok() && std::fs::symlink_metadata(p).is_err()
    }
    pub fn note_lire(&self, chemin: &str) -> Result<String, Refus> {
        let (_, p) = self.chemin_note(chemin)?;
        const ICLOUD: &str = "Cette note est encore dans iCloud : j'attends son téléchargement.";
        if Self::en_attente_icloud(&p) { return Err(Refus::de(ICLOUD)); }
        let m = std::fs::metadata(&p)?;
        if presence(&m) != Presence::Ici { return Err(Refus::de(ICLOUD)); }
        if m.len() as usize > TAILLE_MAX { return Err(Refus::de("Cette note est trop grosse.")); }
        Ok(texte_de(&std::fs::read(&p)?))
    }
    pub fn note_existe(&self, chemin: &str) -> bool {
        self.chemin_note(chemin).is_ok_and(|(_, p)| std::fs::symlink_metadata(&p).is_ok() || Self::en_attente_icloud(&p))
    }
    /// Cette note a-t-elle été écrite ou retouchée par Kayd ?
    pub fn note_de_kayd(&self, chemin: &str, contenu: &str) -> bool {
        self.coffre.ecrites.lock().unwrap_or_else(|p| p.into_inner()).get(&cle_windows(chemin)).is_none_or(|e| *e != empreinte_texte(contenu))
    }

    /// Écrit une note. `avant` : l'empreinte de la note telle que l'auteur l'a lue (absente : la note doit être nouvelle).
    /// Un agent qui vise une note de Kayd ne fait que proposer : `Etat::EnAttente`.
    pub fn note_ecrire(&self, chemin: &str, contenu: &str, avant: Option<&str>, auteur: Origine, raison: &str) -> Resultat {
        let r = self.ecrire_note(chemin, contenu, avant, &auteur, raison);
        let (etat, message, annulable) = match r {
            Ok(n) => (Etat::Fait, if avant.is_some() { "Note modifiée." } else { "Note créée." }.into(), n),
            Err((e, m)) => (e, m.0, None),
        };
        self.noter_note(if avant.is_some() { "modifier une note" } else { "créer une note" }, auteur, etat, annulable);
        Resultat { etat, message, annulable }
    }
    pub(crate) fn noter_note(&self, nom: &str, origine: Origine, etat: Etat, numero: Option<u64>) {
        self.journal.ecrire(Evenement::Action { nom: nom.into(), origine, etat, verrou: None, extension: "md".into(), numero });
    }
    fn ecrire_note(&self, chemin: &str, contenu: &str, avant: Option<&str>, auteur: &Origine, raison: &str) -> Result<Option<u64>, (Etat, Refus)> {
        let agent = match auteur { Origine::Kayd => None, Origine::Conversation => Some("JARVIS".to_string()), Origine::Agent(n) => Some(n.clone()) };
        if agent.is_some() { self.arret.jeton().verifier().map_err(|r| (Etat::Arrete, r))?; }
        if contenu.len() > TAILLE_MAX { return Err((Etat::Interdit, Refus::de("Note trop longue."))); }
        let (rel, p) = self.chemin_note(chemin).map_err(|r| (Etat::Interdit, r))?;
        let _seul = self.coffre.ecriture.lock().unwrap_or_else(|p| p.into_inner());
        if Self::en_attente_icloud(&p) { return Err((Etat::Echec, Refus::de("Une note de ce nom est encore dans iCloud."))); }
        let actuel = if std::fs::symlink_metadata(&p).is_ok() { Some(self.note_lire(&rel).map_err(|r| (Etat::Echec, r))?) } else { None };
        match (&actuel, avant) {
            (Some(_), None) => return Err((Etat::Echec, Refus::de("Une note porte déjà ce nom : rien n'est écrasé."))),
            (Some(t), Some(e)) if empreinte_texte(t) != e => return Err((Etat::Echec, Refus::de("La note a changé entre-temps : relis-la d'abord."))),
            (None, Some(_)) => return Err((Etat::Echec, Refus::de("La note n'existe plus."))),
            _ => {}
        }
        if let (Some(agent), Some(t)) = (&agent, &actuel) {
            if ne_pas_toucher(t) { return Err((Etat::Interdit, Refus::de("Cette note est marquée « ne pas toucher »."))); }
            let libre = self.coffre.reglage.lock().unwrap_or_else(|p| p.into_inner()).ecriture_libre.get(agent).into_iter().flatten()
                .any(|d| cle_windows(&rel).starts_with(&format!("{}/", cle_windows(d.trim_matches('/')))));
            if self.note_de_kayd(&rel, t) && !libre {
                self.proposer(agent, &rel, raison, avant, contenu).map_err(|r| (Etat::Echec, r))?;
                return Err((Etat::EnAttente, Refus::de("C'est ta note : le changement est proposé, pas fait.")));
            }
        }
        self.poser(&rel, &p, contenu, actuel.as_deref(), agent.is_some()).map(Some).map_err(|r| (Etat::Echec, r))
    }
    /// Kayd a fini d'écrire dans JARVIS. `base` : la note telle qu'il l'avait lue. Changée ailleurs entre-temps, rien n'est perdu :
    /// deux changements loin l'un de l'autre sont réunis ; sinon les deux versions sont gardées, côte à côte.
    pub fn note_synchroniser(&self, chemin: &str, texte: &str, base: &str) -> Ecrite {
        let simple = |resultat| Ecrite { resultat, fusion: None, conflit: None };
        for _ in 0..4 {
            let actuel = match self.note_lire(chemin) {
                Ok(t) => t,
                // Supprimée ou renommée ailleurs pendant qu'il écrivait : son texte est gardé à part.
                Err(_) if !self.note_existe(chemin) && verifier_relatif(chemin).is_ok() => return self.garder_a_part(chemin, texte),
                Err(e) => return simple(Resultat { etat: Etat::Echec, message: e.0, annulable: None }),
            };
            if actuel == texte { return simple(Resultat { etat: Etat::Fait, message: "Déjà enregistrée.".into(), annulable: None }); }
            let avant = empreinte_texte(&actuel);
            let voulu = if actuel == base { Some(texte.to_string()) } else { fusionner(base, texte, &actuel) };
            let Some(voulu) = voulu else { return self.garder_a_part(chemin, texte) };
            let reunie = voulu != texte;
            if !reunie { if let Some(r) = self.continuer_saisie(chemin, texte, &avant) { return simple(r); } }
            let mut r = self.note_ecrire(chemin, &voulu, Some(&avant), Origine::Kayd, "");
            if let Some(Inverse::Note { chemin, empreinte, version }) = r.annulable.and_then(|n| self.registre.trouver(n)).map(|a| a.inverse) {
                *self.coffre.saisie.lock().unwrap_or_else(|p| p.into_inner()) = Some(Saisie { chemin, empreinte, version, numero: r.annulable.unwrap_or(0), debut: std::time::Instant::now() });
            }
            // Encore changée entre la lecture et l'écriture : on recommence avec le texte neuf.
            if r.etat == Etat::Echec && self.note_lire(chemin).is_ok_and(|t| t != actuel) { continue; }
            if r.etat == Etat::Fait && reunie { r.message = "La note avait aussi changé ailleurs : les deux changements sont gardés.".into(); return Ecrite { resultat: r, fusion: Some(voulu), conflit: None }; }
            return simple(r);
        }
        simple(Resultat { etat: Etat::Echec, message: "La note change sans arrêt ailleurs : je réessaie bientôt.".into(), annulable: None })
    }
    /// La suite d'une même séance d'écriture (10 minutes au plus) : le fichier est écrit, sans version ni ligne de journal de plus.
    fn continuer_saisie(&self, chemin: &str, texte: &str, avant: &str) -> Option<Resultat> {
        let (rel, p) = self.chemin_note(chemin).ok()?;
        let mut g = self.coffre.saisie.lock().unwrap_or_else(|p| p.into_inner());
        let s = g.as_mut().filter(|s| s.chemin == rel && s.empreinte == avant && s.debut.elapsed().as_secs() < 600 && texte.len() <= TAILLE_MAX && self.registre.trouver(s.numero).is_some())?;
        let _seul = self.coffre.ecriture.lock().unwrap_or_else(|p| p.into_inner());
        if empreinte_texte(&self.note_lire(&rel).ok()?) != avant { return None; }
        rangement::ecrire_atomique(&p, texte.as_bytes()).ok()?;
        s.empreinte = empreinte_texte(texte);
        self.registre.changer(s.numero, Inverse::Note { chemin: rel, empreinte: s.empreinte.clone(), version: s.version });
        Some(Resultat { etat: Etat::Fait, message: "Note modifiée.".into(), annulable: Some(s.numero) })
    }
    fn garder_a_part(&self, chemin: &str, texte: &str) -> Ecrite {
        let base = chemin.strip_suffix(".md").unwrap_or(chemin);
        let nom = format!("{base} (conflit JARVIS {})", Local::now().format("%Y-%m-%d %H%M"));
        let libre = (1..100).map(|n| if n == 1 { format!("{nom}.md") } else { format!("{nom} {n}.md") }).find(|c| !self.note_existe(c)).unwrap_or(format!("{nom}.md"));
        let mut r = self.note_ecrire(&libre, texte, None, Origine::Kayd, "");
        let conflit = (r.etat == Etat::Fait).then_some(libre);
        if conflit.is_some() { r.message = "La note a changé ailleurs au même endroit : les deux versions sont gardées.".into(); }
        Ecrite { resultat: r, fusion: None, conflit }
    }
    /// L'écriture elle-même : version d'avant, puis tout ou rien.
    fn poser(&self, rel: &str, p: &Path, contenu: &str, actuel: Option<&str>, par_agent: bool) -> Result<u64, Refus> {
        let version = match actuel { Some(t) => Some(self.garder_version(rel, t)?), None => None };
        rangement::ecrire_atomique(p, contenu.as_bytes())?;
        let e = empreinte_texte(contenu);
        self.garder_ecrites(|l| { if par_agent { l.insert(cle_windows(rel), e.clone()); } else { l.remove(&cle_windows(rel)); } });
        let nom = p.file_stem().unwrap_or_default().to_string_lossy();
        Ok(self.registre.ajouter(format!("{} : {nom}", if version.is_some() { "Note modifiée" } else { "Note créée" }), Inverse::Note { chemin: rel.into(), empreinte: e, version }))
    }

    pub(crate) fn dossier_versions(&self, rel: &str) -> PathBuf {
        self.dossiers().sauvegardes().join("notes").join(empreinte_texte(&format!("{}|{}", self.coffre().to_string_lossy(), cle_windows(rel))))
    }
    pub(crate) fn garder_version(&self, rel: &str, texte: &str) -> Result<i64, Refus> {
        let d = self.dossier_versions(rel);
        std::fs::create_dir_all(&d)?;
        let mut n = Local::now().timestamp_millis();
        while d.join(format!("{n}.md")).exists() { n += 1; }
        rangement::ecrire_atomique(&d.join(format!("{n}.md")), texte.as_bytes())?;
        let l = self.note_versions(rel);
        for v in l.iter().skip(VERSIONS_GARDEES) { let _ = std::fs::remove_file(d.join(format!("{}.md", v.numero))); }
        Ok(n)
    }
    /// Les versions gardées, la plus récente d'abord.
    pub fn note_versions(&self, chemin: &str) -> Vec<Version> {
        let Ok(rel) = verifier_relatif(chemin) else { return Vec::new() };
        let mut l: Vec<Version> = std::fs::read_dir(self.dossier_versions(&rel)).into_iter().flatten().flatten()
            .filter_map(|e| Some(Version { numero: e.path().file_stem()?.to_str()?.parse().ok()?, octets: e.metadata().ok()?.len() })).collect();
        l.sort_by_key(|v| -v.numero);
        l
    }
    pub fn note_version(&self, chemin: &str, numero: i64) -> Result<String, Refus> {
        let rel = verifier_relatif(chemin)?;
        Ok(std::fs::read_to_string(self.dossier_versions(&rel).join(format!("{numero}.md")))?)
    }

    /// Kayd met une note à la corbeille.
    pub fn note_jeter(&self, chemin: &str) -> Resultat {
        let r = self.chemin_note(chemin).and_then(|(rel, p)| {
            // Une version reste dans les sauvegardes, même si la corbeille est vidée.
            self.garder_version(&rel, &self.note_lire(&rel)?)?;
            let quand = crate::executer::jeter(&p)?;
            self.garder_ecrites(|l| { l.remove(&cle_windows(&rel)); });
            let nom = p.file_stem().unwrap_or_default().to_string_lossy().into_owned();
            Ok(self.registre.ajouter(format!("Note à la corbeille : {nom}"), Inverse::SortirDeLaCorbeille { original: p, supprime: quand }))
        });
        let (etat, message, annulable) = match r { Ok(n) => (Etat::Fait, "Note mise à la corbeille.".into(), Some(n)), Err(e) => (Etat::Echec, e.0, None) };
        self.noter_note("mettre une note à la corbeille", Origine::Kayd, etat, annulable);
        Resultat { etat, message, annulable }
    }

    // ---------- Propositions (revue du matin) ----------

    pub fn proposer(&self, agent: &str, rel: &str, raison: &str, avant: Option<&str>, contenu: &str) -> Result<u64, Refus> {
        let rel = verifier_relatif(rel)?;
        self.garder_propositions(|l| {
            if let Some(p) = l.iter().find(|p| p.chemin == rel && p.contenu == contenu) { return Ok(p.numero); }
            if l.len() >= 200 { return Err(Refus::de("Trop de propositions en attente.")); }
            let t = Local::now().timestamp_millis();
            let numero = l.last().map_or(0, |p| p.numero).max(t as u64) + 1;
            l.push(Proposition { numero, t, agent: agent.chars().take(40).collect(), chemin: rel, raison: raison.chars().take(300).collect(), avant: avant.map(Into::into), contenu: contenu.into() });
            Ok(numero)
        })
    }
    pub fn propositions(&self) -> Vec<Proposition> {
        self.coffre.propositions.lock().unwrap_or_else(|p| p.into_inner()).clone()
    }
    /// Kayd accepte : le changement est fait, si la note n'a pas bougé depuis.
    pub fn proposition_accepter(&self, numero: u64) -> Resultat {
        let Some(p) = self.propositions().into_iter().find(|p| p.numero == numero) else {
            return Resultat { etat: Etat::Echec, message: "Cette proposition n'existe plus.".into(), annulable: None };
        };
        // Écrite avec l'accord de Kayd : la note reste à Kayd.
        let r = self.note_ecrire(&p.chemin, &p.contenu, p.avant.as_deref(), Origine::Kayd, "");
        if r.etat == Etat::Fait { self.garder_propositions(|l| l.retain(|x| x.numero != numero)); }
        r
    }
    pub fn proposition_refuser(&self, numero: u64) -> Option<Proposition> {
        let p = self.garder_propositions(|l| l.iter().position(|x| x.numero == numero).map(|i| l.remove(i)))?;
        self.noter_note("proposition de note", Origine::Agent(p.agent.clone()), Etat::Refuse, None);
        Some(p)
    }

    pub(crate) fn defaire_note(&self, chemin: &str, empreinte: &str, version: Option<i64>) -> Result<(), Refus> {
        let (rel, p) = self.chemin_note(chemin)?;
        let _seul = self.coffre.ecriture.lock().unwrap_or_else(|p| p.into_inner());
        let t = self.note_lire(&rel)?;
        if empreinte_texte(&t) != empreinte { return Err(Refus::de("La note a été modifiée depuis : je n'y touche pas.")); }
        match version {
            None => { crate::executer::jeter(&p)?; }
            Some(v) => {
                let avant = self.note_version(&rel, v)?;
                self.garder_version(&rel, &t)?;
                rangement::ecrire_atomique(&p, avant.as_bytes())?;
            }
        }
        self.garder_ecrites(|l| { l.remove(&cle_windows(&rel)); });
        Ok(())
    }
}

/// Réunit deux changements d'un même texte, seulement s'ils sont séparés par au moins une ligne intacte. Dans le doute : `None`.
fn fusionner(base: &str, moi: &str, lui: &str) -> Option<String> {
    let l = |t: &str| t.split_inclusive('\n').map(str::to_string).collect::<Vec<_>>();
    let (b, m, a) = (l(base), l(moi), l(lui));
    // Ce qui a changé : les lignes [début, fin[ de la base, remplacées par [début, fin'[ de l'autre texte.
    let zone = |x: &[String]| {
        let d = b.iter().zip(x).take_while(|(p, q)| p == q).count();
        let f = b[d..].iter().rev().zip(x[d..].iter().rev()).take_while(|(p, q)| p == q).count();
        (d, b.len() - f, x.len() - f)
    };
    let ((d1, f1, n1), (d2, f2, n2)) = (zone(&m), zone(&a));
    // D'abord le changement du haut, puis la base intacte, puis celui du bas.
    let reunir = |x: &[String], f1: usize, n1: usize, y: &[String], d2: usize, f2: usize, n2: usize| [&x[..n1], &b[f1..d2], &y[d2..n2], &b[f2..]].concat().concat();
    if f1 < d2 { Some(reunir(&m, f1, n1, &a, d2, f2, n2)) } else if f2 < d1 { Some(reunir(&a, f2, n2, &m, d1, f1, n1)) } else { None }
}

#[cfg(windows)]
fn jonction(m: &std::fs::Metadata) -> bool {
    use std::os::windows::fs::MetadataExt;
    // Un point d'analyse qui n'est pas un simple fichier « dans le nuage » : jonction ou montage.
    m.file_attributes() & 0x400 != 0 && m.file_attributes() & (0x1000 | 0x4_0000 | 0x40_0000 | 0x8_0000 | 0x10_0000) == 0
}
#[cfg(not(windows))]
fn jonction(_: &std::fs::Metadata) -> bool {
    false
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn chemins_de_notes() {
        for c in ["a.md", "Projets/Aurore/idée.md", "a\\b.md"] { assert!(verifier_relatif(c).is_ok(), "{c}"); }
        for c in ["", "a.txt", "../a.md", "a/../b.md", ".obsidian/a.md", "C:\\a.md", "a.md:x.md", "con.md", "/etc/.x.md"] { assert!(verifier_relatif(c).is_err(), "{c}"); }
    }
    #[test]
    fn deux_changements_eloignes_sont_reunis() {
        let b = "un\ndeux\ntrois\nquatre\ncinq\n";
        assert_eq!(fusionner(b, "UN\ndeux\ntrois\nquatre\ncinq\n", "un\ndeux\ntrois\nquatre\ncinq\nsix\n").unwrap(), "UN\ndeux\ntrois\nquatre\ncinq\nsix\n");
        assert_eq!(fusionner(b, "un\ndeux\ntrois\ncinq\n", "zéro\nun\ndeux\ntrois\nquatre\ncinq\n").unwrap(), "zéro\nun\ndeux\ntrois\ncinq\n");
        // La même ligne, deux lignes voisines, deux ajouts à la fin : on ne devine pas.
        assert_eq!(fusionner(b, "un\nDEUX\ntrois\nquatre\ncinq\n", "un\nd\ntrois\nquatre\ncinq\n"), None);
        assert_eq!(fusionner(b, "un\nDEUX\ntrois\nquatre\ncinq\n", "un\ndeux\nTROIS\nquatre\ncinq\n"), None);
        assert_eq!(fusionner(b, &format!("{b}a\n"), &format!("{b}b\n")), None);
        assert_eq!(fusionner("", "a", "b"), None);
    }
    #[test]
    fn marque_ne_pas_toucher() {
        for t in ["---\njarvis: ne pas toucher\n---\nx", "---\ntags: [a, ne-pas-toucher]\n---\n", "texte #ne-pas-toucher", "---\ntags:\n  - ne-pas-toucher\n---"] { assert!(ne_pas_toucher(t), "{t}"); }
        for t in ["il ne faut pas toucher", "---\ntitre: x\n---\nne-pas-toucher", ""] { assert!(!ne_pas_toucher(t), "{t}"); }
    }
}
