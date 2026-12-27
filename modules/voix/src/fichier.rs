//! Un enregistrement déposé devient du texte : tout est transcrit, minute par minute.

use crate::comprendre::Whisper;
use crate::oreille::{force, vers_16k, TAUX};
use coeur::{Panne, ARRETE};
use mains::Jeton;
use std::path::Path;
use symphonia::core::{errors::Error, formats::{probe::Hint, TrackType}, io::MediaSourceStream};

/// Le son d'un fichier (mp3, m4a, wav, flac, ogg), à 16 kHz, une voie.
pub fn son(f: &Path) -> Result<Vec<f32>, Panne> {
    let faux = || Panne::de("Je ne sais pas lire ce fichier audio (mp3, m4a, wav, flac ou ogg).");
    let source = MediaSourceStream::new(Box::new(std::fs::File::open(f).map_err(|_| Panne::de("Fichier illisible."))?), Default::default());
    let mut h = Hint::new();
    if let Some(e) = f.extension().and_then(|e| e.to_str()) { h.with_extension(e); }
    let mut format = symphonia::default::get_probe().probe(&h, source, Default::default(), Default::default()).map_err(|_| faux())?;
    let piste = format.default_track(TrackType::Audio).ok_or_else(faux)?;
    let numero = piste.id;
    let mut dec = symphonia::default::get_codecs().make_audio_decoder(piste.codec_params.as_ref().and_then(|c| c.audio()).ok_or_else(faux)?, &Default::default()).map_err(|_| faux())?;
    let (mut r, mut bloc, mut tampon, mut taux) = (Vec::new(), Vec::<f32>::new(), Vec::<f32>::new(), 0usize);
    loop {
        let p = match format.next_packet() { Ok(Some(p)) => p, Ok(None) => break, Err(Error::ResetRequired) => break, Err(_) if !r.is_empty() || !bloc.is_empty() => break, Err(_) => return Err(faux()) };
        if p.track_id != numero { continue; }
        let Ok(d) = dec.decode(&p) else { continue };
        let (voies, t) = (d.spec().channels().count().max(1), d.spec().rate() as usize);
        d.copy_to_vec_interleaved(&mut tampon);
        if t != taux && !bloc.is_empty() { r.extend(vers_16k(&std::mem::take(&mut bloc), taux)); }
        taux = t;
        bloc.extend(tampon.chunks(voies).map(|c| c.iter().sum::<f32>() / voies as f32));
        // Par minutes entières : une heure de cours ne remplit pas la mémoire au taux d'origine.
        if bloc.len() >= taux * 60 { let reste = bloc.split_off(taux * 60); r.extend(vers_16k(&bloc, taux)); bloc = reste; }
    }
    if taux > 0 { r.extend(vers_16k(&bloc, taux)); }
    if r.len() < TAUX / 2 { return Err(Panne::de("Cet enregistrement est vide.")); }
    Ok(r)
}

/// Coupe au plus calme, entre 20 et 28 secondes : jamais au milieu d'un mot, si possible.
fn morceaux(x: &[f32]) -> Vec<(usize, &[f32])> {
    let (mut l, mut a) = (Vec::new(), 0);
    while a < x.len() {
        let mut b = x.len();
        if b - a > 28 * TAUX {
            let pas = TAUX / 10;
            b = (a + 20 * TAUX..a + 28 * TAUX).step_by(pas).min_by(|i, j| force(&x[*i..(i + 2 * pas).min(x.len())]).total_cmp(&force(&x[*j..(j + 2 * pas).min(x.len())]))).unwrap_or(a + 28 * TAUX) + pas;
            b = b.min(x.len());
        }
        l.push((a, &x[a..b]));
        a = b;
    }
    l
}

pub fn transcrire(w: &Whisper, x: &[f32], jeton: &Jeton, suivi: &(dyn Fn(usize, usize) + Send + Sync)) -> Result<String, Panne> {
    let l = morceaux(x);
    let mut r = String::new();
    let mut langue = "auto".to_string();
    for (n, (debut, m)) in l.iter().enumerate() {
        jeton.verifier().map_err(|_| Panne::de(ARRETE))?;
        suivi(n, l.len());
        let s = debut / TAUX;
        if force(m) < 0.0015 { continue; } // du silence : Whisper y inventerait des phrases
        let e = w.ecouter(m, &langue, true, Some(jeton))?;
        if crate::mots::invente(&e.texte) { continue; }
        // La langue du début vaut pour la suite : elle ne change pas à chaque hésitation.
        if langue == "auto" { langue = e.langue.clone(); }
        r += &format!("[{:02}:{:02}] {}\n\n", s / 60, s % 60, e.texte);
    }
    if r.is_empty() { return Err(Panne::de("Aucune parole dans cet enregistrement.")); }
    Ok(r)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn coupe_au_calme_sans_rien_perdre() {
        let mut x = vec![0.3f32; 61 * TAUX];
        x[24 * TAUX..24 * TAUX + TAUX / 2].fill(0.0);
        let l = morceaux(&x);
        assert_eq!(l.iter().map(|m| m.1.len()).sum::<usize>(), x.len());
        assert!((24 * TAUX..=24 * TAUX + TAUX / 2).contains(&l[1].0) && l.iter().all(|m| m.1.len() <= 29 * TAUX), "{:?}", l.iter().map(|m| m.0).collect::<Vec<_>>());
    }
}
