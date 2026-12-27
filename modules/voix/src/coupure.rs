//! « Stop » pendant que JARVIS parle. Le micro n'écoute alors que ce mot, par petites fenêtres ; rien d'autre n'en sort.
//!
//! Limite : avec des haut-parleurs, le micro entend aussi JARVIS. Un « stop » dit moins fort que lui peut se perdre ; avec un casque, non.

use crate::{mots, oreille::{force, TAUX}};
use std::time::{Duration, Instant};

/// Ce qui est écouté d'un coup, et le pas entre deux écoutes : un mot court est toujours entier dans l'une d'elles.
const FENETRE: usize = TAUX * 16 / 10;
const PAS: usize = TAUX * 4 / 10;
const TRAME: usize = TAUX * 30 / 1000;
/// En dessous, c'est le bruit de la pièce.
const CALME: f32 = 0.006;
/// Un « stop » dure au moins ça, en trames de 30 ms.
const COURT: usize = 5;
/// Mesuré avec de vraies voix de synthèse (tests/vraie_voix.rs).
pub const SEUIL: f32 = -3.0;
/// Le haut-parleur est en retard sur ce qui est posé, et la fenêtre regarde en arrière.
pub const RECUL: Duration = Duration::from_millis(2600);

#[derive(Default)]
pub struct Guetteur { son: Vec<f32>, neuf: usize, attendre: usize }

impl Guetteur {
    pub fn oublier(&mut self) { *self = Guetteur::default(); }
    /// Ajoute du son (16 kHz). Vrai : quelqu'un d'autre que JARVIS a dit « stop ».
    /// `lire` note l'ordre et écrit ce qu'il entend (voir [`crate::comprendre::Whisper::ordre_bref`]) ; `dit` rend les phrases que JARVIS est en train de dire.
    pub fn entendre<E>(&mut self, son: &[f32], lire: &mut dyn FnMut(&[f32]) -> Result<(f32, String), E>, dit: &dyn Fn() -> Vec<String>) -> Result<bool, E> {
        self.son.extend_from_slice(son);
        self.neuf += son.len();
        let trop = self.son.len().saturating_sub(FENETRE);
        self.son.drain(..trop);
        if self.neuf < PAS.max(self.attendre) || self.son.len() < TAUX / 2 { return Ok(false); }
        self.neuf = 0;
        // Personne ne parle (casque) : Whisper n'est même pas appelé.
        let forces: Vec<f32> = self.son.chunks(TRAME).map(force).collect();
        if forces.iter().filter(|f| **f > CALME).count() < COURT { return Ok(false); }
        let t = Instant::now();
        // Le mot est jugé depuis son début : après un silence, ou là où quelqu'un parle nettement plus fort que l'écho de JARVIS.
        let (mut tri, fort) = (forces.clone(), forces.iter().copied().fold(0.0, f32::max));
        tri.sort_by(f32::total_cmp);
        let echo = tri[tri.len() / 2] * 2.0;
        let seuil = if fort > echo * 1.5 { echo.max(CALME) } else { CALME };
        let debut = forces.iter().position(|f| *f > seuil).unwrap_or(0).saturating_sub(4) * TRAME;
        let (note, texte) = lire(&self.son[debut..])?;
        // Autant de repos que de travail : la moitié du temps, sur la moitié des cœurs, au plus.
        self.attendre = (t.elapsed().as_secs_f32() * 2.0 * TAUX as f32) as usize;
        // Le mot est dans sa propre phrase : c'est sans doute lui qui s'entend.
        Ok((note > SEUIL || mots::stop_dedans(&texte)) && !dit().iter().any(|p| mots::stop_dedans(p)))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn son(ms: usize, f: f32) -> Vec<f32> { vec![f; ms * TAUX / 1000] }
    fn essai(son: &[f32], entendu: &str, dit: &[&str]) -> (bool, usize) {
        let (mut g, mut n, mut vu) = (Guetteur::default(), 0, false);
        for c in son.chunks(480) { vu |= g.entendre::<()>(c, &mut |x| { n += 1; assert!(x.len() <= FENETRE); Ok((-9.0, entendu.into())) }, &|| dit.iter().map(|d| d.to_string()).collect()).unwrap(); }
        (vu, n)
    }
    #[test]
    fn stop_coupe_sauf_si_c_est_lui() {
        let parle = [son(1000, 0.001), son(500, 0.1), son(1500, 0.001)].concat();
        assert!(essai(&parle, "Stop !", &["Il fera beau demain."]).0);
        assert!(!essai(&parle, "Stop !", &["Le prochain bus stop est ici."]).0 && !essai(&parle, "Il fera beau", &["Il fera beau demain."]).0);
        assert_eq!(essai(&son(10_000, 0.001), "stop", &[]), (false, 0), "silence : rien n'est calculé");
        // L'écho de JARVIS, puis un mot plus fort : l'écoute commence au mot.
        let mut courte = usize::MAX;
        let mut g = Guetteur::default();
        for c in [son(2000, 0.05), son(450, 0.4), son(100, 0.05)].concat().chunks(480) { g.entendre::<()>(c, &mut |x| { courte = courte.min(x.len()); Ok((-9.0, String::new())) }, &Vec::new).unwrap(); }
        assert!(courte < TAUX, "{courte}");
        let n = essai(&son(10_000, 0.1), "bla", &[]).1;
        assert!((20..=25).contains(&n), "{n} écoutes en 10 s");
    }
}
