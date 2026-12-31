//! Whisper, sur le processeur : la carte graphique reste à l'IA.

use crate::oreille::TAUX;
use coeur::Panne;
use mains::Jeton;
use std::path::Path;
use whisper_rs::{get_lang_id, get_lang_str, FullParams, SamplingStrategy, WhisperContext, WhisperContextParameters};

pub struct Whisper(WhisperContext);

#[derive(Debug, Clone, Default, PartialEq)]
pub struct Entendu { pub texte: String, pub langue: String }

/// Jamais tous les cœurs : ces fils s'attendent les uns les autres en tournant à vide. Un seul autre programme occupé, et
/// 27 s de son passaient de 9 s à plus de 100 s, tout JARVIS ralenti avec (mesuré sur 4 cœurs ; 20 s avec la moitié).
fn fils() -> i32 { std::thread::available_parallelism().map_or(4, |n| n.get()).div_ceil(2).clamp(1, 6) as i32 }

/// Un mot mal entendu se devine à la lecture, pas un nombre : « 1250 » écrit « 2250 » avait 0,73, « 73 » écrit « 60 » 0,78.
fn douteux(mot: &str, note: f32) -> bool { if chiffre(mot) { note < 0.8 } else { note < 0.35 && mot.chars().filter(|c| c.is_alphanumeric()).count() > 1 } }
fn chiffre(m: &str) -> bool { m.contains(|c: char| c.is_ascii_digit()) }
fn chiffres(m: &str) -> String { m.chars().filter(char::is_ascii_digit).collect() }
/// Un grand nombre est souvent entendu en deux mots, « 9 » puis « 870 » : c'est un seul nombre, aussi sûr que sa moitié la moins sûre.
fn entiers(mots: Vec<(String, f32)>) -> Vec<(String, f32)> {
    let mut r: Vec<(String, f32)> = Vec::new();
    for (m, n) in mots {
        match r.last_mut() { Some(d) if chiffre(&m) && d.0.ends_with(|c: char| c.is_ascii_digit()) => { d.0 += &m; d.1 = d.1.min(n); } _ => r.push((m, n)) }
    }
    r
}
/// Le texte, avec ⚠[…] autour des mots peu sûrs, et des nombres qu'une deuxième écoute n'a pas retrouvés.
fn marquer(mots: &[(String, f32)], deuxieme: Option<&[(String, f32)]>) -> String {
    let revus: Option<Vec<String>> = deuxieme.map(|l| l.iter().map(|(m, _)| chiffres(m)).collect());
    let mut texte = String::new();
    for (m, n) in mots {
        let (nu, c) = (m.trim(), chiffres(m));
        let perdu = c.len() > 1 && revus.as_ref().is_some_and(|r| !r.contains(&c));
        if douteux(nu, *n) || perdu { texte += &format!(" ⚠[{nu}]"); } else { texte += m; }
    }
    texte
}

impl Whisper {
    pub fn charger(f: &Path) -> Result<Self, Panne> {
        whisper_rs::install_logging_hooks(); // sinon il écrit partout
        // Un processeur sans ces instructions ferait tomber tout JARVIS (voir .cargo/config.toml).
        #[cfg(target_arch = "x86_64")]
        if !(is_x86_feature_detected!("avx2") && is_x86_feature_detected!("fma") && is_x86_feature_detected!("f16c") && is_x86_feature_detected!("bmi2")) { return Err(Panne::de("Le processeur de ce PC est trop ancien pour l'écoute.")); }
        if !f.is_file() { return Err(Panne::de("Le modèle d'écoute n'est pas installé.")); }
        WhisperContext::new_with_params(f, WhisperContextParameters::default()).map(Whisper).map_err(|_| Panne::de("Le modèle d'écoute est illisible."))
    }
    /// `langue` : « fr », « en » ou « auto ». `doutes` : marque ⚠[mot] les mots peu sûrs.
    pub fn ecouter(&self, son: &[f32], langue: &str, doutes: bool, jeton: Option<&Jeton>) -> Result<Entendu, Panne> {
        let (mots, langue) = self.mots(son, langue, jeton)?;
        if !doutes { return Ok(Entendu { texte: mots.iter().map(|(m, _)| m.as_str()).collect::<String>().trim().to_string(), langue }); }
        let mots = entiers(mots);
        // Whisper peut se tromper de nombre en étant sûr de lui (« 6217 » écrit « 217 », 0,90) : il réécoute, décalé de 0,7 s.
        // Mesuré sur 83 nombres de synthèse et trois voix : les 17 faux sont signalés, et 28 justes sur 66 le sont pour rien.
        let deuxieme = if mots.iter().any(|(m, n)| chiffres(m).len() > 1 && !douteux(m, *n)) {
            let decale: Vec<f32> = std::iter::repeat_n(0.0, TAUX * 7 / 10).chain(son.iter().copied()).collect();
            Some(entiers(self.mots(&decale, &langue, jeton)?.0))
        } else { None };
        Ok(Entendu { texte: marquer(&mots, deuxieme.as_deref()).trim().to_string(), langue })
    }
    /// Mot par mot, avec la moins bonne note de ses morceaux ; et la langue.
    fn mots(&self, son: &[f32], langue: &str, jeton: Option<&Jeton>) -> Result<(Vec<(String, f32)>, String), Panne> {
        let rate = |_| Panne::de("Je n'ai pas réussi à écouter ce son.");
        // Whisper refuse moins d'une seconde.
        let mut son = son.to_vec();
        if son.len() < TAUX * 11 / 10 { son.resize(TAUX * 11 / 10, 0.0); }
        let mut s = self.0.create_state().map_err(rate)?;
        let mut p = FullParams::new(SamplingStrategy::Greedy { best_of: 1 });
        p.set_n_threads(fils());
        p.set_language(Some(langue));
        p.set_no_context(true);
        p.set_suppress_nst(true);
        // Ne pas raccourcir l'écoute ici : trois fois plus rapide, mais « quel temps fait-il » devient « qu'elle t'en fait-il ».
        (p.set_print_progress(false), p.set_print_realtime(false), p.set_print_timestamps(false), p.set_print_special(false));
        if let Some(j) = jeton { let j = j.clone(); p.set_abort_callback_safe::<_, Box<dyn FnMut() -> bool>>(Box::new(move || !j.vivant()) as Box<dyn FnMut() -> bool>); }
        let r = s.full(p, &son);
        if let Some(j) = jeton { j.verifier().map_err(|_| Panne::de(coeur::ARRETE))?; }
        r.map_err(rate)?;
        // Les octets d'abord : un accent peut être coupé en deux.
        let mut mots: Vec<(Vec<u8>, f32)> = Vec::new();
        for g in s.as_iter() {
            let mut premier = true;
            for i in 0..g.n_tokens() {
                let Some(t) = g.get_token(i) else { continue };
                let o = t.to_bytes().map_err(rate)?;
                if o.starts_with(b"[_") || o.starts_with(b"<|") { continue; }
                let n = t.token_probability();
                match mots.last_mut() { Some(m) if !premier && !o.starts_with(b" ") => { m.0.extend(o); if o.iter().any(|c| c.is_ascii_alphanumeric()) { m.1 = m.1.min(n); } } _ => mots.push((o.to_vec(), n)) }
                premier = false;
            }
        }
        let langue = get_lang_str(s.full_lang_id_from_state()).unwrap_or("fr").into();
        Ok((mots.into_iter().map(|(o, n)| (String::from_utf8_lossy(&o).into_owned(), n)).collect(), langue))
    }

    /// Un ordre de se taire, pendant qu'il parle ? Rend la même sorte de note que [`Self::nom`] pour « stop », « arrête »…, et les quelques mots entendus.
    pub fn ordre_bref(&self, son: &[f32], langue: &str) -> Result<(f32, String), Panne> { self.debut(son, if langue == "en" { "en" } else { "fr" }, TAIS_TOI).map(|(n, _, t)| (n, t)) }

    /// Le son commence-t-il par « Jarvis » ? Zéro : c'est ce que le modèle écrirait lui-même ; plus c'est bas, moins il y croit.
    /// Lire sa probabilité marche bien mieux que lire son texte, où un nom rare devient « j'avis » ou « 10 harvies ».
    /// Rend aussi la langue, entre le français et l'anglais seulement : sur trois mots, il croit entendre du polonais.
    pub fn nom(&self, son: &[f32], langue: &str) -> Result<(f32, &'static str), Panne> { self.debut(son, langue, APPELS).map(|(n, l, _)| (n, l)) }
    /// La meilleure note de ces débuts, la langue, et les premiers mots qu'il écrirait lui-même.
    fn debut(&self, son: &[f32], langue: &str, voulus: &[&str]) -> Result<(f32, &'static str, String), Panne> {
        let rate = |_| Panne::de("Je n'ai pas réussi à écouter ce son.");
        // Le nom est au début : la suite ne ferait que ralentir.
        let mut son = son[..son.len().min(TAUX * 2)].to_vec();
        son.resize(son.len().max(TAUX * 11 / 10), 0.0);
        let mut s = self.0.create_state().map_err(rate)?;
        let f = fils() as usize;
        // Un seul mot demandé : ce qui compte est l'écoute elle-même, sur deux secondes de son et non sur les trente habituelles.
        let mut p = FullParams::new(SamplingStrategy::Greedy { best_of: 1 });
        (p.set_n_threads(f as i32), p.set_language(Some("fr")), p.set_no_context(true), p.set_single_segment(true), p.set_max_tokens(1), p.set_no_timestamps(true), p.set_temperature_inc(0.0));
        (p.set_print_progress(false), p.set_print_realtime(false), p.set_print_timestamps(false), p.set_print_special(false));
        p.set_audio_ctx((son.len() / 320) as i32 + MARGE);
        s.full(p, &son).map_err(rate)?;
        let c = &self.0;
        s.decode(&[c.token_sot()], 0, f).map_err(rate)?;
        let l = match langue {
            "fr" => "fr", "en" => "en",
            _ => { let p = s.get_logits().map_err(rate)?; let n = |l| get_lang_id(l).and_then(|i| p.get(c.token_lang(i) as usize).copied()).unwrap_or(f32::MIN); if n("en") > n("fr") { "en" } else { "fr" } }
        };
        // Un morceau à la fois : la bibliothèque ne rend que les notes du premier.
        for (i, t) in [c.token_lang(get_lang_id(l).unwrap_or(0)), c.token_transcribe(), c.token_not()].iter().enumerate() { s.decode(&[*t], 1 + i, f).map_err(rate)?; }
        let depart = s.get_logits().map_err(rate)?.to_vec();
        let mots = c.token_eot() as usize;
        // Ce qu'il écrirait sans qu'on lui dise rien.
        let (mut l1, mut total, mut libre, mut octets) = (depart.clone(), 0.0, Vec::new(), Vec::new());
        for i in 0..MORCEAUX {
            let k = (0..mots).max_by(|a, b| l1[*a].total_cmp(&l1[*b])).unwrap_or(0) as i32;
            total += note(&l1, k);
            libre.push(total);
            octets.extend_from_slice(c.token_to_bytes(k).map_err(rate)?);
            if i + 1 < MORCEAUX { s.decode(&[k], 4 + i, f).map_err(rate)?; l1 = s.get_logits().map_err(rate)?.to_vec(); }
        }
        let mut mieux = f32::MIN;
        for a in voulus {
            let t = c.tokenize(a, MORCEAUX).map_err(rate)?;
            let (mut l1, mut total) = (depart.clone(), 0.0);
            for (i, k) in t.iter().enumerate() {
                total += note(&l1, *k);
                if i + 1 < t.len() { s.decode(&[*k], 4 + i, f).map_err(rate)?; l1 = s.get_logits().map_err(rate)?.to_vec(); }
            }
            if let Some(x) = t.len().checked_sub(1).and_then(|i| libre.get(i)) { mieux = mieux.max(total - x); }
        }
        Ok((mieux, l, String::from_utf8_lossy(&octets).trim().to_string()))
    }
}
const MORCEAUX: usize = 6;
/// Du silence écouté après la fin, en cinquantièmes de seconde : sans lui, le modèle entend de travers.
const MARGE: i32 = 300;
const APPELS: &[&str] = &[" Jarvis", " Dis Jarvis", " Hey Jarvis", " Hé Jarvis", " Et Jarvis", " Ok Jarvis", " Bonjour Jarvis", " Bonsoir Jarvis", " J'arvis"];
const TAIS_TOI: &[&str] = &[" Stop", " Stop !", " Arrête", " Arrête !", " Arrêtez", " Tais-toi", " Tais toi", " Silence", " Chut"];
/// La probabilité (en logarithme) d'un morceau de mot.
fn note(l: &[f32], k: i32) -> f32 {
    let m = l.iter().copied().fold(f32::MIN, f32::max);
    l[k as usize] - m - l.iter().map(|x| (x - m).exp()).sum::<f32>().ln()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn un_nombre_incertain_est_signale() {
        assert!(douteux("2250", 0.73) && douteux("8", 0.5) && !douteux("980", 0.9));
        // Une moitié douteuse rend tout le nombre douteux ; un nombre que la deuxième écoute n'a pas retrouvé l'est aussi, même sûr.
        let m = |l: &[(&str, f32)]| entiers(l.iter().map(|(m, n)| (m.to_string(), *n)).collect());
        assert_eq!(marquer(&m(&[(" compté", 0.9), (" 9", 0.85), (" 870", 0.55), (" visiteurs.", 0.9)]), None), " compté ⚠[9 870] visiteurs.");
        let un = m(&[(" à", 0.9), (" 217", 0.9), (" euros", 0.9), (" en", 0.9), (" 8", 0.9), (" jours", 0.9)]);
        assert_eq!(marquer(&un, Some(&m(&[(" 617€.", 0.58)]))), " à ⚠[217] euros en 8 jours");
        assert_eq!(marquer(&un, Some(&m(&[(" 2", 0.9), (" 17", 0.9)]))), " à 217 euros en 8 jours");
        assert!(douteux("essaie.", 0.2) && !douteux("essaie.", 0.5) && !douteux("à", 0.2));
    }

    /// Une mesure, pas un essai : VOIX=<modèles> PAROLE=<python avec piper> cargo test --release -p voix --lib mesure_des_nombres -- --ignored --nocapture
    #[test]
    #[ignore = "demande les modèles"]
    fn mesure_des_nombres() {
        let d = std::path::PathBuf::from(std::env::var("VOIX").unwrap());
        let mut c = std::process::Command::new(std::env::var("PAROLE").unwrap());
        c.arg(concat!(env!("CARGO_MANIFEST_DIR"), "/parole/parole.py")).arg(&d);
        let mut m = crate::bouche::Moteur::lancer(c).unwrap();
        let (petit, base) = (Whisper::charger(&d.join("ggml-small-q5_1.bin")).unwrap(), Whisper::charger(&d.join("ggml-base-q5_1.bin")).unwrap());
        let nombres = |l: &[(String, f32)]| l.iter().filter(|(m, _)| m.chars().any(|c| c.is_ascii_digit())).map(|(m, n)| format!("{}:{n:.2}", m.trim())).collect::<Vec<_>>().join(" ");
        for t in std::fs::read_to_string(d.join("phrases.txt")).unwrap().lines() {
            let (x, taux) = m.dire(t, "fr").unwrap();
            let x = crate::oreille::vers_16k(&x, taux);
            let decale: Vec<f32> = std::iter::repeat_n(0.0, TAUX * 7 / 10).chain(x.iter().copied()).collect();
            let d0 = std::time::Instant::now();
            let a = petit.mots(&x, "fr", None).unwrap().0; let ta = d0.elapsed();
            let b = base.mots(&x, "fr", None).unwrap().0; let tb = d0.elapsed() - ta;
            let e = if std::env::var_os("SANS_DECALER").is_some() { vec![] } else { petit.mots(&decale, "fr", None).unwrap().0 };
            println!("N|{t}|{}|{}|{}|{:.1}|{:.1}", nombres(&a), nombres(&b), nombres(&e), ta.as_secs_f32(), tb.as_secs_f32());
        }
    }
}
