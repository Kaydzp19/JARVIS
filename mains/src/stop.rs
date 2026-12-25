use crate::Refus;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Arc;

/// L'interrupteur STOP, partagé par toute l'application.
#[derive(Clone, Default)]
pub struct Arret(Arc<Interne>);

#[derive(Default)]
struct Interne {
    tour: AtomicU64,
    arrete: AtomicBool,
}

/// Le droit de travailler. Il meurt au premier STOP et ne revit jamais : après « Reprendre »,
/// ce qui était en cours reste arrêté.
#[derive(Clone)]
pub struct Jeton {
    arret: Arret,
    tour: u64,
    /// Un arrêt pour ce travail seulement.
    seul: Option<Arc<AtomicBool>>,
}

impl Arret {
    pub fn stop(&self) {
        self.0.arrete.store(true, Ordering::SeqCst);
        self.0.tour.fetch_add(1, Ordering::SeqCst);
    }
    pub fn reprendre(&self) {
        self.0.arrete.store(false, Ordering::SeqCst);
    }
    pub fn est_arrete(&self) -> bool {
        self.0.arrete.load(Ordering::SeqCst)
    }
    pub fn jeton(&self) -> Jeton {
        Jeton { arret: self.clone(), tour: self.0.tour.load(Ordering::SeqCst), seul: None }
    }
}

impl Jeton {
    /// Le même droit, qu'on peut aussi retirer à ce travail sans arrêter les autres.
    pub fn a_part(&self) -> (Jeton, Arc<AtomicBool>) {
        let s = Arc::new(AtomicBool::new(false));
        (Jeton { seul: Some(s.clone()), ..self.clone() }, s)
    }
    pub fn vivant(&self) -> bool {
        !self.arret.est_arrete() && self.arret.0.tour.load(Ordering::SeqCst) == self.tour && !self.seul.as_ref().is_some_and(|s| s.load(Ordering::SeqCst))
    }
    pub fn verifier(&self) -> Result<(), Refus> {
        if self.vivant() { Ok(()) } else { Err(Refus::de("Arrêté par STOP.")) }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn un_jeton_arrete_ne_revit_pas() {
        let a = Arret::default();
        let j = a.jeton();
        assert!(j.vivant());
        a.stop();
        assert!(!j.vivant() && !a.jeton().vivant());
        a.reprendre();
        assert!(!j.vivant(), "ce qui était en cours reste arrêté");
        assert!(a.jeton().vivant());
        let (k, s) = a.jeton().a_part();
        s.store(true, Ordering::SeqCst);
        assert!(!k.vivant() && a.jeton().vivant());
        let (k, _) = a.jeton().a_part();
        a.stop();
        assert!(!k.vivant());
    }
}
