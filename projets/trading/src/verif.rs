//! Le vérificateur : un autre code, qui ne fait confiance ni au moteur ni à l'IA. Il refait chaque calcul depuis les prix.

use crate::{essai::{Frais, Trade}, marche::{Cours, HEURE}};
use serde::{Deserialize, Serialize};

pub const T_MIN: f64 = 3.0;
pub const TRADES_MIN: usize = 100;

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Verdict { pub accepte: bool, pub trades: usize, /** Moyenne des gains divisée par son incertitude. */ pub t: f64, pub moyenne: f64, pub gagnants: f64, pub raisons: Vec<String> }

pub fn verifier(l: &[Cours], trades: &[Trade], f: Frais, de: i64, a: i64) -> Verdict {
    let f = f.propre();
    let mut v = Verdict { trades: trades.len(), ..Default::default() };
    let mut faux = 0;
    let mut taux = Vec::new();
    for x in trades {
        let prix = |t: i64| l.iter().find(|c| c.paire == x.paire).and_then(|c| c.b.binary_search_by_key(&t, |b| b.t).ok().map(|i| c.b[i]));
        let (Some(s), Some(e), Some(z)) = (prix(x.signal), prix(x.entree), prix(x.sortie)) else { faux += 1; continue };
        let refait = (x.vente * (1.0 - f.frais / 100.0) - x.achat * (1.0 + f.frais / 100.0)) / x.achat;
        let juste = x.entree == s.t + HEURE && x.sortie >= x.entree && s.t >= de - HEURE && x.entree >= de && x.sortie < a
            // Jamais un meilleur prix que celui du marché : achat au-dessus de l'ouverture, vente sous le plus haut.
            && x.achat >= e.o * (1.0 + f.glissement / 100.0) - e.o * 1e-9 && x.vente <= z.h * (1.0 - f.glissement / 100.0) + z.h * 1e-9
            && (refait - x.taux).abs() < 1e-9 && (x.gain - x.montant * refait).abs() < 1e-6 && x.montant > 0.0;
        if !juste { faux += 1; }
        taux.push(refait);
    }
    // Deux achats en même temps sur la même paire : le moteur se serait trompé.
    let mut par: Vec<&Trade> = trades.iter().collect();
    par.sort_by(|p, q| (&p.paire, p.entree).cmp(&(&q.paire, q.entree)));
    faux += par.windows(2).filter(|w| w[0].paire == w[1].paire && w[1].entree <= w[0].sortie && w[1].signal < w[0].sortie).count();
    let n = taux.len() as f64;
    if n > 1.0 {
        v.moyenne = taux.iter().sum::<f64>() / n;
        let var = taux.iter().map(|x| (x - v.moyenne).powi(2)).sum::<f64>() / (n - 1.0);
        v.t = if var > 0.0 { v.moyenne / (var / n).sqrt() } else { 0.0 };
        v.gagnants = taux.iter().filter(|x| **x > 0.0).count() as f64 / n;
    }
    if faux > 0 { v.raisons.push(format!("{faux} trade{} impossible{} : calcul à revoir", if faux > 1 { "s" } else { "" }, if faux > 1 { "s" } else { "" })); }
    if trades.len() < TRADES_MIN { v.raisons.push(format!("{} trades, il en faut {TRADES_MIN}", trades.len())); }
    if v.t.is_nan() || v.t <= T_MIN { v.raisons.push(format!("t = {:.1}, il faut plus de {T_MIN:.0}", v.t).replace('.', ",")); }
    v.accepte = v.raisons.is_empty();
    v
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{essai::{jouer, partage}, marche::tests::hasard, regle::tests::*};
    fn base() -> (Vec<Cours>, Vec<Trade>, i64, i64) {
        let l = vec![hasard("BTC-EUR", 6000, 5, 0.0), hasard("ETH-EUR", 6000, 9, 0.0)];
        let (d, _, a) = partage(&l).unwrap();
        let t = jouer(&l, &essai(crate::regle::Famille::Chute), Frais::default(), d, a).trades;
        (l, t, d, a)
    }
    #[test]
    fn le_hasard_ne_passe_pas() {
        let (l, t, d, a) = base();
        let v = verifier(&l, &t, Frais::default(), d, a);
        assert!(t.len() >= 100 && !v.accepte && v.t < 3.0 && !v.raisons.iter().any(|r| r.contains("impossible")), "{v:?}");
    }
    #[test]
    fn un_trade_truque_se_voit() {
        let (l, t, d, a) = base();
        for f in [|t: &mut Trade| t.achat *= 0.9, |t: &mut Trade| t.vente *= 1.5, |t: &mut Trade| t.gain += 5.0, |t: &mut Trade| t.signal += HEURE, |t: &mut Trade| t.paire = "X".into(), |t: &mut Trade| t.taux = 0.3] {
            let mut t = t.clone(); f(&mut t[7]);
            assert!(verifier(&l, &t, Frais::default(), d, a).raisons.iter().any(|r| r.contains("impossible")));
        }
        // Des trades de la part de réglage présentés comme intouchables
        assert!(!verifier(&l, &t, Frais::default(), d + 86400 * 50, a).accepte);
    }
    #[test]
    fn un_vrai_avantage_passe() {
        // Un marché qui monte sans arrêt : de quoi vérifier que la porte s'ouvre aussi.
        let l = vec![hasard("BTC-EUR", 9000, 5, 0.004)];
        let (d, _, a) = partage(&l).unwrap();
        let t = jouer(&l, &essai(crate::regle::Famille::Hausse), Frais::default(), d, a).trades;
        let v = verifier(&l, &t, Frais::default(), d, a);
        assert!(v.accepte && v.t > 3.0, "{v:?}");
    }
}
