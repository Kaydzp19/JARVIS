//! Découper le son du micro en phrases, par du code seul. Le son reste en mémoire, le temps de le comprendre.

pub const TAUX: usize = 16_000;
const TRAME: usize = TAUX * 30 / 1000;
/// Silence qui finit une phrase, élan gardé avant le premier son, plus courte et plus longue phrase (en trames de 30 ms).
const SILENCE: usize = 23;
const ELAN: usize = 10;
const COURTE: usize = 8;
const LONGUE: usize = 500;

#[derive(Default)]
pub struct Decoupeur {
    reste: Vec<f32>,
    /// Les dernières trames, quand personne ne parle.
    elan: std::collections::VecDeque<Vec<f32>>,
    phrase: Vec<f32>,
    fort: usize,
    calme: usize,
    /// Le bruit de la pièce, suivi en continu.
    bruit: f32,
}

pub fn force(x: &[f32]) -> f32 { if x.is_empty() { 0.0 } else { (x.iter().map(|v| v * v).sum::<f32>() / x.len() as f32).sqrt() } }

impl Decoupeur {
    /// Ajoute du son (16 kHz, une voie). Rend les phrases finies.
    pub fn entendre(&mut self, son: &[f32]) -> Vec<Vec<f32>> {
        self.reste.extend_from_slice(son);
        let mut finies = Vec::new();
        let n = self.reste.len() / TRAME * TRAME;
        let trames: Vec<f32> = self.reste.drain(..n).collect();
        for t in trames.chunks(TRAME) { if let Some(p) = self.trame(t) { finies.push(p); } }
        finies
    }
    pub fn parle(&self) -> bool { self.fort >= COURTE / 2 }
    pub fn oublier(&mut self) { *self = Decoupeur { bruit: self.bruit, ..Default::default() }; }

    fn trame(&mut self, t: &[f32]) -> Option<Vec<f32>> {
        let f = force(t);
        if self.bruit == 0.0 { self.bruit = f.clamp(0.0005, 0.02); }
        // Il faut dépasser nettement le bruit de la pièce ; un peu moins pour continuer que pour commencer.
        let seuil = (self.bruit * if self.phrase.is_empty() { 3.0 } else { 2.0 }).max(0.004);
        let voix = f > seuil;
        // Le bruit descend vite, monte lentement : une voix ne devient pas « du bruit ».
        self.bruit = (if f < self.bruit { self.bruit * 0.9 + f * 0.1 } else { self.bruit + (f - self.bruit) * 0.002 }).clamp(0.0005, 0.05);
        if self.phrase.is_empty() {
            if !voix { self.elan.push_back(t.to_vec()); if self.elan.len() > ELAN { self.elan.pop_front(); } return None; }
            for e in self.elan.drain(..) { self.phrase.extend(e); }
        }
        self.phrase.extend_from_slice(t);
        if voix { self.fort += 1; self.calme = 0; } else { self.calme += 1; }
        if self.calme < SILENCE && self.phrase.len() < LONGUE * TRAME { return None; }
        let (p, fort) = (std::mem::take(&mut self.phrase), self.fort);
        (self.fort, self.calme) = (0, 0);
        // Un clic, une porte : trop court pour être une phrase.
        (fort >= COURTE).then_some(p)
    }
}

/// Ramène un son à 16 kHz. Une moyenne avant de réduire évite les sifflements.
pub fn vers_16k(x: &[f32], taux: usize) -> Vec<f32> {
    if taux == TAUX || x.is_empty() || taux == 0 { return x.to_vec(); }
    let pas = taux as f64 / TAUX as f64;
    let large = (pas / 2.0).max(0.5);
    (0..(x.len() as f64 / pas) as usize).map(|i| {
        let c = i as f64 * pas;
        if pas <= 1.0 { let k = c as usize; let f = (c - k as f64) as f32; return x[k] * (1.0 - f) + x.get(k + 1).copied().unwrap_or(x[k]) * f; }
        let (a, b) = (((c - large).ceil().max(0.0)) as usize, ((c + large).floor() as usize).min(x.len() - 1));
        x[a..=b].iter().sum::<f32>() / (b - a + 1) as f32
    }).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    fn bruit(ms: usize, force: f32) -> Vec<f32> { let mut g = 12345u32; (0..ms * TAUX / 1000).map(|_| { g = g.wrapping_mul(1_103_515_245).wrapping_add(12345); ((g >> 16) as f32 / 32768.0 - 1.0) * force }).collect() }
    #[test]
    fn decoupe_les_phrases() {
        let mut d = Decoupeur::default();
        let son: Vec<f32> = [bruit(1000, 0.002), bruit(900, 0.2), bruit(300, 0.002), bruit(600, 0.2), bruit(1200, 0.002), bruit(60, 0.4), bruit(1200, 0.002), bruit(700, 0.1), bruit(1000, 0.002)].concat();
        let l: Vec<usize> = son.chunks(777).flat_map(|c| d.entendre(c)).map(|p| p.len() * 1000 / TAUX).collect();
        // Deux phrases : une courte pause n'en coupe pas une, un clic n'en est pas une.
        assert_eq!(l.len(), 2, "{l:?}");
        assert!((2300..3000).contains(&l[0]) && (1300..2000).contains(&l[1]), "{l:?}");
    }
    #[test]
    fn un_ventilateur_n_est_pas_une_voix() {
        let mut d = Decoupeur::default();
        assert!(d.entendre(&bruit(20_000, 0.02)).is_empty());
    }
    #[test]
    fn change_de_taux() {
        let x: Vec<f32> = (0..48_000).map(|i| (i as f32 * 0.02).sin()).collect();
        let y = vers_16k(&x, 48_000);
        assert!(y.len() == 16_000 && (force(&y) - force(&x)).abs() < 0.01);
        assert_eq!(vers_16k(&x[..8000], 8000).len(), 16_000);
    }
}
