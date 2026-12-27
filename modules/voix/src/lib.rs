//! La voix : dire « Jarvis », être compris, entendre la réponse. Tout sur le PC ; le son du micro n'est jamais écrit sur le disque.
//!
//! - ce qui est entendu devient un message de Kayd, comme au clavier : les 4 verrous demandent toujours un clic ;
//! - une vidéo ou une autre personne peut dire « Jarvis » : la voix ne prend donc jamais la souris ni le clavier ;
//! - pendant que JARVIS parle, il n'écoute que « stop » : il ne se répond pas à lui-même ;
//! - la dictée écrit seulement du texte, tant qu'une touche est tenue, par `mains`.

pub mod bouche;
pub mod comprendre;
pub mod coupure;
pub mod dictee;
pub mod fichier;
pub mod modeles;
pub mod mots;
pub mod oreille;

use bouche::Bouche;
use coeur::{telecharger, Panne};
use coupure::Guetteur;
use comprendre::Whisper;
use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use mains::programmes::{commande, Programme};
use mains::{Jeton, Mains};
use oreille::{Decoupeur, TAUX};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{mpsc, Arc, Mutex};
use std::time::{Duration, Instant};

pub const MANIFESTE: &str = include_str!("../manifeste.json");
/// Après « Jarvis » tout seul, le temps laissé pour parler.
const ATTENTION: Duration = Duration::from_secs(8);

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default, deny_unknown_fields)]
pub struct Reglages {
    /// Le micro écoute « Jarvis ».
    pub ecoute: bool,
    /// Les réponses aux questions dites à voix haute sont lues ; celles du clavier aussi, si Kayd le veut.
    pub lire_tout: bool,
    /// « auto », « fr » ou « en ».
    pub langue: String,
    /// « prudente » (il se réveille moins), « normale » ou « fine » (il entend mieux, mais se réveille parfois pour rien).
    pub sensibilite: String,
    /// La voix clonée, si elle est installée et qu'une voix de référence est là.
    pub clone: bool,
    /// Kayd a confirmé : la personne enregistrée est d'accord.
    pub accord: bool,
    /// Pendant qu'il parle, « stop », « arrête », « tais-toi » ou « silence » le fait taire. Seulement si l'écoute est allumée.
    pub stop_voix: bool,
    /// Une touche tenue : ce que Kayd dit s'écrit là où est son curseur.
    pub dictee: bool,
    pub touche_dictee: String,
}
impl Default for Reglages { fn default() -> Self { Reglages { ecoute: false, lire_tout: false, langue: "auto".into(), sensibilite: "normale".into(), clone: false, accord: false, stop_voix: true, dictee: false, touche_dictee: dictee::TOUCHE.into() } } }

/// Ce que l'oreille annonce.
#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(tag = "quoi", rename_all = "snake_case")]
pub enum Nouvelle { Appele, /** Une phrase, mais pas son nom : rien n'en est gardé. */ Ignoree, Commande { texte: String, ms: u64 }, Stop, /** « Stop » pendant qu'il parlait : la voix est coupée, rien d'autre ne s'arrête. */ Silence, Panne { message: String } }

/// Faut-il réagir à cette phrase ? Séparé du micro : essayé avec de vraies phrases.
pub struct Attention { vite: Whisper, precis: Whisper, jusqua: Option<Instant> }
impl Attention {
    pub fn ouvrir(dossier: &Path) -> Result<Self, Panne> { Ok(Attention { vite: Whisper::charger(&dossier.join(modeles::EVEIL.nom))?, precis: Whisper::charger(&dossier.join(modeles::PRECIS.nom))?, jusqua: None }) }
    pub fn phrase(&mut self, son: &[f32], r: &Reglages) -> Result<Option<Nouvelle>, Panne> {
        let t = Instant::now();
        let attentive = self.jusqua.take().is_some_and(|j| t < j);
        let (note, l) = self.vite.nom(son, &r.langue)?;
        let appele = note > seuil(&r.sensibilite);
        if !attentive && !appele { return Ok(None); }
        // Moins d'une seconde de voix : son nom seul, ou « stop ».
        let court = son.len() < TAUX * 2;
        if court {
            let x = mots::commande(&self.vite.ecouter(son, l, false, None)?.texte).0;
            if mots::stop(&x) { return Ok(Some(Nouvelle::Stop)); }
        }
        let brut = self.precis.ecouter(son, l, false, None)?.texte;
        let (x, nom) = mots::commande(&brut);
        if mots::stop(&x) || appele && mots::stop_apres_nom(&brut) { return Ok(Some(Nouvelle::Stop)); }
        if mots::invente(&x) || appele && court && !nom && x.split_whitespace().count() < 3 {
            if !appele { return Ok(None); }
            self.jusqua = Some(Instant::now() + ATTENTION);
            return Ok(Some(Nouvelle::Appele));
        }
        Ok(Some(Nouvelle::Commande { texte: x, ms: t.elapsed().as_millis() as u64 }))
    }
}
/// Mesuré sur 66 phrases de synthèse. « Normale » : 19 appels sur 30 entendus, 1 réveil pour rien sur 36.
pub fn seuil(sensibilite: &str) -> f32 { match sensibilite { "prudente" => -4.0, "fine" => -9.0, _ => -7.0 } }

pub struct Voix { mains: Arc<Mains>, reglages: Arc<Mutex<Reglages>>, pub bouche: Arc<Bouche>,
    /// L'écoute en cours : un numéro par allumage.
    tour: Arc<AtomicU64>, entend: Arc<AtomicBool>, turbo: Mutex<Option<Arc<Whisper>>>, pub dictee: dictee::Dictee }

impl Voix {
    pub fn ouvrir(mains: Arc<Mains>) -> Self {
        let reglages = Arc::new(Mutex::new(mains::lire_json::<Reglages>(&mains.dossiers().racine.join("voix.json")).unwrap_or_default()));
        let (m, r) = (mains.clone(), reglages.clone());
        let bouche = Arc::new(Bouche::ouvrir(move || {
            let d = dossier(&m);
            let r = r.lock().unwrap_or_else(|p| p.into_inner()).clone();
            if r.clone && r.accord && clone_pret(&d) {
                let script = mains::programmes::a_cote("parole").ok_or(Panne::de("Le programme de voix n'est pas installé."))?.join("parole.py");
                return commande(Programme::VoixClonee, &["-I", &script.to_string_lossy(), "--clone", &reference(&d).to_string_lossy()]).ok_or(Panne::de("La voix clonée n'est pas installée."));
            }
            if !modeles::installe(&d, "parole") { return Err(Panne::de("Les voix ne sont pas téléchargées : page Voix.")); }
            commande(Programme::Parole, &[&d.to_string_lossy()]).ok_or(Panne::de("Le programme de voix n'est pas installé avec ce JARVIS."))
        }));
        Voix { mains, reglages, bouche, tour: Default::default(), entend: Default::default(), turbo: Mutex::default(), dictee: Default::default() }
    }
    pub fn reglages(&self) -> Reglages { self.reglages.lock().unwrap_or_else(|p| p.into_inner()).clone() }
    pub fn dossier(&self) -> PathBuf { dossier(&self.mains) }
    pub fn regler(&self, mut r: Reglages) -> Result<(), Panne> {
        if !["auto", "fr", "en"].contains(&r.langue.as_str()) { r.langue = "auto".into(); }
        if !["prudente", "normale", "fine"].contains(&r.sensibilite.as_str()) { r.sensibilite = "normale".into(); }
        r.touche_dictee = dictee::touche(&r.touche_dictee)?;
        if r.dictee && !modeles::installe(&self.dossier(), "ecoute") { return Err(Panne::de("Télécharge d'abord « Écouter ».")); }
        if r.ecoute && !modeles::installe(&self.dossier(), "ecoute") { return Err(Panne::de("Télécharge d'abord « Écouter ».")); }
        if r.clone && !(r.accord && clone_pret(&self.dossier())) { return Err(Panne::de("Il faut la voix clonée installée, une voix de référence, et l'accord de la personne.")); }
        mains::ecrire_json(&self.mains.dossiers().racine.join("voix.json"), &r).map_err(|e| Panne(e.0))?;
        self.mains.journal.ecrire(mains::Evenement::Reglage { nom: "voix".into() });
        *self.reglages.lock().unwrap_or_else(|p| p.into_inner()) = r;
        Ok(())
    }
    pub fn vue(&self) -> Value {
        let d = self.dossier();
        json!({ "reglages": self.reglages(), "manifeste": serde_json::from_str::<Value>(MANIFESTE).unwrap_or_default(), "paquets": modeles::vue(&d), "entend": self.entend.load(Ordering::SeqCst), "parle": self.bouche.parle(),
            "micro": cpal::default_host().default_input_device().is_some(), "haut_parleur": cpal::default_host().default_output_device().is_some(), "programme": mains::programmes::trouver(Programme::Parole).is_some(),
            "clone_installe": mains::programmes::trouver(Programme::VoixClonee).is_some(), "reference": reference(&d).is_file(),
            "dictee": { "active": self.reglages().dictee, "touche": self.reglages().touche_dictee, "etat": if self.reglages().dictee { self.dictee.etat() } else { "" } } })
    }
    pub async fn installer(&self, id: &str, jeton: &Jeton, suivi: &(dyn Fn(u64, u64) + Send + Sync)) -> Result<(), Panne> {
        let p = modeles::paquets().into_iter().find(|p| p.id == id).ok_or(Panne::de("Paquet inconnu."))?;
        let total: u64 = p.fichiers.iter().map(|f| f.octets).sum();
        let mut fait = 0;
        for f in &p.fichiers { telecharger::telecharger(&self.dossier(), f, jeton, &|n, _| suivi(fait + n, total)).await?; fait += f.octets; }
        self.mains.journal.ecrire(mains::Evenement::Note { quoi: format!("voix : « {} » téléchargé", p.nom) });
        Ok(())
    }
    /// La voix à cloner : un enregistrement que Kayd choisit, avec l'accord de la personne. Remis au format attendu.
    pub fn poser_reference(&self, f: &Path, accord: bool) -> Result<(), Panne> {
        if !accord { return Err(Panne::de("Il faut l'accord de la personne enregistrée.")); }
        let x = fichier::son(f)?;
        if x.len() < 6 * oreille::TAUX { return Err(Panne::de("Il faut au moins 6 secondes de parole.")); }
        mains::ecrire_atomique(&reference(&self.dossier()), &wav(&x[..x.len().min(30 * oreille::TAUX)])).map_err(|_| Panne::de("Pas assez de place sur le disque."))?;
        self.regler(Reglages { accord: true, clone: false, ..self.reglages() })
    }
    pub fn oublier_reference(&self) -> Result<(), Panne> {
        self.regler(Reglages { accord: false, clone: false, ..self.reglages() })?;
        let r = reference(&self.dossier());
        if r.is_file() { std::fs::remove_file(r).map_err(|_| Panne::de("Fichier occupé, réessaie."))?; }
        Ok(())
    }
    /// Transcrit un enregistrement déposé, avec le meilleur modèle présent.
    pub fn transcrire(&self, f: &Path, jeton: &Jeton, suivi: &(dyn Fn(usize, usize) + Send + Sync)) -> Result<String, Panne> {
        let d = self.dossier();
        let m = if modeles::installe(&d, "fichiers") { modeles::FICHIERS } else if modeles::installe(&d, "ecoute") { modeles::PRECIS } else { return Err(Panne::de("Pour lire un enregistrement, télécharge « Écouter » dans la page Voix.")) };
        let w = { let mut g = self.turbo.lock().unwrap_or_else(|p| p.into_inner()); if g.is_none() { *g = Some(Arc::new(Whisper::charger(&d.join(m.nom))?)); } g.clone().expect("chargé") };
        let r = fichier::transcrire(&w, &fichier::son(f)?, jeton, suivi);
        *self.turbo.lock().unwrap_or_else(|p| p.into_inner()) = None; // la mémoire est rendue
        r
    }

    /// Allume ou éteint l'écoute, d'après les réglages.
    pub fn accorder(&self, annoncer: impl Fn(Nouvelle) + Send + 'static) {
        let tour = self.tour.fetch_add(1, Ordering::SeqCst) + 1;
        self.entend.store(false, Ordering::SeqCst);
        if !self.reglages().ecoute { return; }
        let (t, entend, bouche, reglages, dictee, d) = (self.tour.clone(), self.entend.clone(), self.bouche.clone(), self.reglages.clone(), self.dictee.clone(), self.dossier());
        std::thread::spawn(move || {
            let moi = || t.load(Ordering::SeqCst) == tour;
            let mut essais = 0;
            while moi() {
                match ecouter(&d, &moi, &entend, &bouche, &reglages, &dictee, &annoncer) {
                    Ok(()) => return,
                    // Un micro débranché revient peut-être : on réessaie, sans insister.
                    Err(p) => { entend.store(false, Ordering::SeqCst); if essais == 0 { annoncer(Nouvelle::Panne { message: p.0 }); } essais += 1; for _ in 0..60 { if !moi() { return; } std::thread::sleep(Duration::from_millis(500)); } }
                }
            }
        });
    }
}
fn dossier(m: &Mains) -> PathBuf { m.dossiers().racine.join("voix") }
fn reference(d: &Path) -> PathBuf { d.join("reference.wav") }
fn clone_pret(d: &Path) -> bool { reference(d).is_file() && mains::programmes::trouver(Programme::VoixClonee).is_some() }

fn absent<E>(_: E) -> Panne { Panne::de("Aucun micro ne répond. Vérifie qu'il est branché, et permis dans Windows (Confidentialité, Microphone).") }
/// Le micro ouvert. Fermé dès qu'il est lâché ; le son n'existe qu'en mémoire.
struct Micro { _flux: cpal::Stream, recevoir: mpsc::Receiver<Vec<f32>>, coupe: Arc<AtomicBool>, taux: usize }
impl Micro {
    fn ouvrir() -> Result<Self, Panne> {
        let m = cpal::default_host().default_input_device().ok_or_else(|| absent(()))?;
        let c = m.default_input_config().map_err(absent)?;
        let (voies, taux, format) = (c.channels() as usize, c.sample_rate() as usize, c.sample_format());
        // Une file courte : si Whisper prend du retard, le son trop ancien est perdu, pas la mémoire.
        let (envoyer, recevoir) = mpsc::sync_channel::<Vec<f32>>(1500);
        let coupe = Arc::new(AtomicBool::new(false));
        macro_rules! ouvrir { ($t:ty) => {{
            let (e, k) = (envoyer.clone(), coupe.clone());
            m.build_input_stream(c.into(), move |x: &[$t], _: &_| { let _ = e.try_send(x.chunks(voies).map(|t| t.iter().map(|v| cpal::Sample::to_float_sample(*v) as f32).sum::<f32>() / voies as f32).collect()); }, move |_| k.store(true, Ordering::SeqCst), None)
        }} }
        let s = match format { cpal::SampleFormat::F32 => ouvrir!(f32), cpal::SampleFormat::I16 => ouvrir!(i16), cpal::SampleFormat::I32 => ouvrir!(i32), _ => return Err(absent(())) }.map_err(absent)?;
        s.play().map_err(absent)?;
        Ok(Micro { _flux: s, recevoir, coupe, taux })
    }
    /// Le prochain morceau de son, à 16 kHz.
    fn morceau(&self) -> Result<Vec<f32>, Panne> {
        let x = self.recevoir.recv_timeout(Duration::from_secs(3)).map_err(absent)?;
        if self.coupe.load(Ordering::SeqCst) { return Err(absent(())); }
        Ok(oreille::vers_16k(&x, self.taux))
    }
}

#[allow(clippy::too_many_arguments)]
fn ecouter(d: &Path, moi: &dyn Fn() -> bool, entend: &AtomicBool, bouche: &Bouche, reglages: &Mutex<Reglages>, dictee: &dictee::Dictee, annoncer: &dyn Fn(Nouvelle)) -> Result<(), Panne> {
    let mut a = Attention::ouvrir(d)?;
    let m = Micro::ouvrir()?;
    let mut o = Decoupeur::default();
    entend.store(true, Ordering::SeqCst);
    let mut g = Guetteur::default();
    while moi() {
        let x = m.morceau()?;
        let r = || reglages.lock().unwrap_or_else(|p| p.into_inner()).clone();
        if bouche.parle() || dictee.occupe() {
            o.oublier();
            // La dictée passe avant : ses mots ne sont pas pour JARVIS.
            if dictee.occupe() || !r().stop_voix { g.oublier(); continue; }
            let langue = r().langue;
            if g.entendre(&x, &mut |s| a.vite.ordre_bref(s, &langue), &|| bouche.dit(coupure::RECUL))? && moi() { bouche.couper(); g.oublier(); annoncer(Nouvelle::Silence); }
            continue;
        }
        g.oublier();
        for p in o.entendre(&x) {
            let r = r();
            let n = a.phrase(&p, &r)?.unwrap_or(Nouvelle::Ignoree);
            if moi() { annoncer(n); }
        }
    }
    entend.store(false, Ordering::SeqCst);
    Ok(())
}

/// Un fichier wav, 16 bits, une voie, 16 kHz.
pub fn wav(x: &[f32]) -> Vec<u8> {
    let n = (x.len() * 2) as u32;
    let mut o = Vec::with_capacity(44 + n as usize);
    o.extend(b"RIFF"); o.extend((36 + n).to_le_bytes()); o.extend(b"WAVEfmt "); o.extend(16u32.to_le_bytes()); o.extend(1u16.to_le_bytes()); o.extend(1u16.to_le_bytes());
    o.extend((oreille::TAUX as u32).to_le_bytes()); o.extend((oreille::TAUX as u32 * 2).to_le_bytes()); o.extend(2u16.to_le_bytes()); o.extend(16u16.to_le_bytes());
    o.extend(b"data"); o.extend(n.to_le_bytes());
    for v in x { o.extend(((v.clamp(-1.0, 1.0) * 32767.0) as i16).to_le_bytes()); }
    o
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn coupee_par_defaut_et_rien_sans_modele() {
        let d = tempfile::tempdir().unwrap();
        let v = Voix::ouvrir(Arc::new(Mains::ouvrir(mains::Dossiers { racine: d.path().into() })));
        assert!(!v.reglages().ecoute && !v.reglages().lire_tout);
        assert!(v.regler(Reglages { ecoute: true, ..Default::default() }).is_err() && v.regler(Reglages { clone: true, accord: true, ..Default::default() }).is_err());
        let f = d.path().join("court.wav");
        std::fs::write(&f, wav(&vec![0.1; oreille::TAUX * 3])).unwrap();
        assert_eq!(fichier::son(&f).unwrap().len(), oreille::TAUX * 3);
        assert!(v.poser_reference(&f, true).unwrap_err().0.contains("6 secondes") && v.poser_reference(&f, false).is_err());
        std::fs::write(&f, wav(&vec![0.1; oreille::TAUX * 8])).unwrap();
        v.poser_reference(&f, true).unwrap();
        assert!(v.reglages().accord && v.vue()["reference"] == true);
        v.oublier_reference().unwrap();
        assert!(!v.reglages().accord && v.vue()["reference"] == false);
    }
}
