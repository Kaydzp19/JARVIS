//! La dictée : ce que Kayd dit pendant qu'il tient une touche, écrit là où est son curseur.
//!
//! Ce n'est pas la souris prêtée à une IA : aucun clic, aucune touche, seulement les lettres de son texte, sans Entrée.
//! Jamais dans un mot de passe, jamais dans une fenêtre en administrateur. STOP, ou un clic sur le bandeau, l'arrête.

use super::{juger, meme_champ, Ecran, Fenetre};
use crate::{Etat, Evenement, Jeton, Mains, Origine, Refus};
use std::sync::atomic::Ordering::SeqCst;
use std::time::Duration;

const LONG: usize = 8000;

/// Une dictée en cours : le bandeau est affiché. Lâchée : il disparaît.
pub struct Dictee<'a> { mains: &'a Mains, jeton: Jeton, ecran: Box<dyn Ecran>, /** La fenêtre de devant quand la touche a été pressée. */ fenetre: Option<Fenetre> }
impl Drop for Dictee<'_> { fn drop(&mut self) { self.mains.prise.store(false, SeqCst); } }

impl Mains {
    /// À n'appeler que lorsque Kayd presse sa touche. Refuse tout de suite là où rien ne pourra s'écrire.
    pub fn dicter(&self) -> Result<Dictee<'_>, Refus> {
        self.commencer(|a| {
            #[cfg(windows)]
            return super::windows::Bureau::ouvrir(a, super::windows::DICTEE).map(|b| Box::new(b) as Box<dyn Ecran>);
            #[cfg(not(windows))]
            { let _ = a; Err(Refus::de("La dictée ne marche que sous Windows.")) }
        })
    }
    /// Pour les tests seulement : absent de l'application installée.
    #[cfg(any(test, feature = "essais"))]
    pub fn dicter_avec(&self, e: Box<dyn Ecran>) -> Result<Dictee<'_>, Refus> { self.commencer(|_| Ok(e)) }

    fn commencer<'a>(&'a self, ecran: impl FnOnce(crate::Arret) -> Result<Box<dyn Ecran>, Refus>) -> Result<Dictee<'a>, Refus> {
        let jeton = self.arret.jeton();
        jeton.verifier()?;
        if self.prise.swap(true, SeqCst) { return Err(Refus::de("Je tiens déjà la souris et le clavier.")); }
        let ecran = ecran(self.arret.clone()).inspect_err(|_| self.prise.store(false, SeqCst))?;
        let mut d = Dictee { mains: self, jeton, ecran, fenetre: None };
        d.fenetre = Some(d.devant()?);
        Ok(d)
    }
}

impl Dictee<'_> {
    fn devant(&self) -> Result<Fenetre, Refus> {
        let f = self.ecran.devant().ok_or_else(|| Refus::de("Aucune fenêtre devant."))?;
        if f.a_nous { return Ok(f); }
        if f.protege || f.programme.is_empty() { return Err(Refus::de("Cette fenêtre est en administrateur : Windows m'empêche d'y écrire.")); }
        if self.ecran.curseur().is_some_and(|c| juger::secret(&c)) { return Err(Refus::de("C'est un champ mot de passe : je n'y écris jamais.")); }
        if !juger::terminal(&f) && !self.ecran.texte_ici() { return Err(Refus::de("Le curseur n'est pas dans un champ de texte : clique d'abord dedans.")); }
        Ok(f)
    }
    /// Écrit le texte. `Ok(false)` : JARVIS lui-même est devant, à lui de le mettre dans son champ.
    pub fn ecrire(&self, texte: &str) -> Result<bool, Refus> {
        let r = self.taper(texte);
        if r.as_ref().is_ok_and(|ailleurs| !ailleurs) { return r; }
        let etat = match &r { Ok(_) => Etat::Fait, Err(_) if !self.jeton.vivant() => Etat::Arrete, Err(_) => Etat::Interdit };
        // Le journal dit qu'une dictée a eu lieu, jamais ce qu'elle disait.
        self.mains.journal.ecrire(Evenement::Action { nom: "écrire une dictée".into(), origine: Origine::Kayd, etat, verrou: None, extension: String::new(), numero: None });
        r
    }
    fn taper(&self, texte: &str) -> Result<bool, Refus> {
        self.jeton.verifier()?;
        if texte.is_empty() || texte.chars().count() > LONG || texte.chars().any(char::is_control) { return Err(Refus::de("Texte refusé : une seule ligne, 8 000 caractères au plus.")); }
        // Ctrl et Alt sont souvent lâchés un peu après la lettre : avec eux, le texte deviendrait des raccourcis.
        for i in 0.. {
            if !self.ecran.raccourci_en_cours() { break; }
            if i == 50 { return Err(Refus::de("Lâche Ctrl, Alt et Windows pour que je puisse écrire.")); }
            std::thread::sleep(Duration::from_millis(100));
            self.jeton.verifier()?;
        }
        let f = self.devant()?;
        if self.fenetre.as_ref().is_some_and(|d| d.poignee != f.poignee) { return Err(Refus::de("La fenêtre a changé pendant que tu parlais : je n'écris pas.")); }
        if f.a_nous { return Ok(false); }
        let champ = self.ecran.curseur();
        for (i, c) in texte.chars().enumerate() {
            self.jeton.verifier()?;
            // Le curseur peut bouger en cours de route, par exemple vers un mot de passe.
            if i > 0 && i % 8 == 0 {
                let meme = match (&champ, &self.ecran.curseur()) { (Some(a), Some(b)) => meme_champ(a, b), (None, None) => true, _ => false };
                if self.devant()?.poignee != f.poignee || !meme { return Err(Refus::de("Le curseur a changé de place : j'arrête d'écrire.")); }
            }
            if self.ecran.raccourci_en_cours() { return Err(Refus::de("Une touche Ctrl, Alt ou Windows est tenue : j'arrête d'écrire.")); }
            if !self.ecran.caractere(c) { return Err(Refus::de("Windows a refusé d'écrire ici.")); }
        }
        Ok(true)
    }
}
