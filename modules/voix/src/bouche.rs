//! Parler : un petit programme à part fabrique le son, phrase par phrase ; ici on le joue. STOP coupe le mot en cours.

use coeur::Panne;
use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use serde_json::{json, Value};
use std::collections::VecDeque;
use std::io::{BufRead, BufReader, Read, Write};
use std::process::{Child, ChildStdin, ChildStdout, Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering};
use std::sync::{mpsc, Arc, Mutex};
use std::time::Duration;

/// Le programme qui fabrique la voix. Il reste ouvert : la première phrase est lente, pas les suivantes.
pub struct Moteur { enfant: Child, entree: ChildStdin, sortie: BufReader<ChildStdout> }
impl Drop for Moteur { fn drop(&mut self) { let _ = self.enfant.kill(); let _ = self.enfant.wait(); } }

fn mort<E>(_: E) -> Panne { Panne::de("Le programme de voix s'est arrêté.") }

impl Moteur {
    pub fn lancer(mut c: Command) -> Result<Self, Panne> {
        let mut enfant = c.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().map_err(|_| Panne::de("Le programme de voix ne démarre pas."))?;
        let (entree, sortie) = (enfant.stdin.take().expect("entrée ouverte"), BufReader::new(enfant.stdout.take().expect("sortie ouverte")));
        let mut m = Moteur { enfant, entree, sortie };
        if m.ligne()?["pret"] != true { return Err(mort(())); }
        Ok(m)
    }
    fn ligne(&mut self) -> Result<Value, Panne> {
        let mut l = String::new();
        if self.sortie.by_ref().take(10_000).read_line(&mut l).map_err(mort)? == 0 { return Err(mort(())); }
        serde_json::from_str(&l).map_err(mort)
    }
    /// Le son d'une phrase, et son taux.
    pub fn dire(&mut self, texte: &str, langue: &str) -> Result<(Vec<f32>, usize), Panne> {
        self.entree.write_all(format!("{}\n", json!({ "texte": texte, "langue": langue })).as_bytes()).and_then(|_| self.entree.flush()).map_err(mort)?;
        let v = self.ligne()?;
        let (Some(taux), Some(n)) = (v["taux"].as_u64().filter(|t| (8000..=96_000).contains(t)), v["octets"].as_u64().filter(|n| *n < 50_000_000)) else { return Err(Panne::de("Cette phrase n'a pas pu être dite.")) };
        let mut o = vec![0; n as usize];
        self.sortie.read_exact(&mut o).map_err(mort)?;
        Ok((o.chunks_exact(2).map(|c| i16::from_le_bytes([c[0], c[1]]) as f32 / 32768.0).collect(), taux as usize))
    }
}

#[derive(Default)]
struct File { son: Mutex<VecDeque<f32>>, niveau: AtomicU32, tour: AtomicU64, parle: AtomicBool, panne: Mutex<Option<String>> }

/// La file des phrases à dire.
pub struct Bouche { file: Arc<File>, envoyer: mpsc::Sender<(u64, String)> }

/// Une sortie de son ouverte, qui vide la file.
fn sortie(file: &Arc<File>) -> Result<(cpal::Stream, usize), Panne> {
    let absent = |_| Panne::de("Aucune sortie de son.");
    let d = cpal::default_host().default_output_device().ok_or_else(|| absent(()))?;
    let c = d.default_output_config().map_err(|_| absent(()))?;
    let (voies, taux, format) = (c.channels() as usize, c.sample_rate() as usize, c.sample_format());
    macro_rules! ouvrir { ($t:ty) => {{
        let f = file.clone();
        d.build_output_stream(c.into(), move |x: &mut [$t], _: &_| {
            let mut l = f.son.lock().unwrap_or_else(|p| p.into_inner());
            let mut e = 0.0f32;
            for t in x.chunks_mut(voies) { let v = l.pop_front().unwrap_or(0.0); e += v * v; t.fill(cpal::Sample::from_sample(v)); }
            f.niveau.store((e / (x.len() / voies).max(1) as f32).sqrt().to_bits(), Ordering::Relaxed);
        }, |_| {}, None)
    }} }
    let s = match format { cpal::SampleFormat::F32 => ouvrir!(f32), cpal::SampleFormat::I16 => ouvrir!(i16), cpal::SampleFormat::I32 => ouvrir!(i32), _ => return Err(absent(())) }.map_err(|_| absent(()))?;
    s.play().map_err(|_| absent(()))?;
    Ok((s, taux))
}
fn vers(x: &[f32], de: usize, a: usize) -> Vec<f32> {
    if de == a { return x.to_vec(); }
    let pas = de as f64 / a as f64;
    (0..(x.len() as f64 / pas) as usize).map(|i| { let p = i as f64 * pas; let k = p as usize; let f = (p - k as f64) as f32; x[k] * (1.0 - f) + x.get(k + 1).copied().unwrap_or(0.0) * f }).collect()
}

impl Bouche {
    /// `programme` : la commande du moteur choisi, demandée à la première phrase.
    pub fn ouvrir(programme: impl Fn() -> Result<Command, Panne> + Send + 'static) -> Self {
        let file = Arc::new(File::default());
        let (envoyer, recevoir) = mpsc::channel::<(u64, String)>();
        let f = file.clone();
        std::thread::spawn(move || {
            let mut moteur: Option<Moteur> = None;
            let mut haut: Option<(cpal::Stream, usize)> = None;
            let vivant = |t: u64| f.tour.load(Ordering::SeqCst) == t;
            loop {
                // Le haut-parleur est rendu dès que la file est vide ; le moteur, après 5 minutes de silence.
                let x = if haut.is_some() { recevoir.recv_timeout(Duration::from_millis(50)) } else { recevoir.recv_timeout(Duration::from_secs(300)) };
                let (tour, phrase) = match x {
                    Ok(x) => x,
                    Err(mpsc::RecvTimeoutError::Disconnected) => return,
                    Err(_) => {
                        if haut.is_none() { moteur = None; }
                        else if f.son.lock().unwrap_or_else(|p| p.into_inner()).is_empty() { std::thread::sleep(Duration::from_millis(250)); haut = None; f.niveau.store(0, Ordering::Relaxed); f.parle.store(false, Ordering::SeqCst); }
                        continue;
                    }
                };
                if !vivant(tour) { if haut.is_none() { f.parle.store(false, Ordering::SeqCst); } continue; }
                let r = (|| {
                    if moteur.is_none() { moteur = Some(Moteur::lancer(programme()?)?); }
                    let (son, taux) = moteur.as_mut().expect("ouvert").dire(&phrase, crate::mots::langue(&phrase))?;
                    if haut.is_none() { haut = Some(sortie(&f)?); }
                    let a = haut.as_ref().expect("ouvert").1;
                    let mut l = f.son.lock().unwrap_or_else(|p| p.into_inner());
                    // STOP pendant la fabrication : rien ne sort.
                    if vivant(tour) { l.extend(vers(&son, taux, a)); l.extend(std::iter::repeat_n(0.0, a / 5)); }
                    Ok::<(), Panne>(())
                })();
                if let Err(p) = r { moteur = None; if haut.is_none() { f.parle.store(false, Ordering::SeqCst); } *f.panne.lock().unwrap_or_else(|p| p.into_inner()) = Some(p.0); }
            }
        });
        Bouche { file, envoyer }
    }
    /// Met un texte à la suite. Il est nettoyé et coupé en phrases ici.
    pub fn dire(&self, texte: &str) {
        let t = self.file.tour.load(Ordering::SeqCst);
        for p in crate::mots::a_dire(texte) { self.file.parle.store(true, Ordering::SeqCst); let _ = self.envoyer.send((t, p)); }
    }
    pub fn taire(&self) {
        self.file.tour.fetch_add(1, Ordering::SeqCst);
        self.file.son.lock().unwrap_or_else(|p| p.into_inner()).clear();
    }
    pub fn parle(&self) -> bool { self.file.parle.load(Ordering::SeqCst) }
    pub fn niveau(&self) -> f32 { f32::from_bits(self.file.niveau.load(Ordering::Relaxed)) }
    pub fn panne(&self) -> Option<String> { self.file.panne.lock().unwrap_or_else(|p| p.into_inner()).take() }
}
