//! Une règle tient en une phrase. Elle est faite de morceaux connus, jamais de code écrit par l'IA.

use crate::marche::{Cours, HEURE};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Famille { Moyennes, PlusHaut, Chute, Hausse, Epuise, Volume }

/// `n` et `m` en heures. `seuil` : un pourcentage, un indice de 0 à 100 ou un nombre de fois, selon la famille.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Regle { pub famille: Famille, pub n: usize, pub m: usize, pub seuil: f64, pub stop: f64, pub objectif: f64, pub duree: usize }

fn nombre(x: f64) -> String { let t = format!("{:.1}", x); t.strip_suffix(".0").unwrap_or(&t).replace('.', ",") }

impl Regle {
    /// Tout ce qui sort des bornes y est ramené : une règle ne peut pas être absurde.
    pub fn propre(mut self) -> Regle {
        let b = |x: f64, a: f64, z: f64| if x.is_finite() { (x.clamp(a, z) * 10.0).round() / 10.0 } else { a };
        self.n = self.n.clamp(3, 240);
        self.m = match self.famille { Famille::Moyennes => self.m.clamp(self.n * 2, 480), _ => 0 };
        self.seuil = match self.famille { Famille::Moyennes | Famille::PlusHaut => 0.0, Famille::Chute | Famille::Hausse => b(self.seuil, 1.0, 30.0), Famille::Epuise => b(self.seuil, 5.0, 45.0), Famille::Volume => b(self.seuil, 1.5, 10.0) };
        self.stop = b(self.stop, 1.0, 15.0);
        self.objectif = b(self.objectif, 1.0, 40.0);
        self.duree = self.duree.clamp(2, 336);
        self
    }
    pub fn phrase(&self) -> String {
        let quand = match self.famille {
            Famille::Moyennes => format!("la moyenne de {} h passe au-dessus de celle de {} h", self.n, self.m),
            Famille::PlusHaut => format!("le prix dépasse son plus haut des {} dernières heures", self.n),
            Famille::Chute => format!("le prix a perdu {}\u{a0}% en {} h", nombre(self.seuil), self.n),
            Famille::Hausse => format!("le prix a gagné {}\u{a0}% en {} h", nombre(self.seuil), self.n),
            Famille::Epuise => format!("l'indice de force sur {} h passe sous {}", self.n, nombre(self.seuil)),
            Famille::Volume => format!("le volume dépasse {} fois sa moyenne de {} h dans une heure de hausse", nombre(self.seuil), self.n),
        };
        format!("Quand {quand}, acheter ; vendre à -{}\u{a0}%, à +{}\u{a0}% ou après {} h.", nombre(self.stop), nombre(self.objectif), self.duree)
    }
    /// Les réglages voisins, essayés sur la part de réglage seulement.
    pub fn voisines(&self) -> Vec<Regle> {
        let mut l: Vec<Regle> = Vec::new();
        for a in [1.0, 0.7, 1.4] { for s in [1.0, 0.7, 1.4] {
            let r = Regle { n: (self.n as f64 * a) as usize, m: (self.m as f64 * a) as usize, stop: self.stop * s, objectif: self.objectif * s, ..*self }.propre();
            if !l.contains(&r) { l.push(r); }
        } }
        l
    }
    /// Pour chaque heure : la règle dit-elle d'acheter, en ne connaissant que cette heure et les précédentes ?
    pub fn signaux(&self, c: &Cours) -> Vec<bool> {
        let b = &c.b;
        let mut r = vec![false; b.len()];
        let mut somme = vec![0.0; b.len() + 1];
        for (i, x) in b.iter().enumerate() { somme[i + 1] = somme[i] + if self.famille == Famille::Volume { x.v } else { x.c }; }
        let moyenne = |i: usize, n: usize| (somme[i + 1] - somme[i + 1 - n]) / n as f64;
        let besoin = self.n.max(self.m) + 1;
        let force = |i: usize| { let (mut g, mut p) = (0.0, 0.0); for k in i + 1 - self.n..=i { let d = b[k].c - b[k - 1].c; if d > 0.0 { g += d } else { p -= d } } if g + p == 0.0 { 50.0 } else { 100.0 * g / (g + p) } };
        for i in besoin..b.len() {
            // Un trou dans la fenêtre : la règle se tait.
            if b[i].t - b[i - besoin].t != besoin as i64 * HEURE { continue; }
            r[i] = match self.famille {
                Famille::Moyennes => moyenne(i, self.n) > moyenne(i, self.m) && moyenne(i - 1, self.n) <= moyenne(i - 1, self.m),
                Famille::PlusHaut => { let haut = b[i - self.n..i].iter().map(|x| x.h).fold(0.0, f64::max); b[i].c > haut }
                Famille::Chute => (b[i].c / b[i - self.n].c - 1.0) * 100.0 <= -self.seuil,
                Famille::Hausse => (b[i].c / b[i - self.n].c - 1.0) * 100.0 >= self.seuil,
                Famille::Epuise => force(i) < self.seuil && force(i - 1) >= self.seuil,
                Famille::Volume => b[i].v > self.seuil * moyenne(i - 1, self.n) && b[i].c > b[i].o,
            };
        }
        r
    }
}

pub fn forme() -> Value {
    let (e, x) = (json!({ "type": "integer" }), json!({ "type": "number" }));
    json!({ "type": "object", "required": ["famille", "n", "m", "seuil", "stop", "objectif", "duree"], "properties": { "famille": { "type": "string", "enum": ["moyennes", "plus_haut", "chute", "hausse", "epuise", "volume"] }, "n": e, "m": e, "seuil": x, "stop": x, "objectif": x, "duree": e } })
}
pub const FAMILLES: &str = "Familles possibles (n et m en heures, stop et objectif en %, duree en heures) :\n\
- moyennes : la moyenne de n heures passe au-dessus de celle de m heures (m plus grand que n)\n\
- plus_haut : le prix dépasse son plus haut de n heures\n\
- chute : le prix a perdu « seuil » % en n heures\n\
- hausse : le prix a gagné « seuil » % en n heures\n\
- epuise : l'indice de force sur n heures passe sous « seuil » (5 à 45)\n\
- volume : le volume dépasse « seuil » fois sa moyenne de n heures, dans une heure de hausse";

#[cfg(test)]
pub mod tests {
    use super::*;
    use crate::marche::tests::hasard;
    pub fn essai(famille: Famille) -> Regle { Regle { famille, n: 24, m: 96, seuil: if famille == Famille::Epuise { 40.0 } else { 2.0 }, stop: 3.0, objectif: 6.0, duree: 48 }.propre() }
    pub const TOUTES: [Famille; 6] = [Famille::Moyennes, Famille::PlusHaut, Famille::Chute, Famille::Hausse, Famille::Epuise, Famille::Volume];
    #[test]
    fn une_phrase_par_regle() {
        for f in TOUTES { let p = essai(f).phrase(); assert!(p.starts_with("Quand ") && p.matches('.').count() == 1, "{p}"); }
        let r = Regle { famille: Famille::Chute, n: 9_999, m: 0, seuil: f64::NAN, stop: -4.0, objectif: 1e9, duree: 0 }.propre();
        assert_eq!((r.n, r.seuil, r.stop, r.objectif, r.duree), (240, 1.0, 1.0, 40.0, 2));
    }
    /// Changer le futur ne change aucun signal du passé.
    #[test]
    fn aucun_regard_vers_le_futur() {
        let c = hasard("BTC-EUR", 1500, 3, 0.0);
        for f in TOUTES {
            let r = essai(f);
            let entier = r.signaux(&c);
            assert!(entier.iter().any(|x| *x), "{f:?} ne dit jamais rien");
            for k in [400, 777, 1200] {
                let mut d = c.clone();
                for b in &mut d.b[k..] { b.o *= 5.0; b.h *= 5.0; b.l *= 5.0; b.c *= 5.0; b.v *= 9.0; }
                assert_eq!(r.signaux(&d)[..k], entier[..k], "{f:?}");
                d.b.truncate(k);
                assert_eq!(r.signaux(&d)[..], entier[..k], "{f:?}");
            }
        }
    }
    #[test]
    fn un_trou_fait_taire_la_regle() {
        let mut c = hasard("BTC-EUR", 600, 3, 0.0);
        c.b.remove(300);
        for f in TOUTES { let r = essai(f); let k = r.n.max(r.m) + 1; assert!(r.signaux(&c)[300..300 + k].iter().all(|x| !x), "{f:?}"); }
    }
}
