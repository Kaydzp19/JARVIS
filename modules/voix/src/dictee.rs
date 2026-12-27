//! La dictée : une touche tenue, le micro écoute ; relâchée, Whisper écrit. Aucune IA, aucun son sur le disque.
//! Ce fichier ne rend que du texte : c'est `mains` qui l'écrit dans la fenêtre de devant.

use crate::{comprendre::Whisper, modeles, mots, oreille::{force, TAUX}, Micro, Voix};
use coeur::Panne;
use mains::Jeton;
use std::sync::atomic::{AtomicU8, Ordering::SeqCst};
use std::sync::Arc;

pub const TOUCHE: &str = "Ctrl+Alt+D";
/// Le raccourci de STOP : il reste à STOP.
const STOP: &str = "Ctrl+Alt+J";
/// Deux minutes au plus : une touche restée coincée ne laisse pas le micro ouvert.
const LONG: usize = TAUX * 120;

const PRET: u8 = 0;
const ECOUTE: u8 = 1;
const ECRIT: u8 = 2;

/// Où en est la dictée. Partagé avec l'oreille, qui se tait pendant ce temps.
#[derive(Clone, Default)]
pub struct Dictee(Arc<AtomicU8>);
/// Tant qu'elle existe, une dictée est en cours ; lâchée, même en cas de panne, tout redevient prêt.
pub struct EnCours(Dictee);
impl Drop for EnCours { fn drop(&mut self) { self.0.0.store(PRET, SeqCst); } }

impl Dictee {
    pub fn etat(&self) -> &'static str { match self.0.load(SeqCst) { ECOUTE => "ecoute", ECRIT => "ecrit", _ => "pret" } }
    pub fn occupe(&self) -> bool { self.0.load(SeqCst) != PRET }
    /// Touche pressée. `None` : une dictée est déjà en cours (la touche se répète).
    pub fn presser(&self) -> Option<EnCours> { self.0.compare_exchange(PRET, ECOUTE, SeqCst, SeqCst).ok().map(|_| EnCours(self.clone())) }
    /// Touche relâchée.
    pub fn relacher(&self) { let _ = self.0.compare_exchange(ECOUTE, ECRIT, SeqCst, SeqCst); }
}

/// « ctrl + alt + d » -> « Ctrl+Alt+D ». Un raccourci qui gênerait la frappe, ou celui de STOP, est refusé.
pub fn touche(t: &str) -> Result<String, Panne> {
    let refus = || Panne::de("Choisis Ctrl, Alt ou Maj (deux au moins), et une lettre ou un chiffre. Exemple : Ctrl+Alt+D. Une touche F1 à F24 marche avec une seule.");
    let (mut m, mut k) = ([false; 3], None);
    for x in t.split('+').map(|x| x.trim().to_uppercase()).filter(|x| !x.is_empty()) {
        match x.as_str() {
            "CTRL" | "CONTROL" => m[0] = true, "ALT" => m[1] = true, "MAJ" | "SHIFT" => m[2] = true,
            _ if k.is_none() => k = Some(x), _ => return Err(refus()),
        }
    }
    if m == [false; 3] && k.is_none() { return Ok(TOUCHE.into()); }
    let k = k.ok_or_else(refus)?;
    let fonction = k.strip_prefix('F').and_then(|n| n.parse::<u8>().ok()).is_some_and(|n| (1..=24).contains(&n) && k.len() == 1 + n.to_string().len());
    let simple = k.len() == 1 && k.chars().all(|c| c.is_ascii_alphanumeric());
    if !(fonction && m != [false; 3] || simple && m.iter().filter(|x| **x).count() >= 2) || (k == "F4" && m[1]) { return Err(refus()); }
    let r = ["Ctrl", "Alt", "Maj"].iter().zip(m).filter(|x| x.1).map(|x| *x.0).chain([k.as_str()]).collect::<Vec<_>>().join("+");
    if r == STOP { return Err(Panne::de("Ctrl+Alt+J est réservé à STOP.")); }
    Ok(r)
}

/// Du texte et rien d'autre : ni retour à la ligne, ni signe invisible. Vide : rien n'a été dit.
pub fn texte(t: &str) -> String {
    let t = t.split(|c: char| c.is_control() || c.is_whitespace()).filter(|m| !m.is_empty()).collect::<Vec<_>>().join(" ");
    if mots::invente(&t) { String::new() } else { t }
}

impl Voix {
    /// Écoute tant que la touche est tenue, puis écrit. Bloquant : à lancer dans son propre fil. `relachee` est dit au moment où l'écoute finit.
    pub fn dicter(&self, _en_cours: &EnCours, jeton: &Jeton, relachee: &dyn Fn()) -> Result<String, Panne> {
        let (r, d) = (self.reglages(), self.dossier());
        if !modeles::installe(&d, "ecoute") { return Err(Panne::de("Télécharge d'abord « Écouter ».")); }
        // Il se tait : sinon sa propre voix serait écrite.
        if self.bouche.parle() { self.bouche.couper(); }
        let m = Micro::ouvrir()?;
        // Le modèle se charge pendant que Kayd parle : rien à attendre à la fin.
        let modele = std::thread::spawn(move || Whisper::charger(&d.join(modeles::PRECIS.nom)));
        let mut son: Vec<f32> = Vec::new();
        while self.dictee.0.load(SeqCst) == ECOUTE && son.len() < LONG { jeton.verifier().map_err(|_| Panne::de(coeur::ARRETE))?; son.extend(m.morceau()?); }
        drop(m);
        self.dictee.relacher();
        relachee();
        self.ecrire_ce_qui_est_dit(&son, &r.langue, modele.join().map_err(|_| Panne::de("Le modèle d'écoute est illisible."))??, jeton)
    }
    fn ecrire_ce_qui_est_dit(&self, son: &[f32], langue: &str, w: Whisper, jeton: &Jeton) -> Result<String, Panne> {
        // Touche effleurée, ou personne n'a parlé.
        if son.len() < TAUX * 3 / 10 || son.chunks(480).filter(|t| force(t) > 0.004).count() < 5 { return Ok(String::new()); }
        Ok(texte(&w.ecouter(son, langue, false, Some(jeton))?.texte))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn touches() {
        for (t, r) in [("Ctrl+Alt+D", "Ctrl+Alt+D"), (" alt + ctrl + d", "Ctrl+Alt+D"), ("ctrl+shift+9", "Ctrl+Maj+9"), ("Ctrl+F9", "Ctrl+F9"), ("", "Ctrl+Alt+D")] { assert_eq!(touche(t).unwrap(), r, "{t}"); }
        for t in ["D", "F9", "Ctrl+D", "Ctrl+Alt", "Ctrl+Alt+J", "Ctrl+Alt+D+E", "Ctrl+Alt+Suppr", "Alt+F4", "Ctrl+F99", "Ctrl+F09"] { assert!(touche(t).is_err(), "{t}"); }
    }
    #[test]
    fn une_a_la_fois_et_toujours_rendue() {
        let d = Dictee::default();
        let e = d.presser().unwrap();
        assert!(d.presser().is_none() && d.etat() == "ecoute" && d.occupe());
        d.relacher();
        assert_eq!(d.etat(), "ecrit");
        drop(e);
        assert!(d.etat() == "pret" && !d.occupe());
        d.relacher();
        assert_eq!(d.etat(), "pret", "relâcher sans presser ne fait rien");
    }
    #[test]
    fn seulement_du_texte() {
        assert_eq!(texte(" Bonjour,\r\n\tà demain.\u{1b} "), "Bonjour, à demain.");
        assert!(texte("...").is_empty() && texte("Sous-titres réalisés par la communauté d'Amara.org").is_empty());
    }
}
