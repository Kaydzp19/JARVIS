//! Le même moteur pour le passé et pour le papier. Le signal se lit à la fin d'une heure ; l'achat se fait à l'ouverture de la suivante.
//! Dans le doute, le pire : si une heure touche le stop et l'objectif, c'est le stop qui compte.

use crate::{marche::{Cours, HEURE}, mur, regle::Regle};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

pub const CAPITAL: f64 = 10_000.0;

/// En pourcentage, à chaque achat et à chaque vente.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Frais { pub frais: f64, pub glissement: f64 }
/// Prudent : les frais d'un petit compte, et un prix toujours un peu moins bon que prévu.
impl Default for Frais { fn default() -> Self { Frais { frais: 0.6, glissement: 0.05 } } }
impl Frais { pub fn propre(self) -> Frais { let b = |x: f64, a: f64, z: f64| if x.is_finite() { x.clamp(a, z) } else { z }; Frais { frais: b(self.frais, 0.1, 2.0), glissement: b(self.glissement, 0.01, 1.0) } } }

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Trade { pub paire: String, pub signal: i64, pub entree: i64, pub achat: f64, pub sortie: i64, pub vente: f64, pub montant: f64, /** Gain net en euros, frais compris. */ pub gain: f64, /** Gain net pour 1 euro investi. */ pub taux: f64, pub raison: String }
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Ouverte { pub paire: String, pub signal: i64, pub entree: i64, pub achat: f64, pub montant: f64, pub stop: f64, pub objectif: f64, pub fin: i64 }
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Resultat { pub trades: Vec<Trade>, pub ouvertes: Vec<Ouverte>, pub refus: usize, pub capital: f64, /** (temps, capital réalisé) à chaque vente. */ pub courbe: Vec<(i64, f64)>, pub pire_jour: f64 }

/// Joue une règle sur plusieurs cours, avec un seul portefeuille, entre `de` (compris) et `a` (non compris).
pub fn jouer(l: &[Cours], r: &Regle, f: Frais, de: i64, a: i64) -> Resultat {
    let f = f.propre();
    let signaux: Vec<Vec<bool>> = l.iter().map(|c| r.signaux(c)).collect();
    // Heure par heure, toutes paires confondues.
    let mut heures: BTreeMap<i64, Vec<(usize, usize)>> = BTreeMap::new();
    for (k, c) in l.iter().enumerate() { for (i, b) in c.b.iter().enumerate() { if b.t >= de && b.t < a { heures.entry(b.t).or_default().push((k, i)); } } }
    let mut x = Resultat { capital: CAPITAL, courbe: vec![(de, CAPITAL)], ..Default::default() };
    let mut pos: Vec<Option<Ouverte>> = vec![None; l.len()];
    let mut attend: Vec<Option<i64>> = vec![None; l.len()];
    let (mut jour, mut debut) = (i64::MIN, CAPITAL);
    let (achete, vend) = (1.0 + f.glissement / 100.0, 1.0 - f.glissement / 100.0);
    for (t, bougies) in heures {
        if t.div_euclid(86400) != jour { jour = t.div_euclid(86400); debut = x.capital; }
        for (k, i) in bougies {
            let b = l[k].b[i];
            let contigu = i > 0 && b.t - l[k].b[i - 1].t == HEURE;
            if let Some(signal) = attend[k].take() {
                // Un trou juste après le signal : l'occasion est passée.
                if contigu && pos[k].is_none() {
                    let engage: f64 = pos.iter().flatten().map(|p| p.montant * r.stop / 100.0).sum();
                    let investi: f64 = pos.iter().flatten().map(|p| p.montant).sum();
                    match mur::taille(x.capital, debut, engage, investi, r.stop / 100.0) {
                        Ok(montant) => { let achat = b.o * achete; pos[k] = Some(Ouverte { paire: l[k].paire.clone(), signal, entree: t, achat, montant, stop: achat * (1.0 - r.stop / 100.0), objectif: achat * (1.0 + r.objectif / 100.0), fin: t + r.duree as i64 * HEURE }); }
                        Err(_) => x.refus += 1,
                    }
                }
            }
            if let Some(p) = &pos[k] {
                let vente = if t > p.entree && !contigu { Some((b.o, "trou dans les prix")) }
                    else if b.l <= p.stop { Some((b.o.min(p.stop), "stop")) }
                    else if b.h >= p.objectif { Some((p.objectif, "objectif")) }
                    else if t + HEURE >= p.fin { Some((b.c, "durée")) } else { None };
                if let Some((prix, raison)) = vente {
                    let p = pos[k].take().expect("position");
                    let vente = prix * vend;
                    let taux = vente / p.achat * (1.0 - f.frais / 100.0) - (1.0 + f.frais / 100.0);
                    let gain = p.montant * taux;
                    x.capital += gain;
                    x.pire_jour = x.pire_jour.min((x.capital - debut) / debut);
                    x.courbe.push((t, x.capital));
                    x.trades.push(Trade { paire: p.paire, signal: p.signal, entree: p.entree, achat: p.achat, sortie: t, vente, montant: p.montant, gain, taux, raison: raison.into() });
                }
            }
            if signaux[k][i] && pos[k].is_none() { attend[k] = Some(t); }
        }
    }
    x.ouvertes = pos.into_iter().flatten().collect();
    x
}

/// La date qui sépare les 70 % de réglage des 30 % intouchables.
pub fn partage(l: &[Cours]) -> Option<(i64, i64, i64)> {
    let de = l.iter().filter_map(|c| c.b.first()).map(|b| b.t).min()?;
    let a = l.iter().filter_map(|c| c.b.last()).map(|b| b.t + HEURE).max()?;
    let m = de + (a - de) * 7 / 10;
    Some((de, m - m.rem_euclid(HEURE), a))
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use crate::marche::{tests::hasard, Bougie};
    use crate::regle::{tests::*, Famille};
    fn tout(l: &[Cours]) -> (i64, i64) { let (d, _, a) = partage(l).unwrap(); (d, a) }

    /// À la main : un signal, un achat à l'heure suivante, le stop avant l'objectif.
    #[test]
    fn un_trade_verifie_a_la_main() {
        let r = Regle { famille: Famille::PlusHaut, n: 3, m: 0, seuil: 0.0, stop: 5.0, objectif: 10.0, duree: 100 };
        let mut b: Vec<Bougie> = (0..6).map(|i| Bougie { t: 86400 * 100 + i * HEURE, o: 100.0, h: 101.0, l: 99.0, c: 100.0, v: 1.0 }).collect();
        b[4].c = 102.0; b[4].h = 102.0;
        b[5] = Bougie { t: b[5].t, o: 103.0, h: 120.0, l: 90.0, c: 110.0, v: 1.0 };
        let c = [Cours { paire: "BTC-EUR".into(), b }];
        let (de, a) = tout(&c);
        let x = jouer(&c, &r, Frais { frais: 0.5, glissement: 0.1 }, de, a);
        assert_eq!(x.trades.len(), 1);
        let t = &x.trades[0];
        let achat = 103.0 * 1.001;
        assert_eq!((t.signal, t.entree, t.raison.as_str()), (c[0].b[4].t, c[0].b[5].t, "stop"));
        assert!((t.achat - achat).abs() < 1e-9 && (t.vente - achat * 0.95 * 0.999).abs() < 1e-9 && (t.montant - 1000.0).abs() < 1e-6);
        assert!((t.gain - 1000.0 * (0.95 * 0.999 * 0.995 - 1.005)).abs() < 1e-6);
    }
    /// Ajouter des heures après une vente ne change pas ce qui a déjà eu lieu.
    #[test]
    fn le_futur_ne_change_pas_les_trades_passes() {
        let l = [hasard("BTC-EUR", 3000, 5, 0.0), hasard("ETH-EUR", 3000, 9, 0.0)];
        let (de, a) = tout(&l);
        for f in TOUTES {
            let entier = jouer(&l, &essai(f), Frais::default(), de, a).trades;
            let coupe = l[0].b[2000].t;
            let court: Vec<Cours> = l.iter().map(|c| Cours { paire: c.paire.clone(), b: c.b[..2000].to_vec() }).collect();
            let avant: Vec<_> = entier.iter().filter(|t| t.sortie < coupe).cloned().collect();
            assert_eq!(jouer(&court, &essai(f), Frais::default(), de, coupe).trades, avant, "{f:?}");
        }
    }
    #[test]
    fn le_mur_tient_sur_un_marche_qui_s_effondre() {
        let l: Vec<Cours> = (0..6).map(|i| hasard(crate::marche::PAIRES[i], 3000, 11 + i as u64, -0.004)).collect();
        let (de, a) = tout(&l);
        let r = Regle { famille: Famille::Chute, n: 3, m: 0, seuil: 1.0, stop: 1.0, objectif: 5.0, duree: 24 };
        let x = jouer(&l, &r, Frais::default(), de, a);
        assert!(x.trades.len() > 50 && x.refus > 0, "{} {}", x.trades.len(), x.refus);
        // Les frais s'ajoutent au stop : la marge reste petite, et la journée s'arrête.
        assert!(x.trades.iter().all(|t| t.taux > -0.05));
        let mut capital = CAPITAL; let mut jours: BTreeMap<i64, (f64, usize)> = BTreeMap::new();
        for t in &x.trades { let j = t.sortie.div_euclid(86400); let e = jours.entry(j).or_insert((capital, 0)); if t.entree.div_euclid(86400) == j { assert!((e.0 - capital) / e.0 < mur::PAR_JOUR + 0.02); e.1 += 1; } capital += t.gain; }
    }
    #[test]
    fn les_frais_ne_descendent_pas_a_zero() { let f = Frais { frais: 0.0, glissement: f64::NAN }.propre(); assert!(f.frais >= 0.1 && f.glissement > 0.0); }
}
